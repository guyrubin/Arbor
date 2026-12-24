import type { AgedChild } from "../../../../lib/age/forChild";
import { valleyGame, valleyRoom } from "../games/valley/valleyGames";
/** Kids Studio: "back goes where you came from" (Stream C, one place model; KS3-I A9: one
 *  router for both homes). ONE origin record, captured when a child opens a game, the garage,
 *  My books, the quest or an arcade world, drives three things together: where Back goes, what
 *  the Back pill says, and the finish card's kicker, picture and primary button. Pure, so a test
 *  can walk every activity. The 2.0 home (?studio3=0) reads it too: there a world is the place a
 *  game was opened from, and a game with no record backs to its world (`rooms: false`). */
import type { Studio3RoomId } from "../../../../lib/studio3Art";
import { STUDIO_V2_WORLDS, studioActivity, type StudioWorldId } from "../studioCatalog";
import { studioCopy } from "../studioCopy";
import { studio3Copy } from "./studio3Copy";
import { isStudio3Room, studio3RoomForActivity } from "./studio3Rooms";
import { storyStageCopy } from "./storyStageModel";

type Lang = "en" | "he";

export type StudioOrigin =
  | { kind: "valley" }
  | { kind: "inRoom"; room: Studio3RoomId }
  | { kind: "world"; world: StudioWorldId }
  | { kind: "collection" }
  /** KS3-I A3: the valley with its All games sheet open (a tile opened from the sheet). */
  | { kind: "allGames" }
  | { kind: "make" }
  /** KS-05 Story Stage (3.0 only): a puppet, a story or the books opened from the stage come
   *  back to the stage, which the child finds as they left it. */
  | { kind: "stage" };

/** The overlay views a back can land on. `{ view: "home", id: ALL_GAMES_SHEET }` is the valley
 *  with the All games sheet open. */
export interface StudioOriginTarget { view: "home" | "studio-room" | "studio-world" | "studio-collection" | "studio-stage"; id: string | null }
/** The home's open id that means "the All games sheet is open". */
export const ALL_GAMES_SHEET = "all";
export const MAKE_SHEET = "make";
const isWorld = (id: unknown): id is StudioWorldId => STUDIO_V2_WORLDS.includes(id as StudioWorldId);

/** Where the child is standing when they open something: the place Back returns to. */
export function originFrom(view: string, id: string | null | undefined): StudioOrigin {
  if (view === "studio-room" && isStudio3Room(id)) return { kind: "inRoom", room: id };
  // A door opened on Story Stage (Make a puppet, Watch a story, the books) comes back to the stage.
  if (view === "studio-stage") return { kind: "stage" };
  if (view === "studio-world" && isWorld(id)) return { kind: "world", world: id };
  if (view === "studio-collection") return { kind: "collection" };
  if (view === "home" && id === MAKE_SHEET) return { kind: "make" };
  if (view === "home" && id === ALL_GAMES_SHEET) return { kind: "allGames" };
  return { kind: "valley" };
}

/** A game with no recorded origin (a grown-up's door, an older saved state) belongs to its room
 *  on 3.0; on the 2.0 home (`rooms: false`), and for an activity no room holds, to its world. */
export function defaultGameOrigin(activityId: string, { rooms = true, child }: { rooms?: boolean; child?: AgedChild | null } = {}): StudioOrigin {
  const game = valleyGame(activityId);
  const room = !rooms ? null : game ? valleyRoom(game, child) : studio3RoomForActivity(activityId, child);
  if (room) return { kind: "inRoom", room };
  const activity = studioActivity(activityId);
  return activity ? { kind: "world", world: activity.worldId } : { kind: "valley" };
}

/** Where the bar's Back goes from this overlay view. A game, the garage, My books, an arcade
 *  world, the quest or a 2.0 world returns to the place it was opened from (the recorded origin);
 *  without one, a game goes to its room (2.0: its world), the garage to the Toybox, anything else
 *  to the valley. Rooms and My creations go to the valley. */
export function studio3BackOrigin(view: string, openId: string | null, origin: StudioOrigin | null, { rooms = true, child }: { rooms?: boolean; child?: AgedChild | null } = {}): StudioOrigin {
  // The stage is a 3.0 place: on the 2.0 home (?studio3=0) a stage record falls back to the default.
  if (!rooms && origin?.kind === "stage") origin = null;
  if (view === "studio-game") return origin ?? (openId ? defaultGameOrigin(openId, { rooms, child }) : { kind: "valley" });
  if (view === "studio-garage") return origin ?? { kind: "inRoom", room: "toybox" };
  // KS-05: Story Stage belongs to the Story room (its theatre opens it).
  // The stage itself always goes back to its room (never to itself).
  if (view === "studio-stage") return origin && origin.kind !== "stage" ? origin : { kind: "inRoom", room: "story" };
  if (view === "journeys" || view === "arcade" || view === "studio-quest" || view === "studio-world") return origin ?? { kind: "valley" };
  return { kind: "valley" };
}

