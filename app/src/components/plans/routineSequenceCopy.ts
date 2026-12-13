/* ════════════════════════════════════════════════════════════════════════════
   routineSequenceCopy — Arbor 3.0 V15 lane B2: the words of the routine
   sequence object (EN + HE, lane-local so i18n.ts stays untouched).

   Parent register, plain words, counts only. Hebrew speaks to the parent in
   the plural imperative the app already uses (no child gender is needed).
   Nothing here names a person who was not recorded, a time the template does
   not carry, or a cause.
   ════════════════════════════════════════════════════════════════════════════ */

import type { RhythmSlot } from "../companion/togetherRhythm";

export type SequenceCopy = {
  part: Record<RhythmSlot, string>;
  meta: (part: string | null, time: string | null, steps: number) => string;
  who: string;
  date: string;
  notAssigned: string;
  stepsOn: (date: string) => string;
  showAll: (n: number) => string;
  showLess: string;
  state: { done: string; current: string; upcoming: string; doneThen: string; unmarkedThen: string; beforeStart: string };
  stepOf: (n: number, m: number) => string;
  unmark: string;
  markEarly: string;
  backToNow: string;
  readOnly: string;
  lookBack: string;
  lookBackNote: string;
  dayAria: (date: string, marks: number | null) => string;
  backToToday: string;
  daySummary: (done: number, left: number) => string;
  knowledge: string;
  knowledgeNote: string;
  minutes: (n: number) => string;
  askRoutine: string;
  askRoutineSub: string;
  askRoutineDraft: (routine: string, steps: string) => string;
  noRead: string;
  stepsList: string;
  selectHint: string;
  /** DS-Spec › status: the four save words, the same everywhere (AB-Routine-Phone › honest states). */
  status: { none: string; pend: string; ack: string; fail: string };
  /** The current-step hero once every step is marked today. */
  allDone: (n: number) => string;
  /** The hero's step segments, said once for a screen reader. */
  segments: (done: number, n: number) => string;
};

const EN: SequenceCopy = {
  part: { morning: "Morning", midday: "Midday", afternoon: "Afternoon", evening: "Evening", night: "Bedtime", anytime: "When it comes up" },
  meta: (part, time, steps) => [part, time ? `${time} template` : null, steps === 1 ? "1 step" : `${steps} steps`].filter(Boolean).join(" · "),
  who: "Who",
  date: "Date",
  notAssigned: "Not assigned",
  stepsOn: (date) => `Steps on ${date}`,
  showAll: (n) => `Show all ${n} steps`,
  showLess: "Show the step now only",
  state: {
    done: "Marked today",
    current: "The step now",
    upcoming: "Not marked yet",
    doneThen: "Marked that day",
    unmarkedThen: "Not marked that day",
    beforeStart: "Before this routine started",
  },
  stepOf: (n, m) => `Step ${n} of ${m}`,
  unmark: "Unmark this step",
  markEarly: "Mark this step done",
  backToNow: "Back to the step now",
  readOnly: "Earlier days are read only. Steps can be marked today only.",
  lookBack: "Look back",
  lookBackNote: "Marks as they were saved",
  dayAria: (date, marks) => (marks === null ? `${date}: before this routine started` : marks === 0 ? `${date}: nothing marked` : marks === 1 ? `${date}: 1 step marked` : `${date}: ${marks} steps marked`),
  backToToday: "Back to today",
  daySummary: (done, left) => `Marked that day: ${done} · Not marked: ${left}`,
  knowledge: "Read more about this routine",
  knowledgeNote: "Picked by our editors to go with this routine. Not a claim about cause.",
  minutes: (n) => `${n} min read`,
  askRoutine: "Ask Arbor about this routine",
  askRoutineSub: "Opens Ask with this routine filled in. Nothing is sent.",
  askRoutineDraft: (routine, steps) => `We're doing our ${routine} routine (${steps}). What could make it go more smoothly for us?`,
  noRead: "No read is linked to this routine yet.",
  stepsList: "The routine's steps",
  selectHint: "Tap a step to see it here",
  status: { none: "Not marked yet", pend: "Saving", ack: "Saved", fail: "Didn’t save" },
  allDone: (n) => (n === 1 ? "The step is done today" : `All ${n} steps done today`),
  segments: (done, n) => `${done} of ${n} steps marked today`,
};

const HE: SequenceCopy = {
  part: { morning: "בוקר", midday: "צהריים", afternoon: "אחר הצהריים", evening: "ערב", night: "שעת השינה", anytime: "כשזה עולה" },
  meta: (part, time, steps) => [part, time ? `תבנית של ${time}` : null, steps === 1 ? "צעד אחד" : `${steps} צעדים`].filter(Boolean).join(" · "),
  who: "מי",
  date: "תאריך",
  notAssigned: "עוד לא נקבע",
  stepsOn: (date) => `הצעדים ב־${date}`,
  showAll: (n) => `להציג את כל ${n} הצעדים`,
  showLess: "להציג רק את הצעד של עכשיו",
  state: {
    done: "סומן היום",
    current: "הצעד של עכשיו",
    upcoming: "עוד לא סומן",
    doneThen: "סומן באותו יום",
    unmarkedThen: "לא סומן באותו יום",
    beforeStart: "לפני שהשגרה התחילה",
  },
  stepOf: (n, m) => `צעד ${n} מתוך ${m}`,
  unmark: "לבטל את הסימון",
  markEarly: "לסמן שהצעד בוצע",
  backToNow: "חזרה לצעד של עכשיו",
  readOnly: "ימים קודמים לקריאה בלבד. אפשר לסמן צעדים רק היום.",
  lookBack: "מבט לאחור",
  lookBackNote: "הסימונים כפי שנשמרו",
  dayAria: (date, marks) => (marks === null ? `${date}: לפני שהשגרה התחילה` : marks === 0 ? `${date}: לא סומן כלום` : marks === 1 ? `${date}: צעד אחד סומן` : `${date}: ${marks} צעדים סומנו`),
  backToToday: "חזרה להיום",
  daySummary: (done, left) => `סומנו באותו יום: ${done} · לא סומנו: ${left}`,
  knowledge: "לקרוא עוד על השגרה",
  knowledgeNote: "העורכים שלנו בחרו את הקריאות האלה לשגרה. זו לא טענה על סיבה ותוצאה.",
  minutes: (n) => `${n} דק׳ קריאה`,
  askRoutine: "לשאול את ארבור על השגרה",
  askRoutineSub: "נפתח עם השגרה כבר כתובה. שום דבר לא נשלח.",
  askRoutineDraft: (routine, steps) => `אנחנו עושים את שגרת ${routine} (${steps}). מה יכול לעזור שזה ילך לנו חלק יותר?`,
  noRead: "עוד אין קריאה שמקושרת לשגרה הזו.",
  stepsList: "הצעדים של השגרה",
  selectHint: "הקישו על צעד כדי לראות אותו כאן",
  status: { none: "עוד לא סומן", pend: "שומר", ack: "נשמר", fail: "לא נשמר" },
  allDone: (n) => (n === 1 ? "הצעד נעשה היום" : `כל ${n} הצעדים נעשו היום`),
  segments: (done, n) => `${done} מתוך ${n} צעדים סומנו היום`,
};

export const ROUTINE_SEQUENCE_COPY: Readonly<Record<"en" | "he", SequenceCopy>> = { en: EN, he: HE };
