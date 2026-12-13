/** The valley's book (ROS proposal 2026-12-06 kids play depth §6, "Festival book→maker→stage
 *  proof"; missions pack readingProof.originalBookToPlayProof): "The Festival of Many Flowers" is a
 *  real book of the existing reader (lib/library/books/festivalOfManyFlowers). This module holds
 *  only the book's ONE optional hand-off from its true ending into the Valley Festival, and the
 *  shelf's line for it.
 *
 *  The hand-off is offered only where the mission itself would be: the Valley Missions switch on,
 *  the Story room open in this sitting, and the Festival's own gate (Stitch Garden's age and
 *  language fit) — valleyMissionsFor, never widened. The reader never shows it at bedtime (the
 *  goodnight ending only closes) and Close is always beside it. Pure: no React, no storage. */
import type { AgedChild } from "../../../../../lib/age/forChild";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";
import { FESTIVAL_BOOK_ID, festivalMotifFor } from "../../../../../lib/library/books/festivalOfManyFlowers";
import type { StudioLanguage } from "../../studioCatalog";
import { launchValleyMission, valleyMissionsFor, type ValleyMissionId } from "../discover/valleyMissions";

/** Which mission a book's ending may hand off to (allow-listed ids only). */
export const VALLEY_BOOK_MISSION: Readonly<Record<string, ValleyMissionId>> = { [FESTIVAL_BOOK_ID]: "valley-festival" };

/** The mission this book's ending may offer this child in this sitting, or null. */
export function valleyBookHandoff(bookId: string | null | undefined, child: AgedChild | null | undefined, lang: StudioLanguage, rooms: readonly Studio3RoomId[], now?: Date): ValleyMissionId | null {
  if (!bookId || !Object.prototype.hasOwnProperty.call(VALLEY_BOOK_MISSION, bookId)) return null;
  const mission = VALLEY_BOOK_MISSION[bookId];
  return valleyMissionsFor(child, lang, rooms, now).includes(mission) ? mission : null;
}

/** Called only by the optional END button. No saved cloth, tracking or new record. */
export function launchValleyBookMission(id: ValleyMissionId, childId: string, openRoom: (room: Studio3RoomId) => void, choiceId: string | null): void {
  if (id !== "valley-festival") return;
  launchValleyMission(id, childId, openRoom, undefined, Date.now(), festivalMotifFor(choiceId));
}

export interface ValleyBookCopy {
  /** The END screen's optional hand-off (the pack's "would you like to make a banner of your own?"). */
  make: string;
}

const COPY: Record<StudioLanguage, ValleyBookCopy> = {
  en: { make: "Decorate the stage" },
  he: { make: "לקשט את הבמה" },
};

export function valleyBookCopy(lang: StudioLanguage): ValleyBookCopy {
  return COPY[lang];
}
