import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* V15 integration · every lane's "Ask Arbor" entry goes through useAskAbout with
   its typed object ref (an "About" chip + the lane's own draft), and never sends.
   Self/family atlas domains have no object kind: they keep a plain prefill.
   Synthetic child and ids only; button props captured from the JSX runtime. */

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  hash: "view=atlas",
  seeds: [] as Record<string, unknown>[],
  send: vi.fn(),
  props: [] as { type: string; p: Record<string, unknown> }[],
}));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: "child-a", name: "Sam Example", gender: null, birthDate: "2023-06-01" },
  milestones: [], behaviorLogs: [], actionLoop: [], actionLoopConfirmed: true,
  seedCoach: (o: Record<string, unknown>) => h.seeds.push(o),
  requestLearnRead: () => undefined, acceptTodayAction: () => Promise.resolve(),
  handleChatSend: h.send,
}) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (k: string) => k }) }));
vi.mock("../../../hooks/useHashQuery", () => ({ useHashQuery: () => new URLSearchParams(h.hash), goToRoute: () => undefined }));
vi.mock("../../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../../design/useComposition", () => ({ useComposition: () => "desk" }));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if ((type === "a" || type === "button") && props && typeof props === "object") h.props.push({ type: type as string, p: props as Record<string, unknown> });
});
vi.mock("react/jsx-runtime", async (original) => {
  const rt = await original<typeof import("react/jsx-runtime")>();
  return { ...rt, jsx: (...a: Parameters<typeof rt.jsx>) => { capture(a[0], a[1]); return rt.jsx(...a); }, jsxs: (...a: Parameters<typeof rt.jsxs>) => { capture(a[0], a[1]); return rt.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const rt = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...rt, jsxDEV: (...a: Parameters<typeof rt.jsxDEV>) => { capture(a[0], a[1]); return rt.jsxDEV(...a); } };
});

import KnowledgeAtlas from "../../foryou/atlas/KnowledgeAtlas";
import AreaLandscape from "../../records/AreaLandscape";
import { recordsCopy } from "../../records/recordsCopy";
import { JourneyAround } from "../../program/ProgramJourney";
import { journeyCopy } from "../../program/journeyCopy";
import { programJourney } from "../../../lib/programs/journey";
import { programById } from "../../../content/programs";
import { learnCardById } from "../../../learn/learnCards";
import { askAboutDraft } from "./askAbout";
import { SUB_AREA_NAME } from "../../../content/areaContent";

const click = (testid: string) => {
  const b = [...h.props].reverse().find((x) => x.p["data-testid"] === testid);
  expect(b, testid).toBeTruthy();
  (b!.p.onClick as (e?: unknown) => void)({ preventDefault: () => undefined });
  return h.seeds[h.seeds.length - 1] as { prompt: string; source: string; about?: Record<string, unknown> };
};

beforeEach(() => { h.seeds = []; h.props = []; h.send.mockClear(); });

describe.each(["en", "he"] as const)("Ask Arbor entries carry their object (%s)", (lang) => {
  beforeEach(() => { h.lang = lang; });

  it("Knowledge map R2: a child-area domain → area chip; a family domain → plain prefill, no chip", () => {
    h.hash = "view=atlas&lens=child&d=area-talking";
    renderToStaticMarkup(<KnowledgeAtlas lang={lang} />);
    const seed = click("atlas-ask-domain");
    expect(seed.about).toMatchObject({ kind: "area", id: "talking" });
    expect(seed.source).toBe("foryou-atlas-domain");
    expect(seed.prompt.length).toBeGreaterThan(0);

    h.props = [];
    h.hash = "view=atlas&lens=family&d=responsive";
    renderToStaticMarkup(<KnowledgeAtlas lang={lang} />);
    const plain = click("atlas-ask-domain");
    expect(plain.about).toBeUndefined();
    expect(plain.source).toBe("foryou-atlas-domain");
    expect(plain.prompt.length).toBeGreaterThan(0);
  });

  it("Knowledge map R5: a read → learn chip with an editable topic-only draft", () => {
    h.hash = "view=atlas&d=emotion&f=emotion.regulation&c=tantrums-development&step=do";
    renderToStaticMarkup(<KnowledgeAtlas lang={lang} />);
    const seed = click("atlas-ask-read");
    expect(seed.about).toMatchObject({ kind: "learn", id: "tantrums-development" });
    const read = learnCardById("tantrums-development")!;
    expect(seed.prompt).toBe(askAboutDraft({ kind: "learn", id: read.id }, read.title[lang], lang));
    expect(seed.prompt).not.toContain("Sam");
    expect(h.send).not.toHaveBeenCalled();
  });

  it("Records landscape: a selected sub-area → area + sub chip, the lane's draft kept", () => {
    renderToStaticMarkup(<AreaLandscape domain="talking" leaves={[]} sub="expressive" onSelect={() => undefined} onShowRecords={() => undefined} areaName="Talking" lang={lang} phone={false} />);
    const seed = click("inspector-ask");
    expect(seed.about).toMatchObject({ kind: "area", id: "talking", sub: "expressive" });
    expect(seed.source).toBe("area-landscape");
    expect(seed.prompt).toBe(recordsCopy(lang).landscape.askDraft(SUB_AREA_NAME.expressive[lang], "Talking"));
  });

  it("Program journey: the selected week → program chip; the draft no longer repeats program and week", () => {
    const tt = programById("talk-together")!;
    const now = new Date(2026, 9, 10, 12, 0, 0);
    const enrolment = { id: "talk-together.2026-09-09", programId: "talk-together", startedAt: "2026-09-09", enrolledAt: "2026-09-09T08:00:00.000Z", currentWeek: 5, status: "active", baseline: { childProxy: null, capturedAt: null }, updatedAt: "2026-10-07T08:00:00.000Z" } as never;
    const j = programJourney(tt, enrolment, { childId: "child-a" }, now, lang);
    const stage = j.stages.find((s) => s.n === 3)!;
    renderToStaticMarkup(<JourneyAround journey={j} programName="Talk together" selected={3} c={journeyCopy(lang)} lang={lang} now={now} />);
    const seed = click("journey-ask");
    expect(seed.about).toMatchObject({ kind: "program", id: "talk-together", week: 3 });
    expect(seed.prompt).toBe(journeyCopy(lang).askDraft(stage.title));
    expect(seed.source).toBe("program-journey");
  });

  it("nothing is ever sent", () => {
    expect(h.send).not.toHaveBeenCalled();
  });
});
