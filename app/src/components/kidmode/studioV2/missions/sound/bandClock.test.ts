/** The Lost Tune's beat clock: one clock for every piece (a piece turned on mid-loop joins on the
 *  very next step, in time), a drift-free schedule, a bounded show that ends on its own, strums
 *  past the sound bank's de-dupe, and every note in the Sound Workshop's own key and clips. */
import { describe, expect, it } from "vitest";
import { DEDUPE_MS } from "../../../audio/kidSoundBank";
import { STUDIO3_PENTATONIC, semitoneRate, studio3RoomSfx } from "../../studio3/studio3Sfx";
import {
  BAND_BASS, BAND_BEAT, BAND_GAIN, BAND_MELODIES, BAND_SHOW_LOOPS, BAND_SPARKLE, BAND_STEPS, BAND_STEP_MS, BAND_STRUM_MS,
  bandDelayTo, bandHits, bandLoopOf, bandOwnLine, bandSchedule, bandShowOver, bandStepOf,
} from "./bandClock";
import { BAND_LAYERS, type BandLayer } from "./bandRules";

const ALL = [...BAND_LAYERS];

describe("one shared beat clock", () => {
  it("every piece reads the same step: step n % 8 of loop n / 8", () => {
    expect([0, 1, 7, 8, 9, 15, 16, 31].map(bandStepOf)).toEqual([0, 1, 7, 0, 1, 7, 0, 7]);
    expect([0, 7, 8, 16, 31, 32].map(bandLoopOf)).toEqual([0, 0, 1, 2, 3, 4]);
    expect(bandStepOf(-1)).toBe(-1); expect(bandStepOf(1.5)).toBe(-1);
  });
  it("a piece's hits depend only on the step, never on when it was turned on (it joins in time)", () => {
    for (let step = 0; step < BAND_STEPS; step++) {
      const alone = bandHits(["beat"], step, "valley");
      const withOthers = bandHits(ALL, step, "valley").filter((h) => h.layer === "beat");
      expect(withOthers).toEqual(alone);
    }
    // Turned on at step 5 of the loop: the beat's next knock is step 6, exactly where it always is.
    const joinedAt5 = [5, 6, 7, 8, 9, 10].map((n) => bandHits(["beat"], bandStepOf(n), "valley").length > 0);
    expect(joinedAt5).toEqual([false, true, false, true, false, true]);
  });
  it("the beat and bass land together on the one, so the loop always starts together", () => {
    const one = bandHits(ALL, 0, "valley").map((h) => h.layer);
    expect(one).toEqual(expect.arrayContaining(["beat", "bass", "melody"]));
  });
  it("a piece that rests plays nothing; a bad step plays nothing", () => {
    expect(bandHits([], 0, "valley")).toEqual([]);
    expect(bandHits(ALL, -1, "valley")).toEqual([]);
    expect(bandHits(ALL, BAND_STEPS, "valley")).toEqual([]);
    expect(bandHits(ALL, 2.5, "valley")).toEqual([]);
  });
  it("the schedule is measured from the start, so a late tick never makes the loop late (no drift)", () => {
    const start = 1000;
    expect(bandDelayTo(1, start, 1000)).toBe(BAND_STEP_MS);
    // Step 1 fired 40 ms late: step 2 still lands on its own beat.
    expect(bandDelayTo(2, start, 1000 + BAND_STEP_MS + 40)).toBe(BAND_STEP_MS - 40);
    // A very late tick never asks for a negative wait.
    expect(bandDelayTo(3, start, 1000 + 10 * BAND_STEP_MS)).toBe(0);
  });
  it("the show is bounded: it ends on its own after its loops", () => {
    expect(bandShowOver(BAND_STEPS * BAND_SHOW_LOOPS - 1)).toBe(false);
    expect(bandShowOver(BAND_STEPS * BAND_SHOW_LOOPS)).toBe(true);
    expect(BAND_STEPS * BAND_SHOW_LOOPS * BAND_STEP_MS).toBeLessThanOrEqual(12_000);
  });
});

describe("the pieces' sound", () => {
  const key = new Set(STUDIO3_PENTATONIC.map((n) => ((n % 12) + 12) % 12));
  it("every note is in the room's pentatonic key, on clips the room already loads", () => {
    const lines = [BAND_BEAT, BAND_BASS, BAND_SPARKLE, BAND_MELODIES.valley, BAND_MELODIES.hop];
    for (const line of lines) {
      expect(line).toHaveLength(BAND_STEPS);
      for (const note of line) if (note !== null) expect(key.has(((note % 12) + 12) % 12)).toBe(true);
    }
    const loaded = studio3RoomSfx("sound");
    for (let step = 0; step < BAND_STEPS; step++) for (const hit of bandHits(ALL, step, "hop")) expect(loaded).toContain(hit.sfx);
  });
  it("the melodies leave the sparkles' steps free", () => {
    BAND_SPARKLE.forEach((note, step) => { if (note !== null) { expect(BAND_MELODIES.valley[step]).toBeNull(); expect(BAND_MELODIES.hop[step]).toBeNull(); } });
  });
  it("two notes on one clip in a step strum past the bank's de-dupe; different clips start together", () => {
    const sched = bandSchedule(bandHits(ALL, 0, "valley"));
    const drum = sched.filter((s) => s.hit.sfx === "drum-tap").map((s) => s.at);
    expect(drum).toEqual([0, BAND_STRUM_MS]);
    expect(BAND_STRUM_MS).toBeGreaterThan(DEDUPE_MS);
    expect(sched.find((s) => s.hit.sfx === "chimes")?.at).toBe(0);
  });
  it("nothing is loud: every piece plays below full gain, the sparkles softest", () => {
    for (const layer of BAND_LAYERS) expect(BAND_GAIN[layer]).toBeLessThan(1);
    expect(Math.min(...Object.values(BAND_GAIN))).toBe(BAND_GAIN.sparkle);
  });
  it("a kept melody plays note n on step n (star high, chimes middle, drum low); the rest rests", () => {
    const line = bandOwnLine([0, 1, 2]);
    expect(line.map((n) => n.sfx)).toEqual(["chimes", "chimes", "drum-tap"]);
    const hits = (step: number) => bandHits(["melody"], step, "mine", [0, 1, 2]);
    expect(hits(0)[0].rate).toBeCloseTo(semitoneRate(STUDIO3_PENTATONIC[4]));
    expect(hits(2)[0].sfx).toBe("drum-tap");
    expect(hits(3)).toEqual([]);
    // "mine" without a kept melody falls back to the valley's tune, never silence.
    expect(bandHits(["melody"], 0, "mine", null)).toEqual(bandHits(["melody"], 0, "valley"));
  });
  it("each layer sounds only as itself", () => {
    for (const layer of BAND_LAYERS) for (let step = 0; step < BAND_STEPS; step++) {
      for (const hit of bandHits([layer as BandLayer], step, "valley")) expect(hit.layer).toBe(layer);
    }
  });
});
