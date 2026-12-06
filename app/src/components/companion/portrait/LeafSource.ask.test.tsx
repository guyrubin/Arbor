import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BehaviorLog } from "../../../types";

/* E05 (Arbor 3.0 V15, lane D) — "Ask Arbor about this" on a record's source
   view. The door is read-only: it hands a neutral, parent-visible draft (the
   record's own date and words) to the EXISTING seedCoach seam, which prefills
   the composer and opens the conversation without `send`. Nothing is sent,
   fetched or written. Synthetic words only; no child data. */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  logs: [] as BehaviorLog[],
  seedCoach: vi.fn(),
  writes: {
    openCaptureSheet: vi.fn(), deleteLog: vi.fn(), restoreLog: vi.fn(), fileMomentOnShelf: vi.fn(), restoreMilestone: vi.fn(),
    clearAnswer: vi.fn(), keepUpsert: vi.fn(), keepRemove: vi.fn(),
  },
  buttons: [] as { onClick?: () => void; "data-testid"?: string }[],
}));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: "child-a", name: "Noa Example" }, milestones: [], behaviorLogs: state.logs,
  seedCoach: state.seedCoach, openCaptureSheet: state.writes.openCaptureSheet, deleteLog: state.writes.deleteLog,
  restoreLog: state.writes.restoreLog, fileMomentOnShelf: state.writes.fileMomentOnShelf, restoreMilestone: state.writes.restoreMilestone,
}) }));
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../../hooks/useNoticeActions", () => ({ useNoticeActions: () => ({
  clearAnswer: state.writes.clearAnswer, keepsakes: { items: [], upsert: state.writes.keepUpsert, remove: state.writes.keepRemove },
}) }));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") state.buttons.push(props as typeof state.buttons[number]);
});
vi.mock("react/jsx-runtime", async original => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async original => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});

import LeafSource, { askRecordDraft } from "./LeafSource";
import { leafKind, type PortraitLeaf } from "./portraitRings";
import { portraitRingsCopy } from "./portraitRingsCopy";
import { toObservations } from "../../../lib/observations";
import { fmtDayV10 } from "../../../lib/formatDate";
import { INCIDENT_TYPES } from "../../../content/behaviorTaxonomy";

const AT = "2026-11-14T09:30:00.000Z";
const log = (id: string, words: string, over: Partial<BehaviorLog> = {}): BehaviorLog => ({
  id, timestamp: AT, behaviorType: "Moment", durationMinutes: 0, trigger: words, shelf: "words", context: "Transit", ...over,
});
const leafOf = (l: BehaviorLog): PortraitLeaf => {
  const o = toObservations({ behaviorLogs: [l], milestones: [] }, { id: "child-a" }).find(x => x.id === `behaviorLogs:${l.id}`)!;
  return { id: o.id, domain: "talking", at: AT, kind: leafKind(o, [l]), observation: o };
};
const render = (leaf: PortraitLeaf, onAsk?: (open: () => void) => void) => {
  state.buttons = [];
  const copy = portraitRingsCopy(state.lang);
  return renderToStaticMarkup(<LeafSource leaf={leaf} siblings={[leaf]} name="Noa" copy={copy} onBack={vi.fn()} onOpen={vi.fn()} onDone={vi.fn()} onAsk={onAsk} />);
};
const ask = () => state.buttons.find(b => b["data-testid"] === "leaf-ask");
const day = (lang: "en" | "he") => fmtDayV10(AT, lang).replace(/[⁦-⁩]/g, "");
const fetchSpy = vi.fn(() => Promise.reject(new Error("no network in this test")));

