/** Kids Studio 3.0: the five places of the valley and what each object in a room does.
 *  A room joins EXISTING activities (studioCatalog ids) into one picture; nothing here is a
 *  new game except Chaos Garage. Coordinates are percentages of the room plate
 *  (lib/studio3Art STUDIO3_ROOM_PLATES): x is the object's centre, y its foot line. */
import type { AgedChild } from "../../../../lib/age/forChild";
import type { Studio3RoomId, Studio3ToyId } from "../../../../lib/studio3Art";
import { studioActivityFits, type StudioActivityId, type StudioLanguage } from "../studioCatalog";

export type Studio3Target =
  | { kind: "activity"; id: StudioActivityId }
  | { kind: "chaosGarage" }
  | { kind: "books" }
  /** A toy that only reacts (the room rewards curiosity before navigation). */
  | { kind: "toy" };

export interface Studio3Spot {
  key: string;
  /** Sprite drawn on the plate; a zone without one is a part of the picture itself. */
  toy?: Studio3ToyId;
  x: number; y: number;
  /** Sprite height, or the zone's height, in % of the plate height. */
  h: number;
  /** Zone width in % of the plate width (zones only). */
  w?: number;
  reaction: "bounce" | "wobble" | "topple" | "run" | "spin" | "glow";
  target: Studio3Target;
}

export const STUDIO3_ROOM_ORDER: readonly Studio3RoomId[] = ["toybox", "story", "sound", "trail", "cozy"];

export const STUDIO3_ROOMS: Record<Studio3RoomId, readonly Studio3Spot[]> = {
  toybox: [
    { key: "ball", toy: "ball", x: 30, y: 93, h: 15, reaction: "bounce", target: { kind: "toy" } },
    { key: "blocks", toy: "blocks", x: 45, y: 84, h: 27, reaction: "topple", target: { kind: "activity", id: "tiny-builders" } },
    { key: "mouse", toy: "mouse", x: 62, y: 92, h: 11, reaction: "run", target: { kind: "activity", id: "windup-race" } },
    { key: "jack", toy: "jack", x: 29, y: 18.6, h: 16, reaction: "wobble", target: { kind: "activity", id: "maker-desk" } },
    { key: "crank", toy: "crank", x: 52, y: 18.6, h: 15, reaction: "spin", target: { kind: "activity", id: "crank-works" } },
    { key: "chaosGarage", x: 93.2, y: 64, w: 11.6, h: 46, reaction: "glow", target: { kind: "chaosGarage" } },
  ],
  story: [
    { key: "stage", x: 49, y: 64, w: 30, h: 38, reaction: "glow", target: { kind: "activity", id: "feelings-forest" } },
    { key: "clay", x: 22, y: 78, w: 14, h: 40, reaction: "glow", target: { kind: "activity", id: "clay-theatre" } },
    { key: "boat", x: 80, y: 78, w: 14, h: 40, reaction: "glow", target: { kind: "activity", id: "paper-boat" } },
    { key: "books", x: 49, y: 92, w: 40, h: 14, reaction: "glow", target: { kind: "books" } },
  ],
  sound: [
    { key: "pad-amber", x: 32, y: 86, w: 11, h: 8, reaction: "bounce", target: { kind: "toy" } },
    { key: "pad-blue", x: 50, y: 87, w: 11, h: 8, reaction: "bounce", target: { kind: "toy" } },
    { key: "pad-violet", x: 70, y: 87, w: 11, h: 8, reaction: "bounce", target: { kind: "toy" } },
    { key: "drum", x: 51, y: 74, w: 18, h: 10, reaction: "glow", target: { kind: "activity", id: "rhythm-garden" } },
  ],
  trail: [
    { key: "bush", x: 43, y: 56, w: 9, h: 15, reaction: "wobble", target: { kind: "activity", id: "memory" } },
    { key: "crate", x: 55.5, y: 63, w: 6, h: 10, reaction: "wobble", target: { kind: "activity", id: "puzzle" } },
    { key: "barrel", x: 68, y: 61, w: 5, h: 9, reaction: "wobble", target: { kind: "activity", id: "pattern" } },
    { key: "canal", x: 55, y: 96, w: 40, h: 18, reaction: "glow", target: { kind: "activity", id: "river-rescue" } },
    { key: "bridge", x: 21, y: 66, w: 16, h: 10, reaction: "glow", target: { kind: "activity", id: "sneak" } },
    { key: "path", x: 62, y: 40, w: 16, h: 8, reaction: "glow", target: { kind: "activity", id: "fox-trail" } },
    { key: "dome", x: 88, y: 38, w: 14, h: 16, reaction: "glow", target: { kind: "activity", id: "ice-age-friend" } },
  ],
  cozy: [
    { key: "cushion-amber", x: 32, y: 67, w: 15, h: 10, reaction: "bounce", target: { kind: "activity", id: "calm-builder" } },
    { key: "cushion-blue", x: 68, y: 67, w: 15, h: 10, reaction: "bounce", target: { kind: "activity", id: "stitch-garden" } },
    { key: "cushion-teal", x: 25, y: 86, w: 18, h: 13, reaction: "bounce", target: { kind: "activity", id: "mend-bowl" } },
    { key: "cushion-white", x: 73, y: 88, w: 18, h: 13, reaction: "bounce", target: { kind: "activity", id: "season-dial" } },
    { key: "table", x: 50, y: 74, w: 14, h: 12, reaction: "glow", target: { kind: "activity", id: "bottle-lab" } },
  ],
};

/** The objects this child may use: an activity the catalogue would not offer (age, language,
 *  the Sneak switch) is left out of the picture, never shown locked. */
export function studio3Spots(room: Studio3RoomId, child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): Studio3Spot[] {
  return STUDIO3_ROOMS[room].filter((s) => s.target.kind !== "activity" || studioActivityFits(s.target.id, child, lang, now, options));
}

/** The room a Studio activity lives in on the valley (Back from a game returns there). */
export function studio3RoomForActivity(id: string): Studio3RoomId | null {
  for (const room of STUDIO3_ROOM_ORDER) if (STUDIO3_ROOMS[room].some((s) => s.target.kind === "activity" && s.target.id === id)) return room;
  return null;
}
export function isStudio3Room(id: unknown): id is Studio3RoomId {
  return typeof id === "string" && (STUDIO3_ROOM_ORDER as readonly string[]).includes(id);
}
