/** The Lost Tune through its real handlers (deterministic hook slots, fake timers, no DOM): nothing
 *  plays before the child's own tap; each piece toggles; every piece sounds on the one shared clock;
 *  three pieces bring the tune back; the show plays its loops and ends on its own; replay, remix and
 *  "my tune" (only from a confirmed kept melody); a close on every stage; Sound off plays nothing
 *  and says so while the pictures keep the beat; the show is never talked over. Synthetic child
 *  only; layout is the browser check. */
import { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], muted: false, items: [] as unknown[], voice: [] as { text: unknown; enabled?: boolean }[], focus: [] as [string, string | null][] }));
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
    useRef(initial: unknown) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useEffect: effect, useLayoutEffect: effect,
  };
});
vi.mock("../../studioCreations", () => ({ useConfirmedStudioCreations: () => ({ loaded: true, items: h.items }) }));
vi.mock("../../../audio/kidAudio", () => ({ useKidReadAloudMuted: () => h.muted }));
vi.mock("../useStepFocus", () => ({ useReturnFocus: () => {}, useMissionEscape: () => {}, useStepFocus: (_root: unknown, step: string, selector?: string | null) => { h.focus.push([step, selector ?? null]); } }));
vi.mock("../../../game/useGameVoice", () => ({ useGameVoice: (o: { text: unknown; enabled?: boolean }) => { h.voice.push(o); return { speaking: false }; } }));

import BandMission from "./BandMission";
import { bandCopy } from "./bandCopy";
import { BAND_SHOW_LOOPS, BAND_STEPS, BAND_STEP_MS } from "./bandClock";
import { bandMixFor, resetBandMixesForTests } from "./bandRules";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement(node)) return []; return [node as Node, ...nodes((node as Node).props.children)]; }
const play = vi.fn((..._a: unknown[]) => true);
const unlock = vi.fn();
const bank = { current: { play, unlock } as never };
let closed = 0;
let lang: "en" | "he" = "en";
const next = <i data-test-next="" />;
function draw(): Node[] {
  h.cursor = 0; h.effects = []; h.voice = []; h.focus = [];
  const tree = nodes(BandMission({ lang, childId: "kid", bank, onClose: () => { closed += 1; }, next }));
  h.effects.splice(0).forEach((fn) => fn());
  return tree;
}
const find = (t: Node[], attr: string, value?: string) => t.find((n) => value === undefined ? n.props[attr] !== undefined : n.props[attr] === value);
const tap = (t: Node[], attr: string, value?: string) => { const b = find(t, attr, value); if (!b) throw new Error(`no ${attr}=${value}`); (b.props.onClick as () => void)(); return draw(); };
const stageOf = (t: Node[]) => t[0].props["data-band"];
const lineOf = (t: Node[]) => find(t, "data-band-line")?.props.children;
const clockOf = (t: Node[]) => find(t, "data-band-clock")?.props["data-band-clock"];
const played = () => play.mock.calls.map((c) => c[0]);
/** Advance the fake clock by whole steps, redrawing after each (as React would on setN). */
function steps(k: number): Node[] { let t = draw(); for (let i = 0; i < k; i++) { vi.advanceTimersByTime(BAND_STEP_MS); t = draw(); } return t; }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  h.slots = []; h.muted = false; h.items = []; lang = "en"; closed = 0; play.mockClear(); unlock.mockClear(); resetBandMixesForTests();
});
afterEach(() => { vi.useRealTimers(); });

