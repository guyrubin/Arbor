/**
 * sweep-clock.mjs — B-DESIGN-05 R10: the rendered sweep's pinned page clock (one home).
 * scripts/rendered-sweep.mjs loads every cell whose state names no `now` of its own at
 * `?now=<sweepClock(...)>` (lib/devClock, dev server only), so Now's and This week's weights
 * do not follow the hour the sweep happens to run at.
 */
/** B-DESIGN-05 R10: the default pinned page clock (local, on the seed's day) and the page zone. */
export const SWEEP_CLOCK = "10:30";
export const PAGE_TZ = "Asia/Jerusalem";

/**
 * The `?now=` value base cells load with: "real" → null (no pin); an ISO date-time → as given;
 * "HH:MM" → that local time on the seed's day (the UTC day of `seededAt`), or, with no seed
 * day, today's date in PAGE_TZ. Pinned in scripts/sweepClock.test.ts.
 */
export function sweepClock(clock, seededAt, realNow = Date.now()) {
  if (clock === "real") return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(clock) && Number.isFinite(Date.parse(clock))) return clock;
  const hm = /^(\d{2}):(\d{2})$/.exec(clock);
  if (!hm || Number(hm[1]) > 23 || Number(hm[2]) > 59) return undefined;
  const seeded = seededAt ? Date.parse(seededAt) : NaN;
  const day = Number.isFinite(seeded)
    ? new Date(seeded).toISOString().slice(0, 10)
    : new Date(realNow).toLocaleDateString("en-CA", { timeZone: PAGE_TZ });
  return `${day}T${clock}:00`;
}
