/**
 * B-KID-180 — the music bus: one looping room track through the ONE kid
 * AudioContext (mocked), under the same gates as every kid sound (Kid Mode
 * child, Sound on, visible tab, a gesture), ducked while the narrator speaks,
 * crossfaded between rooms, unbroken across a same-track view change, and
 * released before Kid Mode closes the context.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const voice = vi.hoisted(() => ({ listener: null as null | ((s: { speaking: boolean; engine: string }) => void) }));
vi.mock("../../../lib/voice", () => ({
  voiceSupported: () => true,
  speakText: () => 1,
  stopVoice: () => undefined,
  voiceState: () => ({ speaking: false, engine: "basic" }),
  subscribeVoice: (fn: (s: { speaking: boolean; engine: string }) => void) => { voice.listener = fn; fn({ speaking: false, engine: "basic" }); return () => { voice.listener = null; }; },
}));
vi.mock("../../../lib/kidVoicePlayer", () => ({ stopKidVoice: () => undefined }));

import { closeKidAudio, kidAudioVisibility, resetKidAudioForTests, setKidAudioChild, setKidReadAloudMuted } from "./kidAudio";
import { DUCKED_GAIN, KID_MUSIC_SRC, MUSIC_GAIN, kidMusicNow, kidMusicPlay, kidMusicStop, resetKidMusicForTests } from "./kidMusic";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "..", "..", "..", "..", "public");

class FakeParam {
  value = 1;
  ramps: number[] = [];
  setValueAtTime = vi.fn((v: number) => { this.value = v; });
  linearRampToValueAtTime = vi.fn((v: number) => { this.ramps.push(v); this.value = v; });
  cancelScheduledValues = vi.fn();
}
class FakeGain { gain = new FakeParam(); connect = vi.fn(); disconnect = vi.fn(); constructor(public context: FakeCtx) {} }
class FakeSource { connect = vi.fn(); disconnect = vi.fn(); }
class FakeCtx {
  currentTime = 0; destination = {}; state = "running";
  gains: FakeGain[] = [];
  createGain() { const g = new FakeGain(this); this.gains.push(g); return g; }
  createMediaElementSource = vi.fn(() => new FakeSource());
  resume = vi.fn(async () => undefined); suspend = vi.fn(async () => undefined); close = vi.fn(async () => undefined);
}
class FakeAudio {
  static made: FakeAudio[] = [];
  src = ""; loop = false; preload = ""; paused = true;
  play = vi.fn(async () => { this.paused = false; });
  pause = vi.fn(() => { this.paused = true; });
  load = vi.fn();
  setAttribute = vi.fn();
  removeAttribute = vi.fn((k: string) => { if (k === "src") this.src = ""; });
  constructor() { FakeAudio.made.push(this); }
}

let ctx: FakeCtx;
const flush = () => new Promise<void>((r) => queueMicrotask(r));
const lastGain = () => ctx.gains[ctx.gains.length - 1].gain;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  FakeAudio.made = [];
  ctx = new FakeCtx();
  vi.stubGlobal("AudioContext", function () { return ctx; });
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("navigator", { userActivation: { hasBeenActive: true } });
  resetKidMusicForTests();
  resetKidAudioForTests();
});
afterEach(() => {
  resetKidMusicForTests();
  resetKidAudioForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("kid music bus", () => {
  it("is silent outside Kid Mode", () => {
    kidMusicPlay("story");
    expect(FakeAudio.made).toHaveLength(0);
  });

  it("plays a looping room track through a gain node on the shared context, faded in to MUSIC_GAIN", () => {
    setKidAudioChild("c1");
    kidMusicPlay("story");
    expect(FakeAudio.made).toHaveLength(1);
    const el = FakeAudio.made[0];
    expect(el.src).toBe(KID_MUSIC_SRC.story);
    expect(el.loop).toBe(true);
    expect(el.play).toHaveBeenCalled();
    expect(ctx.createMediaElementSource).toHaveBeenCalledWith(el);
    expect(lastGain().ramps.at(-1)).toBe(MUSIC_GAIN);
    expect(kidMusicNow()).toBe("story");
  });

  it("ducks under the narrator and comes back after", () => {
    setKidAudioChild("c1");
    kidMusicPlay("cozy");
    voice.listener?.({ speaking: true, engine: "basic" });
    expect(lastGain().ramps.at(-1)).toBe(DUCKED_GAIN);
    voice.listener?.({ speaking: false, engine: "basic" });
    expect(lastGain().ramps.at(-1)).toBe(MUSIC_GAIN);
  });

  it("crossfades to a new room's track and releases the old element", () => {
    setKidAudioChild("c1");
    kidMusicPlay("story");
    const first = FakeAudio.made[0];
    const firstGain = lastGain();
    kidMusicPlay("trail");
    expect(FakeAudio.made).toHaveLength(2);
    expect(firstGain.ramps.at(-1)).toBeLessThan(0.01);
    vi.runAllTimers();
    expect(first.pause).toHaveBeenCalled();
    expect(kidMusicNow()).toBe("trail");
  });

  it("keeps one unbroken loop when a view stops and the next plays the same track in the same commit", async () => {
    setKidAudioChild("c1");
    kidMusicPlay("workshop");
    kidMusicStop();          // the toybox room unmounts…
    kidMusicPlay("workshop"); // …and the garage mounts
    await flush();
    vi.runAllTimers();
    expect(FakeAudio.made).toHaveLength(1);
    expect(FakeAudio.made[0].pause).not.toHaveBeenCalled();
  });

  it("a same-track view that mounts during the fade (a lazy garage) takes the loop back unbroken", async () => {
    setKidAudioChild("c1");
    kidMusicPlay("workshop");
    kidMusicStop();
    await flush();
    vi.advanceTimersByTime(400); // the garage chunk arrives mid-fade
    kidMusicPlay("workshop");
    vi.runAllTimers();
    expect(FakeAudio.made).toHaveLength(1);
    expect(FakeAudio.made[0].pause).not.toHaveBeenCalled();
    expect(lastGain().value).toBe(MUSIC_GAIN);
    expect(kidMusicNow()).toBe("workshop");
  });

  it("a different track after the fade began starts fresh; the fading loop finishes its fade under it (a crossfade)", async () => {
    setKidAudioChild("c1");
    kidMusicPlay("workshop");
    kidMusicStop();
    await flush();
    kidMusicPlay("cozy");
    expect(FakeAudio.made).toHaveLength(2);
    expect(FakeAudio.made[0].pause).not.toHaveBeenCalled();
    expect(kidMusicNow()).toBe("cozy");
    vi.runAllTimers();
    expect(FakeAudio.made[0].pause).toHaveBeenCalled();
    expect(FakeAudio.made[1].pause).not.toHaveBeenCalled();
  });

  it("stops (after the microtask) when a room unmounts with nothing after it", async () => {
    setKidAudioChild("c1");
    kidMusicPlay("sound");
    kidMusicStop();
    await flush();
    vi.runAllTimers();
    expect(FakeAudio.made[0].pause).toHaveBeenCalled();
    expect(kidMusicNow()).toBeNull();
  });

  it("Sound off stops it; Sound on brings the wanted track back", () => {
    setKidAudioChild("c1");
    kidMusicPlay("story");
    setKidReadAloudMuted("c1", true);
    vi.runAllTimers();
    expect(FakeAudio.made[0].pause).toHaveBeenCalled();
    expect(kidMusicNow()).toBeNull();
    setKidReadAloudMuted("c1", false);
    expect(FakeAudio.made).toHaveLength(2);
    expect(kidMusicNow()).toBe("story");
  });

  it("mute ends both tracks synchronously during a room crossfade", () => {
    setKidAudioChild("c1");
    kidMusicPlay("story");
    kidMusicPlay("trail");
    setKidReadAloudMuted("c1", true);
    expect(FakeAudio.made).toHaveLength(2);
    for (const track of FakeAudio.made) expect(track.pause).toHaveBeenCalledOnce();
  });

  it("a muted child never starts it", () => {
    setKidAudioChild("c1");
    setKidReadAloudMuted("c1", true);
    kidMusicPlay("story");
    expect(FakeAudio.made).toHaveLength(0);
  });

  it("pauses in a hidden tab and resumes when it shows", () => {
    setKidAudioChild("c1");
    kidMusicPlay("trail");
    const el = FakeAudio.made[0];
    kidAudioVisibility(true);
    expect(el.pause).toHaveBeenCalled();
    (globalThis.document as { visibilityState: string }).visibilityState = "visible";
    kidAudioVisibility(false);
    expect(el.play).toHaveBeenCalledTimes(2);
  });

  it("waits for a gesture, then starts on the first pointerdown", () => {
    vi.stubGlobal("navigator", { userActivation: { hasBeenActive: false } });
    const doc = globalThis.document as unknown as { addEventListener: ReturnType<typeof vi.fn> };
    setKidAudioChild("c1");
    kidMusicPlay("cozy");
    expect(FakeAudio.made).toHaveLength(0);
    const [type, handler] = doc.addEventListener.mock.calls.at(-1) as [string, () => void];
    expect(type).toBe("pointerdown");
    vi.stubGlobal("navigator", { userActivation: { hasBeenActive: true } });
    handler();
    expect(FakeAudio.made).toHaveLength(1);
  });

  it("is released synchronously before Kid Mode closes the context", () => {
    setKidAudioChild("c1");
    kidMusicPlay("story");
    const el = FakeAudio.made[0];
    closeKidAudio();
    expect(el.pause).toHaveBeenCalled();
    expect(ctx.close).toHaveBeenCalled();
    expect(kidMusicNow()).toBeNull();
  });

  it("every track is a small file on disk", () => {
    for (const src of Object.values(KID_MUSIC_SRC)) {
      const file = path.join(PUBLIC, src);
      expect(existsSync(file), src).toBe(true);
      expect(statSync(file).size, src).toBeLessThan(400 * 1024);
    }
  });
});
