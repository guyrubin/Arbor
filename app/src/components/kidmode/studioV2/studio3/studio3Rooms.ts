/** Kids Studio 3.0: the five places of the valley and what each object in a room does.
 *  A room joins EXISTING activities (studioCatalog ids) into one picture; nothing here is a
 *  new game except Chaos Garage. Coordinates are percentages of the room plate
 *  (lib/studio3Art STUDIO3_ROOM_PLATES): x is the object's centre, y its foot line. */
import type { AgedChild } from "../../../../lib/age/forChild";
import type { Studio3RoomId, Studio3SpriteId, Studio3ToyId } from "../../../../lib/studio3Art";
import { studioActivityFits, type StudioActivityId, type StudioLanguage } from "../studioCatalog";

export type Studio3Target =
  | { kind: "activity"; id: StudioActivityId }
  | { kind: "chaosGarage" }
  | { kind: "books" }
  /** KS-05 Story Stage (KIDS-07): the puppet theatre opens the prop stage (StoryStage). The
   *  theatre's shipped activity (Story Theater) is the stage's "Watch a story" door: it still
   *  lives in this room, through this object (the All games sheet and Back agree). */
  | { kind: "storyStage"; watch: StudioActivityId }
  /** A toy that only reacts (the room rewards curiosity before navigation). */
  | { kind: "toy" };

export interface Studio3Spot {
  key: string;
  /** Sprite drawn on the plate; a zone without one is a part of the picture itself. */
  toy?: Studio3ToyId;
  /** A looping toy (4x4 sheet) drawn on the plate instead of a still sprite (rooms v2). */
  sprite?: Studio3SpriteId;
  x: number; y: number;
  /** Sprite height, or the zone's height, in % of the plate height. */
  h: number;
  /** Zone width in % of the plate width (zones only). */
  w?: number;
  /** A zone that shows a picture of its own over the plate (lib/studio3Art): the Toybox's glass
   *  shelf stands Bottle Lab's own glass discs on the window sill (A2-11). */
  decor?: "glassDiscs";
  reaction: "bounce" | "wobble" | "topple" | "run" | "spin" | "glow";
  target: Studio3Target;
}

export const STUDIO3_ROOM_ORDER: readonly Studio3RoomId[] = ["toybox", "story", "sound", "trail", "cozy"];

