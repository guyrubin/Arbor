import type { Studio3RoomId } from "../../../../../lib/studio3Art";
import { bandFor, type AgedChild } from "../../../../../lib/age/forChild";
import { offersForChild } from "../../../../../lib/age/playGate";

// Studio 3 short games share the session's allowed rooms and the catalogue's age selector.
// These are self-contained games, with no maker, saved creation or legacy arcade route.
const ageBands = ["60m", "6-8y"] as const;
export const VALLEY_GAMES = [
  { id: "hoop-hop", room: "toybox", ageBands, host: "pep",
    title: { en: "Hoop Hop", he: "קפיצה בחישוק" },
    invite: { en: "Can we bounce a ball through the hoops to Pep?", he: "אפשר להקפיץ כדור דרך החישוקים עד לפפ?" } },
  { id: "bloom-brook", room: "cozy", ageBands, host: "aya",
    title: { en: "Bloom Brook", he: "נחל הפרחים" },
    invite: { en: "Let’s bring water to Aya’s flowers!", he: "בואו נביא מים לפרחים של איה!" } },
  { id: "star-stitch", room: "story", ageBands, host: "chock",
    title: { en: "Star Stitch", he: "חוט של כוכבים" },
    invite: { en: "What picture is hiding in Chock’s stars?", he: "איזו תמונה מסתתרת בכוכבים של צ׳וק?" } },
  { id: "wool-run", room: "trail", ageBands, host: "aya",
    title: { en: "Wool Run", he: "כדור הצמר" },
    invite: { en: "Can we draw a path of yarn to Aya’s basket?", he: "אפשר לצייר שביל מחוט עד לסל של איה?" } },
] as const;
export type ValleyGame = typeof VALLEY_GAMES[number];
export type ValleyGameId = ValleyGame["id"];
export type GameLanguage = "en" | "he";

export function valleyGame(id?: string | null) {
  return VALLEY_GAMES.find(game => game.id === id);
}

// The Trail opens at six. At five Wool Run lives in the Toybox, the way horizonRoom moves Skyshift:
// one home at each age, and never a way around a room a parent switched off.
export function valleyRoom(game: ValleyGame, child?: AgedChild | null, now?: Date): Studio3RoomId {
  return game.id === "wool-run" && child && bandFor(child, now).id === "60m" ? "toybox" : game.room;
}

export function valleyGamesFor(child: AgedChild | null | undefined, rooms: readonly Studio3RoomId[], now?: Date) {
  return offersForChild(VALLEY_GAMES, child, now).filter(game => rooms.includes(valleyRoom(game, child, now)));
}
