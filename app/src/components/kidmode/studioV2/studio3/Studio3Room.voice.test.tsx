/** KS3-I B3: a room is heard and its Play pill is in reach. Through the room's
 * real handlers with deterministic hook slots (no DOM): the host line is said
 * on arrival, a first tap on an activity has the guide say what it IS (not the
 * pill's "Play …" label), the host portrait replays the line, the pan arrows
 * step aside while a spot is chosen, and the pill clamps inside the window.
 * Synthetic child only. Layout and real speech are browser checks. */
import { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: "en" as "en" | "he", age: 6, muted: false, say: vi.fn((..._a: unknown[]) => 1) }));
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
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
    useContext: () => null,
  };
});
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: h.age, languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../useStudioHero", () => ({ useStudioHero: () => ({ name: "Noa", sheet: null, url: null }) }));
vi.mock("../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: vi.fn(), kidSay: h.say, useKidReadAloudMuted: () => h.muted, onKidHush: () => () => {} }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
vi.mock("../../../../lib/voice", () => ({ stopVoice: vi.fn(), isActive: () => false, voiceState: () => ({ speaking: false }), subscribeVoice: () => () => {} }));

import Studio3Room, { STUDIO3_PLAY_CLEAR_ABOVE, STUDIO3_PLAY_CLEAR_BELOW, STUDIO3_PLAY_EDGE, STUDIO3_PLAY_MARGIN, studio3PlayCentre, studio3PlayTop } from "./Studio3Room";
import { studio3Copy } from "./studio3Copy";
import { studioCopy } from "../studioCopy";
import { onGamePiecePointerDown } from "../../game/gamePiece";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
const noop = () => {};
function draw(room: "trail" | "story" | "toybox" = "trail"): Node[] {
  h.cursor = 0; h.effects = [];
  const tree = nodes(Studio3Room({ room, onActivity: noop, onGarage: noop, onBooks: noop }));
  h.effects.splice(0).forEach((fn) => fn());
  return tree;
}
const said = (tree: Node[]) => tree.find((n) => n.props.className === "s3-say")?.props.children;
const find = (tree: Node[], test: (n: Node) => boolean) => tree.find(test);

beforeEach(() => { vi.useFakeTimers(); h.slots = []; h.effects = []; h.lang = "en"; h.age = 6; h.muted = false; h.say.mockClear(); });
afterEach(() => { for (const slot of h.slots) slot?.cleanup?.(); vi.useRealTimers(); });

describe("Studio3Room is heard (KS3-I B3)", () => {
  for (const lang of ["en", "he"] as const) it(`says the host line on arrival, then what a chosen activity is (${lang})`, () => {
    h.lang = lang;
    const copy = studio3Copy(lang), games = studioCopy(lang).activities;
    let tree = draw(); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(1);
    expect(h.say).toHaveBeenLastCalledWith("kid", copy.rooms.trail.host, lang);
    // The room answers taps through the one shared tap seam.
    expect(tree[0].props.onPointerDownCapture).toBe(onGamePiecePointerDown);
    (find(tree, (n) => n.props["data-studio3-spot"] === "bush")!.props.onClick as () => void)();
    tree = draw(); vi.advanceTimersByTime(200);
    expect(said(tree)).toBe(games.memory.description);
    expect(said(tree)).not.toBe(copy.playThis(games.memory.title));
    expect(h.say).toHaveBeenCalledTimes(2);
    expect(h.say).toHaveBeenLastCalledWith("kid", games.memory.description, lang);
    // While a spot is chosen the pan arrows step aside; the pill is the one control.
    expect(tree.some((n) => n.props.className === "s3-pan")).toBe(false);
    expect(find(tree, (n) => n.props["data-studio3-open"] === "bush")).toBeDefined();
    // The host portrait says the line again.
    (find(tree, (n) => n.props["data-studio3-host-replay"] === "")!.props.onClick as () => void)();
    tree = draw(); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(3);
    expect(h.say).toHaveBeenLastCalledWith("kid", games.memory.description, lang);
  });
  for (const lang of ["en", "he"] as const) it(`the garage door and the bookshelf say what they are, not their pill (${lang})`, () => {
    h.lang = lang;
    const copy = studio3Copy(lang);
    for (const [room, key] of [["toybox", "chaosGarage"], ["story", "books"]] as const) {
      h.slots = []; h.say.mockClear();
      let tree = draw(room); vi.advanceTimersByTime(200);
      (find(tree, (n) => n.props["data-studio3-spot"] === key)!.props.onClick as () => void)();
      tree = draw(room); vi.advanceTimersByTime(200);
      const line = said(tree) as string;
      const pill = find(tree, (n) => n.props["data-studio3-open"] === key)!;
      const label = nodes(pill.props.children).find((n) => n.props.className === "s3-play__text")!;
      const shown = (nodes(label.props.children)[0].props.children) as string;
      expect(line, `${room}/${key}`).toBeTruthy();
      expect(line).not.toBe(shown);
      expect(line).not.toContain(shown);
      expect(h.say).toHaveBeenLastCalledWith("kid", line, lang);
      // The bookshelf's pill is its name (a shelf is read, not played): no "לשחק בהספרים".
      if (key === "books") expect(shown).toBe(copy.dock.read);
    }
  });
  it("stays silent with Sound off", () => {
    h.muted = true; draw(); vi.advanceTimersByTime(400);
    expect(h.say).not.toHaveBeenCalled();
  });
});

describe("The Play pill stays in reach (KS3-I B3)", () => {
  it("keeps the whole pill inside the window, 64 px clear of each edge", () => {
    expect(STUDIO3_PLAY_EDGE).toBe(64);
    // A spot near the window's start edge: the pill moves in.
    expect(studio3PlayCentre(10, 200, 0, 390)).toBe(64 + 100);
    // Near the end edge: it moves back.
    expect(studio3PlayCentre(1180, 200, 800, 390)).toBe(800 + 390 - 64 - 100);
    // In the middle it stays over its spot.
    expect(studio3PlayCentre(995, 200, 800, 390)).toBe(995);
    // Wider than the room's free middle: it centres in the window.
    expect(studio3PlayCentre(10, 300, 0, 390)).toBe(195);
  });
  it("keeps the pill clear of the chosen spot's ring and ping, and on the screen", () => {
    expect(STUDIO3_PLAY_CLEAR_ABOVE).toBeGreaterThanOrEqual(4 + 36);
    // Room above the spot: the pill's bottom edge sits the full clearance over the spot's top.
    const above = studio3PlayTop(400, 600, 60, 720);
    expect(above).toEqual({ top: 400 - STUDIO3_PLAY_CLEAR_ABOVE - 60, at: "above" });
    expect(above.top + 60).toBeLessThanOrEqual(400 - STUDIO3_PLAY_CLEAR_ABOVE);
    // A spot near the top: the pill goes below it, clear of the ring.
    expect(studio3PlayTop(20, 140, 60, 720)).toEqual({ top: 140 + STUDIO3_PLAY_CLEAR_BELOW, at: "below" });
    // A spot as tall as the room: above, held on the screen.
    expect(studio3PlayTop(30, 700, 60, 720)).toEqual({ top: STUDIO3_PLAY_MARGIN, at: "above" });
  });
});

describe("P0 age eligibility (6 Dec 2026): a room with only a door points at it", () => {
  for (const lang of ["en", "he"] as const) it(`from 9, Toybox points at Chaos Garage and Story Stage at the books (${lang})`, () => {
    h.age = 9; h.lang = lang;
    expect(said(draw("toybox"))).toBe(studio3Copy(lang).emptyRoom.garage);
    h.slots = [];
    expect(said(draw("story"))).toBe(studio3Copy(lang).emptyRoom.books);
    h.slots = []; h.age = 6;
    expect(said(draw("toybox"))).toBe(studio3Copy(lang).rooms.toybox.host);
  });
});