export const STUDIO3_ROOMS: Record<Studio3RoomId, readonly Studio3Spot[]> = {
  toybox: [
    { key: "ball", toy: "ball", x: 35, y: 93, h: 15, reaction: "bounce", target: { kind: "toy" } },
    { key: "blocks", toy: "blocks", x: 45, y: 84, h: 27, reaction: "topple", target: { kind: "activity", id: "tiny-builders" } },
    { key: "mouse", toy: "mouse", x: 62, y: 92, h: 11, reaction: "run", target: { kind: "activity", id: "windup-race" } },
    { key: "jack", toy: "jack", x: 29, y: 18.6, h: 16, reaction: "wobble", target: { kind: "activity", id: "maker-desk" } },
    { key: "crank", toy: "crank", x: 52, y: 18.6, h: 15, reaction: "spin", target: { kind: "activity", id: "crank-works" } },
    // A2-11 (Guy, 7 Dec 2026): Bottle Lab moved off the Cozy table to a glass shelf here: the
    // window sill in front of the glass, where Bottle Lab's own tinted glass discs stand.
    { key: "glassShelf", decor: "glassDiscs", x: 21, y: 56.5, w: 13, h: 13, reaction: "glow", target: { kind: "activity", id: "bottle-lab" } },
    { key: "chaosGarage", x: 93.2, y: 64, w: 11.6, h: 46, reaction: "glow", target: { kind: "chaosGarage" } },
  ],
  // Rooms v2 (B-KID-180): coordinates measured on the rooms-v2 plates (1600 x 893).
  // The room guide (image + speech bubble) stands in a bottom corner: bottom-left in English,
  // bottom-right in Hebrew (the picture never mirrors). Drawn toys and Play pins keep out of
  // both corner bands (x <= 30 % or >= 70 %, below 85 % of the plate); studio3Rooms.test.ts.
  story: [
    // KIDS-07 (Guy: Story Stage is the first new room mechanic): the puppet theatre opens the prop
    // stage, and Story Theater (feelings-forest), the theatre's shipped game, is the stage's
    // "Watch a story" door (KS-05: read or watch, then put props on the stage). Same object, same place.
    { key: "stage", x: 50, y: 69, w: 28, h: 46, reaction: "glow", target: { kind: "storyStage", watch: "feelings-forest" } },
    { key: "clay", x: 13, y: 76, w: 22, h: 22, reaction: "glow", target: { kind: "activity", id: "clay-theatre" } },
    { key: "boat", x: 83, y: 81, w: 28, h: 14, reaction: "glow", target: { kind: "activity", id: "paper-boat" } },
    { key: "books", x: 50, y: 92, w: 64, h: 14, reaction: "glow", target: { kind: "books" } },
    { key: "flapbook", sprite: "book", x: 27, y: 78, h: 13, reaction: "bounce", target: { kind: "toy" } },
    { key: "rockboat", sprite: "rockboat", x: 34, y: 78, h: 13, reaction: "wobble", target: { kind: "toy" } },
    { key: "feltCrown", toy: "feltCrown", x: 30, y: 63, h: 8, reaction: "spin", target: { kind: "toy" } },
  ],
  sound: [
    { key: "pad-amber", x: 25.5, y: 89, w: 22, h: 9, reaction: "bounce", target: { kind: "toy" } },
    { key: "pad-blue", x: 50, y: 89, w: 22, h: 9, reaction: "bounce", target: { kind: "toy" } },
    { key: "pad-violet", x: 74.5, y: 89, w: 22, h: 9, reaction: "bounce", target: { kind: "toy" } },
    { key: "drum", x: 50, y: 78, w: 19, h: 30, reaction: "glow", target: { kind: "activity", id: "rhythm-garden" } },
    // Guy, 2 Dec 2026 (decision 4): Sound Explorer lives in the Sound Workshop, behind the speaker.
    { key: "speakerBox", x: 8.8, y: 81, w: 12, h: 27, reaction: "glow", target: { kind: "activity", id: "sound-explorer" } },
    { key: "xylophone", x: 24.5, y: 50, w: 19, h: 17, reaction: "wobble", target: { kind: "toy" } },
    { key: "drumtoy", sprite: "drum", x: 72, y: 79, h: 14, reaction: "bounce", target: { kind: "toy" } },
    { key: "chimes", sprite: "chimes", x: 6, y: 36, h: 26, reaction: "wobble", target: { kind: "toy" } },
    { key: "maracas", toy: "maracas", x: 83, y: 56, h: 11, reaction: "wobble", target: { kind: "toy" } },
  ],
  trail: [
    { key: "bush", x: 20, y: 66, w: 26, h: 40, reaction: "wobble", target: { kind: "activity", id: "memory" } },
    { key: "crate", x: 41, y: 65, w: 9, h: 10, reaction: "wobble", target: { kind: "activity", id: "puzzle" } },
    { key: "barrel", x: 47.5, y: 63, w: 6, h: 12, reaction: "wobble", target: { kind: "activity", id: "pattern" } },
    { key: "canal", x: 66, y: 100, w: 42, h: 16, reaction: "glow", target: { kind: "activity", id: "river-rescue" } },
    { key: "bridge", x: 30, y: 92, w: 30, h: 20, reaction: "glow", target: { kind: "activity", id: "sneak" } },
    { key: "path", x: 58, y: 66, w: 14, h: 28, reaction: "glow", target: { kind: "activity", id: "fox-trail" } },
    { key: "dome", x: 89, y: 29, w: 14, h: 18, reaction: "glow", target: { kind: "activity", id: "ice-age-friend" } },
    { key: "butterfly", sprite: "butterfly", x: 70, y: 40, h: 13, reaction: "bounce", target: { kind: "toy" } },
    { key: "sailboat", sprite: "sailboat", x: 86, y: 82, h: 12, reaction: "wobble", target: { kind: "toy" } },
    { key: "magnifier", toy: "magnifier", x: 76, y: 74, h: 10, reaction: "spin", target: { kind: "toy" } },
  ],
  cozy: [
    // A2-11 (Guy, 7 Dec 2026; KS-05-Worlds KS-08 "makers open from objects"): the room's own
    // objects open the makers, replacing the four coloured cushions as doors. The window opens
    // Weather Maker; the white cushion with its stitched throw opens Stitch Garden (the kept cloth
    // lies at its foot as the rug); the wall shelf opens Mend the Bowl (the kept bowl sits on it).
    // The plate draws no calm stones, so Calm Builder opens from the teal cushion it already
    // draws (a cushion is the first thing of a Calm Builder corner). Bottle Lab moved to the Toybox.
    { key: "window", x: 50, y: 58, w: 22, h: 40, reaction: "glow", target: { kind: "activity", id: "season-dial" } },
    { key: "cushion-blue", x: 69, y: 74, w: 21, h: 10, reaction: "bounce", target: { kind: "toy" } },
    // The blue cushion is listed before the throw so the Stitch Garden door draws above it where they meet.
    { key: "throw", x: 75, y: 93, w: 28, h: 22, reaction: "bounce", target: { kind: "activity", id: "stitch-garden" } },
    { key: "shelf", x: 30, y: 55, w: 12, h: 14, reaction: "wobble", target: { kind: "activity", id: "mend-bowl" } },
    { key: "calm", x: 22, y: 91, w: 26, h: 18, reaction: "bounce", target: { kind: "activity", id: "calm-builder" } },
    { key: "cushion-amber", x: 30.5, y: 74, w: 20, h: 10, reaction: "bounce", target: { kind: "toy" } },
    // A2-12: the plate still draws three bottles on the little table. They are a toy (they clink and
    // say a line), not a door: Bottle Lab lives on the Toybox's glass shelf (A2-11). The zone traces
    // the bottles only, between the window's foot (58 %) and the table top, clear of every maker door.
    { key: "bottles", x: 50.2, y: 72, w: 10.4, h: 13, reaction: "wobble", target: { kind: "toy" } },
    { key: "cloud", sprite: "cloud", x: 14, y: 42, h: 18, reaction: "bounce", target: { kind: "toy" } },
    { key: "horse", sprite: "horse", x: 40, y: 89, h: 12, reaction: "wobble", target: { kind: "toy" } },
    { key: "teacup", toy: "teacup", x: 42.7, y: 71, h: 8, reaction: "wobble", target: { kind: "toy" } },
  ],
};

