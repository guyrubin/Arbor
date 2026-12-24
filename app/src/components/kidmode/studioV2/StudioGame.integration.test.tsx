/** Real game callbacks and hook state in the existing no-DOM test environment.
 * These prove mechanics and lifecycle, not browser paint or device playback. */
import React, { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
type Effect = () => void | (() => void);
const h = vi.hoisted(() => ({
  cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], stores: new Map<string, Slot[]>(),
  lang: "en" as "en" | "he", child: { id: "child-a", name: "Aya", age: 5, ageMonths: 62, ageMonthsAsOf: "2026-10-13" },
  uid: "owner-a", session: null as null | { playOnly: true; onComplete: () => void },
  upsert: vi.fn(), log: vi.fn(), track: vi.fn(), note: vi.fn(), capture: vi.fn(), sound: vi.fn(),
  click: vi.fn(), closeAudio: vi.fn(), allowed: true, hush: null as null | (() => void),
  home: null as null | (() => void), say: vi.fn((..._args: unknown[]) => 1), muted: false,
}));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const equal = (a?: readonly unknown[], b?: readonly unknown[]) => !!a && !!b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const memo = (factory: () => unknown, deps: readonly unknown[]) => {
    const index = h.cursor++, old = h.slots[index];
    if (equal(old?.deps, deps)) return old!.value;
    const value = factory(); h.slots[index] = { value, deps }; return value;
  };
  const effect = (run: Effect, deps?: readonly unknown[]) => {
    const index = h.cursor++, old = h.slots[index];
    if (equal(old?.deps, deps)) return;
    const slot: Slot = h.slots[index] = { deps, cleanup: old?.cleanup };
    h.effects.push(() => { slot.cleanup?.(); slot.cleanup = run() || undefined; });
  };
  return { ...actual,
    useState(initial: unknown) {
      const index = h.cursor++, slot = h.slots[index] ??= { value: typeof initial === "function" ? (initial as () => unknown)() : initial };
      return [slot.value, (next: unknown) => { slot.value = typeof next === "function" ? (next as (value: unknown) => unknown)(slot.value) : next; }];
    },
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useMemo: memo,
    useCallback: (callback: unknown, deps: readonly unknown[]) => memo(() => callback, deps),
    useContext: () => null,
    useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => get(),
    useEffect: effect,
    useLayoutEffect: effect,
  };
});
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: h.child }), useArborOptional: () => ({ childProfile: h.child }) }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: h.uid } }) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (key: string) => key }) }));
vi.mock("../../../lib/kidModeGate", () => ({ isKidModeActive: () => true, subscribeKidMode: () => () => {}, noteKidActivity: h.note }));
vi.mock("../../../lib/analytics", () => ({ track: h.track }));
vi.mock("../../../lib/native", () => ({ selectionHaptic: vi.fn() }));
vi.mock("../../../practice/usePracticeData", () => ({ usePracticeData: () => ({ events: { items: [], upsert: h.upsert } }) }));
vi.mock("../../../practice/useArcadeLogger", () => ({ useArcadeLogger: () => ({ first: "Aya", log: h.log }) }));
vi.mock("../../../practice/beatAudio", () => ({ beatClick: h.click, closeBeatAudio: h.closeAudio }));
vi.mock("../audio/kidAudio", () => ({ kidSfx: h.sound, kidSay: h.say, useKidReadAloudMuted: () => h.muted, kidAudioAllowed: () => h.allowed, onKidHush: (fn: () => void) => { h.hush = fn; return () => { h.hush = null; }; } }));
vi.mock("../game/GameSessionContext", () => ({ useGameSession: () => h.session, GameCompletionProvider: (props: { children: React.ReactNode }) => props.children }));
vi.mock("../kidChrome", () => ({ useKidHome: () => h.home, kidHomeNow: () => h.home, setKidHome: (next: (() => void) | null) => { h.home = next; }, setKidHearIt: vi.fn(), setKidStage: vi.fn() }));
vi.mock("../kidReadAloud", () => ({ autoReadPage: vi.fn(), KidHearItButton: () => null }));
vi.mock("../../../lib/voice", () => ({ stopVoice: vi.fn(), speakText: vi.fn(), voiceSupported: () => false, isActive: () => false, voiceState: () => ({ speaking: false }), subscribeVoice: () => () => {} }));
vi.mock("../KidStageFallback", () => ({ KidStageFallback: () => null }));
vi.mock("../useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: vi.fn(), step: null }) }));
vi.mock("../rewards/KidSouvenir", () => ({ KidFinishMoment: () => null }));
vi.mock("../../ui/HeroAvatar", () => ({ HeroAvatar: () => null, resolveHeroUrl: () => null }));
vi.mock("../../ui/playkit", () => ({
  PlayHeader: "play-header", ChoiceTile: "choice-tile", PlayButton: "play-button", PlayPanel: "play-panel", Celebrate: "celebrate",
  MascotSay: "mascot-say", ProgressPips: "progress-pips", RegisterShell: "register-shell", celebrateBurst: vi.fn(),
}));

import { StudioGame, StudioGameSession, CameraFreeMimic, STUDIO_GAME_COMPONENTS } from "./StudioGame";
import { StudioPlaceContext, StudioResumeContext } from "./studioPlace";
import { markStudio3Resume, peekStudio3Resume } from "./studio3/studio3Continue";
import { studioCopy } from "./studioCopy";
import * as artManifest from "../../../lib/kidThemeManifest";
import { StudioPlayHero } from "./StudioPlayHero";
import { studioActivity, studioLegacyRoute, type StudioActivityId } from "./studioCatalog";
import { StudioCrewCheer, StudioWorldPlate } from "./StudioStage";
import { KID_WORLDS } from "../kidWorlds";
import { GameCompletionProvider } from "../game/GameSessionContext";
import { GameFinish } from "../game/GameShell";
import { KidFinishMoment } from "../rewards/KidSouvenir";
import { resetStudioNextFlagForTests } from "./studioNextFlag";
import { originWords } from "./studio3/studio3Origin";
import { studio3Copy } from "./studio3/studio3Copy";
import { StudioGameOpening } from "./StudioGameOpening";
import { StudioGameBackContext } from "./studioGameBack";
import { studioGameVoice } from "./studioGameVoice";
import { markGameDoor, resetGameSittingsForTest, SITTING_GAP_MS } from "../../../lib/gameSittings";
import { StudioCreationResult } from "./StudioCreationResult";
import { StudioMakerCover } from "./StudioMakerArt";
import MemoryMatch from "../../practice/MemoryMatch";
import FeelingsLabTab, { MOOD_CLIMB } from "../../practice/FeelingsLabTab";
import PatternPowerWorld, { PatternDoneView, PatternRoundView } from "../../practice/PatternPowerWorld";
import BeatKeeperWorld from "../../practice/BeatKeeperWorld";
import type { PracticeData } from "../../../practice/usePracticeData";
import { BEAT_SETS } from "../../../practice/newGames";

type Props = { children?: unknown; [key: string]: unknown };
function nodes(node: unknown): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!isValidElement<Props>(node)) return [];
  return [node, ...nodes(node.props.children)];
}
function render(key: string, component: () => unknown, attach?: (tree: ReactElement<Props>[]) => void): ReactElement<Props>[] {
  h.slots = h.stores.get(key) ?? []; h.stores.set(key, h.slots); h.cursor = 0;
  const tree = nodes(component());
  attach?.(tree);
  for (const effect of h.effects.splice(0)) effect();
  return tree;
}
function cleanup(key: string) { for (const slot of h.stores.get(key) ?? []) slot.cleanup?.(); h.stores.delete(key); }
function click(node: ReactElement<Props> | undefined) { expect(node, "actual actionable game node").toBeDefined(); (node!.props.onClick as () => void)(); }
const isButton = (node: ReactElement<Props>) => node.type === "button" || node.type === ("play-button" as unknown);
const data = { events: { items: [], upsert: h.upsert } } as unknown as PracticeData;

