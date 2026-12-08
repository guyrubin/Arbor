/**
 * V15 AI-02 / context-in — lane-local copy (EN + HE) for typed answer objects
 * and the "About" context chip. Kept here, not in i18n.ts, so parallel lanes
 * never collide. Plain parent register: counts, never verdicts.
 */
export type ObjectLang = "en" | "he";
export type ObjectKindKey = "learn" | "routine" | "program" | "area" | "record";

export interface AnswerObjectsCopy {
  heading: string;
  kind: Record<ObjectKindKey, string>;
  open: (kind: string, title: string) => string;
  learnState: { saved: string; read: string; unread: string };
  learnMinutes: (n: number) => string;
  routineWhat: (steps: number, time: string) => string;
  routineState: string;
  programWhat: string;
  programWeek: (n: number) => string;
  programActive: string;
  areaKept: (n: number) => string;
  areaNone: string;
  about: string;
  aboutRemove: (label: string) => string;
  aboutOpen: (label: string) => string;
  step: (n: number) => string;
  draft: (label: string) => string;
  learnDraft: (title: string) => string;
}

const EN: AnswerObjectsCopy = {
  heading: "Open in Arbor",
  kind: { learn: "Learn read", routine: "Routine", program: "Program", area: "Area", record: "Kept record" },
  open: (kind, title) => `Open ${kind}: ${title}`,
  learnState: { saved: "Saved", read: "Read", unread: "Not read yet" },
  learnMinutes: (n) => `${n}-min read`,
  routineWhat: (steps, time) => `${steps} steps · ${time}`,
  routineState: "Ready to start",
  programWhat: "Your family's program",
  programWeek: (n) => `Week ${n}`,
  programActive: "Active",
  areaKept: (n) => (n === 1 ? "1 kept" : `${n} kept`),
  areaNone: "Nothing kept yet",
  about: "About",
  aboutRemove: (label) => `Remove “${label}” from this question`,
  aboutOpen: (label) => `Open ${label}`,
  step: (n) => `step ${n}`,
  draft: (label) => `Can we talk about ${label}?`,
  learnDraft: (title) => `I read “${title}”. How could it fit our days?`,
};

const HE: AnswerObjectsCopy = {
  heading: "לפתוח בארבור",
  kind: { learn: "קריאה", routine: "שגרה", program: "תוכנית", area: "תחום", record: "רשומה שמורה" },
  open: (kind, title) => `פתיחת ${kind}: ${title}`,
  learnState: { saved: "שמור", read: "נקרא", unread: "עוד לא נקרא" },
  learnMinutes: (n) => `קריאה של ${n} דק׳`,
  routineWhat: (steps, time) => `${steps} צעדים · ${time}`,
  routineState: "מוכנה להתחלה",
  programWhat: "התוכנית של המשפחה",
  programWeek: (n) => `שבוע ${n}`,
  programActive: "פעילה",
  areaKept: (n) => (n === 1 ? "דבר אחד שמור" : `${n} שמורים`),
  areaNone: "עוד לא נשמר כלום",
  about: "על",
  aboutRemove: (label) => `להסיר את „${label}” מהשאלה`,
  aboutOpen: (label) => `לפתוח את ${label}`,
  step: (n) => `שלב ${n}`,
  draft: (label) => `אפשר לדבר על ${label}?`,
  learnDraft: (title) => `קראתי את „${title}”. איך זה יכול להתאים לימים שלנו?`,
};

export const answerObjectsCopy = (lang: ObjectLang): AnswerObjectsCopy => (lang === "he" ? HE : EN);
