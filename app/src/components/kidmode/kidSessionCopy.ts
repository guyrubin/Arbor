/**
 * KS-Studio / KS-09 copy for the Kids Studio sitting, both languages, both registers kept apart:
 *  - `sheet` and `handBack` are the PARENT register (the hand-over sheet, the hand-back card);
 *  - `handover`, `sun`, `goodbye`, `dock` and `shelves` are the CHILD register (Sprout's voice).
 * `handover.grownUp` is the one parent line on a child screen: the board's caption card, read by
 * the grown-up before the device is handed over. It names the same control as the HUD (the leaf).
 *
 * Hebrew addresses the parent in the plural, as the rest of the app does. Counts only: nothing
 * here names a result, a level, a score or a judgement about the child.
 */
import type { Studio3RoomId } from "../../lib/studio3Art";
import type { SunWords } from "./kidSession";

export interface KidSessionCopy {
  sheet: {
    who: string;
    fromThree: (name: string) => string;
    openToday: (name: string) => string;
    rooms: Record<Studio3RoomId, string>;
    roomOnAria: (room: string) => string;
    forLabel: string;
    minutes: (n: number) => string;
    whatHappens: string;
    ends: (n: number) => string;
    endsRest: string;
    noAds: string;
    noAdsRest: string;
    gate: string;
    gateRest: string;
    sameSheet: string;
    handTo: (name: string) => string;
  };
  handover: { hi: (name: string | null) => string; sprout: string; go: string; grownUpTitle: string; grownUp: string };
  sun: Record<SunWords, string>;
  goodbye: { sleepy: string; bye: (name: string | null) => string; waiting: string };
  dock: { make: string };
  shelves: { made: string; found: string; madeEmpty: string; foundEmpty: string; saved: string; saving: string; notSaved: string };
  handBack: {
    eyebrow: string;
    /** The headline around the italic "N minutes": [before, after]. */
    played: (name: string, gender?: string) => [string, string];
    minutes: (n: number) => string;
    places: (n: number) => string;
    made: (n: number) => string;
    keep: string;
    kept: string;
    keepFailed: string;
    share: string;
    copied: string;
    notNow: string;
    footnote: string;
    shareText: (name: string, gender: string | undefined, minutes: number, places: number, made: number) => string;
    keepLine: (name: string, gender: string | undefined, minutes: number, places: number, made: number) => string;
  };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const enLine = (name: string, m: number, p: number, k: number) =>
  `${name} played in Kids Studio for ${m} ${plural(m, "minute", "minutes")}: ${p} ${plural(p, "place", "places")}${k ? `, ${k} made and kept` : ""}`;
const heLine = (name: string, g: string | undefined, m: number, p: number, k: number) => {
  const time = `${m === 1 ? "דקה אחת" : `${m} דקות`}`;
  const where = `${p === 1 ? "מקום אחד" : `${p} מקומות`}${k ? `, ${k} ${k === 1 ? "יצירה נוצרה ונשמרה" : "יצירות נוצרו ונשמרו"}` : ""}`;
  const head = g === "boy" ? `${name} שיחק בסטודיו לילדים ${time}` : g === "girl" ? `${name} שיחקה בסטודיו לילדים ${time}` : `זמן המשחק של ${name} בסטודיו לילדים: ${time}`;
  return `${head}: ${where}`;
};

const EN: KidSessionCopy = {
  sheet: {
    who: "Who is playing?",
    fromThree: (name) => `${name} · from age 3`,
    openToday: (name) => `Open today, made for ${name}’s age:`,
    rooms: {
      toybox: "toys and making",
      story: "stories and pretend",
      sound: "music and sounds",
      trail: "puzzles and games",
      cozy: "calm, quiet play",
    },
    roomOnAria: (room) => `${room} open today`,
    forLabel: "For",
    minutes: (n) => `${n} min`,
    whatHappens: "What happens",
    ends: (n) => `Ends after ${n} min`,
    endsRest: " with Sprout’s goodbye; a sun shrinks, no countdown",
    noAds: "No ads",
    noAdsRest: ", no purchases, no links out",
    gate: "Back through the gate",
    gateRest: ": hold the leaf 3 s, then a sum or your PIN",
    sameSheet: "The same sheet opens from Together’s Kids Studio card.",
    handTo: (name) => `Hand the phone to ${name}`,
  },
  handover: {
    hi: (name) => (name ? `Hi ${name}!` : "Hi there!"),
    sprout: "I’m Sprout. Shall we play?",
    go: "Let’s go!",
    grownUpTitle: "For the grown-up, before you hand over",
    grownUp: "To come back: hold the leaf in the corner for 3 seconds, then answer a sum or your PIN.",
  },
  sun: {
    all: "Time left: almost all of it",
    twoThirds: "Time left: about two thirds",
    half: "Time left: about half",
    oneThird: "Time left: about a third",
    little: "Time left: just a little",
  },
  goodbye: {
    sleepy: "Sprout is getting sleepy.",
    bye: (name) => (name ? `Bye, ${name}! See you next time.` : "Bye! See you next time."),
    waiting: "Your creations wait in My creations.",
  },
  dock: { make: "Let’s make" },
  shelves: {
    made: "I made",
    found: "I found",
    madeEmpty: "Things you make wait here.",
    foundEmpty: "Things you find in games wait here.",
    saved: "Saved",
    saving: "Saving…",
    notSaved: "Not saved",
  },
  handBack: {
    eyebrow: "Kids Studio · back with you",
    played: (name) => [`${name} played for `, ""],
    minutes: (n) => plural(n, "minute", "minutes"),
    places: (n) => plural(n, "place", "places"),
    made: () => "made and kept",
    keep: "Keep in Moments",
    kept: "Kept in Moments",
    keepFailed: "Not kept. Try again.",
    share: "Share",
    copied: "Copied. Paste it wherever you want to send it.",
    notNow: "Not now",
    footnote: "Counts only. Arbor does not score play or read anything into it.",
    shareText: (name, _g, m, p, k) => `${enLine(name, m, p, k)}.`,
    keepLine: (name, _g, m, p, k) => enLine(name, m, p, k),
  },
};

const HE: KidSessionCopy = {
  sheet: {
    who: "מי משחק?",
    fromThree: (name) => `${name} · מגיל 3`,
    openToday: (name) => `פתוח היום, מותאם לגיל של ${name}:`,
    rooms: {
      toybox: "צעצועים ויצירה",
      story: "סיפורים ומשחקי דמיון",
      sound: "מוזיקה וצלילים",
      trail: "חידות ומשחקים",
      cozy: "משחק רגוע ושקט",
    },
    roomOnAria: (room) => `${room} פתוח היום`,
    forLabel: "למשך",
    minutes: (n) => `${n} דק׳`,
    whatHappens: "מה יקרה",
    ends: (n) => `נגמר אחרי ${n} דקות`,
    endsRest: " עם פרידה מנבט; שמש מתכווצת, בלי ספירה לאחור",
    noAds: "בלי פרסומות",
    noAdsRest: ", בלי רכישות ובלי קישורים החוצה",
    gate: "חוזרים דרך השער",
    gateRest: ": מחזיקים את העלה 3 שניות, ואז תרגיל חשבון או הקוד שלכם",
    sameSheet: "אותו מסך נפתח גם מכרטיס הסטודיו לילדים ב״ביחד״.",
    handTo: (name) => `העבירו את הטלפון אל ${name}`,
  },
  handover: {
    hi: (name) => (name ? `היי ${name}!` : "היי!"),
    sprout: "אני נבט. נשחק?",
    go: "יוצאים לדרך!",
    grownUpTitle: "למבוגרים, לפני שמעבירים",
    grownUp: "כדי לחזור: החזיקו את העלה שבפינה 3 שניות, ואז ענו על תרגיל חשבון או הקלידו את הקוד שלכם.",
  },
  sun: {
    all: "הזמן שנשאר: כמעט כולו",
    twoThirds: "הזמן שנשאר: בערך שני שלישים",
    half: "הזמן שנשאר: בערך חצי",
    oneThird: "הזמן שנשאר: בערך שליש",
    little: "הזמן שנשאר: רק קצת",
  },
  goodbye: {
    sleepy: "נבט מתחיל להיות עייף.",
    bye: (name) => (name ? `ביי, ${name}! נתראה בפעם הבאה.` : "ביי! נתראה בפעם הבאה."),
    waiting: "מה שיצרתם מחכה ב״היצירות שלי״.",
  },
  dock: { make: "בואו ניצור" },
  shelves: {
    made: "יצרתי",
    found: "מצאתי",
    madeEmpty: "מה שיוצרים מחכה כאן.",
    foundEmpty: "מה שמוצאים במשחקים מחכה כאן.",
    saved: "נשמר",
    saving: "שומרים…",
    notSaved: "לא נשמר",
  },
  handBack: {
    eyebrow: "הסטודיו לילדים · חזרה אליכם",
    played: (name, gender) => [gender === "boy" ? `${name} שיחק ` : gender === "girl" ? `${name} שיחקה ` : `זמן המשחק של ${name}: `, ""],
    minutes: (n) => plural(n, "דקה", "דקות"),
    places: (n) => plural(n, "מקום", "מקומות"),
    made: (n) => plural(n, "נוצרה ונשמרה", "נוצרו ונשמרו"),
    keep: "שמירה ברגעים",
    kept: "נשמר ברגעים",
    keepFailed: "לא נשמר. נסו שוב.",
    share: "שיתוף",
    copied: "הועתק. אפשר להדביק ולשלוח לאן שתרצו.",
    notNow: "לא עכשיו",
    footnote: "רק ספירה. ארבור לא נותנת ציון למשחק ולא מסיקה ממנו דבר.",
    shareText: (name, g, m, p, k) => `${heLine(name, g, m, p, k)}.`,
    keepLine: (name, g, m, p, k) => heLine(name, g, m, p, k),
  },
};

export function kidSessionCopy(lang: "en" | "he"): KidSessionCopy {
  return lang === "he" ? HE : EN;
}
