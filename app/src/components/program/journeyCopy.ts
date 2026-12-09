/**
 * V15 lane B3 — the words of the program JOURNEY (ProgramJourney.tsx and the
 * Care path's compact rail). Both parent languages travel together; their
 * shapes are pinned equal (programJourney.test.tsx). Hebrew addresses the
 * parent in the plural and never genders the child. No score, no percent, no
 * "done", "passed", "complete" or "progress" word: a week before this one is
 * "past" (the calendar moved on), never achieved.
 */
type Fn1 = (a: string | number) => string;
type Fn2 = (a: string | number, b: string | number) => string;
type Fn3 = (a: string | number, b: string | number, c: string | number) => string;

export type JourneyFrom = "programs" | "masterclasses" | "care" | "development" | "overview";

export interface JourneyCopy {
  kind: string;
  places: Record<JourneyFrom, string>;
  programsCrumb: string;
  backTo: Fn1;
  weeks: Fn1;
  builtFor: Fn2;
  pilot: string;
  status: { active: Fn2; paused: Fn1; notStarted: string };
  statusShort: { active: string; paused: string };
  yourPrograms: string;
  stagesTitle: string;
  stagesHint: string;
  stagesHintPreview: string;
  weekShort: Fn1;
  state: { past: string; current: string; paused: string; ahead: string; preview: string };
  tileDays: Fn1;
  tileNothing: string;
  tileAria: Fn3;
  inspectorKicker: Fn2;
  about: string;
  practices: Fn1;
  aLine: string;
  recorded: string;
  recordedIn: Fn2;
  nothingRecorded: string;
  notReached: string;
  notReachedPaused: string;
  previewRecorded: string;
  notLoaded: string;
  opens: Fn1;
  next: string;
  backToCurrent: Fn1;
  pastNote: Fn1;
  aheadNote: Fn1;
  blockedResume: Fn1;
  blockedStart: Fn1;
  openOther: Fn1;
  previewNote: string;
  tooYoung: Fn1;
  knowledge: string;
  knowledgeNote: string;
  weekRead: Fn1;
  minutes: Fn1;
  firstWeek: Fn1;
  keepTitle: string;
  thisWeekRead: string;
  knowledgeNone: string;
  continuity: string;
  playbook: { title: string; sub: string };
  routine: { title: string; sub: string };
  stories: { title: string; sub: string };
  ask: string;
  /** The draft after the "About: program · week" chip (the chip names program and week). */
  askDraft: Fn1;
  previewWeeks: string;
  careRail: Fn1;
  careOpenWeek: Fn1;
  around: string;
}

