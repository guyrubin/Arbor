/** B-KID-180: the Studio 3.0 rooms' own sounds. Pre-rendered foley files (Higgsfield
 *  mirelo_text_to_audio, trimmed and peak-normalised to -11 dBFS) played through the
 *  file-based kid sound bank, so the per-child Sound setting, the Kid-Mode-only gate,
 *  the hidden-tab suspend and close-on-exit all apply. No voice: these are foley only.
 *  A spot without a sound keeps the synthesised tap. Provenance: docs/design/kids-studio-3-art.json. */
import type { Studio3RoomId } from "../../../../lib/studio3Art";
import type { GarageOutcome } from "./garageRules";

export const STUDIO3_SFX_BASE = "/audio/kid/studio3-sfx";

export type Studio3Sfx = "curtain" | "page" | "drum-tap" | "chimes" | "splash" | "bush" | "pillow" | "bottle" | "ratchet" | "boing" | "tumble";

/** What each room object sounds like when touched (spot keys from studio3Rooms). */
export const STUDIO3_SPOT_SFX: Readonly<Record<Studio3RoomId, Readonly<Record<string, Studio3Sfx>>>> = {
  toybox: { ball: "boing", crank: "ratchet", mouse: "ratchet", blocks: "tumble", glassShelf: "bottle" },
  story: { stage: "curtain", books: "page", flapbook: "page", boat: "splash", rockboat: "splash" },
  sound: { drum: "drum-tap", drumtoy: "drum-tap", "pad-amber": "drum-tap", "pad-blue": "drum-tap", "pad-violet": "drum-tap", xylophone: "chimes", speakerBox: "chimes", chimes: "chimes", maracas: "chimes" },
  trail: { bush: "bush", canal: "splash", sailboat: "splash", crate: "tumble", barrel: "tumble", bridge: "drum-tap", dome: "chimes" },
  cozy: { window: "chimes", throw: "pillow", shelf: "bottle", calm: "pillow", "cushion-amber": "pillow", "cushion-blue": "pillow", bottles: "bottle", cloud: "pillow", horse: "pillow", teacup: "bottle" },
};

/** Chaos Run: what the rover's landing sounds like (none for a clean jump: the cheer cue carries it). */
export const GARAGE_OUTCOME_SFX: Readonly<Record<GarageOutcome, Studio3Sfx | null>> = {
  short: "tumble", boing: "boing", jump: null, splash: "splash", loop: "boing",
};

/** The wooden bridge knocks low (a plain rate, foley jitter on top). */
export const STUDIO3_SFX_RATE: Readonly<Record<string, number>> = { bridge: 0.82 };

/** Sound Workshop instruments play real notes: equal-tempered semitone steps from the clip's
 *  own pitch, all in one major-pentatonic key (G A C D E, the clip at C), so the pads and the
 *  xylophone always sound right together. Notes are exact (no foley jitter). */
export const STUDIO3_PAD_NOTE: Readonly<Record<string, number>> = { "pad-amber": -5, "pad-blue": 0, "pad-violet": 4 };
/** The xylophone climbs its bars one tap at a time, then starts again at the bottom. */
export const STUDIO3_XYLOPHONE_NOTES: readonly number[] = [-5, -3, 0, 2, 4];
export const STUDIO3_PENTATONIC: readonly number[] = [-5, -3, 0, 2, 4];

export const semitoneRate = (semitones: number): number => 2 ** (semitones / 12);

export interface Studio3SpotSound { sfx: Studio3Sfx; rate: number; pitched: boolean }

/** What one touch of a room object plays: the foley, its rate and whether it is a note.
 *  `tap` counts this object's touches (0 for the first), so an instrument can climb. */
export function studio3SpotSound(room: Studio3RoomId, key: string, tap = 0): Studio3SpotSound | null {
  const sfx = studio3SpotSfx(room, key);
  if (!sfx) return null;
  if (room === "sound" && key in STUDIO3_PAD_NOTE) return { sfx, rate: semitoneRate(STUDIO3_PAD_NOTE[key]), pitched: true };
  if (room === "sound" && key === "xylophone") {
    const n = STUDIO3_XYLOPHONE_NOTES.length;
    return { sfx, rate: semitoneRate(STUDIO3_XYLOPHONE_NOTES[((tap % n) + n) % n]), pitched: true };
  }
  return { sfx, rate: STUDIO3_SFX_RATE[key] ?? 1, pitched: false };
}

/** KS-06 Sound Workshop beat grid: each crew instrument is one of the room's own released clips at
 *  a note of the same pentatonic key (STUDIO3_PENTATONIC), so the grid, the pads and the
 *  xylophone always sound right together. The star harp rings high, the chimes in the middle,
 *  the drum low; nothing new is fetched (studio3RoomSfx("sound") already holds both clips). */
export const STUDIO3_BEAT_SOUND: Readonly<Record<"star" | "chimes" | "drum", { sfx: Studio3Sfx; note: number }>> = {
  star: { sfx: "chimes", note: STUDIO3_PENTATONIC[4] },
  chimes: { sfx: "chimes", note: STUDIO3_PENTATONIC[1] },
  drum: { sfx: "drum-tap", note: STUDIO3_PENTATONIC[0] },
};
export function studio3BeatSound(row: keyof typeof STUDIO3_BEAT_SOUND): Studio3SpotSound {
  const { sfx, note } = STUDIO3_BEAT_SOUND[row];
  return { sfx, rate: semitoneRate(note), pitched: true };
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

/** The foley clips a room fetches: only what its objects play, plus the garage's in the
 *  Toybox (its door opens straight into the garage). */
export function studio3RoomSfx(room: Studio3RoomId): Studio3Sfx[] {
  const own = Object.values(STUDIO3_SPOT_SFX[room] ?? {});
  return [...new Set<Studio3Sfx>(room === "toybox" ? [...own, ...GARAGE_SFX] : own)];
}