/** The Studio activities an object leads to: its own game, or the stage's Watch a story door. */
export function studio3SpotActivities(s: Studio3Spot): StudioActivityId[] {
  return s.target.kind === "activity" ? [s.target.id] : s.target.kind === "storyStage" ? [s.target.watch] : [];
}

/** The objects this child may use: an activity the catalogue would not offer (age, language,
 *  the Sneak switch) is left out of the picture, never shown locked. */
export function studio3Spots(room: Studio3RoomId, child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): Studio3Spot[] {
  return STUDIO3_ROOMS[room].filter((s) => s.target.kind !== "activity" || studioActivityFits(s.target.id, child, lang, now, options));
}

/** P0 age eligibility (6 Dec 2026): a room offers this child something to OPEN when it holds an
 *  activity the catalogue offers (the real gate: studio3Spots → studioActivityFits), Chaos Garage's
 *  door or the bookshelf. Toys alone are not an offer: a room of toys and nothing to open is a dead
 *  end for that child (e.g. the curated activity tags stop at 6–8 y, so from 108 months the Sound
 *  Workshop, Mystery Trail and Cozy World hold no activity). Nothing here widens or retags a gate. */
export function studio3RoomHasOffer(room: Studio3RoomId, child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): boolean {
  return studio3Spots(room, child, lang, options, now).some((s) => s.target.kind !== "toy");
}

/** One tile of the All games sheet: an activity, or Chaos Garage (under the Toybox). */
export type Studio3SheetTile = { kind: "activity"; id: StudioActivityId } | { kind: "chaosGarage" };
/** KS3-I A1: the All games sheet is a picture index of the rooms. Each section is a room (in
 *  valley order) holding that room's activity spots this child is offered, plus Chaos Garage under
 *  the room whose wall opens it. A room with nothing to offer is left out. Every activity appears
 *  exactly once (each is placed in one room), so the sheet and the rooms always agree. */
export function studio3SheetSections(child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): { room: Studio3RoomId; tiles: Studio3SheetTile[] }[] {
  return STUDIO3_ROOM_ORDER.map((room) => ({
    room,
    tiles: studio3Spots(room, child, lang, options, now).flatMap((spot): Studio3SheetTile[] => spot.target.kind === "chaosGarage" ? [{ kind: "chaosGarage" }]
      : studio3SpotActivities(spot).filter((id) => spot.target.kind === "activity" || studioActivityFits(id, child, lang, now, options)).map((id) => ({ kind: "activity" as const, id }))),
  })).filter((section) => section.tiles.length > 0);
}

