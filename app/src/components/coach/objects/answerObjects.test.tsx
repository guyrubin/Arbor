import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* V15 AI-02 · context-in — typed answer objects and the "About" chip.
   Synthetic child and ids only. No jsdom here: the anchors' and buttons' props
   are captured from the JSX runtime so their handlers can be called. */

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  seeds: [] as Record<string, unknown>[],
  reads: [] as Record<string, unknown>[],
  send: vi.fn(),
  saved: [] as string[],
  readIds: [] as string[],
  props: [] as { type: string; p: Record<string, unknown> }[],
}));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: "child-a", name: "Noa Example", age: 4 },
  milestones: [], behaviorLogs: [],
  savedLearnIds: h.saved, learnReadIds: h.readIds,
  seedCoach: (o: Record<string, unknown>) => h.seeds.push(o),
  requestLearnRead: (o: Record<string, unknown>) => h.reads.push(o),
  handleChatSend: h.send,
}) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (k: string) => k }) }));
vi.mock("../../../hooks/useObservations", () => ({ useObservations: () => [] }));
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

import AnswerObjects, { resolveAnswerObjects } from "./AnswerObjects";
import AskAboutChip from "./AskAboutChip";
import { askAboutCandidates, askAboutHref, askAboutLabel, useAskAbout, type AskAbout } from "./askAbout";
import { recordHref } from "../../areas/AreaRecord";
import type { PortraitLeaf } from "../../companion/portrait/portraitRings";

const REFS = [
  { kind: "learn", id: "bedtime-routine" },
  { kind: "routine", id: "bedtime" },
  { kind: "area", id: "body" },
];
const anchors = () => h.props.filter((x) => x.type === "a").map((x) => x.p);
const fetchSpy = vi.fn();

beforeEach(() => {
  h.lang = "en"; h.seeds = []; h.reads = []; h.props = []; h.saved = []; h.readIds = [];
  h.send.mockReset(); fetchSpy.mockReset();
  vi.stubGlobal("fetch", fetchSpy);
});