function expectFinishCast(tree: ReactElement<Props>[], activityId: StudioActivityId) {
  const window = tree.find(node => node.props.className === "studio-game-card__window");
  expect(window).toBeDefined();
  const scene = nodes(window);
  expect(scene.filter(node => node.type === StudioWorldPlate).map(node => node.props.worldId)).toEqual([studioActivity(activityId)!.worldId]);
  expect(scene.filter(node => node.type === StudioPlayHero)).toHaveLength(1);
  expect(scene.filter(node => node.type === StudioCrewCheer)).toHaveLength(1);
  // Populated covers would duplicate a host behind the separate immutable cast.
  expect(scene.some(node => node.type === StudioMakerCover || node.type === "img")).toBe(false);
}

beforeEach(() => {
  vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-13T12:00:00Z"));
  h.stores.clear(); h.slots = []; h.effects = []; h.cursor = 0; h.lang = "en"; h.uid = "owner-a";
  h.child = { id: "child-a", name: "Aya", age: 5, ageMonths: 62, ageMonthsAsOf: "2026-10-13" };
  h.session = { playOnly: true, onComplete: vi.fn() }; h.allowed = true; h.hush = null; h.home = null; h.muted = false;
  resetGameSittingsForTest();
  vi.stubGlobal("window", { setTimeout, clearTimeout, setInterval, clearInterval });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: h.capture } });
});
afterEach(() => { for (const key of [...h.stores.keys()]) cleanup(key); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("V2 entry, identity and persistent result", () => {
  // B-GAME-37: + the three full-character adventures, so every curated tile is here.
  const ids = ["memory", "feelings", "mimic", "pattern", "beat", "sound-explorer", "calm-builder", "puzzle", "find-pep-chock", "sneak", "river-rescue", "feelings-forest", "rhythm-garden"] as const;
  it.each(ids)("%s starts its real registered mechanic under the canonical EN/HE title", id => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const draw = () => render(`${id}:${lang}`, () => StudioGameSession({ activityId: id, onBack: vi.fn() }));
      let tree = draw();
      expect(tree[0].props["aria-label"]).toBe(studioCopy(lang).activities[id].title);
      expect(tree.some(node => node.type === STUDIO_GAME_COMPONENTS[id])).toBe(false);
      click(tree.find(node => node.props["data-studio-start"] === "")); tree = draw();
      expect(tree.some(node => node.type === STUDIO_GAME_COMPONENTS[id])).toBe(true);
      expect(tree[0].props["aria-label"]).toBe(studioCopy(lang).activities[id].title);
    }
  });
  it.each([false, true])("Sneak measures its real host and retires its viewport observers; app slot=%s", inApp => {
    const listeners = new Map<string, () => void>();
    const browser = { innerHeight: 812, scrollY: 140,
      addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    };
    vi.stubGlobal("window", browser);
    const disconnect = vi.fn(), observe = vi.fn();
    vi.stubGlobal("ResizeObserver", class { observe = observe; disconnect = disconnect; });
    let slotHeight = 640;
    const slot = { getBoundingClientRect: () => ({ height: slotHeight }) };
    const element = { closest: () => inApp ? slot : null, parentElement: {}, getBoundingClientRect: () => ({ top: 76 - browser.scrollY }) };
    const draw = () => render("sneak-size", () => StudioGameSession({ activityId: "sneak", onBack: vi.fn() }), tree => {
      if (tree[0].props["data-studio-phase"] === "play") (tree[0].props.ref as { current: unknown }).current = element;
    });
    click(draw().find(node => node.props["data-studio-start"] === ""));
    draw();
    expect(draw()[0].props.style).toEqual({ blockSize: inApp ? 640 : 736 });
    browser.innerHeight = 980; slotHeight = 808;
    listeners.get("resize")!();
    expect(draw()[0].props.style).toEqual({ blockSize: inApp ? 808 : 904 });
    expect(observe).toHaveBeenCalledWith(inApp ? slot : element);
    cleanup("sneak-size");
    expect(disconnect).toHaveBeenCalledOnce();
    expect(listeners.size).toBe(0);
  });
  it("intro uses neutral world imagery with one profile hero and refuses a stock-child replacement", () => {
    const draw = () => render("visual", () => StudioGameSession({ activityId: "memory", onBack: vi.fn() }));
    let tree = draw();
    expect(tree.filter(node => node.type === StudioPlayHero)).toHaveLength(1);
    // The window shows the game's cover; the room behind it is the world's own film plate (B-KID-177).
    expect(tree.filter(node => node.type === "img").map(node => node.props.src)).toEqual([
      artManifest.kidArt("film3d", "studio.cover.memory")!.src480,
    ]);
    expect(tree.filter(node => node.type === StudioWorldPlate).map(node => node.props.worldId)).toEqual([studioActivity("memory")!.worldId]);
    // The overlay already owns Back; the intro only adds its primary action.
    expect(tree.filter(isButton)).toHaveLength(1);
    const art = artManifest.kidArt("film3d", "studio.cover.memory")!;
    const spy = vi.spyOn(artManifest, "kidArt").mockReturnValue({ ...art, hasHero: true });
    try {
      tree = draw();
      expect(tree.filter(node => node.type === "img")).toHaveLength(0);
      expect(tree.filter(node => node.type === StudioPlayHero)).toHaveLength(1);
      click(tree.find(node => node.props["data-studio-start"] === ""));
      expect(draw().some(node => node.type === STUDIO_GAME_COMPONENTS.memory)).toBe(true);
    } finally { spy.mockRestore(); }
  });
  it("new games are Studio routes, never false legacy arcade destinations", () => {
    for (const id of ["sound-explorer", "calm-builder", "puzzle", "find-pep-chock"] as const) {
      expect(KID_WORLDS.some(world => (world.worldId as string) === id)).toBe(false);
      expect(studioLegacyRoute(id)).toBeNull(); expect(STUDIO_GAME_COMPONENTS[id]).toBeDefined();
    }
  });
  it("GameFinish reports actual completion once; result stays mounted and Replay rejects stale callbacks", () => {
    const draw = () => render("session", () => StudioGameSession({ activityId: "memory", onBack: vi.fn() }));
    click(draw().find(node => node.props["data-studio-start"] === ""));
    const playing = draw(), firstGame = playing.find(node => node.type === STUDIO_GAME_COMPONENTS.memory)!;
    expect(playing.find(node => node.type === GameCompletionProvider)!.props.replay).toBe(0);
    const complete = playing.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void;
    h.session = { playOnly: true, onComplete: complete };
    expect(render("finish", () => GameFinish({ title: "Done", onPlayAgain: vi.fn(), playAgainLabel: "Again", homeLabel: "Home" }))).toEqual([]);
    let tree = draw(); expect(tree[0].props["data-studio-phase"]).toBe("result");
    expectFinishCast(tree, "memory");
    expect(tree.find(node => node.type === KidFinishMoment)?.props).toMatchObject({ childId: "child-a", kind: "world", refId: "memory", hero: false });
    expect(tree.filter(node => node.type === StudioPlayHero)).toHaveLength(1);
    expect(draw().find(node => node.type === KidFinishMoment)).toBeDefined();
    expect(h.sound).toHaveBeenCalledWith("finish");
    click(tree.find(node => node.props["data-studio-replay"] === "")); tree = draw();
    expect(tree.find(node => node.type === GameCompletionProvider)!.props.replay).toBe(1);
    expect(tree.find(node => node.type === STUDIO_GAME_COMPONENTS.memory)?.key).not.toBe(firstGame.key);
    complete(); expect(draw()[0].props["data-studio-phase"]).toBe("play");
    const nextComplete = tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void;
    cleanup("session"); nextComplete(); expect(h.sound).toHaveBeenCalledTimes(1);
  });
  it("Kids Studio 3.0 (Stream C): the origin names the finish, its picture, its Back and the maker's opening place", () => {
    const origin = { name: "Toybox Mayhem", back: "Back to Toybox Mayhem", room: "toybox" as const };
    const draw = () => render("origin", () => StudioGameSession({ activityId: "memory", onBack: vi.fn(), origin }));
    let tree = draw();
    expect(tree.find(node => node.props["data-studio-place"] === "")?.props.children).toBe("Toybox Mayhem");
    click(tree.find(node => node.props["data-studio-start"] === ""));
    tree = draw();
    expect(tree.find(node => node.type === StudioPlaceContext.Provider)?.props.value).toBe("Toybox Mayhem");
    h.session = { playOnly: true, onComplete: tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void };
    render("finish-origin", () => GameFinish({ title: "Done", onPlayAgain: vi.fn(), playAgainLabel: "Again", homeLabel: "Home" }));
    tree = draw(); expect(tree[0].props["data-studio-phase"]).toBe("result");
    const window = nodes(tree.find(node => node.props.className === "studio-game-card__window"));
    expect(window.filter(node => node.type === StudioWorldPlate)).toHaveLength(0);
    expect(window.find(node => node.props.room === "toybox")).toBeDefined();
    expect(tree.find(node => node.props["data-studio-place"] === "")?.props.children).toBe("Toybox Mayhem");
    const back = tree.find(node => node.props["data-studio-back"] === "");
    expect(nodes(back).length && (back!.props.children as unknown[])[0]).toBe("Back to Toybox Mayhem");
    // The way back comes before the guide and keepsake (above the fold at 390x844).
    const order = tree.map(node => node.props["data-studio-back"] === "" ? "back" : node.type === KidFinishMoment ? "keepsake" : null).filter(Boolean);
    expect(order).toEqual(["back", "keepsake"]);
    // Without an origin (the legacy home), the world wording stays.
    const legacy = render("origin-legacy", () => StudioGameSession({ activityId: "memory", onBack: vi.fn() }));
    expect(legacy.find(node => node.props["data-studio-place"] === "")?.props.children).toBe("Playbank");
  });

  it("KS3-I B2/B8: the finish is heard once after the finish sound; one ending position on both homes; Sneak's own ending gets the way back", () => {
    for (const origin of [{ name: "Mystery Trail", back: "Back to Mystery Trail", room: "trail" as const }, undefined]) {
      const key = `voice-${origin ? "room" : "legacy"}`;
      h.say.mockClear(); h.sound.mockClear(); h.session = { playOnly: true, onComplete: vi.fn() };
      const draw = () => render(key, () => StudioGameSession({ activityId: "memory", onBack: vi.fn(), origin }));
      let tree = draw();
      click(tree.find(node => node.props["data-studio-start"] === ""));
      tree = draw();
      // A game that draws its own ending names the room it returns to (Sneak & Freeze, Mimic).
      expect(tree.find(node => node.type === StudioGameBackContext.Provider)?.props.value).toBe(origin ? "Back to Mystery Trail" : null);
      vi.advanceTimersByTime(1000); h.say.mockClear();
      h.session = { playOnly: true, onComplete: tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void };
      render(`${key}-finish`, () => GameFinish({ title: "Done", onPlayAgain: vi.fn(), playAgainLabel: "Again", homeLabel: "Home" }));
      tree = draw(); tree = draw();
      expect(tree[0].props["data-studio-phase"]).toBe("result");
      expect(h.sound).toHaveBeenCalledWith("finish");
      expect(h.say).not.toHaveBeenCalled();
      vi.advanceTimersByTime(400); draw(); vi.advanceTimersByTime(400);
      const voice = studioGameVoice("memory", "en", "playbank", origin ? "aya" : undefined);
      expect(h.say).toHaveBeenCalledTimes(1);
      expect(h.say).toHaveBeenCalledWith("child-a", [voice.finish, voice.finishLine], "en");
      // One position: the choices come right under the title, before the guide and the keepsake.
      const order = tree.map(node => node.props["data-studio-back"] === "" ? "back" : node.type === KidFinishMoment ? "keepsake" : node.props.className === "studio-game-card__title" ? "title" : null).filter(Boolean);
      expect(order).toEqual(["title", "back", "keepsake"]);
      cleanup(key); cleanup(`${key}-finish`);
    }
    // With Sound off the finish is shown, not said.
    h.muted = true; h.say.mockClear(); h.session = { playOnly: true, onComplete: vi.fn() };
    const quiet = () => render("voice-muted", () => StudioGameSession({ activityId: "memory", onBack: vi.fn() }));
    let tree = quiet(); click(tree.find(node => node.props["data-studio-start"] === "")); tree = quiet();
    h.session = { playOnly: true, onComplete: tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void };
    render("voice-muted-finish", () => GameFinish({ title: "Done", onPlayAgain: vi.fn(), playAgainLabel: "Again", homeLabel: "Home" }));
    quiet(); quiet(); vi.advanceTimersByTime(1000);
    expect(h.say).not.toHaveBeenCalled();
  });

  it("B-GAME-18: one sitting event per sitting across remount, reload, back-navigation and Play again", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => { stored.set(k, v); }, removeItem: (k: string) => { stored.delete(k); } });
    const sittings = () => h.track.mock.calls.filter(c => c[0] === "game_sitting").map(c => c[1]);
    let mount = 0;
    const open = (activityId: StudioActivityId = "memory") => {
      const key = `sit:${mount++}`;
      const draw = () => render(key, () => StudioGameSession({ activityId, onBack: vi.fn() }));
      click(draw().find(node => node.props["data-studio-start"] === ""));
      return { key, tree: draw(), draw };
    };
    const first = open();
    expect(sittings()).toEqual([{ game: "memory", replay: false, prompted: false }]);
    // remount (error-boundary reset, session key settling) and a step back to the world and straight in again
    cleanup(first.key); vi.advanceTimersByTime(60_000);
    const again = open();
    expect(sittings()).toHaveLength(1);
    // Play again is its own sitting
    (again.tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void)();
    click(again.draw().find(node => node.props["data-studio-replay"] === "")); again.draw();
    expect(sittings().at(-1)).toEqual({ game: "memory", replay: true, prompted: false });
    expect(sittings()).toHaveLength(2);
    cleanup(again.key);
    // a reload restores the persisted view: same sitting (this tab's ledger survives, memory does not)
    resetGameSittingsForTest(); open();
    expect(sittings()).toHaveLength(2);
    expect([...stored.keys()]).toEqual(["arbor.kidmode.sitting"]);
    expect(Object.keys(JSON.parse(stored.get("arbor.kidmode.sitting")!)).sort()).toEqual(["at", "g", "p"]);
    expect(stored.get("arbor.kidmode.sitting")).not.toMatch(/child|owner/);
    // a different game, a different child, and the same game after the gap are new sittings
    open("beat"); expect(sittings()).toHaveLength(3);
    h.child = { ...h.child, id: "child-b" }; open("beat"); expect(sittings()).toHaveLength(4);
    vi.advanceTimersByTime(SITTING_GAP_MS + 1); open("beat"); expect(sittings()).toHaveLength(5);
    // a grown-up's door onto a game marks that sitting prompted
    markGameDoor("puzzle"); open("puzzle");
    expect(sittings().at(-1)).toEqual({ game: "puzzle", replay: false, prompted: true });
    for (const props of sittings()) expect(Object.keys(props as object).sort()).toEqual(["game", "prompted", "replay"]);
  });
  it("owner, child and activity changes use different mounted session keys", () => {
    const draw = (activityId: StudioActivityId = "memory") => render("outer", () => StudioGame({ activityId, onBack: vi.fn() }))[0].key;
    const keys = [draw()]; h.uid = "owner-b"; keys.push(draw()); h.child.id = "child-b"; keys.push(draw()); keys.push(draw("beat"));
    expect(new Set(keys).size).toBe(4);
  });
  it("a maker opens for every child, switch on or off: play, result and replay", () => {
    for (const id of ["mend-bowl", "stitch-garden", "paper-boat", "season-dial", "crank-works", "windup-race", "clay-theatre", "bottle-lab", "ice-age-friend", "tiny-builders", "fox-trail", "maker-desk"] as const) {
      resetStudioNextFlagForTests();
      const off = render(`${id}:off`, () => StudioGameSession({ activityId: id, onBack: vi.fn() }));
      expect(off[0].props["data-studio-phase"]).toBe("play"); expect(off.some(node => node.type === STUDIO_GAME_COMPONENTS[id])).toBe(true);
      vi.stubGlobal("localStorage", { getItem: (k: string) => k === "arbor.flags.studioNext" ? "1" : null, setItem: () => {}, removeItem: () => {} });
      resetStudioNextFlagForTests();
      try {
        const draw = () => render(id, () => StudioGameSession({ activityId: id, onBack: vi.fn() }));
        let tree = draw();
        // A maker opens straight into play: its own opening shot is the title, so no intro card stands in front of it.
        expect(tree[0].props["data-studio-phase"]).toBe("play");
        expect(tree.some(node => node.props["data-studio-start"] === "")).toBe(false);
        expect(tree.some(node => node.type === STUDIO_GAME_COMPONENTS[id])).toBe(true);
        const made = id === "mend-bowl" ? { kind: "bowl", glaze: "rose", pattern: 0, seams: [3, 2, 1, 0] } : id === "stitch-garden" ? { kind: "textile", cloth: "sage", motifs: [{ flower: "poppy", cell: 5, thread: 2 }] } : id === "bottle-lab" ? { kind: "bottle", shape: "flask", tint: "amber", finish: "frost", stickers: [] } : undefined;
        (tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as (c?: unknown) => void)(made);
        tree = draw(); expect(tree[0].props["data-studio-phase"]).toBe("result");
        expectFinishCast(tree, id);
        expect(tree.find(node => node.type === KidFinishMoment)?.props).toMatchObject({ kind: "world", refId: id });
        expect(tree.find(node => node.type === StudioCreationResult)?.props.creation).toEqual(made);
        click(tree.find(node => node.props["data-studio-replay"] === "")); expect(draw()[0].props["data-studio-phase"]).toBe("play");
      } finally { vi.unstubAllGlobals(); vi.stubGlobal("window", { setTimeout, clearTimeout, setInterval, clearInterval }); resetStudioNextFlagForTests(); }
    }
  });
  it("KS3 E: a game opened from a 3.0 room sends Home back to that room, then gives the overlay its Home again", () => {
    const overlayHome = vi.fn(); h.home = overlayHome;
    const onBack = vi.fn();
    render("sneak:room", () => StudioGameSession({ activityId: "sneak", onBack, origin: originWords({ kind: "inRoom", room: "trail" }, "en") }));
    expect(h.home).not.toBe(overlayHome);
    h.home!(); expect(onBack).toHaveBeenCalledTimes(1); expect(overlayHome).not.toHaveBeenCalled();
    cleanup("sneak:room");
    expect(h.home).toBe(overlayHome);
    // The legacy home (no origin) leaves the overlay's Home alone.
    render("sneak:legacy", () => StudioGameSession({ activityId: "sneak", onBack }));
    expect(h.home).toBe(overlayHome);
  });
  it("KS3 E: a maker opened from a room names that room on its opening shot, in English and Hebrew", () => {
    for (const lang of ["en", "he"] as const) for (const [id, room] of [["tiny-builders", "toybox"], ["maker-desk", "toybox"], ["clay-theatre", "story"], ["mend-bowl", "cozy"]] as const) {
      h.lang = lang;
      const origin = originWords({ kind: "inRoom", room }, lang);
      const tree = render(`${id}:${lang}:room`, () => StudioGameSession({ activityId: id, onBack: vi.fn(), origin }));
      expect(tree.find(node => node.type === StudioPlaceContext.Provider)?.props.value, `${id} ${lang}`).toBe(studio3Copy(lang).rooms[room].title);
      expect(origin.name).toBe(studio3Copy(lang).rooms[room].title);
    }
  });
  it("warms only the selected responsive room while the intro is open", () => {
    vi.stubGlobal("localStorage", { getItem: (key: string) => key === "arbor.flags.studioNext" ? "1" : null });
    resetStudioNextFlagForTests();
    const writes: string[] = [];
    vi.stubGlobal("Image", class {
      set sizes(value: string) { writes.push(value); }
      set srcset(value: string) { writes.push(value); }
      set src(value: string) { writes.push(value); }
    });
    try {
      const draw = () => render("room-warm", () => StudioGameSession({ activityId: "memory", onBack: vi.fn() }));
      expect(draw()[0].props["data-studio-phase"]).toBe("intro");
      draw();
      expect(writes).toEqual([
        "(min-width: 700px) 620px, 100vw",
        "/visuals/studio-v2/bop/scene-delivery-480.webp 480w, /visuals/studio-v2/bop/scene-delivery.webp 1024w",
        "/visuals/studio-v2/bop/scene-delivery-480.webp",
      ]);
    } finally { resetStudioNextFlagForTests(); }
  });
  it("KS3 E1: with the next games on, every game opens on the Game Cut kit's opening shot, then plays", () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => k === "arbor.flags.studioNext" ? "1" : null, setItem: () => {}, removeItem: () => {} });
    resetStudioNextFlagForTests();
    try {
      for (const id of ["memory", "pattern", "puzzle", "river-rescue", "rhythm-garden", "sneak", "calm-builder", "feelings-forest"] as const) for (const lang of ["en", "he"] as const) {
        h.lang = lang;
        const draw = () => render(`${id}:${lang}:cut`, () => StudioGameSession({ activityId: id, onBack: vi.fn() }));
        let tree = draw();
        expect(tree[0].props["data-studio-phase"]).toBe("intro");
        const opening = tree.find(node => node.type === StudioGameOpening);
        expect(opening, id).toBeDefined();
        expect(opening!.props.title).toBe(studioCopy(lang).activities[id].title);
        // Neither the old numbered beats nor a second Start button stand in front of the shot.
        expect(tree.some(node => node.props.className === "studio-game-beats")).toBe(false);
        (opening!.props.onStart as () => void)();
        tree = draw(); expect(tree[0].props["data-studio-phase"]).toBe("play");
        expect(tree.some(node => node.type === STUDIO_GAME_COMPONENTS[id])).toBe(true);
      }
    } finally { vi.unstubAllGlobals(); vi.stubGlobal("window", { setTimeout, clearTimeout, setInterval, clearInterval }); resetStudioNextFlagForTests(); }
  });
  it("KS3-H-2: a game opened by Continue skips its intro and tells the game (first round only)", () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => k === "arbor.flags.studioNext" ? "1" : null, setItem: () => {}, removeItem: () => {} });
    resetStudioNextFlagForTests();
    try {
      for (const id of ["calm-builder", "rhythm-garden"] as const) {
        markStudio3Resume(id);
        const draw = () => render(`${id}:resume`, () => StudioGameSession({ activityId: id, onBack: vi.fn() }));
        let tree = draw();
        expect(tree[0].props["data-studio-phase"], id).toBe("play");
        expect(tree.some(node => node.type === StudioGameOpening || node.props["data-studio-start"] === "")).toBe(false);
        expect(tree.find(node => node.type === StudioResumeContext.Provider)?.props.value).toBe(true);
        expect(peekStudio3Resume(id)).toBe(false);
        // Play again is a fresh round: the game plays its own way.
        (tree.find(node => node.type === GameCompletionProvider)!.props.onComplete as () => void)();
        tree = draw(); click(tree.find(node => node.props["data-studio-replay"] === ""));
        tree = draw(); expect(tree.find(node => node.type === StudioResumeContext.Provider)?.props.value).toBe(false);
      }
      // A hint for another game, or none, keeps the intro.
      markStudio3Resume("rhythm-garden");
      const other = render("calm-builder:other", () => StudioGameSession({ activityId: "calm-builder", onBack: vi.fn() }));
      expect(other[0].props["data-studio-phase"]).toBe("intro");
    } finally { vi.unstubAllGlobals(); vi.stubGlobal("window", { setTimeout, clearTimeout, setInterval, clearInterval }); resetStudioNextFlagForTests(); }
  });
  it("age-ineligible and preserved legacy entries never mount the wrong game", () => {
    h.child.age = 2; h.child.ageMonths = 24;
    expect(render("young", () => StudioGameSession({ activityId: "memory", onBack: vi.fn() }))[0].props["data-studio-game-unavailable"]).toBe("");
    for (const activityId of ["reading", "adventures", "pose", "speech"] as const) {
      expect(render(activityId, () => StudioGameSession({ activityId, onBack: vi.fn() })).some(node => node.props["data-studio-start"] === "")).toBe(false);
    }
  });
});