/** The room a Studio activity lives in on the valley (Back from a game returns there). */
export function studio3RoomForActivity(id: string): Studio3RoomId | null {
  for (const room of STUDIO3_ROOM_ORDER) if (STUDIO3_ROOMS[room].some((s) => studio3SpotActivities(s).includes(id as StudioActivityId))) return room;
  return null;
}
export function isStudio3Room(id: unknown): id is Studio3RoomId {
  return typeof id === "string" && (STUDIO3_ROOM_ORDER as readonly string[]).includes(id);
}

/** W8 (11 Dec 2026, tablets): a tablet sees the whole picture taller than a phone, so the kid bar
 *  (a transparent strip of about 78 px over the top of the room) covers more of the plate's top,
 *  and the spots' 56 px floors meet sooner on the sound and cozy plates (shorter: their tray sits
 *  below). On a tablet (STUDIO3_TABLET_MEDIA: 768 x 1024, 820 x 1180, 1024 x 768, 1180 x 820)
 *  these objects take a tablet place so no spot sits under the bar and no two hit areas overlap,
 *  each still on its object in the picture. Phones and desktop keep STUDIO3_ROOMS (and the cast
 *  and lantern places) exactly: the tablet place is only read through studio3.css's tablet query.
 *  Keys are spot keys, "cast:<who>" for the cast and "lantern" / "lamp" for those two objects. */
export const STUDIO3_TABLET_MEDIA = "(min-width:700px) and (max-width:1199.98px) and (min-height:700px)";
export type Studio3TabletPlace = Partial<{ x: number; y: number; h: number; w: number }>;
export const STUDIO3_TABLET_PLACES: Readonly<Partial<Record<Studio3RoomId, Readonly<Record<string, Studio3TabletPlace>>>>> = {
  // The shelf toys keep their foot on the shelf (18.6 %) and stand lower, clear of the bar.
  toybox: { jack: { h: 8 }, crank: { h: 8 }, lantern: { h: 8 } },
  story: {
    stage: { y: 65, h: 40 }, // the theatre from its roof (the flag's foot) to its base, above the toys
    clay: { x: 12.75, w: 21.5 }, // ends at the felt book
    boat: { x: 79.25, y: 78, w: 20.5, h: 11 }, // the pond and its paper boat, above the books
    "cast:bebe": { x: 94 }, // Bebe stands just past the pond's edge
  },
  sound: {
    chimes: { h: 19 }, // hangs from the same point, shorter: clear of the bar on a landscape tablet
    "pad-amber": { y: 91.5, h: 8 }, "pad-blue": { y: 91.5, h: 8 }, "pad-violet": { y: 91.5, h: 8 }, // the cushions' lower half
    speakerBox: { w: 11.4 }, // ends where the amber cushion starts
  },
  trail: {
    bush: { y: 60.5, h: 34.5 }, // the bush above Chock
    crate: { x: 40.5, w: 8 }, // ends where the barrel starts
  },
  cozy: {
    lamp: { h: 12 }, // a little shorter: between the bottles and the blue cushion, under the window
    bottles: { x: 49.7, w: 8.6 },
    "cushion-blue": { x: 69.75, w: 19.5 },
    "cushion-amber": { x: 30.2, w: 19.4 }, // ends at the teacup
    throw: { y: 93, h: 19 }, // starts where the blue cushion ends
    calm: { y: 91, h: 17 }, // starts where the amber cushion ends
  },
};
/** The CSS custom properties that carry an object's tablet place (studio3.css reads them only in
 *  its tablet query), or nothing when the object keeps its place on a tablet. */
export function studio3TabletVars(room: Studio3RoomId, key: string, place: { x: number; y: number; h: number; w?: number }): Record<string, string> | undefined {
  const tablet = STUDIO3_TABLET_PLACES[room]?.[key];
  if (!tablet) return undefined;
  const p = { ...place, ...tablet };
  return { "--s3-tx": `${p.x}%`, "--s3-ty": `${p.y}%`, "--s3-th": `${p.h}%`, ...(p.w === undefined ? {} : { "--s3-tw": `${p.w}%` }) };
}
