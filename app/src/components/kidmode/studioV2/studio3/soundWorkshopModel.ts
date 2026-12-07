/** KS-06 Sound Workshop: the room is the instrument (KS-05-Worlds, KS-Prototype). A 3 × 8 beat
 *  grid, one row per crew instrument (the orbit-instruments-v2 star harp, chimes and drum), a
 *  playhead the child can see stepping every 320 ms, a bounded "Mix it up", and a tempo choice
 *  for ages 5–8 only. Pure: no clock, no storage, no sound (SoundWorkshop draws and plays it).
 *  Nothing here is scored: a beat is never right or wrong. */
import { NEXT_GAME_COPY } from "../../../../lib/i18nGameNext";

/** The crew instruments, top to bottom (their order on the orbit-instruments-v2 sheet: 0, 1, 2). */
export const BEAT_ROWS = ["star", "chimes", "drum"] as const;
export type BeatRow = typeof BEAT_ROWS[number];
export const BEAT_STEPS = 8;
/** The board's step (rhythm-garden's step rules, KS-05-Worlds "320 ms steps"). */
export const BEAT_STEP_MS = 320;
/** Ages 5–8 may choose the speed (slow · flowing · bouncy); everyone else plays at 320 ms. */
export const BEAT_TEMPOS = [480, 320, 240] as const;
export type BeatTempo = typeof BEAT_TEMPOS[number];
export const BEAT_TEMPO_FROM_MONTHS = 60;
export const BEAT_TEMPO_UNTIL_MONTHS = 108;

/** One row per instrument, eight steps each; true is a hit. */
export type BeatGrid = readonly (readonly boolean[])[];

/** The board's opening beat (KS-Prototype): something to hear on the first Play. */
export const BEAT_START: BeatGrid = [
  [1, 0, 0, 0, 1, 0, 0, 0],
  [0, 0, 1, 0, 0, 0, 1, 0],
  [1, 0, 1, 1, 0, 1, 0, 1],
].map((row) => row.map(Boolean));

export function validBeat(grid: unknown): grid is BeatGrid {
  return Array.isArray(grid) && grid.length === BEAT_ROWS.length
    && grid.every((row) => Array.isArray(row) && row.length === BEAT_STEPS && row.every((v) => typeof v === "boolean"));
}

/** Tap one pad: it turns on or off. Out-of-range taps change nothing (the same grid comes back). */
export function toggleBeat(grid: BeatGrid, row: number, step: number): BeatGrid {
  if (!Number.isInteger(row) || !Number.isInteger(step) || row < 0 || row >= grid.length || step < 0 || step >= BEAT_STEPS) return grid;
  return grid.map((cells, r) => r === row ? cells.map((on, s) => s === step ? !on : on) : cells);
}

/** The playhead: -1 is stopped; Play starts at step 0 and each tick moves one step, round the loop. */
export const BEAT_STOPPED = -1;
export function nextBeatStep(step: number): number {
  if (!Number.isInteger(step) || step < 0) return 0;
  return (step + 1) % BEAT_STEPS;
}

/** The instruments that sound (and jump) on this step; none while stopped. */
export function beatHits(grid: BeatGrid, step: number): BeatRow[] {
  if (!Number.isInteger(step) || step < 0 || step >= BEAT_STEPS) return [];
  return BEAT_ROWS.filter((_, r) => !!grid[r]?.[step]);
}

/** "Mix it up" (KS-Prototype remix): the board's fixed rule seeds a new grid from how many
 *  star-harp hits there are, so it is bounded and repeatable: every row gets exactly two hits,
 *  never a wall of sound and never an empty row. `turn` (how many times the child has mixed)
 *  moves the seed on, so pressing again keeps changing the beat (the board's rule alone settles
 *  on one grid after the first press). */
export function remixBeat(grid: BeatGrid, turn = 0): BeatGrid {
  const seed = ((grid[0]?.filter(Boolean).length ?? 0) + 1 + (Number.isInteger(turn) && turn > 0 ? turn : 0)) % 4;
  return BEAT_ROWS.map((_, r) => Array.from({ length: BEAT_STEPS }, (_, s) => (s * 3 + r * 5 + seed) % 4 === 0));
}

