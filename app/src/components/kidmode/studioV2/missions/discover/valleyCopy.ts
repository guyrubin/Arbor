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
      lantern: "Pep needs a lantern carried to the workshop. Want to help?",
      festival: "The stage needs a decoration for the Valley Festival. Want to help?",
      mystery: "The trail sign is missing! Want to look for clues?",
    },
    go: "Let's help!",
    nextKicker: "Next in the valley",
    next: {
      lantern: "Pep needs a lantern at the workshop.",
      festival: "The festival stage needs a decoration.",
      mystery: "The trail sign is missing.",
    },
    nextGo: "Let's go!",
  },
  he: {
    invite: {
      lantern: "פפ צריך עזרה להביא פנס לסדנה. רוצים לעזור?",
      festival: "לבמה דרוש קישוט לחגיגת העמק. רוצים לעזור?",
      mystery: "השלט שבשביל נעלם! רוצים לחפש רמזים?",
    },
    go: "בואו נעזור!",
    nextKicker: "הלאה בעמק",
    next: {
      lantern: "פפ צריך פנס בסדנה.",
      festival: "לבמת החגיגה דרוש קישוט.",
      mystery: "השלט שבשביל נעלם.",
    },
    nextGo: "יוצאים לדרך!",
  },
};

export function valleyCopy(lang: Lang): ValleyCopy { return COPY[lang]; }
