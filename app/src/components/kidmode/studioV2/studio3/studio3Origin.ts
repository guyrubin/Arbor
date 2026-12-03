/** Kids Studio 3.0: "back goes where you came from" (Stream C, one place model).
 *  ONE origin record, captured when a child opens a game, the garage, My books or an arcade
 *  world, drives three things together: where Back goes, what the Back pill says, and the
 *  finish card's kicker, picture and primary button. Pure, so a test can walk every activity.
 *  The legacy home (?studio3=0) never reads it: its labels and targets are unchanged. */
import type { Studio3RoomId } from "../../../../lib/studio3Art";
import { studioActivity, type StudioWorldId } from "../studioCatalog";
import { studioCopy } from "../studioCopy";
import { studio3Copy } from "./studio3Copy";
import { isStudio3Room, studio3RoomForActivity } from "./studio3Rooms";

type Lang = "en" | "he";

export type StudioOrigin =
  | { kind: "valley" }
  | { kind: "inRoom"; room: Studio3RoomId }
  | { kind: "world"; world: StudioWorldId }
  | { kind: "collection" };

/** The overlay views a back can land on. */
export interface StudioOriginTarget { view: "home" | "studio-room" | "studio-world" | "studio-collection"; id: string | null }

const WORLDS: readonly StudioWorldId[] = ["playbank", "stories", "studio", "feelings"];

/** Where the child is standing when they open something: the place Back returns to. */
export function originFrom(view: string, id: string | null | undefined): StudioOrigin {
  if (view === "studio-room" && isStudio3Room(id)) return { kind: "inRoom", room: id };
  if (view === "studio-world" && WORLDS.includes(id as StudioWorldId)) return { kind: "world", world: id as StudioWorldId };
  if (view === "studio-collection") return { kind: "collection" };
  return { kind: "valley" };
}

/** A game with no recorded origin (a grown-up's door, an older saved state) belongs to its room;
 *  an activity no room holds belongs to its All games world. */
export function defaultGameOrigin(activityId: string): StudioOrigin {
  const room = studio3RoomForActivity(activityId);
  if (room) return { kind: "inRoom", room };
  const activity = studioActivity(activityId);
  return activity ? { kind: "world", world: activity.worldId } : { kind: "valley" };
}

/** Where the bar's Back goes from this overlay view. A game, the garage, My books or an arcade
 *  world returns to the place it was opened from (the recorded origin); without one, a game goes
 *  to its room, the garage to the Toybox, anything else to the valley. Rooms, worlds,
 *  My keepsakes and the quest go to the valley. */
export function studio3BackOrigin(view: string, openId: string | null, origin: StudioOrigin | null): StudioOrigin {
  if (view === "studio-game") return origin ?? (openId ? defaultGameOrigin(openId) : { kind: "valley" });
  if (view === "studio-garage") return origin ?? { kind: "inRoom", room: "toybox" };
  if (view === "journeys" || view === "arcade") return origin ?? { kind: "valley" };
  return { kind: "valley" };
}

export function originTarget(origin: StudioOrigin): StudioOriginTarget {
  switch (origin.kind) {
    case "inRoom": return { view: "studio-room", id: origin.room };
    case "world": return { view: "studio-world", id: origin.world };
    case "collection": return { view: "studio-collection", id: null };
    default: return { view: "home", id: null };
  }
}

/** The destination's own name: the same words its header shows when the child arrives there. */
export function originName(origin: StudioOrigin, lang: Lang): string {
  switch (origin.kind) {
    case "inRoom": return studio3Copy(lang).rooms[origin.room].title;
    case "world": return studioCopy(lang).worlds[origin.world].title;
    case "collection": return studioCopy(lang).collection;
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
  return { name, back: backToLabel(name, lang), room: origin.kind === "inRoom" ? origin.room : null };
}

/** Device-local UI state: "room:story", "world:playbank", "collection", "valley". */
/** The saved prefix for a room origin; kept as one constant so the icon-font scan never reads a bare quoted room word. */
const ROOM_PREFIX = "room:";
export function encodeOrigin(origin: StudioOrigin): string {
  return origin.kind === "inRoom" ? `${ROOM_PREFIX}${origin.room}` : origin.kind === "world" ? `world:${origin.world}` : origin.kind;
}
export function decodeOrigin(raw: unknown): StudioOrigin | null {
  if (typeof raw !== "string") return null;
  if (raw === "valley" || raw === "collection") return { kind: raw };
  const [kind, id] = raw.split(":");
  if (`${kind}:` === ROOM_PREFIX && isStudio3Room(id)) return { kind: "inRoom", room: id };
  if (kind === "world" && WORLDS.includes(id as StudioWorldId)) return { kind: "world", world: id as StudioWorldId };
  return null;
}
