import { HORIZON, horizonFor, horizonRoom, isHorizon } from "../games/horizon/catalogue";
/** Kids Studio 3.0: the five places of the valley and what each object in a room does.
 *  A room joins EXISTING activities (studioCatalog ids) into one picture; nothing here is a
 *  new game except Chaos Garage. Coordinates are percentages of the room plate
 *  (lib/studio3Art STUDIO3_ROOM_PLATES): x is the object's centre, y its foot line. */
import { bandFor, type AgedChild } from "../../../../lib/age/forChild";
import type { Studio3CastId, Studio3RoomId, Studio3SpriteId, Studio3ToyId } from "../../../../lib/studio3Art";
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
    { key: "ball", toy: "ball", x: 34.3, y: 93, h: 15, reaction: "bounce", target: { kind: "toy" } },
    { key: "blocks", toy: "blocks", x: 46.2, y: 84, h: 27, reaction: "topple", target: { kind: "activity", id: "tiny-builders" } },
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
    { key: "maracas", toy: "maracas", x: 83.7, y: 39, h: 11, reaction: "wobble", target: { kind: "toy" } },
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
    { key: "magnifier", toy: "magnifier", x: 76, y: 74, h: 10, reaction: "spin", target: { kind: "activity", id: "find-pep-chock" } },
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

/** The five-year-old session has no Trail. Its single Sneak door is a little picture
 * hanging in the Toybox window, above the sill (including the sideways phone layout).
 * Keep the static room map canonical for the other bands and legacy callers. */
const TOYBOX_SNEAK: Studio3Spot = {
  key: "tiptoe", x: 37, y: 39, w: 10.5, h: 15, reaction: "wobble", target: { kind: "activity", id: "sneak" },
};
// At five the same magnifier sits between the blocks and the mouse. It remains
// independent of the Sneak switch and has exactly one home at every age.
const TOYBOX_HUNT: Studio3Spot = {
  key: "magnifier", toy: "magnifier", x: 60, y: 70, h: 11, reaction: "spin", target: { kind: "activity", id: "find-pep-chock" },
};
const youngTrailDoor = (id: string) => id === "sneak" || id === "find-pep-chock";
const trailDoorsInToybox = (child?: AgedChild | null, now?: Date) => bandFor(child, now).id === "60m";

/** Match a friend’s spoken lines (studio3CastCopy, in order) to the objects they
 *  describe. Only doors actually in this sitting can be pointed out. An unlinked
 *  line is just a chat. No suggestion ever counts as a first tap. */
export const STUDIO3_CAST_CLUES: Record<Studio3RoomId, Partial<Record<Studio3CastId, readonly (string | null)[]>>> = {
  toybox: { gobgob: ["blocks", "mouse", "chaosGarage"], pep: ["ball", null] },
  story: { aya: ["stage", "books"], bebe: ["books", "boat"] },
  sound: { gobgob: ["drum", "pad-blue"], aya: ["chimes", null] },
  trail: { chock: ["bridge", "bush"], pep: ["bridge", "path"], bebe: ["crate", "magnifier"] },
  cozy: { gobgob: ["cushion-blue", "calm"], aya: ["calm", "throw"] },
};

export function studio3CastClue(room: Studio3RoomId, who: Studio3CastId, spots: readonly Studio3Spot[], turn: number) {
  const hints = STUDIO3_CAST_CLUES[room][who] ?? [];
  const eligible = hints.flatMap((key, index) => {
    const spot = spots.find((s) => s.key === key);
    // An arcade badge can occupy the same space as the blocks or path. The old
    // spoken line describes the object it replaced, not the available game.
    if (spot?.target.kind === "activity" && isHorizon(spot.target.id)) return [];
    return key === null || spot ? [{ index, spot }] : [];
  });
  return eligible.length ? eligible[turn % eligible.length] : null;
}

/** The Studio activities an object leads to: its own game, or the stage's Watch a story door. */
export function studio3SpotActivities(s: Studio3Spot): StudioActivityId[] {
  return s.target.kind === "activity" ? [s.target.id] : s.target.kind === "storyStage" ? [s.target.watch] : [];
}

