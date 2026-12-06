/**
 * H04 Phase B — the Sunday look-back (boards AB-Now-D "sunday", AB-Onboard
 * "Sunday look-back · your first full week"). Pure: no I/O, no model.
 *
 * Sunday from 16:00, Now's Focus is the week: three counts from the family's
 * own record (things kept, plan steps done, new leaves), one question in the
 * parent's words ("{routine}, this week?") and three answers: Easier, Same,
 * Harder. The answer is the parent's read of THEIR week, kept as words; it is
 * never a score, a trend or a verdict about the child, and nothing is computed
 * from it. Counts, never verdicts: a count is a tally of things the parent
 * did or kept, with its unit, never a ratio or a bar.
 */
import type { ActionLoopEntry } from "../../../actionLoop/model";
import type { ActionPlan, BehaviorLog, Milestone } from "../../../types";
import { routineDayKey } from "../../../lib/routineTemplates";
import { LOOK_BACK_FROM_HOUR, LOOK_BACK_WEEKDAY } from "./nowHour";

/** The child subcollection one look-back per week lives in (lib/childData CHILD_SUBCOLLECTIONS). */
export const LOOK_BACK_COLLECTION = "lookBacks";

export type LookBackFeel = "easier" | "same" | "harder";
export const LOOK_BACK_FEELS: readonly LookBackFeel[] = ["easier", "same", "harder"];

/** One week's look-back: the parent's one-tap answer about what they named. */
export interface LookBackRow {
  /** The week's Sunday as a local day key (YYYY-MM-DD); also the document id. */
  id: string;
  feel: LookBackFeel;
  /** What the question was about, in the parent's language when it was asked (a routine's title, or the week). */
  subject: string;
  at: string;
}

const DAY = 86_400_000;

/** The look-back's week id: the local day key of this week's look-back day (Sunday). */
export function lookBackWeekId(now: Date, lookBackDay = LOOK_BACK_WEEKDAY): string {
  const back = (now.getDay() - lookBackDay + 7) % 7;
  return routineDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back));
}

/** Is it the look-back's hour (Sunday from 16:00)? */
export function isLookBackHour(now: Date, lookBackDay = LOOK_BACK_WEEKDAY): boolean {
  return now.getDay() === lookBackDay && now.getHours() >= LOOK_BACK_FROM_HOUR;
}

export interface LookBackCounts {
  /** Moments the parent kept in the last seven days. */
  kept: number;
  /** Plan and routine steps the family ticked or finished in the last seven days. */
  steps: number;
  /** Things the parent said they saw (a "yes" on a milestone) in the last seven days. */
  leaves: number;
}

/** The seven local days ending today, as day keys. */
function lastSevenDays(now: Date): Set<string> {
  const keys = new Set<string>();
  for (let i = 0; i < 7; i += 1) keys.add(routineDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return keys;
}

const within = (iso: string | undefined, from: number, to: number): boolean => {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= from && t <= to;
};

/** The week's three counts from the family's own record. Pure. */
export function lookBackCounts(input: {
  logs: readonly Pick<BehaviorLog, "timestamp">[];
  milestones: readonly Pick<Milestone, "observationStatus" | "observedAt">[];
  plans: readonly Pick<ActionPlan, "routineRuns">[];
  loop: readonly Pick<ActionLoopEntry, "status" | "outcomeAt">[];
}, now: Date): LookBackCounts {
  const to = now.getTime();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
  const days = lastSevenDays(now);
  const kept = input.logs.filter((log) => within(log.timestamp, start, to)).length;
  const routineTicks = input.plans.reduce((n, plan) => n + Object.entries(plan.routineRuns ?? {})
    .filter(([day]) => days.has(day)).reduce((m, [, run]) => m + (Array.isArray(run) ? run.length : 0), 0), 0);
  const finished = input.loop.filter((row) => row.status === "completed" && within(row.outcomeAt, start, to)).length;
  const leaves = input.milestones.filter((m) => m.observationStatus === "yes" && within(m.observedAt, start, to)).length;
  return { kept, steps: routineTicks + finished, leaves };
}

/** The look-back is offered only when the week has something in it (nothing is invented). */
export function lookBackAvailable(now: Date, counts: LookBackCounts, answered: boolean): boolean {
  if (!isLookBackHour(now)) return false;
  // A kept answer holds the Focus for the evening (its receipt and Undo stay in place).
  return answered || counts.kept + counts.steps + counts.leaves > 0;
}

/** A new week's row (pure; the caller writes it). */
export function lookBackRow(now: Date, feel: LookBackFeel, subject: string): LookBackRow {
  return { id: lookBackWeekId(now), feel, subject: subject.slice(0, 120), at: now.toISOString() };
}

/** Last week's answer, if the family kept one (the evening ask's "Last Sunday you said …"). */
export function previousLookBack(rows: readonly LookBackRow[], now: Date): LookBackRow | null {
  const lastWeek = lookBackWeekId(new Date(now.getTime() - 7 * DAY));
  return rows.find((row) => row.id === lastWeek) ?? null;
}

/**
 * NOW-04 (AB-Now-D evening, AB-Phone screen 1): on a weekday the same question is asked
 * once, in one tap, ahead of Sunday. The answer is written to the coming Sunday's row (the
 * row SundayLookBack reads), so on Sunday the look-back already holds it, with its Undo.
 */
export function upcomingLookBackWeekId(now: Date, lookBackDay = LOOK_BACK_WEEKDAY): string {
  const ahead = (lookBackDay - now.getDay() + 7) % 7;
  return routineDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead));
}

