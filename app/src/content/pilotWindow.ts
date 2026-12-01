/**
 * The pilot beta window — ONE end date for every editorial-pilot content set.
 *
 * Guy, 1 Dec 2026: Arbor is in pilot, and every capability stays available as
 * beta while the clinical review (GA B-GA-01/02) is outstanding. The fail-closed
 * date moves from 3 Dec 2026 to 1 Mar 2027 (three months). It is still a real
 * lever: on this instant, unless renewed or signed, the pilot sets go dark on the
 * next load. Withdrawal of a single card stays available through each release's
 * `withdrawnIds`. Decision of record: the owner's decision log, 2026-12-01.
 */
export const PILOT_BETA_UNTIL = "2027-03-01T00:00:00.000+02:00";

/** The window the 4 Sep editorial pilot originally ran to (kept for history and tests). */
export const PILOT_ORIGINAL_EXPIRY = "2026-12-03T00:00:00.000Z";

/** True while the pilot beta window is open; an unreadable clock keeps it closed. */
export function pilotBetaOpen(now: Date = new Date()): boolean {
  const t = now.getTime();
  return Number.isFinite(t) && t < Date.parse(PILOT_BETA_UNTIL);
}

/**
 * A review-gated device flag during the pilot: "1" turns it on, "0" turns it off
 * (a per-device opt-out), and no value follows the pilot window, so features held
 * dark for clinical review are on as beta until PILOT_BETA_UNTIL and dark after it.
 */
export function pilotFlagOn(value: string | null | undefined, now: Date = new Date()): boolean {
  if (value === "1") return true;
  if (value === "0") return false;
  return pilotBetaOpen(now);
}