describe("existing mechanics keep answers local only inside V2", () => {
  it.each([true, false])("Memory solves actual pairs; playOnly=%s retains legacy recording defaults", playOnly => {
    h.session = playOnly ? { playOnly: true, onComplete: vi.fn() } : null;
    const draw = () => render("memory", () => MemoryMatch({ data, childAge: 5, embedded: true }));
    let tree = draw(); const groups = new Map<string, string[]>();
    for (const card of tree.filter(node => node.props.className === "kid-card")) {
      const face = nodes(card).find(node => node.props.className === "kid-coin-glyph")!.props.children as string;
      groups.set(face, [...(groups.get(face) ?? []), card.key!]);
    }
    expect(groups.size).toBeGreaterThanOrEqual(3);
    for (const keys of groups.values()) {
      for (const key of keys) { click(tree.find(node => node.props.className === "kid-card" && node.key === key)); tree = draw(); }
      vi.advanceTimersByTime(320); tree = draw();
    }
    tree = draw(); expect(tree.some(node => node.type === GameFinish)).toBe(true);
    expect(h.upsert).toHaveBeenCalledTimes(playOnly ? 0 : 1); expect(h.track).toHaveBeenCalledTimes(playOnly ? 0 : 1); expect(h.note).toHaveBeenCalledOnce();
  });
  it.each([true, false])("Feelings completes actual scenes and self-check; playOnly=%s", playOnly => {
    h.session = playOnly ? { playOnly: true, onComplete: vi.fn() } : null;
    const draw = () => render("feelings", FeelingsLabTab);
    let tree = draw(); click(tree.find(node => node.type === "button" && node.props["aria-pressed"] !== undefined));
    for (let i = 0; i < MOOD_CLIMB; i++) {
      tree = draw(); click(tree.find(node => node.type === ("choice-tile" as unknown)));
      tree = draw(); click(tree.find(node => node.type === ("play-button" as unknown))); tree = draw();
    }
    expect(tree.some(node => node.type === GameFinish)).toBe(true);
    expect(h.upsert).toHaveBeenCalledTimes(playOnly ? 0 : MOOD_CLIMB + 1); expect(h.track).toHaveBeenCalledTimes(playOnly ? 0 : MOOD_CLIMB + 1); expect(h.note).toHaveBeenCalledOnce();
  });
  it.each([true, false])("Pattern answers its real six-puzzle session; playOnly=%s", playOnly => {
    h.session = playOnly ? { playOnly: true, onComplete: vi.fn() } : null;
    const draw = () => render("pattern", PatternPowerWorld);
    for (let i = 0; i < 6; i++) {
      const round = draw().find(node => node.type === PatternRoundView)!;
      (round.props.onChoose as (choice: string) => void)((round.props.puzzle as { answer: string }).answer);
      if (playOnly) (draw().find(node => node.type === PatternRoundView)!.props.onNext as () => void)();
      else vi.advanceTimersByTime(1050);
    }
    const ending = draw().find(node => node.type === PatternDoneView)!;
    expect(ending).toBeDefined();
    expect(nodes(PatternDoneView(ending.props as unknown as Parameters<typeof PatternDoneView>[0])).some(node => node.type === GameFinish)).toBe(true);
    expect(h.log).toHaveBeenCalledTimes(playOnly ? 0 : 6); expect(h.note).toHaveBeenCalledOnce();
  });
  it.each([true, false])("Beat completes real timed rounds; playOnly=%s", playOnly => {
    h.session = playOnly ? { playOnly: true, onComplete: vi.fn() } : null;
    const draw = () => render("beat", BeatKeeperWorld);
    click(draw().find(node => node.type === ("choice-tile" as unknown)));
    for (const round of BEAT_SETS[0].rounds) {
      click(draw().find(node => node.type === "button"));
      vi.advanceTimersByTime(round.beats * round.intervalMs + 1);
      click(draw().find(node => node.type === ("play-button" as unknown)));
    }
    expect(draw().some(node => node.type === GameFinish)).toBe(true);
    expect(h.log).toHaveBeenCalledTimes(playOnly ? 0 : BEAT_SETS[0].rounds.length); expect(h.click).toHaveBeenCalled(); expect(h.note).toHaveBeenCalledOnce();
  });
  it("Beat honours V2 mute and hush releases its audio", () => {
    h.allowed = false; const draw = () => render("beat", BeatKeeperWorld);
    click(draw().find(node => node.type === ("choice-tile" as unknown))); click(draw().find(node => node.type === "button"));
    vi.advanceTimersByTime(1000); expect(h.click).not.toHaveBeenCalled();
    h.allowed = true; vi.advanceTimersByTime(1000); expect(h.click).toHaveBeenCalled();
    h.hush?.(); expect(h.closeAudio).toHaveBeenCalledOnce(); cleanup("beat"); expect(h.hush).toBeNull();
  });
  it("Mimic follows the authored finite pack without camera, rating or per-prompt writes", () => {
    const draw = () => render("mimic", CameraFreeMimic); const visited: string[] = [];
    for (let i = 0; i < 6; i++) {
      const tree = draw(); visited.push(tree.find(node => node.props["data-mimic-prompt"])!.props["data-mimic-prompt"] as string);
      click(tree.filter(isButton)[i % 2]);
    }
    expect(new Set(visited).size).toBe(6); expect(visited[0]).toBe("tongue-out");
    expect(draw().some(node => node.type === GameFinish)).toBe(true); expect(h.note).toHaveBeenCalledOnce();
    expect(h.capture).not.toHaveBeenCalled(); expect(h.upsert).not.toHaveBeenCalled(); expect(h.track).not.toHaveBeenCalled(); expect(h.log).not.toHaveBeenCalled();
  });
  it("passing every Mimic prompt offers replay/return without a completion", () => {
    const onBack = vi.fn(); const draw = () => render("mimic", () => CameraFreeMimic({ onBack }));
    for (let i = 0; i < 6; i++) click(draw().filter(isButton)[1]);
    let tree = draw(); expect(tree.some(node => node.props["data-mimic-passed"] === "")).toBe(true);
    expect(tree.some(node => node.type === GameFinish)).toBe(false); expect(h.note).not.toHaveBeenCalled(); expect(h.session?.onComplete).not.toHaveBeenCalled();
    click(tree.filter(isButton)[1]); expect(onBack).toHaveBeenCalledOnce();
    click(tree.find(node => node.props["data-mimic-replay"] === ""));
    for (let i = 0; i < 6; i++) click(draw().filter(isButton)[i === 0 ? 0 : 1]);
    tree = draw(); expect(tree.some(node => node.type === GameFinish)).toBe(true); expect(h.note).toHaveBeenCalledOnce();
  });
});
