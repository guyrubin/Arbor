/** Chaos Garage → the big track: every line EN + HE. Kid Hebrew is gender-free toward the child
 *  (plural "we", infinitives, Rover in the third person); no score, time, "best" or numerals. */
import type { GarageAddon, GarageWheels } from "../../studio3/garageRules";
import type { GarageLiveLine, GaragePart, GaragePartEffect, GarageTradeOff } from "./garageDriveRules";

export interface GarageDriveCopy {
  title: string;
  /** The garage tray's door, and its spoken name. */
  door: string; doorLabel: string;
  drive: string;
  /** "New: {0}. Let's see what changes!" ({0}: the part's name). */
  changed: string;
  rest: string; windAgain: string;
  arrival: string; partsDid: string; plain: string;
  improve: string; again: string; backToGarage: string;
  buildAlt: string; sceneArrival: string;
  springNames: { soft: string; middle: string; tight: string };
  partNames: Record<GaragePart, string>;
  effects: Record<GaragePartEffect, string>;
  tradeOffs: Record<GarageTradeOff, string>;
  live: Record<GarageLiveLine, string>;
  /** What each choice will do, in a few words (shown under its name on the improve buttons). */
  wheelHints: Record<GarageWheels, string>;
  springHints: { soft: string; middle: string; tight: string };
  addonHints: Record<GarageAddon, string>;
  /** The bouncy wheels' hint for 5–6 (no trade-off). */
}

const EN: GarageDriveCopy = {
  title: "The big track",
  door: "Big track", doorLabel: "Drive our rover on the big track",
  drive: "Wind the key and let go. Let's see what the parts do!",
  changed: "New: {0}. Let's see what changes!",
  rest: "Rover is resting. Wind again to go on.", windAgain: "Wind again",
  arrival: "Rover reached the flower!", partsDid: "What the parts did:", plain: "Rover's own wheels and spring did the job.",
  improve: "Change one part and drive again:", again: "Drive again", backToGarage: "Back to the garage",
  buildAlt: "Our rover, with the parts from the garage", sceneArrival: "Rover in the garage, with Bebe and GobGob cheering",
  springNames: { soft: "Soft spring", middle: "Middle spring", tight: "Tight spring" },
  partNames: { wheels: "Wheels", spring: "Spring", addon: "Add-on" },
  effects: {
    wingFly: "The wing kept Rover in the air longer.",
    bouncyLand: "Boing! The bouncy wheels landed without slowing down.",
    bumperWind: "The heavy bumper hardly felt the wind.",
    bigWheels: "The big wheels rolled easily, so Rover went further.",
    springTight: "The tight spring gave a big push.",
    springSoft: "The soft spring gave a gentle push.",
    flagLight: "The flag is light, so Rover rolled easily.",
    bouncySquish: "The bouncy wheels squished on the floor, so Rover didn't roll quite as far.",
  },
  tradeOffs: {
    wingWind: "But the wing catches the wind too. Wind from behind helps; wind in front slows Rover down.",
    bumperHeavy: "But with a heavy bumper, Rover doesn't roll quite as far.",
    bouncySquish: "But bouncy wheels squish on the floor, so Rover doesn't roll quite as far.",
  },
  live: {
    wingUp: "The wing is holding Rover up!",
    bouncyBoing: "Boing! The bouncy wheels kept the speed!",
    bumperCalm: "The heavy bumper hardly feels the wind.",
    wingGust: "The wing catches the wind!",
    steep: "Steep! More turns of the key help Rover climb.",
  },
  wheelHints: { small: "Rover's own wheels", big: "Roll easily", bouncy: "Land without slowing, squish on the floor" },
  springHints: { soft: "A gentle push", middle: "A medium push", tight: "A bigger push" },
  addonHints: { wing: "Floats longer, catches the wind", bumper: "Heavy: the wind hardly moves it", flag: "Light: rolls easily" },
};

const HE: GarageDriveCopy = {
  title: "המסלול הגדול",
  door: "למסלול הגדול", doorLabel: "נוסעים עם הרובר שלנו במסלול הגדול",
  drive: "מסובבים את המפתח ומשחררים. נראה מה החלקים עושים!",
  changed: "חדש: {0}. נראה מה משתנה!",
  rest: "רובר נח רגע. מותחים שוב וממשיכים.", windAgain: "למתוח שוב",
  arrival: "רובר הגיע לפרח!", partsDid: "מה החלקים עשו:", plain: "הגלגלים והקפיץ של רובר עשו את העבודה.",
  improve: "מחליפים חלק אחד ונוסעים שוב:", again: "עוד נסיעה", backToGarage: "חזרה למוסך",
  buildAlt: "הרובר שלנו, עם החלקים מהמוסך", sceneArrival: "רובר במוסך, ובבה וגובגוב מריעים",
  springNames: { soft: "קפיץ רך", middle: "קפיץ בינוני", tight: "קפיץ מתוח" },
  partNames: { wheels: "גלגלים", spring: "קפיץ", addon: "תוספת" },
  effects: {
    wingFly: "הכנף החזיקה את רובר באוויר יותר זמן.",
    bouncyLand: "בוינג! הגלגלים הקופצניים נחתו בלי להאט.",
    bumperWind: "הפגוש הכבד כמעט לא הרגיש את הרוח.",
    bigWheels: "הגלגלים הגדולים התגלגלו בקלות, ורובר הגיע רחוק יותר.",
    springTight: "הקפיץ המתוח נתן דחיפה גדולה.",
    springSoft: "הקפיץ הרך נתן דחיפה עדינה.",
    flagLight: "הדגל קל, אז רובר התגלגל בקלות.",
    bouncySquish: "הגלגלים הקופצניים נמעכו על הרצפה, אז רובר הגיע קצת פחות רחוק.",
  },
  tradeOffs: {
    wingWind: "אבל הכנף תופסת גם את הרוח. רוח מאחור עוזרת, ורוח מקדימה מאטה את רובר.",
    bumperHeavy: "אבל עם פגוש כבד, רובר מתגלגל קצת פחות רחוק.",
    bouncySquish: "אבל גלגלים קופצניים נמעכים על הרצפה, אז רובר מתגלגל קצת פחות רחוק.",
  },
  live: {
    wingUp: "הכנף מחזיקה את רובר למעלה!",
    bouncyBoing: "בוינג! הגלגלים הקופצניים שמרו על המהירות!",
    bumperCalm: "הפגוש הכבד כמעט לא מרגיש את הרוח.",
    wingGust: "הכנף תופסת את הרוח!",
    steep: "תלול! עוד סיבובים של המפתח יעזרו לרובר לטפס.",
  },
  wheelHints: { small: "הגלגלים של רובר", big: "מתגלגלים בקלות", bouncy: "נוחתים בלי להאט, נמעכים על הרצפה" },
  springHints: { soft: "דחיפה עדינה", middle: "דחיפה בינונית", tight: "דחיפה גדולה יותר" },
  addonHints: { wing: "מרחפת יותר זמן, תופסת רוח", bumper: "כבד: הרוח כמעט לא מזיזה אותו", flag: "קל: מתגלגל בקלות" },
};

export function garageDriveCopy(lang: "en" | "he"): GarageDriveCopy {
  return lang === "he" ? HE : EN;
}

export function fillGarageLine(template: string, value: string): string {
  return template.replace("{0}", value);
}
