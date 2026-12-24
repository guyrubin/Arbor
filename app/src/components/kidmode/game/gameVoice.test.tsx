/** KS3-I B1/B2/B5: the ONE game voice, through its real hooks without a browser.
 * The HUD coach says each new line once (and nothing with Sound off or outside
 * Kid Mode); a game's opening says its instruction and beats in one queue; an
 * answer sounds and is said the same way in every game. Device playback is a
 * browser check (kids-game-cycle, voice-close). */
import { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({
  cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], kid: true, muted: false,
  say: vi.fn((..._args: unknown[]) => 1), sfx: vi.fn(), hush: [] as (() => void)[], context: false as unknown, speaking: false, kidHush: vi.fn(),
}));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const equal = (a?: readonly unknown[], b?: readonly unknown[]) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  return { ...actual,
    useState(initial: unknown) { const slot = h.slots[h.cursor++] ??= { value: typeof initial === "function" ? (initial as () => unknown)() : initial }; return [slot.value, (next: unknown) => { slot.value = typeof next === "function" ? (next as (v: unknown) => unknown)(slot.value) : next; }]; },
    useCallback(callback: unknown, deps: readonly unknown[]) { const index = h.cursor++, old = h.slots[index]; if (equal(old?.deps, deps)) return old!.value; h.slots[index] = { value: callback, deps }; return callback; },
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = h.cursor++, old = h.slots[index];
      if (equal(old?.deps, deps)) return;
      const slot: Slot = h.slots[index] = { deps, cleanup: old?.cleanup };
      h.effects.push(() => { slot.cleanup?.(); slot.cleanup = (effect() as (() => void) | undefined) || undefined; });
    },
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
    useContext: () => h.context,
  };
});
vi.mock("../../../lib/kidModeGate", () => ({ isKidModeActive: () => h.kid, subscribeKidMode: () => () => {} }));
vi.mock("../../../context/ArborContext", () => ({ useArborOptional: () => ({ childProfile: { id: "child-a" } }) }));
vi.mock("../../../lib/voice", () => ({ stopVoice: vi.fn(), isActive: () => false, voiceState: () => ({ speaking: h.speaking }), subscribeVoice: () => () => {}, speakText: vi.fn(), voiceSupported: () => true }));
vi.mock("../audio/kidAudio", () => ({ kidHush: h.kidHush, kidSay: h.say, kidSfx: h.sfx, useKidReadAloudMuted: () => h.muted, onKidHush: (fn: () => void) => { h.hush.push(fn); return () => {}; } }));

import { HudCoach } from "../studioV2/games/makers/play/PlayHud";
import { OpeningHem, type OpeningStep } from "../studioV2/games/makers/play/PlayActs";
import { STUDIO3_FELT_STEPS } from "../../../lib/studio3Art";
import { StudioGameOpening, studioOpeningLines } from "../studioV2/StudioGameOpening";
import { studioGameVoice } from "../studioV2/studioGameVoice";
import { answerTone, useAnswerFeedback } from "./answerFeedback";
import { KidHearItButton } from "../kidReadAloud";
import { useGameVoice } from "./useGameVoice";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
/** Render a component function with the stub hooks, then run its effects (and its function children's). */
function run(render: () => unknown): Node[] {
  h.cursor = 0; h.effects = [];
  const tree = nodes(render());
  h.effects.splice(0).forEach(fn => fn());
  return tree;
}
function unmount() { for (const slot of h.slots) { const cleanup = slot?.cleanup; if (slot) slot.cleanup = undefined; cleanup?.(); } h.slots = []; }
const coachVoice = (tree: Node[]) => tree.find(n => typeof n.type === "function" && (n.type as { name?: string }).name === "CoachVoice");

beforeEach(() => { vi.useFakeTimers(); h.slots = []; h.effects = []; h.kid = true; h.muted = false; h.say.mockClear(); h.sfx.mockClear(); h.hush = []; h.context = false; h.speaking = false; h.kidHush.mockClear(); });
afterEach(() => { unmount(); vi.useRealTimers(); });