describe("V15 AI-02 · typed objects in an answer", () => {
  it.each(["en", "he"] as const)("resolves trusted content from the app's own registries and renders compact object cards (%s)", (lang) => {
    h.lang = lang;
    const html = renderToStaticMarkup(<AnswerObjects refs={REFS} />);
    const titles = lang === "he" ? ["שינה רגועה"] : ["Calm bedtime"];
    for (const title of titles) expect(html).toContain(title);
    expect(html.match(/data-testid="answer-object"/g)).toHaveLength(3);
    expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
    expect(html).toContain(lang === "he" ? "לפתוח בארבור" : "Open in Arbor");
  });

  it("every link is the object's canonical place, built by app code", () => {
    renderToStaticMarkup(<AnswerObjects refs={REFS} />);
    expect(anchors().map((a) => a.href)).toEqual(["#/learn", "#/practice?routine=bedtime", "#/development?view=area&area=body"]);
  });

  it("opening a Learn object goes through requestLearnRead with the same id (read-only: no seed, no send, no fetch)", () => {
    renderToStaticMarkup(<AnswerObjects refs={REFS} />);
    const learn = anchors().find((a) => a["data-kind"] === "learn")!;
    const preventDefault = vi.fn();
    (learn.onClick as (e: { preventDefault: () => void }) => void)({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(h.reads).toEqual([{ cardId: "bedtime-routine", source: "answer-object" }]);
    expect(h.seeds).toEqual([]); expect(h.send).not.toHaveBeenCalled(); expect(fetchSpy).not.toHaveBeenCalled();
    // A routine/area object is a plain link: no handler, no approval step.
    expect(anchors().find((a) => a["data-kind"] === "routine")!.onClick).toBeUndefined();
  });

  it("unknown, withdrawn, wrong-kind and injected refs render nothing; model fields never reach the link", () => {
    const html = renderToStaticMarkup(<AnswerObjects refs={[
      { kind: "learn", id: "not-a-read" },
      { kind: "routine", id: "nope" },
      { kind: "area", id: "sleep" },
      { kind: "record", id: "behaviorLogs:l1" },
      { kind: "program", id: "steady-nights" },
      { kind: "routine", id: "bedtime", href: "javascript:alert(1)", title: "Injected" },
    ]} />);
    expect(html.match(/data-testid="answer-object"/g)).toHaveLength(1);
    expect(html).not.toMatch(/javascript:|Injected|not-a-read/);
    expect(renderToStaticMarkup(<AnswerObjects refs={[{ kind: "learn", id: "nope" }]} />)).toBe("");
  });

  it("a program object resolves only as the answer's server-echoed active program, with its week", () => {
    const ctx = { lang: "en" as const, ageMonths: 48 };
    expect(resolveAnswerObjects([{ kind: "program", id: "steady-nights" }], ctx)).toEqual([]);
    const [p] = resolveAnswerObjects([{ kind: "program", id: "steady-nights" }], { ...ctx, activeProgram: { id: "steady-nights", week: 2 } });
    expect(p).toMatchObject({ kind: "program", state: "Week 2", href: "#/development?view=program" });
  });

  it("states are facts the app holds (saved / read / not read; an area's count), never verdicts", () => {
    const [unread] = resolveAnswerObjects([{ kind: "learn", id: "bedtime-routine" }], { lang: "en", ageMonths: 48 });
    expect(unread.state).toBe("Not read yet");
    const [saved] = resolveAnswerObjects([{ kind: "learn", id: "bedtime-routine" }], { lang: "en", ageMonths: 48, savedLearnIds: ["bedtime-routine"] });
    expect(saved.state).toBe("Saved");
    expect(renderToStaticMarkup(<AnswerObjects refs={[{ kind: "area", id: "body" }]} />)).toContain("Nothing kept yet");
  });
});

describe("V15 context-in · useAskAbout + the About chip", () => {
  it.each([
    ["en", { kind: "routine", id: "bedtime", step: 2 }, "Calm bedtime · step 2"],
    ["en", { kind: "area", id: "talking", sub: "expressive" }, "Talking › Words"],
    ["he", { kind: "routine", id: "bedtime", step: 2 }, "שינה רגועה · שלב 2"],
    ["he", { kind: "area", id: "talking", sub: "expressive" }, "דיבור › מילים"],
  ] as const)("labels the object (%s %j)", (lang, ref, label) => {
    expect(askAboutLabel(ref, lang)).toBe(label);
  });

  it("unknown objects get no chip; a record label is its own words, clipped", () => {
    expect(askAboutLabel({ kind: "routine", id: "nope" }, "en")).toBeNull();
    expect(askAboutLabel({ kind: "learn", id: "nope" }, "en")).toBeNull();
    expect(askAboutLabel({ kind: "record", id: "behaviorLogs:l1", area: "talking", label: "x".repeat(90) }, "en")!.length).toBeLessThanOrEqual(61);
  });

  it("the record chip opens the record source view, the same address AreaRecord uses", () => {
    const leaf = { id: "behaviorLogs:l1", domain: "talking" } as PortraitLeaf;
    expect(askAboutHref({ kind: "record", id: leaf.id, area: "talking" })).toBe(recordHref(leaf));
  });

  it("server candidates carry kind + id only; a record never leaves the device (its area does)", () => {
    expect(askAboutCandidates({ kind: "record", id: "behaviorLogs:l1", area: "talking", label: "words" })).toEqual([{ kind: "area", id: "talking" }]);
    expect(askAboutCandidates({ kind: "routine", id: "bedtime", step: 2 })).toEqual([{ kind: "routine", id: "bedtime" }, { kind: "learn", id: "bedtime-routine" }]);
  });

  it.each(["en", "he"] as const)("prefills the composer with the chip and a neutral draft — never sends (%s)", (lang) => {
    h.lang = lang;
    const ask = useAskAbout();
    expect(ask({ kind: "area", id: "talking", sub: "expressive" })).toBe(true);
    expect(h.seeds).toHaveLength(1);
    const seed = h.seeds[0] as { prompt: string; source: string; about: AskAbout };
    expect(seed.about).toMatchObject({ kind: "area", id: "talking", sub: "expressive", label: lang === "he" ? "דיבור › מילים" : "Talking › Words" });
    expect(seed.prompt).toContain(seed.about.label);
    expect(seed.source).toBe("about-area");
    expect(seed).not.toHaveProperty("send");
    expect(h.send).not.toHaveBeenCalled(); expect(fetchSpy).not.toHaveBeenCalled();
    // A caller's own draft is kept verbatim.
    ask({ kind: "routine", id: "bedtime", step: 1 }, "My own words");
    expect((h.seeds[1] as { prompt: string }).prompt).toBe("My own words");
  });

  it.each(["en", "he"] as const)("the chip is visible, opens the object and is removable (%s)", (lang) => {
    h.lang = lang;
    const onRemove = vi.fn();
    const about: AskAbout = { kind: "routine", id: "bedtime", step: 2, label: askAboutLabel({ kind: "routine", id: "bedtime", step: 2 }, lang)! };
    const html = renderToStaticMarkup(<AskAboutChip about={about} onRemove={onRemove} />);
    expect(html).toContain(about.label);
    expect(html).toContain(lang === "he" ? "על:" : "About:");
    expect(anchors()[0].href).toBe("#/practice?routine=bedtime");
    const remove = h.props.find((x) => x.type === "button" && x.p["data-testid"] === "about-chip-remove")!;
    expect(String(remove.p["aria-label"])).toContain(about.label);
    (remove.p.onClick as () => void)();
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(h.send).not.toHaveBeenCalled();
    // The asked turn's echo has no remove control.
    h.props = [];
    renderToStaticMarkup(<AskAboutChip about={about} variant="turn" />);
    expect(h.props.some((x) => x.p["data-testid"] === "about-chip-remove")).toBe(false);
  });
});

describe("V15 AI-02 · a handful, never a feed", () => {
  it("shows at most three resolved objects", () => {
    const html = renderToStaticMarkup(<AnswerObjects refs={[...REFS, { kind: "area", id: "talking" }, { kind: "routine", id: "calm" }]} />);
    expect(html.match(/data-testid="answer-object"/g)).toHaveLength(3);
  });
});
