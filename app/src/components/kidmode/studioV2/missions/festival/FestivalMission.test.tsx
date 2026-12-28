/** The Valley Festival through its real handlers (deterministic hook slots, no DOM): the child's
 *  cloth is offered only when the confirmed read returns it, a pending/absent cloth offers the
 *  ready-made banner and never says "your", every stage closes at once, make opens the existing
 *  maker, the show reads back its line and replays, and Hebrew reads RTL. Synthetic child only;
 *  layout is the browser check. */
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: "en" as "en" | "he", items: [] as unknown[], say: vi.fn((..._a: unknown[]) => 1), childId: "kid", escape: [] as (() => void)[] }));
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
vi.mock("../useStepFocus", async (original) => {
  const actual = await original<typeof import("../useStepFocus")>();
  return { ...actual, useMissionEscape: (_root: unknown, onClose: () => void) => { h.escape.push(onClose); } };
});
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: h.childId, name: "Noa", gender: "girl", age: 6, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../studioCreations", () => ({ useConfirmedStudioCreations: () => ({ loaded: true, items: h.items }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: vi.fn(), kidSay: h.say, kidHush: vi.fn(), useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../../../lib/voice", () => ({ stopVoice: vi.fn(), isActive: () => false, voiceState: () => ({ speaking: false }), subscribeVoice: () => () => {} }));

import FestivalMission from "./FestivalMission";
import FestivalStage from "./FestivalStage";
import { FestivalBookChoices, FestivalBookHoop } from "./FestivalBookHoop";
import { FESTIVAL_READY_BANNER, clearFestivalMaking, festivalWasMaking, markFestivalMaking } from "./festivalRules";
import { festivalCopy } from "./festivalCopy";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
const textile = { kind: "textile", cloth: "sage", motifs: [{ flower: "daisy", cell: 0, thread: 1 }, { flower: "poppy", cell: 7, thread: 0 }] };
const confirmedCloth = { id: "textile", ownerId: "owner", childId: "kid", creation: textile };
let closed = 0, makes = 0, makerOpen = true;
let bookMotif: "flowers" | "rings" | "both" | undefined;
function draw(): Node[] {
  h.cursor = 0; h.effects = [];
  const tree = nodes(FestivalMission({ bookMotif, makerOpen, onClose: () => { closed += 1; }, onMake: () => { makes += 1; } }));
  h.effects.splice(0).forEach((fn) => fn());
  return tree;
}
const go = (tree: Node[], to: string) => tree.find((n) => n.props["data-festival-go"] === to);
const tap = (tree: Node[], to: string) => { const b = go(tree, to); if (!b) throw new Error(`no ${to} button`); (b.props.onClick as () => void)(); return draw(); };
const stageOf = (tree: Node[]) => tree[0].props["data-festival"];
const lineOf = (tree: Node[]) => tree.find((n) => n.props["data-festival-line"] !== undefined)?.props.children;
const stageArt = (tree: Node[]) => tree.find((n) => n.type === FestivalStage);

beforeEach(() => { makerOpen = true; bookMotif = undefined; h.slots = []; h.lang = "en"; h.items = []; h.childId = "kid"; h.say.mockClear(); closed = 0; makes = 0; clearFestivalMaking(); });