const EN: JourneyCopy = {
  kind: "Journey",
  places: { programs: "Together", masterclasses: "For you", care: "Care", development: "My child", overview: "Now" },
  programsCrumb: "Programs",
  backTo: (p) => `Back to ${p}`,
  weeks: (n) => `${n} weeks`,
  builtFor: (a, b) => `built for ${a} to ${b}`,
  pilot: "pilot content",
  status: { active: (n, t) => `Running · week ${n} of ${t}`, paused: (n) => `Paused in week ${n}`, notStarted: "Not started" },
  statusShort: { active: "Running", paused: "Paused" },
  yourPrograms: "Programs",
  stagesTitle: "The weeks",
  stagesHint: "Pick a week to see what it is about and what was recorded in it.",
  stagesHintPreview: "Pick a week to read what it is about. Nothing is recorded before you start.",
  weekShort: (n) => `Week ${n}`,
  state: { past: "Past", current: "This week", paused: "Paused here", ahead: "Ahead", preview: "Not started" },
  tileDays: (n) => (Number(n) === 1 ? "1 practice day" : `${n} practice days`),
  tileNothing: "Nothing recorded",
  tileAria: (n, title, state) => `Week ${n}, ${title}. ${state}`,
  inspectorKicker: (n, s) => `Week ${n} · ${s}`,
  about: "What this week is about",
  practices: (n) => (Number(n) === 1 ? "1 short practice" : `${n} short practices`),
  aLine: "A line to try",
  recorded: "What was recorded",
  recordedIn: (a, b) => `${a} to ${b}`,
  nothingRecorded: "Nothing recorded in this week.",
  notReached: "Not reached yet, so nothing is recorded.",
  notReachedPaused: "The program is paused. This week opens after you pick it up.",
  previewRecorded: "Not started. Nothing is recorded until you start the program.",
  notLoaded: "Not loaded",
  opens: (d) => `Opens ${d}`,
  next: "Next step",
  backToCurrent: (n) => `Go to this week (week ${n})`,
  pastNote: (n) => `This week is behind you; it stays here as a record. Today's practice comes from week ${n}.`,
  aheadNote: (n) => `Read ahead freely. Today's practice comes from week ${n}.`,
  blockedResume: (o) => `${o} is running. One program runs at a time: pause it first, then pick this one up.`,
  blockedStart: (o) => `${o} is running. One program runs at a time: pause or finish it before starting this one.`,
  openOther: (o) => `Open ${o}`,
  previewNote: "A preview of the weeks as written. Nothing is saved until you start.",
  tooYoung: (a) => `Opens from ${a}.`,
  knowledge: "Connected knowledge",
  knowledgeNote: "Editorial navigation · not a causal claim",
  weekRead: (n) => `Week ${n}'s read`,
  minutes: (n) => `${n} min`,
  firstWeek: (n) => `first week ${n}`,
  keepTitle: "Hopes and what you share",
  thisWeekRead: "This week's read",
  knowledgeNone: "No approved read is linked to this program yet.",
  continuity: "Reflection and continuity",
  playbook: { title: "Your playbook", sub: "Understand, try, reflect, adapt" },
  routine: { title: "Bedtime routine", sub: "The routine this program builds on" },
  stories: { title: "Stories", sub: "Shared books at bedtime" },
  ask: "Ask Arbor about this week",
  askDraft: (t) => `${t}: `,
  previewWeeks: "See the weeks",
  careRail: (p) => `${p}: the weeks`,
  careOpenWeek: (n) => `Open week ${n} in the program`,
  around: "Around this program",
};

