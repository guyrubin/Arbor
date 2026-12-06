/** The Valley Lantern Run words, English and Hebrew (both first-class). Stage lines are the
 *  pack's own (valley-missions.research.json, lantern-relay). Hebrew is gender-free toward the
 *  child: plural verbs and infinitives only. No score, rank, timer or "try harder" words: Rover
 *  rests at a place with a name and goes on from there. */
import type { PlaceId } from "../../games/makers/windupRace/windupRaceRules";
import { WINDUP_RACE_COPY } from "../../games/makers/windupRace/windupRaceCopy";
import type { LanternRouteId } from "./lanternRules";

type Lang = "en" | "he";
type ShownRoute = Exclude<LanternRouteId, "route-designer">;

export interface LanternCopy {
  title: string;
  /** What the room guide says on the first tap of the lantern on the shelf. */
  entryLine: string;
  /** The lantern's accessible name in the room. */
  entryName: string;
  invite: string; letsGo: string; notNow: string;
  bench: string; whichWay: string; driveButton: string;
  routes: Record<ShownRoute, { name: string; line: string }>;
  drive: Record<ShownRoute, string>;
  retry: string; windAgain: string;
  arrival: string; again: string;
  /** Leave at any stage: back to the room the lantern stands in. */
  leave: string;
  /** The arrival's read-back: what happened, in story words. */
  carried: Record<ShownRoute, string>;
  rested: string;
  lit: string;
  /** The picture's description (Rover, the lantern, Pep). */
  scene: { invite: string; arrival: string };
}

const COPY: Record<Lang, LanternCopy> = {
  en: {
    title: "The Valley Lantern Run",
    entryLine: "Pep needs a lantern. Can Rover help?",
    entryName: "The lantern on the shelf",
    invite: "Pep needs a lantern for the workshop. Shall we take Rover?",
    letsGo: "Let's go!", notNow: "Not now",
    bench: "Let's wind the spring and see how far Rover goes.",
    whichWay: "Which way?",
    driveButton: "Drive Rover",
    routes: {
      gentle: { name: "The straight", line: "A calm road under the arches." },
      "wind-explorer": { name: "Gust alley", line: "Windy! Watch the flags." },
    },
    drive: {
      gentle: "Try the route, all the way to the flower.",
      "wind-explorer": "Try the route. The flags show which way the wind blows.",
    },
    retry: "Rover stopped here. Wind again, or change your plan.",
    windAgain: "Wind again",
    arrival: "The lantern is here! Let's enjoy the light.",
    again: "Carry it again",
    leave: "Back to the toybox",
    carried: {
      gentle: "Rover carried the lantern down the straight, under the arches, to the flower.",
      "wind-explorer": "Rover carried the lantern through gust alley, past the flags in the wind.",
    },
    rested: "It rested at {0}, then went on.",
    lit: "Pep hung it in the workshop. Now the workshop glows.",
    scene: {
      invite: "Pep the dog beside Rover, a toy car with a wind-up key, and an unlit lantern.",
      arrival: "Rover and Pep at the workshop under a glowing lantern.",
    },
  },
  he: {
    title: "מסע הפנס בעמק",
    entryLine: "פפ צריך פנס. רובר יכול לעזור?",
    entryName: "הפנס על המדף",
    invite: "פפ צריך פנס לסדנה. ניסע עם רובר?",
    letsGo: "יוצאים לדרך!", notNow: "לא עכשיו",
    bench: "נמתח את הקפיץ ונראה עד לאן רובר ייסע.",
    whichWay: "באיזו דרך?",
    driveButton: "נוסעים עם רובר",
    routes: {
      gentle: { name: "הישורת", line: "דרך רגועה מתחת לקשתות." },
      "wind-explorer": { name: "שביל המשבים", line: "רוח! מסתכלים על הדגלים." },
    },
    drive: {
      gentle: "ננסה את המסלול, עד הפרח.",
      "wind-explorer": "ננסה את המסלול. הדגלים מראים את כיוון הרוח.",
    },
    retry: "רובר עצר כאן. אפשר למתוח שוב או לשנות את התוכנית.",
    windAgain: "מותחים שוב",
    arrival: "הפנס הגיע! איזה אור יפה.",
    again: "מביאים את הפנס שוב",
    leave: "חזרה לארגז הצעצועים",
    carried: {
      gentle: "רובר הביא את הפנס לאורך הישורת, מתחת לקשתות, עד הפרח.",
      "wind-explorer": "רובר הביא את הפנס דרך שביל המשבים, ליד הדגלים ברוח.",
    },
    rested: "הוא נח ליד {0}, ואז המשיך.",
    lit: "פפ תלה אותו בסדנה. עכשיו הסדנה מאירה.",
    scene: {
      invite: "הכלב פפ ליד רובר, מכונית צעצוע עם מפתח קפיץ, ופנס כבוי.",
      arrival: "רובר ופפ בסדנה, מתחת לפנס מאיר.",
    },
  },
};

export function lanternCopy(lang: Lang): LanternCopy { return COPY[lang]; }

/** The arrival's story: the road Rover took, the first place it rested (if it did), the light.
 *  A rest is part of the journey, never a count or a miss. */
export function lanternReadBack(lang: Lang, route: LanternRouteId, stops: readonly PlaceId[]): string[] {
  const c = COPY[lang];
  const shown: ShownRoute = route === "wind-explorer" ? "wind-explorer" : "gentle";
  const lines = [c.carried[shown]];
  if (stops.length) lines.push(c.rested.replace("{0}", WINDUP_RACE_COPY[lang].places[stops[0]]));
  lines.push(c.lit);
  return lines;
}
