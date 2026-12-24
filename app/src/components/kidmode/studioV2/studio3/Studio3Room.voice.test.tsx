/** KS3-I B3: a room is heard and its Play pill is in reach. Through the room's
 * real handlers with deterministic hook slots (no DOM): the host line is said
 * on arrival, a first tap on an activity has the guide say what it IS (not the
 * pill's "Play …" label), the host portrait replays the line, the pan arrows
 * step aside while a spot is chosen, and the pill clamps inside the window.
 * Synthetic child only. Layout and real speech are browser checks. */
import { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: "en" as "en" | "he", age: 6, muted: false, flag: false, say: vi.fn((..._a: unknown[]) => 1) }));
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
vi.mock("../../audio/roomCue", () => ({ playRoomCue: vi.fn() }));
vi.mock("../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
// The missions switch is off in node (no storage); the one-voice tests turn it on.
vi.mock("../missions/missionsFlag", () => ({ missionsFlagOn: () => h.flag }));
vi.mock("../../../../lib/voice", () => ({ stopVoice: vi.fn(), isActive: () => false, voiceState: () => ({ speaking: false }), subscribeVoice: () => () => {} }));

import Studio3Room, { STUDIO3_PLAY_CLEAR_ABOVE, STUDIO3_PLAY_CLEAR_BELOW, STUDIO3_PLAY_EDGE, STUDIO3_PLAY_MARGIN, studio3PlayCentre, studio3PlayTop } from "./Studio3Room";
import { studio3Copy } from "./studio3Copy";
import { studioCopy } from "../studioCopy";
import { kidSfx } from "../../audio/kidAudio";
import { playRoomCue } from "../../audio/roomCue";
import { onGamePiecePointerDown } from "../../game/gamePiece";
import { BottlePostDoor, BottlePostOverlay } from "../missions/bottlepost/BottlePostEntry";
import { FestivalFlag, FestivalOverlay } from "../missions/festival/FestivalEntry";
import { mysteryStart } from "../missions/mystery/mysteryMission";
import { mysteryWrite, resetMysteryForTests } from "../missions/mystery/mysteryStore";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
const noop = () => {};
function draw(room: "trail" | "story" | "toybox" | "sound" | "cozy" = "trail", restricted = false, onActivity: (id: string) => void = noop): Node[] {
  h.cursor = 0; h.effects = [];
  const tree = nodes(Studio3Room({ room, valley: restricted ? { rooms: [room], openRoom: noop } : undefined, onActivity, onGarage: noop, onBooks: noop }));
  h.effects.splice(0).forEach((fn) => fn());
  return tree;
}
const said = (tree: Node[]) => tree.find((n) => n.props.className === "s3-say")?.props.children;
const find = (tree: Node[], test: (n: Node) => boolean) => tree.find(test);

beforeEach(() => { vi.useFakeTimers(); resetMysteryForTests(); h.slots = []; h.effects = []; h.lang = "en"; h.age = 6; h.muted = false; h.flag = false; h.say.mockClear(); });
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
    // The guide still speaks, while its duplicate caption only appears on the action.
    expect(find(tree, n => n.props.className === "s3-say")?.props["data-quiet"]).toBe("");
    expect(find(tree, n => n.props["data-studio3-spot"] === "bush")?.props["aria-controls"])
      .toBe(find(tree, n => n.props["data-studio3-open"] === "bush")?.props.id);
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

describe("P0 age eligibility (6 Dec 2026): rooms with games use their host", () => {
  for (const lang of ["en", "he"] as const) it(`from 9, the three arcade rooms have playable activities (${lang})`, () => {
    h.age = 9; h.lang = lang;
    expect(said(draw("toybox"))).toBe(studio3Copy(lang).rooms.toybox.host);
    h.slots = [];
    expect(said(draw("story"))).toBe(studio3Copy(lang).rooms.story.host);
    h.slots = [];
    expect(said(draw("trail"))).toBe(studio3Copy(lang).rooms.trail.host);
    h.slots = []; h.age = 6;
    expect(said(draw("toybox"))).toBe(studio3Copy(lang).rooms.toybox.host);
  });
});

describe("The Toybox Sneak picture", () => {
  for (const lang of ["en", "he"] as const) it(`answers a first tap in ${lang}, then opens Sneak only on Play`, () => {
    h.age = 5; h.lang = lang;
    const play = vi.fn();
    const game = studioCopy(lang).activities.sneak;
    const frame = () => draw("toybox", true, play);
    const spot = find(frame(), (n) => n.props["data-studio3-spot"] === "tiptoe")!;
    expect(spot.props["aria-label"]).toContain(game.title);
    expect(spot.props["data-kid-material-sound"]).toBe("");
    expect(spot.props["aria-expanded"]).toBe(false);
    (spot.props.onClick as () => void)();
    const tree = frame();
    expect(play).not.toHaveBeenCalled();
    expect(said(tree)).toBe(game.description);
    expect(find(tree, (n) => n.props["data-studio3-ping"] === "tiptoe")).toBeDefined();
    expect(find(tree, (n) => n.props["data-studio3-spot"] === "tiptoe")!.props["data-react"]).toBe("wobble");
    (find(tree, (n) => n.props["data-studio3-open"] === "tiptoe")!.props.onClick as () => void)();
    expect(play).toHaveBeenCalledExactlyOnceWith("sneak");
  });
});

describe("One voice at a time: a mission card quiets the room guide (6 Dec 2026)", () => {
  const bubble = (tree: Node[]) => tree.find((n) => n.props.className === "s3-say")!;
  beforeEach(() => { h.flag = true; });
  const steppedBack = (tree: Node[]) => bubble(tree).props["data-studio3-stepped-back"] === "" && bubble(tree).props["data-quiet"] === "";
  for (const lang of ["en", "he"] as const) it(`Mystery Trail: Pep's card up hides and hushes the guide; closing it brings the guide back (${lang})`, () => {
    h.lang = lang;
    const host = studio3Copy(lang).rooms.trail.host;
    let tree = draw("trail"); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(1);
    expect(steppedBack(tree)).toBe(false);
    // The Missing Sign's card opens: the guide's bubble steps back and the guide says nothing.
    mysteryWrite(mysteryStart("kid", Date.now()));
    tree = draw("trail"); vi.advanceTimersByTime(400);
    expect(steppedBack(tree)).toBe(true);
    expect(h.say).toHaveBeenCalledTimes(1);
    // A toy touched under the card still answers with its ping, but the guide stays quiet.
    (find(tree, (n) => n.props["data-studio3-spot"] === "butterfly")?.props.onClick as (() => void) | undefined)?.();
    tree = draw("trail"); vi.advanceTimersByTime(400);
    expect(steppedBack(tree)).toBe(true);
    expect(h.say).toHaveBeenCalledTimes(1);
    // The card closes: the guide comes back with the room's line, shown and heard.
    mysteryWrite(null);
    draw("trail");
    tree = draw("trail"); vi.advanceTimersByTime(200);
    expect(steppedBack(tree)).toBe(false);
    expect(bubble(tree).props["data-quiet"]).toBeUndefined();
    expect(said(tree)).toBe(host);
    expect(h.say).toHaveBeenCalledTimes(2);
    expect(h.say).toHaveBeenLastCalledWith("kid", host, lang);
  });
  it("Valley Festival: the panel up quiets the Story room's guide; closing it brings the guide back", () => {
    let tree = draw("story"); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(1);
    (find(tree, (n) => n.type === FestivalFlag)!.props.onOpen as () => void)();
    tree = draw("story"); vi.advanceTimersByTime(400);
    expect(find(tree, (n) => n.type === FestivalOverlay)).toBeDefined();
    expect(find(tree, (n) => n.props["data-room-cue"] !== undefined)).toBeUndefined();
    expect(steppedBack(tree)).toBe(true);
    expect(h.say).toHaveBeenCalledTimes(1);
    (find(tree, (n) => n.type === FestivalOverlay)!.props.onClose as () => void)();
    draw("story");
    tree = draw("story"); vi.advanceTimersByTime(200);
    expect(steppedBack(tree)).toBe(false);
    expect(h.say).toHaveBeenCalledTimes(2);
    expect(h.say).toHaveBeenLastCalledWith("kid", studio3Copy("en").rooms.story.host, "en");
  });
  it("Lantern Run replaces the room outright, so the guide is never under it", () => {
    h.lang = "en";
    const tree = draw("toybox");
    (find(tree, (n) => n.props["data-lantern-entry"] === "")!.props.onClick as () => void)();
    (find(draw("toybox"), (n) => n.props["data-lantern-entry"] === "")!.props.onClick as () => void)();
    const run = draw("toybox");
    expect(run.some((n) => n.props.className === "s3-say")).toBe(false);
  });
});


describe("Object-led discovery", () => {
  for (const room of ["story", "trail", "sound", "toybox", "cozy"] as const) {
    it(`the ${room} tune waits for a tap and takes priority over a pending guide line`, () => {
      vi.mocked(playRoomCue).mockClear();
      const trigger = find(draw(room), n => n.props["data-room-cue"] === room)!;
      expect(playRoomCue).not.toHaveBeenCalled();
      expect(trigger.props["data-kid-material-sound"]).toBe("");
      (trigger.props.onClick as () => void)();
      const after = draw(room);
      expect(find(after, n => n.props["data-room-cue"] === room)?.props["data-sounding"]).toBe("");
      expect(playRoomCue).toHaveBeenCalledExactlyOnceWith(room, expect.any(Object));
      vi.advanceTimersByTime(1200);
      expect(h.say).not.toHaveBeenCalled();
      expect(find(draw(room), n => n.props["data-room-cue"] === room)?.props["data-sounding"]).toBeUndefined();
    });
  }
  for (const lang of ["en", "he"] as const) {
    it(`a friend points to a specific object without opening it in ${lang}`, () => {
      h.lang = lang;
      h.muted = true;
      const before = draw("story");
      const talk = find(before, n => n.props["data-studio3-cast"] === "aya")!.props.onClick as () => void;
      talk();
      const stage = draw("story");
      expect(find(stage, n => n.props["data-clue"] === "")?.props["data-studio3-spot"]).toBe("stage");
      expect(find(stage, n => n.props["data-studio3-open"] !== undefined)).toBeUndefined();
      talk();
      const shelf = draw("story");
      expect(find(shelf, n => n.props["data-clue"] === "")?.props["data-studio3-spot"]).toBe("books");
      vi.advanceTimersByTime(6000);
      expect(find(draw("story"), n => n.props["data-clue"] === "")).toBeUndefined();
      expect(h.say).not.toHaveBeenCalled();
    });
    it(`the pad speaks only on explicit replay in ${lang}`, () => {
      h.lang = lang;
      const target = find(draw("sound"), n => n.props["data-studio3-spot"] === "pad-amber")!;
      expect(target.props["data-kid-material-sound"]).toBe("");
      (target.props.onClick as () => void)();
      const after = draw("sound");
      vi.advanceTimersByTime(400);
      expect(h.say).not.toHaveBeenCalled();
      expect(said(after)).toBe(studio3Copy(lang).spotLines["pad-amber"][0]);
      (find(after, n => n.props["data-studio3-host-replay"] === "")!.props.onClick as () => void)();
      draw("sound");
      vi.advanceTimersByTime(400);
      expect(h.say).toHaveBeenLastCalledWith("kid", said(after), lang);
    });
  }
  it("a material object has no generic tap, a plain button still has one", () => {
    vi.mocked(kidSfx).mockClear();
    const down = (material: boolean) => onGamePiecePointerDown({ target: Object.assign(new EventTarget(), {
      closest: () => ({ hasAttribute: (name: string) => name === "data-kid-material-sound" && material }),
    }) });
    down(true);
    expect(kidSfx).not.toHaveBeenCalled();
    down(false);
    expect(kidSfx).toHaveBeenCalledExactlyOnceWith("tap");
  });
  it("a mission can use its own ready-made objects when the sibling maker room is closed", () => {
    h.flag = true;
    const flag = find(draw("story", true), n => n.type === FestivalFlag)!;
    (flag.props.onOpen as () => void)();
    expect(find(draw("story", true), n => n.type === FestivalOverlay)?.props.makerOpen).toBe(false);
    h.slots = [];
    const bottle = find(draw("trail", true), n => n.type === BottlePostDoor)!;
    (bottle.props.onOpen as () => void)();
    expect(find(draw("trail", true), n => n.type === BottlePostOverlay)?.props.makerOpen).toBe(false);
  });
});
