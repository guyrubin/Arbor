/**
 * JOURNEY-04 / JOURNEY-05 (board AB-Onboard step 4, AB-FirstWeek Day 1 and Day 5):
 * the words of the first evening's close and the once-only co-parent ask on Now.
 * Both parent languages travel together (shape pinned equal in the tests); Hebrew
 * addresses the parent in the plural, as the rest of Now does. No score, no count
 * about the child, no lock-screen claim (the lock screen is off until turned on, D2).
 */
export const FIRST_WEEK_COPY = {
  en: {
    eyebrow: "Your first evening with Arbor",
    keptEyebrow: "Kept · a routine",
    keptSteps: (n: number) => (n === 1 ? "one step" : n === 2 ? "two steps" : n === 3 ? "three steps" : `${n} steps`),
    keptFrom: "from tonight’s answer",
    noticeEyebrow: "To notice · in pencil",
    nextEyebrow: (when: string) => `Next time · ${when}`,
    nextRoutine: (routine: string) => `${routine} opens here on Now, one step at a time.`,
    nextPlain: (name: string) => `Now opens with one thing for ${name}.`,
    // JOURNEY-05 — works best with two.
    shareEyebrow: "Works best with two",
    shareTitle: (name: string) => `Share ${name}’s routine and record with the other parent`,
    shareRows: (routine: string) => [`${routine}, on their mornings too`, "Keeps moments too, by voice or in words", "Not your For you, not your questions"],
    shareDone: (routine: string, days: number) => `${routine} · ${days === 1 ? "1 morning done" : `${days} mornings done`}`,
    shareSend: "Send a link",
    shareNotNow: "Not now",
    shareError: "That didn’t send. Try again.",
  },
  he: {
    eyebrow: "הערב הראשון שלכם עם ארבור",
    keptEyebrow: "נשמר · שגרה",
    keptSteps: (n: number) => (n === 1 ? "צעד אחד" : n === 2 ? "שני צעדים" : n === 3 ? "שלושה צעדים" : `${n} צעדים`),
    keptFrom: "מהתשובה של הערב",
    noticeEyebrow: "לשים לב · בעיפרון",
    nextEyebrow: (when: string) => `בפעם הבאה · ${when}`,
    nextRoutine: (routine: string) => `${routine} ייפתח כאן, במסך עכשיו, צעד אחר צעד.`,
    nextPlain: (name: string) => `מסך עכשיו ייפתח עם דבר אחד בשביל ${name}.`,
    shareEyebrow: "עובד הכי טוב בשניים",
    shareTitle: (name: string) => `לשתף את השגרה והרשומה של ${name} עם ההורה השני`,
    shareRows: (routine: string) => [`${routine}, גם בבקרים שלו או שלה`, "שומרים רגעים גם בקול או במילים", "לא ה״בשבילכם״ שלכם, לא השאלות שלכם"],
    shareDone: (routine: string, days: number) => `${routine} · ${days === 1 ? "בוקר אחד נעשה" : `${days} בקרים נעשו`}`,
    shareSend: "לשלוח קישור",
    shareNotNow: "לא עכשיו",
    shareError: "זה לא נשלח. נסו שוב.",
  },
} as const;

export type FirstWeekCopy = (typeof FIRST_WEEK_COPY)["en" | "he"];