describe("HudCoach speaks through the one game voice (KS3-I B1)", () => {
  const say = (line: string) => {
    const tree = run(() => HudCoach({ who: "chock", mood: "idle", line }));
    const voice = coachVoice(tree);
    if (voice) { const slots = h.slots; h.slots = (h as unknown as { voiceSlots?: Slot[] }).voiceSlots ??= []; run(() => (voice.type as (p: unknown) => unknown)(voice.props)); h.slots = slots; }
    vi.advanceTimersByTime(200);
  };
  afterEach(() => { delete (h as unknown as { voiceSlots?: Slot[] }).voiceSlots; });
  it("a new line is said once, in its own language; the same line again is not repeated", () => {
    say("Every piece has its place.");
    expect(h.say).toHaveBeenCalledTimes(1);
    expect(h.say).toHaveBeenLastCalledWith("child-a", "Every piece has its place.", "en");
    say("Every piece has its place.");
    expect(h.say).toHaveBeenCalledTimes(1);
    say("לכל שבר יש מקום משלו.");
    expect(h.say).toHaveBeenCalledTimes(2);
    expect(h.say).toHaveBeenLastCalledWith("child-a", "לכל שבר יש מקום משלו.", "he");
  });
  it("says nothing when the per-child Sound is off", () => {
    h.muted = true;
    say("Every piece has its place.");
    expect(h.say).not.toHaveBeenCalled();
  });
  it("says nothing outside Kid Mode, when quiet, or when the screen speaks for itself", () => {
    h.kid = false;
    expect(coachVoice(run(() => HudCoach({ who: "aya", mood: "idle", line: "A line." })))).toBeUndefined();
    h.kid = true;
    expect(coachVoice(run(() => HudCoach({ who: "aya", mood: "idle", line: "A line.", quiet: true })))).toBeUndefined();
    expect(coachVoice(run(() => HudCoach({ who: "aya", mood: "idle", line: "A line.", speak: false })))).toBeUndefined();
  });
  it("the full-bleed shell's ONE hear-it sits in the coach's row, and only inside that shell", () => {
    h.context = true;
    expect(run(() => HudCoach({ who: "pep", mood: "idle", line: "Wind it up." })).filter(n => n.type === KidHearItButton)).toHaveLength(1);
    h.context = false;
    expect(run(() => HudCoach({ who: "pep", mood: "idle", line: "Wind it up." })).filter(n => n.type === KidHearItButton)).toHaveLength(0);
  });
});

describe("A game's opening is heard (KS3-I B2)", () => {
  for (const lang of ["en", "he"] as const) it(`says the instruction and the beats as ONE queue, once (${lang})`, () => {
    const voice = studioGameVoice("memory", lang, "playbank");
    const props = { activityId: "memory", lang, title: "Memory", room: "Playbank", voice, picture: null, onStart: () => {} };
    const tree = run(() => StudioGameOpening(props));
    run(() => StudioGameOpening(props));
    vi.advanceTimersByTime(400);
    expect(h.say).toHaveBeenCalledTimes(1);
    expect(h.say).toHaveBeenCalledWith("child-a", [voice.intro, ...voice.beats], lang);
    expect(studioOpeningLines(voice)).toEqual([voice.intro, ...voice.beats]);
    // The HUD coach shows the same line without saying it a second time.
    const coach = tree.find(n => n.type === HudCoach);
    if (coach) expect(coach.props.speak).toBe(false);
    // Three picture-and-word steps on the one shared hem, saying what the voice says, never a numeral.
    const hem = tree.find(n => n.type === OpeningHem);
    const steps = hem?.props.steps as readonly OpeningStep[];
    expect(steps.map(step => step.label)).toEqual(voice.beats);
    expect(steps).toHaveLength(3);
    expect(steps.every(step => STUDIO3_FELT_STEPS.includes(step.picture))).toBe(true);
    expect(steps.some(step => /\d/.test(step.label))).toBe(false);
  });
  it("is silent with Sound off", () => {
    h.muted = true;
    run(() => StudioGameOpening({ activityId: "memory", lang: "en", title: "Memory", room: "Playbank", voice: studioGameVoice("memory", "en"), picture: null, onStart: () => {} }));
    vi.advanceTimersByTime(400);
    expect(h.say).not.toHaveBeenCalled();
  });
});

