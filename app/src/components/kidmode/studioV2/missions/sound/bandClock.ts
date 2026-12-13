/** Lost Tune uses the Workshop's own decoded instruments. Each band layer
 *  has a distinct sample. The beat clock schedules all parts of one chord
 *  for the same Web Audio instant. */
import { studio3BeatSound, semitoneRate, type Studio3Sfx } from "../../studio3/studio3Sfx";
import type { BandLayer, BandNote, BandTune } from "./bandRules";
import { BAND_LAYERS } from "./bandRules";

/** One loop is eight steps; the Sound Workshop's own step (soundWorkshopModel BEAT_STEP_MS). */
export const BAND_STEPS = 8;
export const BAND_STEP_MS = 320;
/** The show plays the loop this many times, then ends on its own (about ten seconds). */
export const BAND_SHOW_LOOPS = 4;

/** A note: semitones relative to C5, or null for a rest. */
type Line = readonly (number | null)[];

/** The beat knocks on every other step. The G3 bass pluck lands on 1, 4 and 7. */
export const BAND_BEAT: Line = [-5, null, -5, null, -5, null, -5, null];
export const BAND_BASS: Line = [-17, null, null, -17, null, null, -17, null];
/** Sparkles: the chimes high, twice a loop, on steps the melodies leave free. */
export const BAND_SPARKLE: Line = [null, null, null, 12, null, null, null, 16];
/** The two authored melodies (star harp). Both rest on steps 3 and 7, where the sparkles ring. */
export const BAND_MELODIES: Readonly<Record<Exclude<BandTune, "mine">, Line>> = {
  valley: [4, 2, 0, null, 2, -3, 0, null],
  hop: [0, 4, 2, null, 4, 7, 4, null],
};

/** A kept Sound Orbit melody as a line: note n is played on step n (the star harp high, the
 *  chimes in the middle, the drum low, as the Sound Workshop's beat grid plays them); the steps
 *  after its last note rest. */
export function bandOwnLine(notes: readonly BandNote[]) {
  const rows = ["star", "chimes", "drum"] as const;
  return notes.slice(0, BAND_STEPS).map((n) => studio3BeatSound(rows[n]));
}

export interface BandHit { layer: BandLayer; sfx: Studio3Sfx; rate: number; gain: number }

/** How loud each piece plays (linear gain on the rendered clips): the sparkles stay soft. */
export const BAND_GAIN: Readonly<Record<BandLayer, number>> = { beat: 0.8, bass: 0.9, melody: 0.75, sparkle: 0.45 };

const BAND_SAMPLE = {
  beat: { sfx: "drum-2", root: -5 },
  bass: { sfx: "marimba-g4", root: -5 },
  melody: { sfx: "harp-e5-1", root: 4 },
  sparkle: { sfx: "glass-a4-2", root: -3 },
} as const;

/** The pieces that sound (and pulse) on this step: only those turned on; none for a bad step. */
export function bandHits(on: readonly BandLayer[], step: number, tune: BandTune, own: readonly BandNote[] | null = null): BandHit[] {
  if (!Number.isInteger(step) || step < 0 || step >= BAND_STEPS) return [];
  const hits: BandHit[] = [];
  for (const layer of BAND_LAYERS) {
    if (!on.includes(layer)) continue;
    if (layer === "melody" && tune === "mine" && own?.length) {
      const note = bandOwnLine(own)[step];
      if (note) hits.push({ layer, sfx: note.sfx, rate: note.rate, gain: BAND_GAIN.melody });
      continue;
    }
    const line = layer === "beat" ? BAND_BEAT : layer === "bass" ? BAND_BASS : layer === "sparkle" ? BAND_SPARKLE : BAND_MELODIES[tune === "hop" ? "hop" : "valley"];
    const note = line[step];
    if (note == null) continue;
    const { sfx, root } = BAND_SAMPLE[layer];
    hits.push({ layer, sfx, rate: semitoneRate(note - root), gain: BAND_GAIN[layer] });
  }
  return hits;
}

/** The clock: the absolute step `n` (0, 1, 2 … since the band started) is step n % 8 of loop
 *  n / 8. Every piece reads the same n, so they can never fall out of step. */
export function bandStepOf(n: number): number {
  return Number.isInteger(n) && n >= 0 ? n % BAND_STEPS : -1;
}
export function bandLoopOf(n: number): number {
  return Number.isInteger(n) && n >= 0 ? Math.floor(n / BAND_STEPS) : -1;
}

/** How long to wait before step `next`, measured from the band's start (not from the last tick),
 *  so a late timer never pushes the rest of the loop late: the clock does not drift. */
export function bandDelayTo(next: number, startedAt: number, now: number, stepMs = BAND_STEP_MS): number {
  return Math.max(0, startedAt + next * stepMs - now);
}

/** The show's natural end: after BAND_SHOW_LOOPS whole loops. */
export function bandShowOver(n: number): boolean {
  return Number.isInteger(n) && n >= BAND_STEPS * BAND_SHOW_LOOPS;
}