/** The objects this child may use: an activity the catalogue would not offer (age, language,
 *  the Sneak switch) is left out of the picture, never shown locked. */
export function studio3Spots(room: Studio3RoomId, child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): Studio3Spot[] {
  // These apertures already have phone and tablet coordinates. Use the arcade artwork
  // only when its own offer fits and the younger game does not. Leave all toys intact.
  const game = HORIZON.find(g => horizonRoom(g, child, now) === room && studioActivityFits(g.id, child, lang, now, options));
  const relocate = (room === "toybox" || room === "trail") && trailDoorsInToybox(child, now);
  const layout = relocate && room === "toybox" ? [...STUDIO3_ROOMS[room], TOYBOX_SNEAK, TOYBOX_HUNT] : STUDIO3_ROOMS[room];
  return layout.flatMap((spot): Studio3Spot[] => {
    if (relocate && spot.target.kind === "activity" && youngTrailDoor(spot.target.id) && room === "trail") return [];
    if (spot.target.kind !== "activity" || studioActivityFits(spot.target.id, child, lang, now, options)) return [spot];
    // Outside the hunt’s age range the original magnifier still spins, without opening a game.
    if (spot.key === "magnifier") return [{ ...spot, target: { kind: "toy" } }];
    return game && spot.key === game.anchor ? [{ ...spot, target: { kind: "activity", id: game.id } }] : [];
  });
}

/** P0 age eligibility (6 Dec 2026): a room offers this child something to OPEN when it holds an
 *  activity the catalogue offers (the real gate: studio3Spots → studioActivityFits), Chaos Garage's
 *  door or the bookshelf. Toys alone are not an offer: a room of toys and nothing to open is a dead
 *  end for that child (the arcade introduces a trail offer for older children). */
export function studio3RoomHasOffer(room: Studio3RoomId, child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): boolean {
  return studio3Spots(room, child, lang, options, now).some((s) => s.target.kind !== "toy");
}

/** One tile of the All games sheet: an activity, or Chaos Garage (under the Toybox). */
export type Studio3SheetTile = { kind: "activity"; id: StudioActivityId } | { kind: "chaosGarage" };
/** Each listing has a single room owner. The new games row is also available
 * when the original room object is occupied. A physical shortcut never adds a second tile. */
export function studio3SheetSections(child: AgedChild | null | undefined, lang: StudioLanguage, options: { sneakEnabled?: boolean } = {}, now?: Date): { room: Studio3RoomId; tiles: Studio3SheetTile[] }[] {
  return STUDIO3_ROOM_ORDER.map(room => {
    const tiles = studio3Spots(room, child, lang, options, now).flatMap((spot): Studio3SheetTile[] =>
      spot.target.kind === "chaosGarage" ? [{ kind: "chaosGarage" }] :
        studio3SpotActivities(spot)
          .filter(id => !isHorizon(id) && (spot.target.kind === "activity" || studioActivityFits(id, child, lang, now, options)))
          .map(id => ({ kind: "activity" as const, id })));
    for (const game of horizonFor(child, [room], now)) tiles.push({ kind: "activity", id: game.id });
    return { room, tiles };
  }).filter(section => section.tiles.length > 0);
}