describe("One answer sound and line in every game (KS3-I B5)", () => {
  it("right chimes correct with a happy host; wrong plays the gentle try-again with a curious one", () => {
    expect(answerTone(true)).toEqual({ sfx: "correct", mood: "happy" });
    expect(answerTone(false)).toEqual({ sfx: "tryAgain", mood: "curious" });
  });
  it("plays the sound at once and says the game's line once", () => {
    let fb!: ReturnType<typeof useAnswerFeedback>;
    const draw = () => { h.cursor = 0; h.effects = []; fb = useAnswerFeedback({ childId: "child-a", lang: "en" }); h.effects.splice(0).forEach(fn => fn()); };
    draw();
    fb.answer(false, "Have another listen.");
    expect(h.sfx).toHaveBeenLastCalledWith("tryAgain");
    draw(); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(1); expect(h.say).toHaveBeenLastCalledWith("child-a", "Have another listen.", "en");
    expect(fb.mood).toBe("curious");
    fb.answer(true, "You found it!");
    expect(h.sfx).toHaveBeenLastCalledWith("correct");
    draw(); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(2); expect(fb.mood).toBe("happy");
    // A piece that chimes itself asks for the line only.
    h.sfx.mockClear(); fb.answer(true, "Yes!", { sound: false }); expect(h.sfx).not.toHaveBeenCalled();
  });
  it("stays silent outside Kid Mode (the parent register)", () => {
    h.kid = false;
    let fb!: ReturnType<typeof useAnswerFeedback>;
    const draw = () => { h.cursor = 0; h.effects = []; fb = useAnswerFeedback({ childId: "child-a", lang: "en" }); h.effects.splice(0).forEach(fn => fn()); };
    draw(); fb.answer(true, "Yes!"); draw(); vi.advanceTimersByTime(200);
    expect(h.say).not.toHaveBeenCalled();
  });
});

describe("Arrival survives the navigation hush (KS3-I B2/B3)", () => {
  const draw = (cueKey: string) => { h.cursor = 0; h.effects = []; useGameVoice({ childId: "child-a", lang: "en", text: ["Find the pairs.", "Turn two cards."], cueKey }); h.effects.splice(0).forEach(fn => fn()); };
  it("a cue scheduled in the same commit as the view-change hush is still said", () => {
    draw("opening:memory");
    h.hush.forEach(fn => fn()); // the parent's view-change effect, same flush
    vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(1);
    expect(h.say).toHaveBeenLastCalledWith("child-a", ["Find the pairs.", "Turn two cards."], "en");
  });
  it("a later hush (leaving the screen) cancels a pending line", async () => {
    draw("opening:memory");
    await Promise.resolve();
    h.hush.forEach(fn => fn());
    vi.advanceTimersByTime(200);
    expect(h.say).not.toHaveBeenCalled();
  });
});

describe("Leaving stops the rest of a queue (KS3-I B2)", () => {
  const draw = () => { h.cursor = 0; h.effects = []; useGameVoice({ childId: "child-a", lang: "en", text: ["Find the pairs.", "Turn two cards.", "Match them."], cueKey: "opening:memory" }); h.effects.splice(0).forEach(fn => fn()); };
  it("unmounting mid-queue hushes the queue so no later line is said on the next screen", () => {
    draw(); vi.advanceTimersByTime(200);
    expect(h.say).toHaveBeenCalledTimes(1);
    h.speaking = true;
    unmount();
    expect(h.kidHush).toHaveBeenCalledTimes(1);
  });
  it("a queue that already finished is not hushed again (another screen's line is left alone)", () => {
    draw(); vi.advanceTimersByTime(200);
    h.speaking = false;
    unmount();
    expect(h.kidHush).not.toHaveBeenCalled();
  });
});
