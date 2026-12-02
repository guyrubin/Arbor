/**
 * H24 (KS-Studio §1–§4) — the Kids Studio sheet, hand-over, map, goodbye and
 * recap words, EN and HE. Kept beside the feature (not in i18n.ts) so parallel
 * streams do not collide. Two registers, kept apart: `sheet` and `recap` speak
 * to the parent; `kid` speaks to the child (no digits, no grown-up words).
 * Hebrew: the parent is addressed in the plural; the child by name, in forms
 * that read the same for a boy and a girl. AI-written, native review (G-HE).
 */
import type { KidWorldUnit } from "./kidWorlds";

export interface KidsStudioCopy {
  sheet: {
    who: string;
    fromThree: (name: string) => string;
    open: (age: number | null) => string;
    counted: (unit: KidWorldUnit) => string;
    what: Record<string, string>;
    /** KS-Studio: Story Quest's line names whose stories they are ("his stories"). */
    whatFor: (id: string, gender?: string) => string;
    forLabel: string;
    minutes: (n: number) => string;
    whatHappens: string;
    ends: (n: number) => string;
    endsSub: string;
    micOff: string;
    micOffSub: string;
    gate: string;
    gateSub: string;
    handOver: (name: string) => string;
    noneOpen: string;
    sameSheet: string;
    setPin: string;
    pinHint: string;
  };
  kid: {
    hello: (name: string) => string;
    shallWe: string;
    go: string;
    grownUpTitle: string;
    grownUpLine: string;
    whereTo: string;
    sunLabel: string;
    sleepy: string;
    bye: (name: string) => string;
    seeYou: string;
    gateTitle: string;
    gateLine: string;
  };
  recap: {
    unit: (unit: KidWorldUnit, n: number) => string;
    world: (title: string, count: string) => string;
    tomorrow: (title: string) => string;
  };
}

