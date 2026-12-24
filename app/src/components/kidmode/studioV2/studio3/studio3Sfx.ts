/** Studio 3 room materials. The manifest contains the original recordings plus
 *  short offline renders, all played on the shared, child-gated sound bank.
 *  Provenance and release status: docs/design/kids-studio-3-art.json. */
import { BEAT_SPOT_ROW, type BeatRow } from "./soundWorkshopModel";
import type { Studio3RoomId } from "../../../../lib/studio3Art";
import type { GarageOutcome } from "./garageRules";

export const STUDIO3_SFX_BASE = "/audio/kid/studio3-sfx";

type Take = 1 | 2 | 3;
export type Studio3Sfx = "curtain" | "splash" | "bush" | "bottle" | "ratchet" | "boing" | "tumble"
  | "marimba-c5" | "marimba-g4" | "bell-d5" | `${"harp-e5" | "glass-a4" | "drum" | "wood" | "page" | "pillow"}-${Take}`;

/** The pad and its sequencer row play the same instrument. Each recording
 *  already has its intended pitch. Leave some headroom for chords. */
export const STUDIO3_BEAT_SOUND = {
  star:   { takes: ["harp-e5-1", "harp-e5-2", "harp-e5-3"], gain: 0.68 },
  chimes: { takes: ["glass-a4-1", "glass-a4-2", "glass-a4-3"], gain: 0.66 },
  drum:   { takes: ["drum-1", "drum-2", "drum-3"], gain: 0.82 },
} as const satisfies Record<BeatRow, { takes: readonly Studio3Sfx[]; gain: number }>;

export interface Studio3SpotSound { sfx: Studio3Sfx; rate: number; pitched: boolean; gain?: number }
export function studio3BeatSound(row: BeatRow, hit = 0): Studio3SpotSound {
  const { takes, gain } = STUDIO3_BEAT_SOUND[row];
  return { sfx: takes[hit % takes.length], rate: 1, pitched: true, gain };
}

const instrumentSpots = Object.fromEntries(Object.entries(BEAT_SPOT_ROW).map(([key, row]) => [key, studio3BeatSound(row).sfx]));

/** The room only decodes its own objects. Each material can answer without a generic tap. */
export const STUDIO3_SPOT_SFX: Readonly<Record<Studio3RoomId, Readonly<Record<string, Studio3Sfx>>>> = {
  toybox: { ball: "boing", crank: "ratchet", mouse: "ratchet", blocks: "tumble", glassShelf: "bottle", jack: "wood-1", magnifier: "marimba-c5", tiptoe: "wood-1" },
  story: { stage: "curtain", books: "page-1", flapbook: "page-2", boat: "splash", rockboat: "wood-2", clay: "pillow-3", feltCrown: "pillow-1" },
  sound: { ...instrumentSpots, xylophone: "marimba-c5", speakerBox: "bell-d5", maracas: "page-3" },
  trail: { bush: "bush", canal: "splash", sailboat: "splash", crate: "wood-2", barrel: "wood-3", butterfly: "glass-a4-2", magnifier: "marimba-g4", bridge: "wood-1", dome: "bell-d5" },
  cozy: { window: "marimba-g4", throw: "pillow-1", shelf: "bottle", calm: "pillow-3", "cushion-amber": "pillow-1", "cushion-blue": "pillow-2",
    bottles: "bottle", cloud: "pillow-3", horse: "wood-2", teacup: "glass-a4-1" },
};

/** Chaos Run: what the rover's landing sounds like (none for a clean jump: the cheer cue carries it). */
export const GARAGE_OUTCOME_SFX: Readonly<Record<GarageOutcome, Studio3Sfx | null>> = {
  short: "tumble", boing: "boing", jump: null, splash: "splash", loop: "boing",
};

/** The wooden bridge and the Toybox picture frame knock low (a plain rate, foley jitter on top). */
export const STUDIO3_SFX_RATE: Readonly<Record<string, number>> = { bridge: 0.82, tiptoe: 0.82 };

/** The xylophone climbs the five bars of G A C D E. Its sample is already C5. */
export const STUDIO3_PENTATONIC: readonly number[] = [-5, -3, 0, 2, 4];
export const STUDIO3_XYLOPHONE_NOTES = STUDIO3_PENTATONIC;
export const semitoneRate = (semitones: number): number => 2 ** (semitones / 12);

