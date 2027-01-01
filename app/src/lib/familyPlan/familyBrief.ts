import { addDays, bySoonest, dayKey, isDay, parseDay, startMs, stateOf, type FamilyPlanDate } from "./model";

export type BusyWindow = { start: number; end: number };

/** The API returns times only. A partial or malformed reply cannot certify availability. */
export function readBusy(reply: unknown): BusyWindow[] {
  const primary = (reply as { calendars?: { primary?: { errors?: unknown[]; busy?: { start: string; end: string }[] } } })?.calendars?.primary;
  if (primary?.errors?.length || !Array.isArray(primary?.busy)) throw new Error("No calendar");
  return primary.busy.map((row) => {
    const start = Date.parse(row.start);
    const end = Date.parse(row.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error("Bad interval");
    return { start, end };
  });
}

/** Compare only the start of dates this adult owns, in the same local time as the plan. */
export function busyDates(items: readonly FamilyPlanDate[], uid: string, busy: BusyWindow[]) {
  return items.filter((item) => {
    if (!uid || item.status !== "open" || !item.time || item.holder?.uid !== uid) return false;
    const at = startMs(item);
    return busy.some(({ start, end }) => at >= start && at < end);
  }).sort(bySoonest);
}

/** A compact hand-off for today's decisions and the preparation due for tomorrow. */
export function nextDecision(items: readonly FamilyPlanDate[], today: string, clashes: ReadonlyMap<string, unknown>) {
  const tomorrow = addDays(today, 1);
  const due = items.filter((d) => d.status === "open" && d.date >= today && d.date <= tomorrow && !d.pendingChange).sort(bySoonest);
  for (const day of [today, tomorrow]) {
    const dates = due.filter((d) => d.date === day);
    const conflict = dates.find((d) => clashes.has(d.id));
    if (conflict) return { item: conflict, action: "clash" as const };
    const uncovered = dates.find((d) => stateOf(d) === "none");
    if (uncovered) return { item: uncovered, action: "assign" as const };
    const waiting = dates.find((d) => stateOf(d) === "asked");
    if (waiting) return { item: waiting, action: "waiting" as const };
    const prep = dates.find((d) => d.prep?.some((p) => !p.done));
    if (prep) return { item: prep, action: "prep" as const };
  }
  return null;
}

export type Frequency = "once" | "weekly" | "monthly" | "yearly";
/** Each explicitly reviewed date is independent. Anchor all months to the first day number. */
export function seriesDays(first: string, frequency: Frequency) {
  if (!isDay(first)) return [];
  const start = parseDay(first);
  const count = frequency === "once" ? 1 : frequency === "yearly" ? 2 : 4;
  return Array.from({ length: count }, (_, i) => {
    if (frequency === "weekly") return addDays(first, i * 7);
    const month = start.getMonth() + i * (frequency === "yearly" ? 12 : 1);
    const last = new Date(start.getFullYear(), month + 1, 0).getDate();
    return dayKey(new Date(start.getFullYear(), month, Math.min(last, start.getDate())));
  });
}

export const checklist = (text: string) => [...new Set(text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean))];
