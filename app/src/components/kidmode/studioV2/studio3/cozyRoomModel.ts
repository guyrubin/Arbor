/** KS-08 Cozy World: a room the child changes and comes back to (KS-05-Worlds, KS-Prototype).
 *  Three decorating choices (the board's tray): the lamp on or off, the little lights on or off,
 *  and daytime or evening. Evening is the plate dimmed on pearl (brightness .82), never a navy
 *  night. The guide answers every change with one short line. Nothing here is scored: a room is
 *  never right or wrong. Pure apart from the device-local read/write at the end. */
import type { BowlCreation } from "../games/makers/mendBowl/mendBowlRules";
import type { TextileCreation } from "../games/makers/stitchGarden/stitchGardenRules";
import { validBowl } from "../games/makers/mendBowl/mendBowlRules";
import { validTextile } from "../games/makers/stitchGarden/stitchGardenRules";

export interface CozyRoomState {
  lamp: boolean;
  lights: boolean;
  evening: boolean;
}
export type CozyChange = "lamp" | "lights" | "evening";

/** The board's opening room (KS-Prototype): the lamp on, the little lights off, daytime. */
export const COZY_START: CozyRoomState = { lamp: true, lights: false, evening: false };

/** One choice flips; the others stay as the child left them. */
export function toggleCozy(state: CozyRoomState, change: CozyChange): CozyRoomState {
  return { ...state, [change]: !state[change] };
}

export interface CozyRoomCopy {
  /** The tray's words (KS-Prototype: Lamp, Little lights, Daytime / Evening). */
  lamp: string; lights: string; day: string; evening: string;
  /** The tray's name for the reader. */
  tray: string;
  /** What the guide says after a change, by the choice and its new value. */
  said: Record<CozyChange, { on: string; off: string }>;
  /** The kept creations as they sit in the room. */
  rug: string; bowl: string;
}

/** EN and HE (both first-class). Kid Hebrew stays gender-free toward the child (plural address, never
 *  a singular "you": missionCopyParity); the board's words where it gives them (מנורה · אורות קטנים ·
 *  יום · ערב · איזה נעים כאן · קערה מתוקנת בזהב). */
export function cozyRoomCopy(lang: "en" | "he"): CozyRoomCopy {
  return lang === "he"
    ? {
      lamp: "מנורה", lights: "אורות קטנים", day: "יום", evening: "ערב", tray: "החדר שלי",
      said: {
        lamp: { on: "קליק! המנורה דולקת.", off: "קליק! המנורה כבויה." },
        lights: { on: "איזה נעים כאן.", off: "האורות הקטנים נחים." },
        evening: { on: "עכשיו ערב. רך ושקט.", off: "בוקר טוב, חדר!" },
      },
      rug: "השטיח הרקום שלכם", bowl: "קערה מתוקנת בזהב",
    }
    : {
      lamp: "Lamp", lights: "Little lights", day: "Daytime", evening: "Evening", tray: "My room",
      said: {
        lamp: { on: "Click! The lamp is on.", off: "Click! The lamp is off." },
        lights: { on: "So cozy in here.", off: "The little lights are resting." },
        evening: { on: "Evening now. Soft and quiet.", off: "Good morning, room!" },
      },
      rug: "Your stitched rug", bowl: "Gold-mended bowl",
    };
}

/** The guide's line for a change, read off the room AFTER it. */
export function cozyLine(copy: CozyRoomCopy, change: CozyChange, next: CozyRoomState): string {
  return next[change] ? copy.said[change].on : copy.said[change].off;
}

/** The time chip names where it goes (the board's): "Evening" in the day, "Daytime" in the evening. */
export function cozyTimeLabel(copy: CozyRoomCopy, state: CozyRoomState): string {
  return state.evening ? copy.day : copy.evening;
}

/* ── the kept creations in the room (read-only, existing saved kinds) ───────────────────────────
 * KS-05-Worlds KS-08 / KS-09: "the cloth you stitch becomes the rug" (textile kind shipped) and
 * "your gold-mended bowl sits on the shelf" (bowl kind shipped). The window would show the year the
 * child chose, but Weather Maker (season-dial) keeps nothing: no saved kind holds a season, so the
 * window always shows the plate's own view. Without a kept creation the room is the plain plate. */
export interface CozyKept { rug: TextileCreation | null; bowl: BowlCreation | null }
export function cozyKept(creations: readonly { kind: string }[]): CozyKept {
  const rug = creations.find((c) => c.kind === "textile");
  const bowl = creations.find((c) => c.kind === "bowl");
  return { rug: rug && validTextile(rug) ? rug : null, bowl: bowl && validBowl(bowl) ? bowl : null };
}

/* ── the room the child left (device-local, per child) ──────────────────────────────────────────
 * Like the per-child Sound setting (audio/kidAudio, arbor.kid.readAloud.muted.<childId>): a UI
 * choice on this device, never synced and never a creation (nothing to export). The child id is
 * the key's last dot segment, so deleting that child sweeps it (lib/childLocalState). Only the three
 * choices are kept; "Keep my room" (a saved room snapshot) is the board's gated P2 and not built. */
export const cozyRoomKey = (childId: string) => `arbor.kids.cozyRoom.${childId}`;

/** A saved room, checked (an old or broken value gives the opening room). Pure. */
export function decodeCozyRoom(raw: string | null): CozyRoomState {
  if (!raw) return COZY_START;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof CozyRoomState, unknown>>;
    if (!v || typeof v !== "object" || typeof v.lamp !== "boolean" || typeof v.lights !== "boolean" || typeof v.evening !== "boolean") return COZY_START;
    return { lamp: v.lamp, lights: v.lights, evening: v.evening };
  } catch { return COZY_START; }
}
export function encodeCozyRoom(s: CozyRoomState): string {
  return JSON.stringify({ lamp: s.lamp, lights: s.lights, evening: s.evening });
}
export function readCozyRoom(childId: string): CozyRoomState {
  try { return decodeCozyRoom(globalThis.localStorage?.getItem(cozyRoomKey(childId)) ?? null); } catch { return COZY_START; }
}
export function writeCozyRoom(childId: string, s: CozyRoomState): void {
  try { globalThis.localStorage?.setItem(cozyRoomKey(childId), encodeCozyRoom(s)); } catch { /* storage blocked: the room lives for this visit */ }
}