beforeEach(() => {
  vi.clearAllMocks();
  state.lang = "en"; state.logs = []; state.buttons = [];
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("E05 — Ask Arbor about this record (prefill only)", () => {
  it.each(["en", "he"] as const)("renders one secondary door that seeds a draft with the record's date and words, and sends or writes nothing (%s)", lang => {
    state.lang = lang;
    const l = log("l1", "Sang the whole bath song."); state.logs = [l];
    const html = render(leafOf(l));
    const copy = portraitRingsCopy(lang);
    expect(html.match(/data-testid="leaf-ask"/g)).toHaveLength(1);
    expect(html).toContain(copy.askRecord);
    // Secondary: the same quiet pill as the record's other actions, never a primary.
    expect(html).toMatch(/class="pr-act" data-testid="leaf-ask"/);
    expect(state.seedCoach).not.toHaveBeenCalled();

    ask()!.onClick!();
    expect(state.seedCoach).toHaveBeenCalledTimes(1);
    const arg = state.seedCoach.mock.calls[0][0] as { prompt: string; source: string; send?: unknown };
    expect(arg.prompt).toContain("Sang the whole bath song.");
    expect(arg.prompt).toContain(day(lang));
    expect(arg.prompt).toBe(askRecordDraft(copy.askRecordDraft, fmtDayV10(AT, lang), "Sang the whole bath song."));
    expect(arg).not.toHaveProperty("send");
    expect(arg.source).toBe("leaf-source");
    // Nothing sent, nothing fetched, nothing written.
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const [name, fn] of Object.entries(state.writes)) expect(fn, name).not.toHaveBeenCalled();
  });

  it("a hard moment gets the same neutral draft, no cheerful framing", () => {
    const hardType = [...INCIDENT_TYPES][0];
    const hard = log("h1", "Threw the cup at dinner.", { behaviorType: hardType });
    const easy = log("m1", "Threw the cup at dinner.");
    state.logs = [hard, easy];
    expect(leafOf(hard).kind).toBe("hard");
    render(leafOf(hard)); ask()!.onClick!();
    render(leafOf(easy)); ask()!.onClick!();
    const [a, b] = state.seedCoach.mock.calls.map(c => (c[0] as { prompt: string }).prompt);
    expect(a).toBe(b);
    for (const lang of ["en", "he"] as const) {
      const c = portraitRingsCopy(lang);
      expect(`${c.askRecord} ${c.askRecordDraft}`).not.toMatch(/!|great|wonderful|amazing|well done|delay|disorder|diagnos|behind|concern|red flag|score|מעולה|נהדר|כל הכבוד|עיכוב|הפרעה|אבחנ/i);
    }
  });

  it("keeps the parent's words verbatim (no template or Hebrew gender pass over them)", () => {
    const he = portraitRingsCopy("he");
    const draft = askRecordDraft(he.askRecordDraft, "14 בנוב׳", "אמר/ה {date} שלום")!;
    expect(draft).toContain("אמר/ה {date} שלום");
  });

  it("NEGATIVE CONTROL — no record words, no door", () => {
    const empty = log("e1", "", { notes: "" }); state.logs = [empty];
    const html = render(leafOf(empty));
    expect(html).toContain('data-testid="leaf-source"');
    expect(html).not.toContain('data-testid="leaf-ask"');
    expect(ask()).toBeUndefined();
    expect(askRecordDraft("{date} {words}", "x", null)).toBeNull();
    expect(askRecordDraft("{date} {words}", "x", "   ")).toBeNull();
    expect(state.seedCoach).not.toHaveBeenCalled();
  });

  it("phone: the host closes the record sheet BEFORE the conversation opens (the draft is never hidden under it)", () => {
    const l = log("p1", "Waved at the bus."); state.logs = [l];
    const order: string[] = [];
    state.seedCoach.mockImplementation(() => { order.push("seed"); });
    render(leafOf(l), (open) => { order.push("close-sheet"); open(); });
    ask()!.onClick!();
    expect(order).toEqual(["close-sheet", "seed"]);
    expect((state.seedCoach.mock.calls[0][0] as { prompt: string }).prompt).toContain("Waved at the bus.");
  });

  it("phone: a host that does not open (e.g. it decides to stay) sends nothing either", () => {
    const l = log("p2", "Waved at the bus."); state.logs = [l];
    render(leafOf(l), () => { /* host keeps the sheet; no open */ });
    ask()!.onClick!();
    expect(state.seedCoach).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