describe("The Lost Tune", () => {
  it("opens on the invite; nothing plays until the child taps; Not now and the close leave at once", () => {
    let t = draw();
    expect(stageOf(t)).toBe("invite");
    expect(lineOf(t)).toBe(bandCopy("en").invite);
    vi.advanceTimersByTime(5000); t = draw();
    expect(play).not.toHaveBeenCalled();
    tap(t, "data-band-go", "leave"); expect(closed).toBe(1);
    tap(draw(), "data-band-close"); expect(closed).toBe(2);
    (t[0].props.onKeyDown as (e: { key: string }) => void)({ key: "Escape" }); expect(closed).toBe(3);
  });
  it("build: still silent until a piece is tapped; a tap turns it on and it sounds on step 0", () => {
    let t = tap(draw(), "data-band-go", "build");
    expect(stageOf(t)).toBe("build");
    expect(BAND_STEPS).toBe(8);
    vi.advanceTimersByTime(2000); t = draw();
    expect(play).not.toHaveBeenCalled();
    expect(clockOf(t)).toBe(-1);
    t = tap(t, "data-band-layer", "beat");
    expect(find(t, "data-band-layer", "beat")?.props["aria-pressed"]).toBe(true);
    expect(unlock).toHaveBeenCalled();
    t = draw();
    expect(clockOf(t)).toBe(0);
    expect(played()).toEqual(["drum-tap"]);
    expect(lineOf(t)).toBe(bandCopy("en").back.beat);
  });
  it("every piece keeps to the one clock: a piece added mid-loop joins on its own steps, in time", () => {
    let t = tap(draw(), "data-band-go", "build");
    t = tap(t, "data-band-layer", "beat"); t = draw();
    t = steps(3);                       // steps 1, 2, 3 (the beat knocks on 2)
    expect(clockOf(t)).toBe(3);
    expect(played()).toEqual(["drum-tap", "drum-tap"]);
    play.mockClear();
    t = tap(t, "data-band-layer", "melody"); // joins at step 3 without restarting the clock
    t = steps(1);
    expect(clockOf(t)).toBe(4);
    // Step 4: the beat's knock and the valley melody's note, together on the same tick.
    expect(played().sort()).toEqual(["chimes", "drum-tap"]);
    expect(find(t, "data-band-layer", "beat")?.props["data-hit"]).toBe(true);
    expect(find(t, "data-band-layer", "melody")?.props["data-hit"]).toBe(true);
    t = steps(4);
    expect(clockOf(t)).toBe(0);         // round the loop: step 8 is step 0
  });
  it("resting every piece stops the clock; nothing more plays", () => {
    let t = tap(draw(), "data-band-go", "build");
    t = tap(t, "data-band-layer", "bass"); t = draw();
    t = tap(t, "data-band-layer", "bass"); t = draw();
    expect(lineOf(t)).toBe(bandCopy("en").build.rest);
    expect(clockOf(t)).toBe(-1);
    play.mockClear();
    vi.advanceTimersByTime(BAND_STEP_MS * 10); draw();
    expect(play).not.toHaveBeenCalled();
  });
  it("three pieces bring the tune back; the show plays its loops, is never talked over, then ends on its own", () => {
    let t = tap(draw(), "data-band-go", "build");
    expect(find(t, "data-band-go", "perform")).toBeUndefined();
    for (const layer of ["beat", "bass"]) t = tap(t, "data-band-layer", layer);
    expect(find(draw(), "data-band-go", "perform")).toBeUndefined();
    t = tap(draw(), "data-band-layer", "sparkle");
    expect(lineOf(t)).toBe(bandCopy("en").build.ready);
    t = tap(t, "data-band-go", "perform");
    expect(stageOf(t)).toBe("perform");
    expect(h.voice.at(-1)?.enabled).toBe(false);
    expect(find(t, "data-band-show")).toBeTruthy();
    expect(find(t, "data-test-next")).toBeUndefined();
    t = steps(BAND_STEPS * BAND_SHOW_LOOPS - 1);
    expect(stageOf(t)).toBe("perform");
    t = steps(1);
    expect(stageOf(t)).toBe("finish");
    expect(lineOf(t)).toBe(bandCopy("en").finish);
    expect(h.voice.at(-1)?.enabled).toBe(true);
    expect(find(t, "data-test-next")).toBeTruthy();
    // Finish: play again, mix it differently, back to the room.
    expect(stageOf(tap(t, "data-band-go", "again"))).toBe("perform");
  });
  it("remix: back to the pieces with the tune choice; 'my tune' only from a confirmed kept melody", () => {
    h.items = [{ id: "melody", ownerId: "o", childId: "kid", creation: { kind: "melody", notes: [0, 1, 2, 1], tempo: 500 } }];
    let t = tap(draw(), "data-band-go", "build");
    expect(find(t, "data-band-go", "tune")).toBeUndefined();
    for (const layer of ["beat", "bass", "melody"]) t = tap(t, "data-band-layer", layer);
    t = tap(draw(), "data-band-go", "perform");
    t = steps(BAND_STEPS * BAND_SHOW_LOOPS);
    t = tap(t, "data-band-go", "remix");
    expect(stageOf(t)).toBe("build");
    expect(lineOf(t)).toBe(bandCopy("en").build.remix);
    t = tap(t, "data-band-go", "tune"); expect(t[0].props["data-band-tune"]).toBe("hop");
    t = tap(t, "data-band-go", "tune"); expect(t[0].props["data-band-tune"]).toBe("mine");
    expect(find(t, "data-band-tune-name")?.props.children).toBe(bandCopy("en").tunes.mine);
    // The kept melody disappears (another child, a refused read): back to the valley's tune.
    h.items = []; t = draw();
    expect(t[0].props["data-band-tune"]).toBe("valley");
  });
  it("a close on every stage", () => {
    let t = draw();
    expect(find(t, "data-band-close")).toBeTruthy();
    t = tap(t, "data-band-go", "build"); expect(find(t, "data-band-close")).toBeTruthy();
    for (const layer of ["beat", "bass", "melody"]) t = tap(t, "data-band-layer", layer);
    t = tap(draw(), "data-band-go", "perform"); tap(t, "data-band-close");
    expect(closed).toBe(1);
    t = steps(BAND_STEPS * BAND_SHOW_LOOPS);
    expect(stageOf(t)).toBe("finish");
    tap(t, "data-band-go", "leave"); expect(closed).toBe(2);
  });
  it("Sound off: nothing is played, a chip says so, and the pieces and dots still keep the beat", () => {
    h.muted = true;
    let t = tap(draw(), "data-band-go", "build");
    t = tap(t, "data-band-layer", "beat"); t = draw();
    expect(find(t, "data-band-sound-off")?.props.children).toBe(bandCopy("en").soundOff);
    t = steps(2);
    expect(clockOf(t)).toBe(2);
    expect(find(t, "data-band-layer", "beat")?.props["data-hit"]).toBe(true);
    expect(play).not.toHaveBeenCalled();
  });
  it("Hebrew reads right to left in Hebrew", () => {
    lang = "he";
    const t = draw();
    expect(t[0].props.dir).toBe("rtl");
    expect(t[0].props["aria-label"]).toBe(bandCopy("he").title);
    expect(lineOf(t)).toBe(bandCopy("he").invite);
  });

  it("wave 5: leave and come back in the same session — the mix is still there, silent until the child taps", () => {
    let t = tap(draw(), "data-band-go", "build");
    for (const layer of ["beat", "melody", "sparkle"]) t = tap(t, "data-band-layer", layer);
    t = tap(draw(), "data-band-go", "perform");
    t = steps(BAND_STEPS * BAND_SHOW_LOOPS);
    t = tap(t, "data-band-go", "remix");
    t = tap(t, "data-band-go", "tune");
    t = tap(t, "data-band-layer", "beat");
    t = tap(t, "data-band-close");
    expect(closed).toBe(1);
    expect(bandMixFor("kid")).toEqual({ on: ["melody", "sparkle"], tune: "hop", remix: true });
    // The overlay unmounts (its effects clean up); the next opening is a fresh mount (fresh hook slots).
    h.slots.forEach((slot) => slot.cleanup?.()); h.slots = []; play.mockClear();
    t = draw();
    expect(stageOf(t)).toBe("build");
    expect(t[0].props["data-band-tune"]).toBe("hop");
    expect(find(t, "data-band-layer", "melody")?.props["aria-pressed"]).toBe(true);
    expect(find(t, "data-band-layer", "beat")?.props["aria-pressed"]).toBe(false);
    expect(lineOf(t)).toBe(bandCopy("en").build.again);
    expect(find(t, "data-band-go", "perform")).toBeTruthy();
    // Nothing auto-plays on opening: the clock waits for the child's own tap.
    vi.advanceTimersByTime(3000); t = draw();
    expect(play).not.toHaveBeenCalled();
    expect(clockOf(t)).toBe(-1);
    t = tap(t, "data-band-go", "perform");
    expect(stageOf(t)).toBe("perform");
    expect(play).toHaveBeenCalled();
    // Another child opens on the invite.
    h.slots = [];
    expect(stageOf(nodes(BandMission({ lang, childId: "other", bank, onClose: () => {}, next }))  )).toBe("invite");
  });
  it("wave 5: the session mix's words never promise it is kept (no save words in the band's copy)", () => {
    for (const l of ["en", "he"] as const) {
      const words = JSON.stringify(bandCopy(l));
      expect(words).not.toMatch(/sav(e|ed)|forever|always|kept/i);
      expect(words).not.toMatch(/נשמר|שמרנו|לתמיד|לנצח/);
    }
  });
  it("wave 5: each new stage hands focus to its own control (the first piece, the close while the band plays, Play again)", () => {
    let t = draw();
    expect(h.focus.at(-1)).toEqual(["invite", ".band__body button"]);
    t = tap(t, "data-band-go", "build");
    expect(h.focus.at(-1)).toEqual(["build", ".band__body button"]);
    for (const layer of ["beat", "bass", "melody"]) t = tap(t, "data-band-layer", layer);
    t = tap(draw(), "data-band-go", "perform");
    expect(h.focus.at(-1)).toEqual(["perform", "[data-band-close]"]);
    t = steps(BAND_STEPS * BAND_SHOW_LOOPS);
    expect(h.focus.at(-1)).toEqual(["finish", ".band__body button"]);
    expect(find(t, "data-band-go", "again")).toBeTruthy();
  });
  it("wave 5: an Escape already handled by the Kid Mode-safe listener does not close twice", () => {
    const t = draw();
    (t[0].props.onKeyDown as (e: { key: string; defaultPrevented: boolean }) => void)({ key: "Escape", defaultPrevented: true });
    expect(closed).toBe(0);
    (t[0].props.onKeyDown as (e: { key: string; defaultPrevented: boolean }) => void)({ key: "Escape", defaultPrevented: false });
    expect(closed).toBe(1);
  });
});

