import { routineIdOfPlan, routineDayKey, routineRunToday, ROUTINE_RUN_KEEP_DAYS } from "../../lib/routineTemplates";
import type { ActionPlan } from "../../types";

/* ════════════════════════════════════════════════════════════════════════════
   routineSequenceModel — Arbor 3.0 V15 lane B2: the routine as a SEQUENCE.

   Pure derivation, no React. Every state comes from the plan as the board
   reads it (plan.routineRuns[day], the stored record) and the clock:
   - today: a step is done (ticked today), current (the first step not ticked
     today) or later (any other open step);
   - an earlier day: a step was marked that day or was not; nothing on that day
     is "current", and nothing before the plan was started is a record at all.
   Nothing is invented: no time, no person, no streak, no share. A day the
   record does not reach (before the start, or past the kept window) says so.
   ════════════════════════════════════════════════════════════════════════════ */

export type StepState = "done" | "current" | "later" | "unmarked";

/** The state of every step on `marks` (the step indices marked that day). */
export function sequenceStates(total: number, marks: readonly number[], isToday: boolean): StepState[] {
  const on = new Set(marks);
  let current = -1;
  if (isToday) for (let i = 0; i < total; i++) if (!on.has(i)) { current = i; break; }
  return Array.from({ length: total }, (_, i) => (on.has(i) ? "done" : !isToday ? "unmarked" : i === current ? "current" : "later"));
}

/** The indices the collapsed sequence shows: the step now and the one after it
 *  (or, once every step is done, the last two). */
export function compactIndices(states: readonly StepState[]): number[] {
  const cur = states.indexOf("current");
  if (cur < 0) return states.length <= 2 ? states.map((_, i) => i) : [states.length - 2, states.length - 1];
  const next = states.findIndex((s, i) => i > cur && s !== "done");
  return next < 0 ? [cur] : [cur, next];
}

/** The local day the plan was started on (its id ends in the creation epoch), or null. */
export function planStartDay(plan: Pick<ActionPlan, "id">): string | null {
  if (routineIdOfPlan(plan) === null) return null;
  const m = /-(\d{10,})$/.exec(plan.id);
  if (!m) return null;
  const ms = Number(m[1]);
  return Number.isFinite(ms) ? routineDayKey(ms) : null;
}

/** `day` moved by `delta` local days. */
export function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return routineDayKey(new Date(y, (m || 1) - 1, (d || 1) + delta));
}

export type HistoryDay = {
  day: string;
  /** The steps the stored record holds for that day; null when the record does not reach it. */
  marks: number[] | null;
  isToday: boolean;
};

/**
 * The day strip: the last `span` local days ending today, read from the plan
 * AS STORED. Empty when the plan was started today (there is no earlier day
 * to look at) or is not a routine plan: history is never drawn without a record.
 */
export function historyDays(stored: ActionPlan, today: string, span = 7): HistoryDay[] {
  const start = planStartDay(stored);
  if (!start || start >= today) return [];
  const keep = Math.min(span, ROUTINE_RUN_KEEP_DAYS);
  const out: HistoryDay[] = [];
  for (let back = keep - 1; back >= 0; back--) {
    const day = shiftDay(today, -back);
    out.push({ day, isToday: back === 0, marks: day < start ? null : routineRunToday(stored, day) });
  }
  return out;
}

export type SequenceSelection = { step: number | null; day: string | null };

/**
 * A selection read from an address (`step`, `day` query values), kept only
 * when it names a step on this board and a day the strip can show; anything
 * else falls back to the step now on today.
 */
export function parseSelection(raw: { step?: string | null; day?: string | null }, total: number, days: readonly HistoryDay[], today: string): SequenceSelection {
  const n = raw.step == null || raw.step === "" ? NaN : Number(raw.step);
  const step = Number.isInteger(n) && n >= 0 && n < total ? n : null;
  const reach = days.find((d) => d.day === raw.day && d.marks !== null);
  const day = reach && reach.day !== today ? reach.day : null;
  return { step, day };
}

/** The address values for a selection (absent when it is the default). */
export function selectionParams(sel: SequenceSelection): { step: string | null; day: string | null } {
  return { step: sel.step === null ? null : String(sel.step), day: sel.day };
}