/** What one touch of a room object plays: the foley, its rate and whether it is a note.
 *  `tap` counts this object's touches (0 for the first), so an instrument can climb. */
export function studio3SpotSound(room: Studio3RoomId, key: string, tap = 0): Studio3SpotSound | null {
  const sfx = studio3SpotSfx(room, key);
  if (!sfx) return null;
  if (room === "sound" && BEAT_SPOT_ROW[key]) return studio3BeatSound(BEAT_SPOT_ROW[key], tap);
  if (room === "sound" && key === "xylophone") {
    const n = STUDIO3_XYLOPHONE_NOTES.length;
    return { sfx, rate: semitoneRate(STUDIO3_XYLOPHONE_NOTES[((tap % n) + n) % n]), pitched: true };
  }
  return { sfx, rate: STUDIO3_SFX_RATE[key] ?? 1, pitched: false };
}

export function studio3SpotSfx(room: Studio3RoomId, key: string): Studio3Sfx | null {
  return STUDIO3_SPOT_SFX[room]?.[key] ?? null;
}

/** G1: the garage plate's objects (keys from ChaosGarage GARAGE_SPOTS). Only clips the garage
 *  already loads (ratchet, tumble, boing), so the Toybox fetches nothing new. The window keeps the tap. */
export const GARAGE_SPOT_SFX: Readonly<Record<string, Studio3Sfx>> = {
  rollDoor: "ratchet", toolBoard: "ratchet", partBins: "tumble", benchDrawer: "tumble", hangingPlant: "boing",
};
/** The bench drawer's spare spring. */
export const GARAGE_SPRING_SFX: Studio3Sfx = "boing";

/** The garage's own clips (wind-up ratchet, the run outcomes and the plate's objects). */
export const GARAGE_SFX: readonly Studio3Sfx[] = [...new Set<Studio3Sfx>(["ratchet", ...Object.values(GARAGE_OUTCOME_SFX).filter((s): s is Studio3Sfx => !!s), ...Object.values(GARAGE_SPOT_SFX), GARAGE_SPRING_SFX])];

/** Optional musical signatures from the listening study. Seconds from a
 *  single Web Audio start time, sound, relative gain. Never play on entry. */
type CueNote = readonly [at: number, id: Studio3Sfx, gain: number];
export const ROOM_CUE_PART = "room-cue";
export const ROOM_CUES: Readonly<Record<Studio3RoomId, readonly CueNote[]>> = {
  toybox: [[0, "wood-1", .85], [.144, "wood-2", .74], [.32, "wood-3", .9], [.48, "marimba-g4", .7], [.64, "marimba-c5", .7]],
  story: [[0, "page-1", .72], [.155, "marimba-g4", .74], [.42, "marimba-c5", .72], [.725, "harp-e5-1", .69]],
  sound: [[0, "drum-2", .9], [0, "marimba-g4", .7], [.32, "glass-a4-1", .75], [.48, "drum-1", .6],
    [.64, "marimba-c5", .82], [.8, "bell-d5", .6], [.96, "harp-e5-1", .75]],
  trail: [[0, "wood-1", .9], [.26, "wood-2", .84], [.69, "marimba-g4", .72], [.85, "glass-a4-2", .9]],
  cozy: [[0, "pillow-3", .9], [.24, "harp-e5-1", .45], [.58, "marimba-c5", .55], [.99, "marimba-g4", .5]],
};

/** The foley clips a room fetches: only what its objects play, plus the garage's in the
 *  Toybox (its door opens straight into the garage). */
export function studio3RoomSfx(room: Studio3RoomId): Studio3Sfx[] {
  const own = Object.values(STUDIO3_SPOT_SFX[room] ?? {});
  for (const [, clip] of ROOM_CUES[room]) own.push(clip);
  if (room === "toybox") own.push(...GARAGE_SFX);
  if (room === "sound") {
    for (const voice of Object.values(STUDIO3_BEAT_SOUND)) own.push(...voice.takes);
  }
  return [...new Set(own)];
}