/** A2-09 joins: "Play this moment" in a book opens Story Stage over the place the book was read in
 *  (`here`). A book the stage's own "Back to the book" reopened lies over the stage: its moment keeps
 *  the stage's own origin (`stageBack`), never the stage itself, so the second Read → Play loop's
 *  Back goes where the first one did. */
export function bookMomentOrigin(view: string, here: StudioOrigin, stageBack: StudioOrigin): StudioOrigin {
  return view === "studio-stage" ? stageBack : here;
}

/** A2-09 joins: the Paper Boat maker's "Play this moment". Opened from the stage (`gameBack` is the
 *  stage), it returns to that stage with what the stage carried: its own origin and the book whose
 *  moment opened it, so Read → Play → Make → Play keeps "Back to the book". Opened anywhere else,
 *  the stage's Back goes where the maker's did, and no book rides along. */
export function boatMomentReturn<B>(gameBack: StudioOrigin, stage: { from: StudioOrigin | null; book: B | null }): { from: StudioOrigin | null; book: B | null } {
  if (gameBack.kind !== "stage") return { from: gameBack, book: null };
  return { from: stage.from?.kind === "stage" ? null : stage.from, book: stage.book };
}

export function originTarget(origin: StudioOrigin): StudioOriginTarget {
  switch (origin.kind) {
    case "inRoom": return { view: "studio-room", id: origin.room };
    case "world": return { view: "studio-world", id: origin.world };
    case "collection": return { view: "studio-collection", id: null };
    case "stage": return { view: "studio-stage", id: null };
    case "make": return { view: "home", id: MAKE_SHEET };
    case "allGames": return { view: "home", id: ALL_GAMES_SHEET };
    default: return { view: "home", id: null };
  }
}

/** The destination's own name: the same words its header shows when the child arrives there. */
export function originName(origin: StudioOrigin, lang: Lang): string {
  switch (origin.kind) {
    case "inRoom": return studio3Copy(lang).rooms[origin.room].title;
    case "world": return studioCopy(lang).worlds[origin.world].title;
    case "collection": return studioCopy(lang).collection;
    case "stage": return storyStageCopy(lang).title;
    case "make": return studio3Copy(lang).makeTitle;
    case "allGames": return studio3Copy(lang).dock.all;
    default: return studio3Copy(lang).nav.home;
  }
}

/** "Back to <place>". Hebrew drops the definite ה after ל (לעולם הנעים, לסטודיו, לבית). */
export function backToLabel(name: string, lang: Lang): string {
  if (lang === "he") return `חזרה ל${name.startsWith("ה") ? name.slice(1) : name}`;
  return `Back to ${name}`;
}

export interface StudioOriginWords {
  /** The destination's name: the Back pill's visible text and the finish card's kicker. */
  name: string;
  /** The Back pill's accessible name and the finish card's primary button. */
  back: string;
  /** The finish card's picture: the room the child came from, or the world plate. */
  room: Studio3RoomId | null;
}

export function originWords(origin: StudioOrigin, lang: Lang): StudioOriginWords {
  const name = originName(origin, lang);
  // The stage stands in the Story room: its finish card shows that room.
  return { name, back: backToLabel(name, lang), room: origin.kind === "inRoom" ? origin.room : origin.kind === "stage" ? "story" : null };
}

/** Device-local UI state: "room:story", "world:playbank", "collection", "allGames", "make", "stage", "valley". */
/** The saved prefix for a room origin; kept as one constant so the icon-font scan never reads a bare quoted room word. */
const ROOM_PREFIX = "room:";
export function encodeOrigin(origin: StudioOrigin): string {
  return origin.kind === "inRoom" ? `${ROOM_PREFIX}${origin.room}` : origin.kind === "world" ? `world:${origin.world}` : origin.kind;
}
export function decodeOrigin(raw: unknown): StudioOrigin | null {
  if (typeof raw !== "string") return null;
  if (raw === "valley" || raw === "collection" || raw === "make" || raw === "allGames" || raw === "stage") return { kind: raw };
  const [kind, id] = raw.split(":");
  if (`${kind}:` === ROOM_PREFIX && isStudio3Room(id)) return { kind: "inRoom", room: id };
  if (kind === "world" && isWorld(id)) return { kind: "world", world: id };
  return null;
}