const EN_AGES: Record<number, string> = { 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight" };
const HE_AGES: Record<number, string> = { 3: "שלוש", 4: "ארבע", 5: "חמש", 6: "שש", 7: "שבע", 8: "שמונה" };
const unitEn = (u: KidWorldUnit, n: number) => u === "stories" ? (n === 1 ? "1 story" : `${n} stories`) : u === "tries" ? (n === 1 ? "1 try" : `${n} tries`) : (n === 1 ? "1 round" : `${n} rounds`);
const unitHe = (u: KidWorldUnit, n: number) => u === "stories" ? (n === 1 ? "סיפור אחד" : `${n} סיפורים`) : u === "tries" ? (n === 1 ? "ניסיון אחד" : `${n} ניסיונות`) : (n === 1 ? "סבב אחד" : `${n} סבבים`);

const en: KidsStudioCopy = {
  sheet: {
    who: "Who is playing?",
    fromThree: (name) => `${name} · from age 3`,
    open: (age) => age && age >= 3 ? `Open today, made for ${EN_AGES[age] ?? age}-year-olds:` : "Open today:",
    counted: (u) => `counted in ${u === "stories" ? "stories" : u === "tries" ? "tries" : "rounds"}`,
    what: { adventures: "stories", pose: "moving", beat: "rhythm", memory: "memory", feelings: "feelings", mimic: "faces", pattern: "patterns", reading: "letters" },
    whatFor: (id, gender) => id === "adventures" && (gender === "boy" || gender === "girl") ? `${gender === "boy" ? "his" : "her"} stories` : en.sheet.what[id] ?? id,
    forLabel: "For",
    minutes: (n) => `${n} min`,
    whatHappens: "What happens",
    ends: (n) => `Ends after ${n} min`,
    endsSub: " with Sprout’s goodbye; a sun shrinks, no countdown",
    micOff: "Microphone off",
    micOffSub: ", no ads, no links out",
    gate: "Back through the gate",
    gateSub: ": hold the leaf 3 s, then a sum or your PIN",
    handOver: (name) => `Hand the phone to ${name}`,
    noneOpen: "Open at least one world to start.",
    sameSheet: "The same sheet opens from Together’s Kids Studio card.",
    setPin: "Set a PIN",
    pinHint: "A 4-digit PIN can replace the sum.",
  },
  kid: {
    hello: (name) => name ? `Hi ${name}!` : "Hi!",
    shallWe: "I’m Sprout. Shall we play?",
    go: "Let’s go!",
    grownUpTitle: "For the grown-up, before you hand over",
    grownUpLine: "To come back: hold the leaf in the corner for 3 seconds, then answer a sum or your PIN.",
    whereTo: "Where to?",
    sunLabel: "Sprout’s sun",
    sleepy: "Sprout is getting sleepy.",
    bye: (name) => name ? `Bye, ${name}!` : "Bye-bye!",
    seeYou: "See you next time.",
    gateTitle: "Grown-up gate",
    gateLine: "Hold the leaf for 3 seconds, then answer a sum or your PIN.",
  },
  recap: {
    unit: unitEn,
    world: (title, count) => `${title}, ${count}`,
    tomorrow: (title) => `Tomorrow: ${title}`,
  },
};

const he: KidsStudioCopy = {
  sheet: {
    who: "תור מי לשחק?",
    fromThree: (name) => `${name} · מגיל 3`,
    open: (age) => age && age >= 3 ? `פתוח היום, מותאם לגיל ${HE_AGES[age] ?? age}:` : "פתוח היום:",
    counted: (u) => `נספר ב${u === "stories" ? "סיפורים" : u === "tries" ? "ניסיונות" : "סבבים"}`,
    what: { adventures: "סיפורים", pose: "תנועה", beat: "קצב", memory: "זיכרון", feelings: "רגשות", mimic: "פרצופים", pattern: "תבניות", reading: "אותיות" },
    whatFor: (id, gender) => id === "adventures" && (gender === "boy" || gender === "girl") ? `הסיפורים ${gender === "boy" ? "שלו" : "שלה"}` : he.sheet.what[id] ?? id,
    forLabel: "למשך",
    minutes: (n) => `${n} דק׳`,
    whatHappens: "מה יקרה",
    ends: (n) => `מסתיים אחרי ${n} דק׳`,
    endsSub: " בפרידה של נבט; שמש שמתכווצת, בלי ספירה לאחור",
    micOff: "המיקרופון כבוי",
    micOffSub: ", בלי פרסומות, בלי קישורים החוצה",
    gate: "חוזרים דרך השער",
    gateSub: ": מחזיקים את העלה 3 שניות, ואז תרגיל חשבון או הקוד שלכם",
    handOver: (name) => `מעבירים את הטלפון ל${name}`,
    noneOpen: "פותחים לפחות עולם אחד כדי להתחיל.",
    sameSheet: "אותו מסך נפתח גם מהכרטיס של הסטודיו לילדים ב„ביחד”.",
    setPin: "קביעת קוד",
    pinHint: "קוד בן 4 ספרות יכול להחליף את תרגיל החשבון.",
  },
  kid: {
    hello: (name) => name ? `היי ${name}!` : "היי!",
    shallWe: "אני נבט. נשחק?",
    go: "יוצאים לדרך!",
    grownUpTitle: "למבוגר, לפני שמעבירים",
    grownUpLine: "כדי לחזור: מחזיקים את העלה בפינה 3 שניות, ואז עונים על תרגיל חשבון או מקלידים את הקוד שלכם.",
    whereTo: "לאן הולכים?",
    sunLabel: "השמש של נבט",
    sleepy: "נבט מתחיל להתעייף.",
    bye: (name) => name ? `ביי, ${name}!` : "ביי ביי!",
    seeYou: "נתראה בפעם הבאה.",
    gateTitle: "שער המבוגרים",
    gateLine: "מחזיקים את העלה 3 שניות, ואז עונים על תרגיל חשבון או מקלידים את הקוד שלכם.",
  },
  recap: {
    unit: unitHe,
    world: (title, count) => `${title}, ${count}`,
    tomorrow: (title) => `למחר: ${title}`,
  },
};

export function kidsStudioCopy(lang: "en" | "he"): KidsStudioCopy {
  return lang === "he" ? he : en;
}
