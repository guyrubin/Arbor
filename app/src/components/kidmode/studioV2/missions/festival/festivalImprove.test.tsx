/** The Valley Festival's improve step (festivalImprove.ts): after the show the child changes ONE
 *  thing — where the banner hangs on the puppet stage, or which cloth (another CONFIRMED cloth, or
 *  the ready-made banner) — and watches it on the stage with a line saying what changed. Five–six
 *  get one row of pictures, seven–eight place and cloth. Read-only on creations: nothing is written
 *  and a pending save is never offered. Synthetic children only (same hook-slot harness as
 *  FestivalMission.test.tsx). */
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: "en" as "en" | "he", items: [] as unknown[], say: vi.fn((..._a: unknown[]) => 1), childId: "kid", age: 6 as number | undefined }));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const equal = (a?: readonly unknown[], b?: readonly unknown[]) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const effect = (run: () => void | (() => void), deps?: readonly unknown[]) => {
    const index = h.cursor++, old = h.slots[index];
    if (equal(old?.deps, deps)) return;
    const slot: Slot = h.slots[index] = { deps, cleanup: old?.cleanup };
    h.effects.push(() => { slot.cleanup?.(); slot.cleanup = (run() as (() => void) | undefined) || undefined; });
  };
  return { ...actual,
    useState(initial: unknown) { const slot = h.slots[h.cursor++] ??= { value: typeof initial === "function" ? (initial as () => unknown)() : initial }; return [slot.value, (next: unknown) => { slot.value = typeof next === "function" ? (next as (v: unknown) => unknown)(slot.value) : next; }]; },
    useCallback(callback: unknown, deps: readonly unknown[]) { const index = h.cursor++, old = h.slots[index]; if (equal(old?.deps, deps)) return old!.value; h.slots[index] = { value: callback, deps }; return callback; },
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useEffect: effect, useLayoutEffect: effect,
  };
});
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: h.childId, name: "Noa", gender: "girl", age: h.age, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
const writes = vi.hoisted(() => ({ n: 0 }));
vi.mock("../../studioCreations", () => ({ useConfirmedStudioCreations: () => ({ loaded: true, items: h.items }), saveStudioCreation: () => { writes.n += 1; } }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: vi.fn(), kidSay: h.say, kidHush: vi.fn(), useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../../../lib/voice", () => ({ stopVoice: vi.fn(), isActive: () => false, voiceState: () => ({ speaking: false }), subscribeVoice: () => () => {} }));

import FestivalMission from "./FestivalMission";
import FestivalStage from "./FestivalStage";
import { FestivalImproveChoices } from "./FestivalImproveChoices";
import { FESTIVAL_READY_BANNER, clearFestivalMaking } from "./festivalRules";
import { FESTIVAL_SPOTS, festivalBannerOptions, festivalChangeLine, festivalImproveCopy, festivalImproveProfile, festivalImproveRows, festivalOwnCloths, type FestivalChange } from "./festivalImprove";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
const sage = { kind: "textile", cloth: "sage", motifs: [{ flower: "daisy", cell: 0, thread: 1 }, { flower: "poppy", cell: 7, thread: 0 }] };
const rose = { kind: "textile", cloth: "indigo", motifs: [{ flower: "tulip", cell: 4, thread: 2 }] };
const row = (id: string, creation: unknown) => ({ id, ownerId: "owner", childId: "kid", creation });
function draw(): Node[] {
  h.cursor = 0; h.effects = [];
  const tree = nodes(FestivalMission({ onClose: () => {}, onMake: () => {} }));
  h.effects.splice(0).forEach((fn) => fn());
  return tree;
}
const tap = (tree: Node[], to: string) => { const b = tree.find((n) => n.props["data-festival-go"] === to); if (!b) throw new Error(`no ${to} button`); (b.props.onClick as () => void)(); return draw(); };
const stageOf = (tree: Node[]) => tree[0].props["data-festival"];
const lineOf = (tree: Node[]) => tree.find((n) => n.props["data-festival-line"] !== undefined)?.props.children;
const stageArt = (tree: Node[]) => tree.find((n) => n.type === FestivalStage);
const improveOf = (tree: Node[]) => tree.find((n) => n.type === FestivalImproveChoices);
const choose = (tree: Node[], change: FestivalChange) => { const el = improveOf(tree); if (!el) throw new Error("no improve"); (el.props.onChoose as (c: FestivalChange) => void)(change); return draw(); };
const toFinish = (via: "preview" | "default") => { let t = draw(); t = tap(t, via); t = tap(t, "stage"); return tap(t, "finish"); };

beforeEach(() => { h.slots = []; h.lang = "en"; h.items = []; h.childId = "kid"; h.age = 6; h.say.mockClear(); writes.n = 0; clearFestivalMaking(); });

describe("Festival improve: rules", () => {
  it("age profiles: five–six and unknown age get pictures; seven–eight design", () => {
    expect(festivalImproveProfile({ age: 5 })).toBe("picture");
    expect(festivalImproveProfile({ age: 6 })).toBe("picture");
    expect(festivalImproveProfile(null)).toBe("picture");
    expect(festivalImproveProfile({ age: 7 })).toBe("design");
    expect(festivalImproveProfile({ age: 8 })).toBe("design");
  });
  it("only confirmed, valid cloths are offered; the ready banner is always the last option", () => {
    const own = festivalOwnCloths([row("a", sage), row("b", { kind: "textile", cloth: "nope", motifs: [] }), row("c", { kind: "drawing" }), row("d", rose)] as never);
    expect(own.map((c) => c.cloth)).toEqual(["sage", "indigo"]);
    const opts = festivalBannerOptions(own);
    expect(opts.map((b) => b.source)).toEqual(["own", "own", "ready"]);
    expect(opts.at(-1)?.cloth).toEqual(FESTIVAL_READY_BANNER);
  });
  it("rows: five–six one row (cloths if there is a choice, else places); seven–eight both; the current one left out", () => {
    const own = festivalOwnCloths([row("a", sage)] as never);
    const mine = festivalBannerOptions(own)[0];
    expect(festivalImproveRows("picture", "curtain", mine, own)).toEqual({ spots: [], cloths: [festivalBannerOptions(own)[1]] });
    expect(festivalImproveRows("picture", "curtain", { source: "ready", cloth: FESTIVAL_READY_BANNER }, [])).toEqual({ spots: ["roof", "ledge"], cloths: [] });
    const design = festivalImproveRows("design", "roof", mine, own);
    expect(design.spots).toEqual(["curtain", "ledge"]);
    expect(design.cloths.map((b) => b.source)).toEqual(["ready"]);
  });
});

describe.each(["en", "he"] as const)("Festival improve in the mission (%s)", (lang) => {
  const c = festivalImproveCopy(lang);
  beforeEach(() => { h.lang = lang; });
  it("no cloth (five–six): the finish offers the stage's other places; the change shows on the stage with its line", () => {
    let t = toFinish("default");
    expect(stageOf(t)).toBe("finish");
    const el = improveOf(t)!;
    expect(el.props).toMatchObject({ profile: "picture", spot: "curtain" });
    expect(festivalImproveRows("picture", "curtain", el.props.banner as never, el.props.own as never).spots).toEqual(["roof", "ledge"]);
    const take = stageArt(t)?.props.take as number;
    t = choose(t, { kind: "spot", spot: "roof" });
    expect(stageOf(t)).toBe("stage");
    expect(stageArt(t)?.props).toMatchObject({ spot: "roof", show: true, take: take + 1, banner: { source: "ready" } });
    expect(lineOf(t)).toBe(c.spot.roof.line);
    expect(String(stageArt(t)?.props.label)).toContain(c.spot.roof.where);
    // Watch again keeps the new place but says the show's own line.
    t = tap(t, "finish"); t = tap(t, "stage");
    expect(stageArt(t)?.props.spot).toBe("roof");
    expect(lineOf(t)).not.toBe(c.spot.roof.line);
    expect(writes.n).toBe(0);
  });
  it("a confirmed cloth: swap to the ready banner and back to the cloth, nothing written", () => {
    h.items = [row("a", sage)];
    let t = toFinish("preview");
    t = choose(t, { kind: "cloth", banner: { source: "ready", cloth: FESTIVAL_READY_BANNER } });
    expect(stageArt(t)?.props.banner).toEqual({ source: "ready", cloth: FESTIVAL_READY_BANNER });
    expect(lineOf(t)).toBe(c.cloth.readyLine);
    t = tap(t, "finish");
    t = choose(t, { kind: "cloth", banner: { source: "own", cloth: sage as never } });
    expect(stageArt(t)?.props.banner).toMatchObject({ source: "own", cloth: { cloth: "sage" } });
    expect(lineOf(t)).toBe(c.cloth.ownLine);
    expect(writes.n).toBe(0);
  });
  it("seven–eight: the design profile; a swapped cloth that stops being confirmed leaves the stage", () => {
    h.age = 7; h.items = [row("a", sage), row("b", rose)];
    let t = toFinish("preview");
    expect(improveOf(t)?.props.profile).toBe("design");
    t = choose(t, { kind: "cloth", banner: { source: "own", cloth: rose as never } });
    expect(stageArt(t)?.props.banner).toMatchObject({ source: "own", cloth: { cloth: "indigo" } });
    h.items = [row("a", sage)];
    t = draw(); t = draw();
    expect(stageOf(t)).toBe("invite");
  });
  it("improve is offered only on the finish; close still leaves at once", () => {
    h.items = [row("a", sage)];
    let t = draw();
    expect(improveOf(t)).toBeUndefined();
    t = tap(t, "preview"); expect(improveOf(t)).toBeUndefined();
    t = tap(t, "stage"); expect(improveOf(t)).toBeUndefined();
  });
});

describe("Festival improve: pictures and words", () => {
  it.each(["en", "he"] as const)("%s: the choices render pictures with words; the stage marks the place", (lang) => {
    const own = festivalOwnCloths([row("a", sage)] as never);
    const html = renderToStaticMarkup(<FestivalImproveChoices lang={lang} profile="design" spot="curtain" banner={festivalBannerOptions(own)[0]} own={own} onChoose={() => {}} />);
    expect(html).toContain('data-festival-spot="roof"'); expect(html).toContain('data-festival-spot="ledge"');
    expect(html).not.toContain('data-festival-spot="curtain"');
    expect(html).toContain('data-festival-cloth="ready"'); expect(html).toContain("fest-mini");
    expect(html).toContain(festivalImproveCopy(lang).heading);
    for (const spot of FESTIVAL_SPOTS) {
      const stage = renderToStaticMarkup(<FestivalStage banner={festivalBannerOptions([])[0]} lang={lang} label="x" spot={spot} />);
      expect(stage).toContain(`data-spot="${spot}"`);
    }
  });
  it("EN and HE: same keys, every line present, no digits or score words", () => {
    const flat = (o: unknown): string[] => typeof o === "string" ? [o] : Object.values(o as object).flatMap(flat);
    const keys = (o: unknown): string[] => typeof o === "object" && o ? Object.entries(o).flatMap(([k, v]) => [k, ...keys(v).map((s) => `${k}.${s}`)]) : [];
    expect(keys(festivalImproveCopy("he")).sort()).toEqual(keys(festivalImproveCopy("en")).sort());
    for (const lang of ["en", "he"] as const) {
      for (const line of flat(festivalImproveCopy(lang))) { expect(line.length).toBeGreaterThan(0); expect(line).not.toMatch(/\d|\b(score|points?|level|stars?|best|saved?|kept)\b/i); }
      for (const spot of FESTIVAL_SPOTS) expect(festivalChangeLine(lang, { kind: "spot", spot })).toBe(festivalImproveCopy(lang).spot[spot].line);
    }
  });
});