/** The board: "tempo control for 5–8". Unknown age → no control (the plain 320 ms beat). */
export function beatTempoOffered(months: number | null): boolean {
  return typeof months === "number" && Number.isFinite(months) && months >= BEAT_TEMPO_FROM_MONTHS && months < BEAT_TEMPO_UNTIL_MONTHS;
}

/** The step the playhead uses: the chosen speed where the control is offered, else 320 ms. */
export function beatStepMs(tempo: number, offered: boolean): number {
  return offered && (BEAT_TEMPOS as readonly number[]).includes(tempo) ? tempo : BEAT_STEP_MS;
}

/** The room's own objects that are also crew instruments: a tap on them makes that card jump too
 *  (KS-Prototype floor pads: the picture moves even with Sound off). */
export const BEAT_SPOT_ROW: Readonly<Record<string, BeatRow>> = {
  "pad-amber": "star", "pad-violet": "chimes", "pad-blue": "drum", chimes: "chimes", drumtoy: "drum", drum: "drum",
};

/** "Keep my beat" (KS-05-Worlds: Proposed) is not offered. The board allows it only through the
 *  existing music-save vocabulary; the saved kinds cannot hold this grid (a melody is one note per
 *  step with no rests at 500/760/1000 ms; a dance is Hero Band moves), and each kind is one saved
 *  doc per child, so writing a beat there would replace the child's own Rhythm Garden tune or Hero
 *  Band dance. A Keep button that saved nothing would be a false save receipt. */
export const BEAT_KEEP_OFFERED = false;

export interface SoundWorkshopCopy {
  /** The instruments' names (the board's EN/HE). */
  names: Readonly<Record<BeatRow, string>>;
  play: string; stop: string; remix: string;
  /** Sound off: the chip under the grid. */
  soundOff: string;
  /** The tempo group's name and its three speeds (ages 5–8). */
  speed: string; speeds: Readonly<Record<BeatTempo, string>>;
  /** The grid's name for a screen reader. */
  grid: string;
  /** One pad: "Star harp 3". */
  pad: (name: string, step: number) => string;
}

export function soundWorkshopCopy(lang: "en" | "he"): SoundWorkshopCopy {
  const next = NEXT_GAME_COPY[lang];
  const speeds = { 480: next.slow, 320: next.flowing, 240: next.bouncy } as const;
  // Kid Hebrew stays gender-free: the board's verbs as infinitives (לנגן · לערבב · לעצור).
  return lang === "he"
    ? { names: { star: "נבל כוכב", chimes: "פעמונים", drum: "תוף" }, play: "לנגן", stop: "לעצור", remix: "לערבב",
      soundOff: "בלי צליל · התמונות זזות", speed: "מהירות הקצב", speeds, grid: "הקצב שלי", pad: (name, step) => `${name} ${step}` }
    : { names: { star: "Star harp", chimes: "Chimes", drum: "Drum" }, play: "Play", stop: "Stop", remix: "Mix it up",
      soundOff: "Sound off · pictures move instead", speed: "Beat speed", speeds, grid: "My beat", pad: (name, step) => `${name} ${step}` };
}

/** The strums still waiting to sound (a second chimes hit on one step plays BEAT_STRUM_MS later).
 *  Every pending one is cleared together on Stop and when the tray unmounts, so no strum sounds
 *  after the beat has stopped (a fast tempo can leave more than one waiting). */
export interface PendingStrums {
  later: (play: () => void, ms: number) => void;
  clear: () => void;
  readonly size: number;
}
export function pendingStrums(): PendingStrums {
  const ids = new Set<ReturnType<typeof setTimeout>>();
  return {
    later(play, ms) {
      const id = setTimeout(() => { ids.delete(id); play(); }, ms);
      ids.add(id);
    },
    clear() { for (const id of ids) clearTimeout(id); ids.clear(); },
    get size() { return ids.size; },
  };
}
