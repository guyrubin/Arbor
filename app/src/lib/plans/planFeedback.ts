import type { PlanBookDoc } from "../library/plans/planBookDoc";

/** Parent perspective only. No free text, child ratings or inferred outcomes. */
export const reactions = ["helped", "hard", "noTime"] as const;
export type Reaction = typeof reactions[number];
export type CheckIn = { day: string; answer: Reaction };

function isDay(day: unknown): day is string {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T12:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day;
}

export function readCheckIns(raw: unknown): CheckIn[] {
  const entries = new Map<string, Reaction>();
  if (Array.isArray(raw)) for (const row of raw) {
    if (isDay(row?.day) && reactions.includes(row.answer)) entries.set(row.day, row.answer);
  }
  return [...entries.keys()].sort().slice(-14).map(day => ({ day, answer: entries.get(day)! }));
}

/** Re-read the current row inside the transaction. A new edition, a closed
 * plan or another edit to the same answer must not be overwritten. */
export function changeCheckIn(
  current: PlanBookDoc | undefined, expected: PlanBookDoc,
  day: string, answer: Reaction | null, at: string,
): { write?: PlanBookDoc; result: boolean } {
  if (!current || current.id !== expected.id || current.status !== "active" ||
      current.approvedAt !== expected.approvedAt || !isDay(day) ||
      (answer !== null && !reactions.includes(answer))) throw new Error("Plan unavailable");
  const rows = readCheckIns(current.parentCheckIns);
  const old = rows.find(row => row.day === day)?.answer ?? null;
  if (old === answer) return { result: false };
  if (old !== (readCheckIns(expected.parentCheckIns).find(row => row.day === day)?.answer ?? null)) {
    throw new Error("Check-in changed");
  }
  const next = rows.filter(row => row.day !== day);
  if (answer) next.push({ day, answer });
  return { result: true, write: { ...current, parentCheckIns: readCheckIns(next), updatedAt: at } };
}

export function checkInSummary(rows: CheckIn[] | undefined, today: string) {
  const history = readCheckIns(rows).filter(({ day }) => day <= today &&
    Date.parse(today) - Date.parse(day) < 7 * 86400000);
  const last = history.at(-1);
  const repeated = !!last && last.answer === history.at(-2)?.answer;
  return {
    history, last, repeated,
    focus: last?.answer === "hard" ? repeated ? "review" : "comfort"
      : last?.answer === "noTime" ? "rehearse" : last ? "repeat" : "prepare",
  } as const;
}
