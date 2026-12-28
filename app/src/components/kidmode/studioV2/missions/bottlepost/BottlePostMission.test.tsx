/** The Bottle Post through its real handlers (deterministic hook slots, no DOM): the child's bottle
 *  is offered only when the confirmed read returns it; a pending or absent bottle offers the
 *  ready-made one and never says "your"; the picture and the cap come before the water; Bebe's
 *  answer follows the picture; every stage closes at once; replay sends another; "make it better"
 *  opens Bottle Lab on the kept bottle; Hebrew reads RTL. Synthetic child only; layout is the
 *  browser check. */
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: "en" as "en" | "he", items: [] as unknown[], say: vi.fn((..._a: unknown[]) => 1), childId: "kid", months: 84, focus: [] as [string, string | null][] }));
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
vi.mock("../useStepFocus", () => ({ useReturnFocus: () => {}, useMissionEscape: () => {}, useStepFocus: (_root: unknown, step: string, selector?: string | null) => { h.focus.push([step, selector ?? null]); } }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: h.childId, name: "Noa", ageMonths: h.months, ageMonthsAsOf: new Date().toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../studioCreations", () => ({ useConfirmedStudioCreations: () => ({ loaded: true, items: h.items }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: vi.fn(), kidSay: h.say, kidHush: vi.fn(), useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../../../lib/voice", () => ({ stopVoice: vi.fn(), isActive: () => false, voiceState: () => ({ speaking: false }), subscribeVoice: () => () => {} }));

import BottlePostMission from "./BottlePostMission";
import BottleCanal from "./BottleCanal";
import BottleFloat from "./BottleFloat";
import { BottlePostDoor } from "./BottlePostEntry";
import { BOTTLE_POST_READY, bottlePostWasMaking, clearBottlePostMaking, markBottlePostMaking } from "./bottlePostRules";
import { bottlePostCopy } from "./bottlePostCopy";
import { peekStudio3Resume, spendStudio3Resume } from "../../studio3/studio3Continue";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
const kept = { kind: "bottle", shape: "flask", tint: "rose", finish: "gloss", stickers: [{ art: "star", slot: 0 }, { art: "moon", slot: 6 }] };
const confirmedBottle = { id: "bottle", ownerId: "owner", childId: "kid", creation: kept };
let closed = 0, makes = 0, makerOpen = true;
function draw(): Node[] {
  h.cursor = 0; h.effects = [];
  const tree = nodes(BottlePostMission({ makerOpen, onClose: () => { closed += 1; }, onMake: () => { makes += 1; } }));
  h.effects.splice(0).forEach((fn) => fn());
  return tree;
}
const find = (tree: Node[], attr: string, value?: string) => tree.find((n) => value === undefined ? n.props[attr] !== undefined : n.props[attr] === value);
const go = (tree: Node[], to: string) => find(tree, "data-bottle-post-go", to);
const press = (tree: Node[], attr: string, value?: string) => { const b = find(tree, attr, value); if (!b) throw new Error(`no ${attr}=${value}`); (b.props.onClick as () => void)(); return draw(); };
const tap = (tree: Node[], to: string) => press(tree, "data-bottle-post-go", to);
const stageOf = (tree: Node[]) => tree[0].props["data-bottle-post"];
const lineOf = (tree: Node[]) => find(tree, "data-bottle-post-line")?.props.children;
const canal = (tree: Node[]) => tree.find((n) => n.type === BottleCanal);
const card = (tree: Node[]) => tree.find((n) => n.type === BottleFloat);
/** invite → (preview | ready) → pick a picture → cap → water. */
function sendWith(tree: Node[], first: "preview" | "ready", note = "sun") {
  let t = tap(tree, first);
  t = tap(t, "pick");
  t = press(t, "data-bottle-post-note", note);
  t = press(t, "data-bottle-post-cap");
  return tap(t, "float");
}

beforeEach(() => { h.slots = []; h.lang = "en"; h.items = []; h.childId = "kid"; h.months = 84; h.say.mockClear(); closed = 0; makes = 0; makerOpen = true; clearBottlePostMaking(); spendStudio3Resume(); });

describe("A Trail-only sitting", () => {
  for (const lang of ["en", "he"] as const) {
    it(`keeps the ready bottle playable with no Toybox invitation in ${lang}`, () => {
      makerOpen = false;
      h.lang = lang;
      const invite = draw();
      expect(lineOf(invite)).toBe(bottlePostCopy(lang).invite.readyOnly);
      expect(go(invite, "make")).toBeUndefined();
      const finish = tap(sendWith(invite, "ready"), "finish");
      expect(go(finish, "make")).toBeUndefined();
      expect(go(finish, "pick")).toBeTruthy();
      expect(go(finish, "leave")).toBeTruthy();
      expect(makes).toBe(0);
    });
  }
  it("allows a confirmed bottle without a shortcut to its maker", () => {
    makerOpen = false;
    h.items = [confirmedBottle];
    const preview = tap(draw(), "preview");
    expect(go(preview, "make")).toBeUndefined();
    expect(go(preview, "pick")).toBeTruthy();
  });
});

describe("The Bottle Post: kept vs pending vs none", () => {
  it("no confirmed bottle: ready-made, make and not now; never 'use my bottle'", () => {
    const t = draw();
    expect(stageOf(t)).toBe("invite");
    expect(go(t, "preview")).toBeUndefined();
    expect(go(t, "ready")).toBeTruthy();
    expect(go(t, "make")).toBeTruthy();
    expect(go(t, "leave")).toBeTruthy();
    expect(lineOf(t)).toBe(bottlePostCopy("en").invite.noBottle);
    expect(canal(t)?.props.bottle).toBeNull();
  });
  it("a pending bottle (back from Bottle Lab, not yet confirmed) is not shown as kept", () => {
    markBottlePostMaking("kid");
    const t = draw();
    expect(go(t, "preview")).toBeUndefined();
    expect(lineOf(t)).toContain(bottlePostCopy("en").invite.waiting);
    expect(find(t, "data-bottle-post-preview")).toBeUndefined();
  });
  it("a confirmed bottle: offered as 'my bottle', previewed, and it is the one that floats", () => {
    h.items = [confirmedBottle];
    let t = draw();
    expect(lineOf(t)).toBe(bottlePostCopy("en").invite.withBottle);
    t = tap(t, "preview");
    expect(find(t, "data-bottle-post-preview", "own")).toBeTruthy();
    expect(card(t)?.props.bottle).toEqual(kept);
    t = tap(t, "pick");
    t = press(t, "data-bottle-post-note", "sun");
    t = press(t, "data-bottle-post-cap");
    t = tap(t, "float");
    expect(canal(t)?.props.bottle).toEqual({ source: "own", bottle: kept });
  });
  it("a bottle that goes away (scope change) takes it off the canal", () => {
    h.items = [confirmedBottle];
    let t = draw();
    t = tap(t, "preview");
    t = tap(t, "pick");
    h.items = [];
    t = draw();
    t = draw();
    expect(stageOf(t)).toBe("invite");
  });
});

describe("The Bottle Post: use (the bottle does the job)", () => {
  it("the picture and the cap come before the water; the line follows each step", () => {
    let t = draw();
    t = tap(t, "ready");
    expect(lineOf(t)).toBe(bottlePostCopy("en").ready);
    t = tap(t, "pick");
    expect(lineOf(t)).toBe(bottlePostCopy("en").pick);
    expect(go(t, "float")).toBeUndefined();
    expect(find(t, "data-bottle-post-cap")).toBeUndefined();
    t = press(t, "data-bottle-post-note", "leaf");
    expect(lineOf(t)).toBe(bottlePostCopy("en").picked);
    expect(card(t)?.props).toMatchObject({ note: "leaf", capped: false });
    expect(go(t, "float")).toBeUndefined();
    t = press(t, "data-bottle-post-cap");
    expect(lineOf(t)).toBe(bottlePostCopy("en").capped);
    expect(card(t)?.props).toMatchObject({ note: "leaf", capped: true });
    t = tap(t, "float");
    expect(stageOf(t)).toBe("float");
    expect(canal(t)?.props).toMatchObject({ stage: "float", note: "leaf", bottle: { source: "ready", bottle: BOTTLE_POST_READY } });
    expect(lineOf(t)).toBe(bottlePostCopy("en").float.ready);
    expect(String(lineOf(t))).not.toMatch(/your/i);
  });
  it("Bebe's answer follows the picture; own bottle says 'your'", () => {
    h.items = [confirmedBottle];
    let t = sendWith(draw(), "preview", "wave");
    expect(lineOf(t)).toBe(bottlePostCopy("en").float.own);
    t = tap(t, "finish");
    expect(stageOf(t)).toBe("finish");
    expect(lineOf(t)).toBe(`${bottlePostCopy("en").replies.wave} ${bottlePostCopy("en").finish.own}`);
    expect(canal(t)?.props).toMatchObject({ stage: "finish", note: "wave" });
  });
  it("six: three pictures, seven–eight: six (no score, no lock)", () => {
    h.months = 72;
    let t = tap(draw(), "ready");
    t = tap(t, "pick");
    expect(t.filter((n) => n.props["data-bottle-post-note"] !== undefined && n.type === "button").map((n) => n.props["data-bottle-post-note"])).toEqual(["sun", "heart", "leaf"]);
    h.slots = []; h.months = 96;
    t = tap(tap(draw(), "ready"), "pick");
    expect(t.filter((n) => n.props["data-bottle-post-note"] !== undefined && n.type === "button")).toHaveLength(6);
  });
});

describe("The Bottle Post: free exit, replay, return", () => {
  it("every stage closes at once (the bar's close and Escape)", () => {
    h.items = [confirmedBottle];
    for (const path of [[], ["preview"], ["ready"], ["ready", "pick"], ["preview", "pick"]]) {
      h.slots = []; closed = 0;
      let t = draw();
      for (const to of path) t = tap(t, to);
      (find(t, "data-bottle-post-close")!.props.onClick as () => void)();
      expect(closed, path.join(">")).toBe(1);
      (t[0].props.onKeyDown as (e: { key: string }) => void)({ key: "Escape" });
      expect(closed, path.join(">")).toBe(2);
    }
    h.slots = []; closed = 0;
    let t = sendWith(draw(), "ready");
    (find(t, "data-bottle-post-close")!.props.onClick as () => void)();
    t = tap(t, "finish");
    (find(t, "data-bottle-post-close")!.props.onClick as () => void)();
    expect(closed).toBe(2);
  });
  it("replay: send another goes back to the picture with a fresh, uncapped bottle and floats again", () => {
    let t = sendWith(draw(), "ready", "sun");
    const take = canal(t)?.props.take as number;
    t = tap(t, "finish");
    t = tap(t, "pick");
    expect(stageOf(t)).toBe("pick");
    expect(card(t)?.props).toMatchObject({ note: null, capped: false });
    t = press(t, "data-bottle-post-note", "heart");
    t = press(t, "data-bottle-post-cap");
    t = tap(t, "float");
    expect(canal(t)?.props.take).toBe(take + 1);
    t = tap(t, "finish");
    expect(lineOf(t)).toContain(bottlePostCopy("en").replies.heart);
    tap(t, "leave");
    expect(closed).toBe(1);
  });
  it("return: with a kept bottle the finish says 'make my bottle better' and Bottle Lab opens on it", () => {
    h.items = [confirmedBottle];
    let t = tap(sendWith(draw(), "preview"), "finish");
    expect(go(t, "make")?.props.children).toContain(bottlePostCopy("en").buttons.better);
    t = tap(t, "make");
    expect(makes).toBe(1);
    expect(peekStudio3Resume("bottle-lab")).toBe(true);
    expect(bottlePostWasMaking("kid")).toBe(true);
    expect(bottlePostWasMaking("other")).toBe(false);
  });
  it("with no kept bottle, make opens a fresh Bottle Lab (no reopen hint)", () => {
    let t = tap(sendWith(draw(), "ready"), "finish");
    expect(go(t, "make")?.props.children).toContain(bottlePostCopy("en").buttons.make);
    t = tap(t, "make");
    expect(makes).toBe(1);
    expect(peekStudio3Resume("bottle-lab")).toBe(false);
    h.slots = []; makes = 0;
    tap(draw(), "make");
    expect(makes).toBe(1);
    expect(peekStudio3Resume("bottle-lab")).toBe(false);
  });
});

describe("Hebrew", () => {
  it("RTL, Hebrew lines and labels", () => {
    h.lang = "he";
    const t = draw();
    expect(t[0].props.dir).toBe("rtl");
    expect(lineOf(t)).toBe(bottlePostCopy("he").invite.noBottle);
    expect(t[0].props["aria-label"]).toBe("דואר הבקבוק");
  });
});

describe("BottleCanal and BottleFloat", () => {
  it("the canal is the trail plate (LTR), with Chock and Bebe; the bottle floats only after the invite", () => {
    const plain = renderToStaticMarkup(<BottleCanal bottle={null} note={null} stage="invite" label="x" />);
    expect(plain).toContain("/colour/room-trail-800.webp");
    expect(plain).toContain('dir="ltr"');
    for (const who of ["chock", "bebe"]) expect(plain).toContain(`data-bottle-post-friend="${who}"`);
    expect(plain).not.toContain("data-bottle-post-float");
    const float = renderToStaticMarkup(<BottleCanal bottle={{ source: "own", bottle: kept as never }} note="sun" stage="float" label="y" take={2} />);
    expect(float).toContain('data-bottle-post-float="own"');
    expect(float).toContain("data-show");
    expect(float).toContain('data-note="sun"');
    expect(float).toContain("data-capped");
    const end = renderToStaticMarkup(<BottleCanal bottle={{ source: "ready", bottle: BOTTLE_POST_READY }} note="sun" stage="finish" label="z" />);
    expect(end).toContain('data-bottle-post-opened="sun"');
    expect(end).toContain("data-came");
    expect(renderToStaticMarkup(<BottleCanal bottle={{ source: "ready", bottle: BOTTLE_POST_READY }} note="heart" stage="finish" label="z" />)).not.toContain("data-came");
  });
  it("the bottle is drawn from the creation alone: its shape, tint, stickers, the note and the cap", () => {
    const html = renderToStaticMarkup(<BottleFloat bottle={kept as never} note="moon" capped label="Your bottle" />);
    expect(html).toContain('data-bottle-post-bottle="flask"');
    expect(html).toContain('data-tint="rose"');
    expect(html).toContain('data-bottle-post-note="moon"');
    expect(html).toContain('aria-label="Your bottle"');
    expect(renderToStaticMarkup(<BottleFloat bottle={kept as never} />)).not.toContain("data-capped");
  });
});

describe("wave 5: the play pass", () => {
  it("make → Bottle Lab → back: the canal's job opens again by itself, once (no dead end in the room)", () => {
    let t = tap(draw(), "make");
    expect(makes).toBe(1);
    // Back in the trail room: the door mounts and its effect opens the mission on its invite.
    let opened = 0;
    const door = () => { h.cursor = 0; h.effects = []; h.slots = []; BottlePostDoor({ lang: "en", childId: "kid", onOpen: () => { opened += 1; } }); h.effects.splice(0).forEach((fn) => fn()); };
    door();
    expect(opened).toBe(1);
    door(); // a later visit to the room: only a tap opens it
    expect(opened).toBe(1);
    // With the bottle now kept, the reopened invite offers it.
    h.slots = []; h.items = [confirmedBottle];
    t = draw();
    expect(stageOf(t)).toBe("invite");
    expect(go(t, "preview")).toBeTruthy();
    expect(lineOf(t)).toBe(bottlePostCopy("en").invite.withBottle);
  });
  it("a room visit that did not come from the mission's make never opens it by itself", () => {
    let opened = 0;
    h.cursor = 0; h.effects = []; h.slots = [];
    BottlePostDoor({ lang: "en", childId: "kid", onOpen: () => { opened += 1; } });
    h.effects.splice(0).forEach((fn) => fn());
    expect(opened).toBe(0);
  });
  it("each new step hands focus to its own main control, never the page body", () => {
    let t = draw();
    expect(h.focus.at(-1)).toEqual(["invite:false", "[data-bottle-post-close]"]);
    t = tap(t, "ready"); expect(h.focus.at(-1)).toEqual(["ready:false", '[data-bottle-post-go="pick"]']);
    t = tap(t, "pick"); expect(h.focus.at(-1)).toEqual(["pick:false", "button[data-bottle-post-note]"]);
    t = press(t, "data-bottle-post-note", "sun"); expect(h.focus.at(-1)).toEqual(["pick:false", "[data-bottle-post-cap]"]);
    t = press(t, "data-bottle-post-cap"); expect(h.focus.at(-1)).toEqual(["pick:true", '[data-bottle-post-go="float"]']);
    t = tap(t, "float"); expect(h.focus.at(-1)).toEqual(["float:true", '[data-bottle-post-go="finish"]']);
    t = tap(t, "finish"); expect(h.focus.at(-1)).toEqual(["finish:true", '[data-bottle-post-go="pick"]']);
    for (const [, sel] of h.focus) expect(sel).toBeTruthy();
  });
});