/** The weekday ask is offered on an evening that is not the look-back's own (Sunday from 16:00 leads with it). */
export function weekdayAskDay(now: Date, lookBackDay = LOOK_BACK_WEEKDAY): boolean {
  return now.getDay() !== lookBackDay;
}

/** The weekday answer's row: dated for the coming Sunday (pure; the caller writes it). */
export function weekdayAskRow(now: Date, feel: LookBackFeel, subject: string): LookBackRow {
  return { id: upcomingLookBackWeekId(now), feel, subject: subject.slice(0, 120), at: now.toISOString() };
}

/** The last answer kept before this week's (what "Last Sunday you said …" quotes on a weekday). */
export function lastKeptLookBack(rows: readonly LookBackRow[], now: Date): LookBackRow | null {
  const upcoming = upcomingLookBackWeekId(now);
  return [...rows].filter((row) => row.id < upcoming).sort((a, b) => (a.id < b.id ? 1 : -1))[0] ?? null;
}

export const LOOK_BACK_COPY = {
  en: {
    eyebrow: "Sunday look-back · two minutes",
    title: (subject: string) => `${subject}, this week?`,
    weekSubject: "This week",
    weekTitle: "How did this week go?",
    sub: "One tap says how it went. It stays in your words. Nothing is scored.",
    kept: (n: number) => (n === 1 ? "thing kept" : "things kept"),
    steps: (n: number) => (n === 1 ? "plan step done" : "plan steps done"),
    leaves: (n: number) => (n === 1 ? "new leaf" : "new leaves"),
    countsLabel: "This week, in counts",
    feel: { easier: "Easier", same: "Same", harder: "Harder" } satisfies Record<LookBackFeel, string>,
    sameOrHarder: "Same or harder",
    question: "How did it go?",
    keptReceipt: (subject: string, word: string) => `Look-back kept · ${subject}: ${word}`,
    undo: "Undo",
    saveError: "That didn’t save. Try again.",
    thread: "7 days of your record",
    last: (word: string) => `Last Sunday you said “${word}”.`,
    note: "Counts in your words, never a grade.",
    ask: {
      eyebrow: "Arbor asks · one tap",
      eyebrowPhone: "One tap · for Sunday’s look-back",
      mornings: (name: string) => `How were mornings with ${name} this week?`,
      week: (name: string) => `How is this week going with ${name}?`,
      last: (word: string) => `Last Sunday you said “${word}”. `,
      note: "This goes to Sunday’s look-back. Nothing is scored.",
      kept: (word: string) => `Kept for Sunday’s look-back · ${word}`,
    },
  },
  he: {
    eyebrow: "מבט לאחור של יום ראשון · שתי דקות",
    title: (subject: string) => `${subject}, השבוע?`,
    weekSubject: "השבוע",
    weekTitle: "איך עבר השבוע?",
    sub: "הקשה אחת אומרת איך זה הלך. זה נשאר במילים שלכם. שום דבר לא מקבל ציון.",
    kept: (n: number) => (n === 1 ? "דבר שנשמר" : "דברים שנשמרו"),
    steps: (n: number) => (n === 1 ? "צעד שנעשה" : "צעדים שנעשו"),
    leaves: (n: number) => (n === 1 ? "עלה חדש" : "עלים חדשים"),
    countsLabel: "השבוע, במספרים",
    feel: { easier: "יותר קל", same: "אותו דבר", harder: "יותר קשה" } satisfies Record<LookBackFeel, string>,
    sameOrHarder: "אותו דבר או יותר קשה",
    question: "איך זה הלך?",
    keptReceipt: (subject: string, word: string) => `המבט לאחור נשמר · ${subject}: ${word}`,
    undo: "ביטול",
    saveError: "זה לא נשמר. נסו שוב.",
    thread: "7 ימים מהרשומה שלכם",
    last: (word: string) => `ביום ראשון שעבר אמרתם „${word}”.`,
    note: "ספירה במילים שלכם, אף פעם לא ציון.",
    ask: {
      eyebrow: "שאלה אחת · הקשה אחת",
      eyebrowPhone: "הקשה אחת · למבט לאחור של יום ראשון",
      mornings: (name: string) => `איך היו הבקרים עם ${name} השבוע?`,
      week: (name: string) => `איך עובר השבוע עם ${name}?`,
      last: (word: string) => `ביום ראשון שעבר אמרתם „${word}”. `,
      note: "זה עובר למבט לאחור של יום ראשון. שום דבר לא מקבל ציון.",
      kept: (word: string) => `נשמר למבט לאחור של יום ראשון · ${word}`,
    },
  },
} as const;
