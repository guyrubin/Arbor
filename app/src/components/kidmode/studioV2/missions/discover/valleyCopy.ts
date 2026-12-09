/** Valley Missions discovery words, English and Hebrew (both first-class). Each mission's ask is
 *  told in its own story words (Pep's lantern, the festival stage, the trail sign). Short, spoken,
 *  no score, count or "x of 3" words; kid Hebrew stays gender-free (plural verbs, infinitives). */
import type { ValleyMissionId } from "./valleyMissions";

type Lang = "en" | "he";

export interface ValleyCopy {
  /** The guide's bubble on the valley: the mission's ask and the one button that opens it. */
  invite: Record<ValleyMissionId, string>;
  go: string;
  /** A mission's ending: the next ask in the valley, its button. */
  nextKicker: string;
  next: Record<ValleyMissionId, string>;
  nextGo: string;
}

const COPY: Record<Lang, ValleyCopy> = {
  en: {
    invite: {
      "lantern-run": "Pep needs a lantern carried to the workshop. Want to help?",
      "valley-festival": "The stage needs a decoration for the Valley Festival. Want to help?",
      "missing-sign": "The trail sign is missing! Want to look for clues?",
      "valley-band": "The valley band lost its tune! Want to help put it back together?",
      "bottle-post": "Chock has a message for Bebe. Can we send it down the canal in a bottle?",
    },
    go: "Let's help!",
    nextKicker: "Next in the valley",
    next: {
      "lantern-run": "Pep needs a lantern at the workshop.",
      "valley-festival": "The festival stage needs a decoration.",
      "missing-sign": "The trail sign is missing.",
      "valley-band": "The valley band lost its tune.",
      "bottle-post": "Chock needs a bottle for a message.",
    },
    nextGo: "Let's go!",
  },
  he: {
    invite: {
      "lantern-run": "פפ צריך עזרה להביא פנס לסדנה. רוצים לעזור?",
      "valley-festival": "לבמה דרוש קישוט לחגיגת העמק. רוצים לעזור?",
      "missing-sign": "השלט שבשביל נעלם! רוצים לחפש רמזים?",
      "valley-band": "להקת העמק איבדה את המנגינה! רוצים לעזור להרכיב אותה מחדש?",
      "bottle-post": "לצ'וק יש הודעה לבבה. אפשר לשלוח אותה בבקבוק במורד התעלה?",
    },
    go: "בואו נעזור!",
    nextKicker: "הלאה בעמק",
    next: {
      "lantern-run": "פפ צריך פנס בסדנה.",
      "valley-festival": "לבמת החגיגה דרוש קישוט.",
      "missing-sign": "השלט שבשביל נעלם.",
      "valley-band": "להקת העמק איבדה את המנגינה.",
      "bottle-post": "צ'וק צריך בקבוק בשביל הודעה.",
    },
    nextGo: "יוצאים לדרך!",
  },
};

export function valleyCopy(lang: Lang): ValleyCopy { return COPY[lang]; }