describe("The Valley Festival", () => {
  it("no confirmed cloth: offers ready-made, make and not now; never 'use my cloth'", () => {
    const t = draw();
    expect(stageOf(t)).toBe("invite");
    expect(go(t, "preview")).toBeUndefined();
    expect(go(t, "default")).toBeTruthy();
    expect(go(t, "make")).toBeTruthy();
    expect(lineOf(t)).toBe(festivalCopy("en").invite.noCloth);
    expect(stageArt(t)?.props.banner).toBeNull();
  });
  it("a pending cloth (back from making, not yet confirmed) is not shown as kept", () => {
    markFestivalMaking("kid");
    const t = draw();
    expect(go(t, "preview")).toBeUndefined();
    expect(lineOf(t)).toContain(festivalCopy("en").invite.waiting);
    expect(t.find((n) => n.props["data-festival-preview"] !== undefined)).toBeUndefined();
  });
  it("confirmed cloth: preview shows it, hang plays the show with its read-back line, finish replays and closes", () => {
    vi.useFakeTimers();
    h.items = [confirmedCloth];
    let t = draw();
    expect(lineOf(t)).toBe(festivalCopy("en").invite.withCloth);
    t = tap(t, "preview");
    expect(stageOf(t)).toBe("preview");
    expect(t.find((n) => n.props["data-festival-preview"] === "own")).toBeTruthy();
    t = tap(t, "stage");
    expect(stageOf(t)).toBe("stage");
    expect(stageArt(t)?.props).toMatchObject({ show: true, banner: { source: "own", cloth: textile } });
    expect(lineOf(t)).toBe(festivalCopy("en").show.own);
    vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenLastCalledWith("kid", festivalCopy("en").show.own, "en");
    vi.useRealTimers();
    const take = stageArt(t)?.props.take as number;
    t = tap(t, "finish");
    expect(stageOf(t)).toBe("finish");
    expect(lineOf(t)).toBe(festivalCopy("en").finish);
    t = tap(t, "stage");
    expect(stageArt(t)?.props.take).toBe(take + 1);
    t = tap(t, "finish");
    tap(t, "leave");
    expect(closed).toBe(1);
  });
  it("ready-made path: the banner is the authored one and the line never says 'your'", () => {
    let t = draw();
    t = tap(t, "default");
    expect(lineOf(t)).toBe(festivalCopy("en").ready);
    t = tap(t, "stage");
    expect(stageArt(t)?.props.banner).toEqual({ source: "ready", cloth: FESTIVAL_READY_BANNER });
    expect(String(lineOf(t))).not.toMatch(/your/i);
  });
  it("every stage closes at once (the bar's close)", () => {
    h.items = [confirmedCloth];
    for (const path of [[], ["preview"], ["default"], ["preview", "stage"], ["preview", "stage", "finish"]]) {
      h.slots = []; closed = 0;
      let t = draw();
      for (const to of path) t = tap(t, to);
      const close = t.find((n) => n.props["data-festival-close"] !== undefined)!;
      (close.props.onClick as () => void)();
      expect(closed, path.join(">")).toBe(1);
    }
  });
  it("make opens the existing maker and notes it in memory for this child only", () => {
    const t = draw();
    tap(t, "make");
    expect(makes).toBe(1);
    expect(festivalWasMaking("kid")).toBe(true);
    expect(festivalWasMaking("other")).toBe(false);
  });
  it("a cloth that goes away (scope change) takes its banner off the stage", () => {
    h.items = [confirmedCloth];
    let t = draw();
    t = tap(t, "preview");
    t = tap(t, "stage");
    h.items = [];
    t = draw();
    t = draw();
    expect(stageOf(t)).toBe("invite");
  });
  it("Hebrew: RTL, Hebrew lines and labels", () => {
    h.lang = "he";
    const t = draw();
    expect(t[0].props.dir).toBe("rtl");
    expect(lineOf(t)).toBe(festivalCopy("he").invite.noCloth);
    expect(t[0].props["aria-label"]).toBe("חגיגת העמק");
  });
});

describe("FestivalStage", () => {
  it("renders the plate crop, one banner slot from the cloth, and the three friends; picture stays LTR", () => {
    const html = renderToStaticMarkup(<FestivalStage banner={{ source: "own", cloth: textile as never }} lang="he" label="הבד שלי על הבמה" show take={1} />);
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('data-festival-banner="own"');
    expect(html).toContain('data-cloth="sage"');
    expect(html).toContain('data-motifs="2"');
    for (const who of ["aya", "gobgob", "bebe"]) expect(html).toContain(`data-festival-friend="${who}"`);
    expect(html).toContain("/colour/room-story-800.webp");
    expect(html).toContain('aria-label="הבד שלי על הבמה"');
    const plain = renderToStaticMarkup(<FestivalStage banner={null} lang="en" label="x" />);
    expect(plain).toContain('data-festival-stage="plain"');
    expect(plain).not.toContain("data-festival-banner");
  });
});

