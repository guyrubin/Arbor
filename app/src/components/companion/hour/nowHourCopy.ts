/**
 * H04 — Now by the hour: the words the hour list adds (board AB-Now-D,
 * AB-Phone, AB-Hebrew-Phone). Both parent languages travel together; the
 * shapes are pinned equal (nowHourCopy.test.ts). Hebrew is gender-neutral
 * (plural address to the parent); a child's name is isolated by the caller.
 * No score, no percent, no "AI", no question mark: the one-tap question keeps
 * its own copy (RIGHT_NOW_COPY / the Tonight seams).
 * Hebrew strings other than the board's own ("זה הכול להערב."; the book's
 * "לפתוח את הספר" is planStrings card.open) ship as written (G-HE lifted,
 * Release 2); native review continues on the live strings.
 */
import type { NowHour } from "./nowHour";

type Pair = readonly [string, string];

export const NOW_HOUR_COPY = {
  en: {
    why: { morning: "Leaving the house leads", day: "A quiet minute: notice one thing", evening: "Bedtime leads; the rest waits", sunday: "The look-back leads" } satisfies Record<NowHour, string>,
    hello: { morning: ["Good morning.", "Out the door."], day: ["A quiet minute.", "One thing to notice."], evening: ["Good evening.", "One thing before bed."], sunday: ["Your week", "with {name}."] } satisfies Record<NowHour, Pair>,
    endWord: { morning: "this morning", day: "now", evening: "tonight", sunday: "this week" } satisfies Record<NowHour, string>,
    end: (w: string) => `That’s everything for ${w}. Done things leave this list.`,
    region: "Now, by the hour",
    stepOf: (i: number, n: number) => `step ${i} of ${n}`,
    routineEyebrow: (routine: string, step: string) => `${routine} · ${step}`,
    routineSub: "Tick each step as it happens. It starts fresh tomorrow.",
    openRoutine: "Open the routine",
    fromRoutine: (d: string) => `your routine of ${d}`,
    fromPlan: (d: string) => `your plan of ${d}`,
    planEyebrow: "Tonight · the plan book",
    nightOf: (n: number, total: number) => `Night ${n} of ${total}`,
    nightsAria: (n: number, total: number) => `Night ${n} of ${total}`,
    sayAtDoor: "Say at the door",
    readItToMe: "Read it to me",
    seeFamilyWeek: "See the family week",
    keepMoment: "Keep a moment",
    keepMomentSub: (name: string) => `Something ${name} said or did today, in your words or a photo.`,
    keepIt: "Keep it",
    worth: "Worth knowing",
    readMinutes: (m: number) => `${m}-minute read`,
    beforeTomorrow: "Before tomorrow",
    tomorrowMorning: "Tomorrow morning",
    seeWeek: "See the week",
    visit: "Coming up",
    prepareVisit: "Prepare the visit",
    program: "Your program",
    openProgram: "Open the program",
    nextWeekNotice: "Next week, notice",
    openArea: "Open in My child",
    tonightEyebrow: "One tap · tonight",
    children: "The children · one line each",
    newest: "Newest:",
    next: "Next to notice:",
    /** A sibling's continuation (a carry-over, tomorrow's reason) in Next's place. */
    nextUp: "Next:",
    nothingKept: "Nothing kept yet.",
    openPortrait: (name: string) => `Open ${name}’s portrait`,
    keptSection: "The rest of the week",
  },
  he: {
    why: { morning: "היציאה מהבית קודמת", day: "רגע שקט: לשים לב לדבר אחד", evening: "השינה קודמת; השאר מחכה", sunday: "המבט לאחור קודם" } satisfies Record<NowHour, string>,
    hello: { morning: ["בוקר טוב.", "יוצאים מהבית."], day: ["רגע שקט.", "דבר אחד לשים לב אליו."], evening: ["ערב טוב.", "דבר אחד לפני השינה."], sunday: ["השבוע שלכם", "עם {name}."] } satisfies Record<NowHour, Pair>,
    endWord: { morning: "לבוקר הזה", day: "לעכשיו", evening: "להערב", sunday: "לשבוע הזה" } satisfies Record<NowHour, string>,
    end: (w: string) => `זה הכול ${w}. מה שנעשה יורד מהרשימה.`,
    region: "עכשיו, לפי השעה",
    stepOf: (i: number, n: number) => `צעד ${i} מתוך ${n}`,
    routineEyebrow: (routine: string, step: string) => `${routine} · ${step}`,
    routineSub: "מסמנים כל צעד כשהוא קורה. מחר מתחילים מחדש.",
    openRoutine: "לפתוח את השגרה",
    fromRoutine: (d: string) => `השגרה שלכם מ־${d}`,
    fromPlan: (d: string) => `התוכנית שלכם מ־${d}`,
    planEyebrow: "הערב · ספר התוכנית",
    nightOf: (n: number, total: number) => `לילה ${n} מתוך ${total}`,
    nightsAria: (n: number, total: number) => `לילה ${n} מתוך ${total}`,
    sayAtDoor: "מה לומר ביציאה",
    readItToMe: "להקריא לי",
    seeFamilyWeek: "לשבוע המשפחתי",
    keepMoment: "לשמור רגע",
    keepMomentSub: (name: string) => `משהו ש${name} אמר/ה או עשה/תה היום, במילים שלכם או בתמונה.`,
    keepIt: "לשמור",
    worth: "כדאי לדעת",
    readMinutes: (m: number) => `קריאה של ${m} דקות`,
    beforeTomorrow: "לפני מחר",
    tomorrowMorning: "מחר בבוקר",
    seeWeek: "לכל השבוע",
    visit: "בקרוב",
    prepareVisit: "להכין את הביקור",
    program: "התוכנית שלכם",
    openProgram: "לפתוח את התוכנית",
    nextWeekNotice: "בשבוע הבא, לשים לב",
    openArea: "לפתוח ב״הילד שלי״",
    tonightEyebrow: "הקשה אחת · הערב",
    children: "הילדים · שורה לכל אחד",
    newest: "האחרון:",
    next: "הדבר הבא לשים לב אליו:",
    nextUp: "הבא:",
    nothingKept: "עוד לא נשמר כלום.",
    openPortrait: (name: string) => `לדיוקן של ${name}`,
    keptSection: "שאר השבוע",
  },
} as const;

export type NowHourCopy = (typeof NOW_HOUR_COPY)["en" | "he"];
