import { END, type BookFlowState } from "./bookFlow";
import type { AnyBook, BookLabel } from "./types";
import type { ReadMode } from "./readMode";

// Editorial prompts grounded in the shared artwork. Nothing from a profile,
// journal or decision is interpolated, transmitted or kept as a preference.
const lookAgain: Readonly<Record<string, BookLabel>> = {
  "festival-of-many-flowers": { en: "Who is waiting in the back row?", he: "מי מחכה בשורה האחרונה?" },
  "cloud-who-held-it-in": { en: "Who moves over first?", he: "מי זז ראשון הצידה?" },
  "best-thing-ever": { en: "What will Muzi build this time?", he: "מה מוזי יבנה הפעם?" },
  "a-tiny-seed": { en: "Where do the roots go?", he: "לאן צומחים השורשים?" },
  "last-little-sound": { en: "Can you spot the tiny key?", he: "איפה המפתח הקטן?" },
  "echo-map": { en: "Which sound comes first?", he: "איזה צליל מגיע ראשון?" },
};

/** Only a verified finish for this edition unlocks its second invitation.
 * The cover recording and sentence remain unchanged. */
export function readingInvitation(book: AnyBook, initial: BookFlowState | null, mode: ReadMode): AnyBook {
  if (initial?.at !== END || mode === "bedtime" || book.kind === "plan" || book.coverNameLine ||
    !Object.prototype.hasOwnProperty.call(lookAgain, book.id)) return book;
  return { ...book, coverNameLine: lookAgain[book.id] };
}
