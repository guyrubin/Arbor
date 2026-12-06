import { dayKey } from "./familyPlan/model";

/**
 * Arbor 3.0 V15 UX-03 — the one date policy for correcting a record's day.
 *
 * A record's day is a LOCAL calendar day (YYYY-MM-DD, the `dayKey` every
 * routine, program and plan helper files under). A parent may move a record
 * to any day from the child's birth date up to today, through the record's
 * EXISTING editor; a day after today is refused (no future records). There is
 * no reason field: the record's data shape has none, and none is invented.
 * The record's date says when it happened, never how the child is doing.
 */

export type RecordDayError = "date" | "future" | "beforeBirth";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day key (rejects 2026-02-30 and malformed strings). */
export function isDayKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value;
}

/** The LOCAL day a stored record time falls on (null when unreadable). */
export function recordDayOf(at: string | number | Date): string | null {
  const d = at instanceof Date ? at : new Date(at);
  return Number.isNaN(d.getTime()) ? null : dayKey(d);
}

/** The native date control's bounds: the birth date (when the profile holds a real one) to today. */
export function recordDayBounds(birthDate: string | undefined, now: Date = new Date()): { min?: string; max: string } {
  const max = dayKey(now);
  return isDayKey(birthDate) && birthDate <= max ? { min: birthDate, max } : { max };
}

/** What is wrong with `day` as a record's day, or null when it is allowed. */
export function validateRecordDay(day: string, opts: { birthDate?: string; now?: Date } = {}): RecordDayError | null {
  if (!isDayKey(day)) return "date";
  const { min, max } = recordDayBounds(opts.birthDate, opts.now ?? new Date());
  if (day > max) return "future";
  if (min && day < min) return "beforeBirth";
  return null;
}

/**
 * The record's time moved to `day`, keeping its local time of day (so the
 * record keeps its place among that day's records). Unchanged when the day is
 * the same. A time that would land after `now` (today, later than now) is
 * clamped to `now`: a record never carries a future time. Built from local
 * calendar parts, so a DST change between the two days cannot shift the day.
 */
export function moveRecordToDay(iso: string, day: string, now: Date = new Date()): string {
  const from = new Date(iso);
  if (Number.isNaN(from.getTime()) || !isDayKey(day)) return iso;
  if (dayKey(from) === day) return iso;
  const [y, m, d] = day.split("-").map(Number);
  const moved = new Date(y, m - 1, d, from.getHours(), from.getMinutes(), from.getSeconds(), from.getMilliseconds());
  // A local wall time skipped by a spring-forward lands on the next hour of the same day; it never changes the day.
  return (moved.getTime() > now.getTime() ? now : moved).toISOString();
}

/** Copy keys for each refusal (EN/HE in i18nElevation/waveR). */
export const RECORD_DAY_ERROR_KEYS: Record<RecordDayError, string> = {
  date: "elev.waveR.record.needDate",
  future: "elev.waveR.record.futureDate",
  beforeBirth: "elev.waveR.record.beforeBirth",
};