describe("wave 5: Escape inside real Kid Mode", () => {
  it("the Festival registers the Kid Mode-safe Escape listener with its close, and that listener closes it", async () => {
    const { missionEscape } = await vi.importActual<typeof import("../useStepFocus")>("../useStepFocus");
    h.escape = [];
    draw();
    expect(h.escape.length).toBeGreaterThan(0);
    // The document-capture listener's work: Escape pressed inside the mission closes it once.
    const inside = {}, root = { contains: (n: unknown) => n === inside };
    let prevented = false;
    expect(missionEscape({ key: "Escape", target: inside as never, preventDefault: () => { prevented = true; } }, root as never, h.escape.at(-1)!)).toBe(true);
    expect(closed).toBe(1); expect(prevented).toBe(true);
  });
  it("an Escape the listener already handled does not close twice through onKeyDown", () => {
    const t = draw();
    const onKeyDown = t[0].props.onKeyDown as (e: { key: string; defaultPrevented: boolean }) => void;
    onKeyDown({ key: "Escape", defaultPrevented: true });
    expect(closed).toBe(0);
    onKeyDown({ key: "Escape", defaultPrevented: false });
    expect(closed).toBe(1);
  });
});


describe("The book banner", () => {
  it("Story only keeps the book banner and existing cloth without inviting the child to a closed maker", () => {
    makerOpen = false;
    bookMotif = "flowers";
    h.items = [confirmedCloth];
    let t = draw();
    expect(lineOf(t)).toBe(festivalCopy("en").invite.choose);
    expect(go(t, "make")).toBeUndefined();
    t = tap(t, "preview");
    expect(go(t, "make")).toBeUndefined();
    t = tap(tap(tap(t, "default"), "stage"), "finish");
    expect(go(t, "make")).toBeUndefined();
    expect(go(t, "leave")).toBeTruthy();
    expect(makes).toBe(0);
  });
  it("starts with the book design and carries an edit into the show and replay without claiming a save", () => {
    bookMotif = "rings";
    let t = draw();
    expect(go(t, "preview")).toBeUndefined();
    t = tap(t, "default");
    expect(t.find((n) => n.type === FestivalBookHoop)?.props.motif).toBe("rings");
    const choose = t.find((n) => n.type === FestivalBookChoices)!.props.choose as (next: "both") => void;
    choose("both");
    t = tap(draw(), "stage");
    expect(stageArt(t)?.props).toMatchObject({ bookMotif: "both", banner: { source: "ready" } });
    t = tap(tap(t, "finish"), "stage");
    expect(stageArt(t)?.props.bookMotif).toBe("both");
    expect(h.items).toEqual([]);
  });
  it("never covers a confirmed textile with the book design", () => {
    const html = renderToStaticMarkup(<FestivalStage banner={{ source: "own", cloth: textile as never }} bookMotif="rings" lang="en" label="Cloth" />);
    expect(html).toContain('data-festival-banner="own"');
    expect(html).not.toContain("data-festival-motif=");
  });
  it.each(["en", "he"] as const)("shows four flowers in their original positions around the ring on the %s stage", (lang) => {
    const html = renderToStaticMarkup(<FestivalStage banner={{ source: "ready", cloth: FESTIVAL_READY_BANNER }} bookMotif="both" lang={lang} label="Hoop" show />);
    expect(html).toContain('data-festival-motif="both"');
    expect(html.match(/data-festival-piece="flower-/g)).toHaveLength(4);
    const positions = [...html.matchAll(/data-festival-piece="([^"]+)"[^>]*style="left:([.0-9]+)%;top:([.0-9]+)%/g)]
      .map(([, id, x, y]) => [id, Math.sign(Number(x) - 50), Math.sign(Number(y) - 50)]);
    expect(positions).toEqual([
      ["ring", 0, 0], ["flower-top", 0, -1], ["flower-start", -1, 0], ["flower-end", 1, 0], ["flower-bottom", 0, 1],
    ]);
  });
  it("rings use the actual ring picture, including on the Hebrew stage", () => {
    const html = renderToStaticMarkup(<FestivalStage banner={{ source: "ready", cloth: FESTIVAL_READY_BANNER }} bookMotif="rings" lang="he" label="עיגולים" />);
    expect(html).toContain('data-festival-motif="rings"');
    expect(html).toContain("rover-rug.webp");
    expect(html).not.toContain("rover-bloom");
  });
});
