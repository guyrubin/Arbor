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
  toybox: { ball: "boing", crank: "ratchet", mouse: "ratchet", blocks: "tumble" },
  story: { stage: "curtain", books: "page", flapbook: "page", boat: "splash", rockboat: "splash" },
  sound: { drum: "drum-tap", drumtoy: "drum-tap", "pad-amber": "drum-tap", "pad-blue": "drum-tap", "pad-violet": "drum-tap", chimes: "chimes", maracas: "chimes" },
  trail: { bush: "bush", canal: "splash", sailboat: "splash", crate: "tumble", barrel: "tumble", bridge: "drum-tap", dome: "chimes" },
  cozy: { "cushion-amber": "pillow", "cushion-blue": "pillow", "cushion-teal": "pillow", "cushion-white": "pillow", cloud: "pillow", horse: "pillow", table: "bottle", teacup: "bottle" },
};

/** Chaos Run: what the rover's landing sounds like (none for a clean jump: the cheer cue carries it). */
export const GARAGE_OUTCOME_SFX: Readonly<Record<GarageOutcome, Studio3Sfx | null>> = {
  short: "tumble", boing: "boing", jump: null, splash: "splash", loop: "boing",
};

/** Room pads play the drum at three pitches (amber low, blue middle, violet high); the
 *  wooden bridge knocks low. */
export const STUDIO3_SFX_RATE: Readonly<Record<string, number>> = { "pad-amber": 0.84, "pad-blue": 1, "pad-violet": 1.19, bridge: 0.82 };

export function studio3SpotSfx(room: Studio3RoomId, key: string): Studio3Sfx | null {
  return STUDIO3_SPOT_SFX[room]?.[key] ?? null;
}