const HE: JourneyCopy = {
  kind: "מסלול",
  places: { programs: "ביחד", masterclasses: "בשבילך", care: "טיפול ומלווים", development: "הילד שלי", overview: "עכשיו" },
  programsCrumb: "תוכניות",
  backTo: (p) => `חזרה אל ${p}`,
  weeks: (n) => `${n} שבועות`,
  builtFor: (a, b) => `נבנתה לגילאי ${a} עד ${b}`,
  pilot: "תוכן בפיילוט",
  status: { active: (n, t) => `פעילה · שבוע ${n} מתוך ${t}`, paused: (n) => `בהשהיה בשבוע ${n}`, notStarted: "לא התחלתם" },
  statusShort: { active: "פעילה", paused: "בהשהיה" },
  yourPrograms: "תוכניות",
  stagesTitle: "השבועות",
  stagesHint: "בחרו שבוע כדי לראות במה הוא עוסק ומה נרשם בו.",
  stagesHintPreview: "בחרו שבוע כדי לקרוא במה הוא עוסק. שום דבר לא נרשם לפני שמתחילים.",
  weekShort: (n) => `שבוע ${n}`,
  state: { past: "מאחוריכם", current: "השבוע", paused: "בהשהיה כאן", ahead: "בהמשך", preview: "לא התחלתם" },
  tileDays: (n) => (Number(n) === 1 ? "יום תרגול אחד" : `${n} ימי תרגול`),
  tileNothing: "לא נרשם כלום",
  tileAria: (n, title, state) => `שבוע ${n}, ${title}. ${state}`,
  inspectorKicker: (n, s) => `שבוע ${n} · ${s}`,
  about: "במה עוסק השבוע הזה",
  practices: (n) => (Number(n) === 1 ? "תרגול קצר אחד" : `${n} תרגולים קצרים`),
  aLine: "משפט לנסות",
  recorded: "מה נרשם",
  recordedIn: (a, b) => `${a} עד ${b}`,
  nothingRecorded: "לא נרשם כלום בשבוע הזה.",
  notReached: "עוד לא הגעתם לשבוע הזה, ולכן לא נרשם בו כלום.",
  notReachedPaused: "התוכנית בהשהיה. השבוע הזה ייפתח אחרי שתמשיכו.",
  previewRecorded: "עוד לא התחלתם. שום דבר לא נרשם לפני שמתחילים את התוכנית.",
  notLoaded: "לא נטען",
  opens: (d) => `נפתח ב־${d}`,
  next: "הצעד הבא",
  backToCurrent: (n) => `לשבוע הנוכחי (שבוע ${n})`,
  pastNote: (n) => `השבוע הזה מאחוריכם ונשאר כאן לתיעוד. התרגול של היום מגיע משבוע ${n}.`,
  aheadNote: (n) => `אפשר לקרוא קדימה. התרגול של היום מגיע משבוע ${n}.`,
  blockedResume: (o) => `${o} פעילה עכשיו. רצה תוכנית אחת בכל פעם: השהו אותה קודם, ואז המשיכו את זו.`,
  blockedStart: (o) => `${o} פעילה עכשיו. רצה תוכנית אחת בכל פעם: השהו או סיימו אותה לפני שמתחילים את זו.`,
  openOther: (o) => `לפתוח את ${o}`,
  previewNote: "תצוגה מקדימה של השבועות כפי שנכתבו. שום דבר לא נשמר לפני שמתחילים.",
  tooYoung: (a) => `נפתחת מגיל ${a}.`,
  knowledge: "ידע קשור",
  knowledgeNote: "ניווט עריכתי · לא טענה סיבתית",
  weekRead: (n) => `הקריאה של שבוע ${n}`,
  minutes: (n) => `${n} דק׳`,
  firstWeek: (n) => `שבוע ראשון: ${n}`,
  keepTitle: "תקוות ומה שמשתפים",
  thisWeekRead: "הקריאה של השבוע",
  knowledgeNone: "עוד אין קריאה מאושרת שמקושרת לתוכנית הזו.",
  continuity: "התבוננות והמשכיות",
  playbook: { title: "ספר ההורות שלכם", sub: "להבין, לנסות, להתבונן, להתאים" },
  routine: { title: "שגרת השכבה", sub: "השגרה שהתוכנית נשענת עליה" },
  stories: { title: "סיפורים", sub: "ספרים משותפים לפני השינה" },
  ask: "לשאול את ארבור על השבוע הזה",
  askDraft: (t) => `${t}: `,
  previewWeeks: "לראות את השבועות",
  careRail: (p) => `${p}: השבועות`,
  careOpenWeek: (n) => `לפתוח את שבוע ${n} בתוכנית`,
  around: "סביב התוכנית",
};

export function journeyCopy(lang: string): JourneyCopy {
  return lang === "he" ? HE : EN;
}

export const JOURNEY_FROM: readonly JourneyFrom[] = ["programs", "masterclasses", "care", "development", "overview"];

/** The `from` query parameter, when it names a known origin. */
export function journeyFrom(raw: string | null | undefined): JourneyFrom | null {
  return raw && (JOURNEY_FROM as readonly string[]).includes(raw) ? (raw as JourneyFrom) : null;
}

/** The route each origin returns to (Care is the `consult` route). */
export const JOURNEY_FROM_ROUTE = {
  programs: "programs",
  masterclasses: "masterclasses",
  care: "consult",
  development: "development",
  overview: "overview",
} as const satisfies Record<JourneyFrom, string>;

/** An in-app origin hash the journey may return to exactly (`#/consult?view=practice&who=slp`); anything else is null. */
export function journeyReturnHash(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const h = raw.startsWith("#") ? raw : `#${raw}`;
  return /^#\/[a-z][a-z0-9-]*(\?[A-Za-z0-9_=&%.\-]*)?$/.test(h) && !/view=program\b/.test(h) ? h : null;
}