/** The room a Studio activity lives in on the valley (Back from a game returns there). */
export function studio3RoomForActivity(id: string, child?: AgedChild | null, now?: Date): Studio3RoomId | null {
  if (youngTrailDoor(id) && trailDoorsInToybox(child, now)) return "toybox";
  const arcade = HORIZON.find(game => game.id === id);
  if (arcade) return child ? horizonRoom(arcade, child, now) : arcade.room;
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
 *  each still on its object in the picture. Phones and desktop never read the tablet place (W11:
 *  desktop has its own, STUDIO3_DESKTOP_PLACES): it is only read through studio3.css's tablet query.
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
  },
  sound: {
    chimes: { h: 19 }, // hangs from the same point, shorter: clear of the bar on a landscape tablet
    "pad-amber": { y: 91.5, h: 8 }, "pad-blue": { y: 91.5, h: 8 }, "pad-violet": { y: 91.5, h: 8 }, // the cushions' lower half
    speakerBox: { w: 11.4 }, // ends where the amber cushion starts
    "cast:gobgob": { x: 81, y: 81, h: 24 }, // on the violet cushion, under the music box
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
    calm: { y: 91, h: 16 }, // starts where the amber cushion ends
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

/** W11 (13 Dec 2026, tablets): W8 stood the Toybox shelf toys at 8 % of the plate on a tablet,
 *  about half their own height, to keep them clear of the kid bar. They now take back as much of
 *  their own height (STUDIO3_ROOMS: jack 16 %, crank 15 %, lantern 13 %) as fits between the bar
 *  and the shelf: their foot stays on the shelf and their top no higher than
 *  STUDIO3_TABLET_BAR_CLEAR px below the plate's top (the bar is 78.4 px). That is 106-140 px on a
 *  tablet held upright (pre-W8 size where the room has it), 63-73 px on its side (the shelf is
 *  143-153 px down there); never under W8's 8 % at the four tablet boxes. Only studio3.css's
 *  tablet query reads it (with the W8 place, so x and y are the tablet ones); phones and
 *  desktop never do. Each listed key also has a STUDIO3_TABLET_PLACES entry (its W8 floor). */
export const STUDIO3_TABLET_BAR_CLEAR = 80;
export const STUDIO3_TABLET_SHELF: Readonly<Partial<Record<Studio3RoomId, readonly string[]>>> = {
  toybox: ["jack", "crank", "lantern"],
};
/** The CSS custom property that carries a shelf toy's tablet height (--s3-tsh), or nothing. */
export function studio3TabletShelfVars(room: Studio3RoomId, key: string, place: { y: number; h: number }): Record<string, string> | undefined {
  if (!STUDIO3_TABLET_SHELF[room]?.includes(key)) return undefined;
  const p = { ...place, ...STUDIO3_TABLET_PLACES[room]?.[key] };
  return { "--s3-tsh": `min(${place.h}%, calc(${p.y}% - ${STUDIO3_TABLET_BAR_CLEAR}px))` };
}

/** W9 (11 Dec 2026, phones): on a phone the kid bar (a transparent strip of 76-78 px over the top
 *  of the room) covers the top of a shorter picture: the Toybox shelf toys, the chimes, the dome
 *  and the Festival flag sat under it, and the spots' 56 px floors made neighbours overlap. On a
 *  phone held upright (STUDIO3_PHONE_MEDIA: 375-430 px wide) and on its side
 *  (STUDIO3_LANDSCAPE_MEDIA: 844 x 390) these objects take a phone place, each still on its object
 *  in the picture. Desktop and tablets never match either query and keep their places.
 *  Fields as STUDIO3_ROOMS (%), plus two in CSS px for objects at the top of a short picture:
 *  `clear`: the object stands no higher than this far below the plate's top (its height shrinks
 *  to fit between the bar and its foot); `d`: its hit area reaches this far below its foot, so it
 *  stays a full target while its picture keeps standing on its object. */
export const STUDIO3_PHONE_MEDIA = "(max-width:699.98px)";
export const STUDIO3_LANDSCAPE_MEDIA = "(min-width:700px) and (max-width:1199.98px) and (max-height:699.98px)";
export type Studio3PhonePlace = Partial<{ x: number; y: number; h: number; w: number; clear: number; d: number }>;
/** Below the bar (76 px upright, 78.4 px on its side) plus a small gap. */
const BAR_CLEAR = 82;
export const STUDIO3_PHONE_PLACES: Readonly<Record<"portrait" | "landscape", Readonly<Partial<Record<Studio3RoomId, Readonly<Record<string, Studio3PhonePlace>>>>>>> = {
  portrait: {
    // The shelf toys keep their foot on the shelf and stand between it and the bar.
    toybox: { jack: { clear: BAR_CLEAR, d: 12 }, crank: { clear: BAR_CLEAR, d: 12 }, lantern: { clear: BAR_CLEAR, d: 12 } },
    story: {
      stage: { y: 65, h: 40 }, clay: { x: 12.75, w: 21.5 }, boat: { x: 79.25, y: 78, w: 20.5, h: 11 },
    },
    sound: {
      chimes: { clear: BAR_CLEAR, d: 12 },
      "pad-amber": { y: 91.5, h: 8 }, "pad-blue": { y: 91.5, h: 8 }, "pad-violet": { y: 91.5, h: 8 }, speakerBox: { w: 11.4 },
      // The drum, Aya and the little drum stand a step further back, behind the cushions' lower half.
      drum: { y: 75.5, h: 28 }, drumtoy: { y: 75.5 }, "cast:aya": { y: 75.5 },
    },
    trail: { bush: { y: 60.5, h: 34.5 }, crate: { x: 40.5, w: 8 }, dome: { clear: BAR_CLEAR, d: 8 } },
    cozy: {
      // The teacup (56 px at the least) stands in the gap between the amber cushion and the bottles.
      lamp: { h: 12 }, bottles: { x: 50.1, w: 8 }, "cushion-blue": { x: 69.75, w: 19.5 }, "cushion-amber": { x: 29.8, w: 18.6 },
      throw: { y: 93, h: 19 }, calm: { y: 91, h: 16 },
    },
  },
  landscape: {
    // The shelf is under the bar on a phone on its side: the shelf toys stand on the window sill.
    toybox: { jack: { x: 34, y: 56.5, h: 12 }, crank: { x: 45, y: 56.5, h: 12 }, lantern: { x: 55, y: 56.5, h: 11 } },
    story: {
      // The Festival flag's hit area reaches down over the roof (studio3.css): the theatre's starts below it.
      stage: { y: 65, h: 34 }, clay: { x: 12.75, w: 21.5 }, boat: { x: 79.25, y: 78, w: 20.5, h: 11 },
    },
    sound: {
      chimes: { clear: BAR_CLEAR },
      "pad-amber": { y: 91.5, h: 8 }, "pad-blue": { y: 91.5, h: 8 }, "pad-violet": { y: 91.5, h: 8 }, speakerBox: { w: 11.4 },
      drum: { y: 75.5, h: 28 }, drumtoy: { y: 75.5 }, "cast:aya": { y: 75.5 }, "cast:gobgob": { x: 81, y: 78, h: 21 },
    },
    trail: { bush: { y: 60.5, h: 34.5 }, crate: { x: 40.3, w: 7.6 }, dome: { clear: BAR_CLEAR, d: 10 } },
    cozy: {
      window: { y: 56, clear: BAR_CLEAR }, // the window's lower edge, above the bottles and the teacup
      lamp: { x: 57.3, h: 12.7 }, bottles: { x: 50.3, w: 8 }, "cushion-blue": { x: 70, w: 19 }, "cushion-amber": { x: 29, w: 17 },
      teacup: { x: 42.3 }, throw: { y: 93, h: 19 }, calm: { y: 91, h: 16 },
    },
  },
};
/** One phone place as the CSS values its query sets (left, top, height, width, padding below). */
export function studio3PhoneCss(place: { x: number; y: number; h: number; w?: number }, phone: Studio3PhonePlace | undefined) {
  const p = { ...place, ...phone };
  const d = p.d ?? 0;
  const h = p.clear === undefined ? `${p.h}%` : `min(${p.h}%, calc(${p.y}% - ${p.clear}px))`;
  return {
    x: `${p.x}%`,
    y: d ? `calc(${p.y}% + ${d}px)` : `${p.y}%`,
    h: d ? `calc(${h} + ${d}px)` : h,
    w: p.w === undefined ? undefined : `${p.w}%`,
    d: `${d}px`,
  };
}
/** The CSS custom properties that carry an object's phone places (studio3.css reads --s3-p* only
 *  in its upright-phone query and --s3-l* only in its phone-on-its-side query), or nothing when
 *  the object keeps its place on every phone. */
export function studio3PhoneVars(room: Studio3RoomId, key: string, place: { x: number; y: number; h: number; w?: number }): Record<string, string> | undefined {
  const portrait = STUDIO3_PHONE_PLACES.portrait[room]?.[key], landscape = STUDIO3_PHONE_PLACES.landscape[room]?.[key];
  if (!portrait && !landscape) return undefined;
  const vars: Record<string, string> = {};
  for (const [prefix, phone] of [["--s3-p", portrait], ["--s3-l", landscape]] as const) {
    const css = studio3PhoneCss(place, phone);
    vars[`${prefix}x`] = css.x; vars[`${prefix}y`] = css.y; vars[`${prefix}h`] = css.h; vars[`${prefix}d`] = css.d;
    if (css.w) vars[`${prefix}w`] = css.w;
  }
  return vars;
}
/** A "below" Play pill's phone places (an object whose pill stands just under its foot, the
 *  lantern): its left and its top, 1 % under the foot and clear of the hit area's reach. */
export function studio3PhonePillVars(room: Studio3RoomId, key: string, place: { x: number; y: number; h: number }): Record<string, string> | undefined {
  const portrait = STUDIO3_PHONE_PLACES.portrait[room]?.[key], landscape = STUDIO3_PHONE_PLACES.landscape[room]?.[key];
  if (!portrait && !landscape) return undefined;
  const vars: Record<string, string> = {};
  for (const [prefix, phone] of [["--s3-pq", portrait], ["--s3-lq", landscape]] as const) {
    const p = { ...place, ...phone };
    vars[`${prefix}x`] = `${p.x}%`;
    vars[`${prefix}y`] = p.d ? `calc(${p.y + 1}% + ${p.d}px)` : `${p.y + 1}%`;
  }
  return vars;
}

/** W11 desk (13 Dec 2026, desktop and laptop screens): a screen 1200 px wide or more
 *  (STUDIO3_DESKTOP_MEDIA: DEVICE_VIEWPORTS desktop 1280 x 800 and wide 1920 x 1080, and laptops
 *  such as 1280 x 720, 1366 x 768, 1440 x 900) kept STUDIO3_ROOMS exactly, so the kid bar covered
 *  the Toybox shelf toys and the chimes, Bebe stood on the paper-boat door, Chock on the bush and
 *  more hit areas overlapped (the same as tablets before W8: a desktop sees the whole picture at
 *  720-1080 px tall). On desktop these objects take a desktop place, each still on its object:
 *  the W8 tablet places, plus the W9 phone fields where a short laptop (700-760 px) needs them.
 *  Fields as STUDIO3_PHONE_PLACES; `clear`: the object stands no higher than this far below the
 *  plate's top and as tall as fits up to its own height (the shelf toys: their pre-W8 size where
 *  the screen has it). Such an object's hit area reaches below its foot only as far as the spot's
 *  56 px floor needs (a few px on a 700 px laptop, none from about 740 px tall up), so the floor
 *  never lifts it under the bar. Only studio3.css's desktop query reads them (--s3-d*);
 *  phones and tablets never match it and keep their places. */
export const STUDIO3_DESKTOP_MEDIA = "(min-width:1200px)";
/** The spots' own floor (studio3.css .s3-spot min-block-size). */
export const STUDIO3_SPOT_FLOOR = 56;
/** Below the bar (78.4 px on desktop) plus a small gap: the W11 tablet shelf's. */
const DESK_SHELF_CLEAR = 80;
export const STUDIO3_DESKTOP_PLACES: Readonly<Partial<Record<Studio3RoomId, Readonly<Record<string, Studio3PhonePlace>>>>> = {
  // The shelf toys keep their foot on the shelf (18.6 %) and stand as tall as fits below the bar.
  toybox: { jack: { clear: DESK_SHELF_CLEAR }, crank: { clear: DESK_SHELF_CLEAR }, lantern: { clear: DESK_SHELF_CLEAR } },
  story: {
    stage: { y: 65, h: 40 }, // the theatre from its roof (the flag's foot) to its base, above the toys
    clay: { x: 12.75, w: 21.5 }, // ends at the felt book
    boat: { x: 79.25, y: 78, w: 20.5, h: 11 }, // the pond and its paper boat, above the books
  },
  sound: {
    // The wide room keeps the picture's own shape (studio3.css), so a short screen shows it from about
    // 29 % down: the chimes hang lower and the maracas stand on the shelf below.
    chimes: { y: 53.5, h: 17 },
    maracas: { x: 83, y: 55.5 },
    "pad-amber": { y: 91.5, h: 8 }, "pad-blue": { y: 91.5, h: 8 }, "pad-violet": { y: 91.5, h: 8 }, // the cushions' lower half
    xylophone: { h: 13 }, // its lower half, below the bar on a short laptop
    speakerBox: { w: 11.4 }, // ends where the amber cushion starts
    "cast:gobgob": { x: 81, y: 81, h: 24 },
    // The drum, Aya and the little drum stand a step further back, behind the cushions' lower half.
    drum: { y: 75.5, h: 28 }, drumtoy: { y: 75.5 }, "cast:aya": { y: 75.5 },
  },
  trail: {
    bush: { y: 60.5, h: 34.5 }, // the bush above Chock
    crate: { x: 40.5, w: 8 }, // ends where the barrel starts
    dome: { clear: BAR_CLEAR }, // the dome's top below the bar on a short laptop
  },
  cozy: {
    window: { h: 36 }, // its top edge stays below the bar on a short laptop
    lamp: { h: 12 }, // a little shorter: between the bottles and the blue cushion, under the window
    bottles: { x: 49.7, w: 8.6 },
    "cushion-blue": { x: 69.75, w: 19.5 },
    "cushion-amber": { x: 30.2, w: 19.4 }, // ends at the teacup
    throw: { y: 93, h: 19 }, // starts where the blue cushion ends
    calm: { y: 91, h: 16 }, // starts where the amber cushion ends
  },
};
/** One desktop place as the CSS values its query sets (left, top, height, width, padding below):
 *  with `clear`, the hit area reaches below the foot by what the 56 px floor lacks, if anything. */
export function studio3DesktopCss(place: { x: number; y: number; h: number; w?: number }, desk: Studio3PhonePlace | undefined) {
  const p = { ...place, ...desk };
  const h = p.clear === undefined ? `${p.h}%` : `min(${p.h}%, calc(${p.y}% - ${p.clear}px))`;
  // The padding's percentages would read the plate's width: the room's scroller is a size
  // container as tall as the plate, so its cqh is the plate's height in every property.
  const d = p.clear === undefined ? "0px" : `max(0px, calc(${STUDIO3_SPOT_FLOOR}px - min(${p.h}cqh, calc(${p.y}cqh - ${p.clear}px))))`;
  return {
    x: `${p.x}%`,
    y: p.clear === undefined ? `${p.y}%` : `calc(${p.y}% + ${d})`,
    h: p.clear === undefined ? h : `calc(${h} + ${d})`,
    w: p.w === undefined ? undefined : `${p.w}%`,
    d,
  };
}
/** The CSS custom properties that carry an object's desktop place (studio3.css reads --s3-d* only
 *  in its desktop query), or nothing when the object keeps its place on desktop. */
export function studio3DesktopVars(room: Studio3RoomId, key: string, place: { x: number; y: number; h: number; w?: number }): Record<string, string> | undefined {
  const desk = STUDIO3_DESKTOP_PLACES[room]?.[key];
  if (!desk) return undefined;
  const css = studio3DesktopCss(place, desk);
  return { "--s3-dx": css.x, "--s3-dy": css.y, "--s3-dh": css.h, "--s3-dd": css.d, ...(css.w === undefined ? {} : { "--s3-dw": css.w }) };
}
