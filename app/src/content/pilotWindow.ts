/**
 * The bounded editorial permission is separate from app pilot membership.
 * Source of truth and scope: docs/decisions/2026-12-15-clinical-pilot.md.
 * Preserve the original absolute cutoffs. Learn ended two hours earlier.
 * A device preference or a later caller-supplied date cannot renew a release.
 */
export const PILOT_ORIGINAL_EXPIRY = "2026-12-03T00:00:00.000Z";
export const PILOT_BETA_UNTIL = PILOT_ORIGINAL_EXPIRY;
export const LEARN_PILOT_UNTIL = "2026-12-03T00:00:00.000+02:00";

/** Use the shipped policy, never local midnight or a configurable fallback. */
export function pilotBetaOpen(now: Date = new Date()): boolean {
  const time = now.getTime();
  return Number.isFinite(time) && time < Date.parse(PILOT_ORIGINAL_EXPIRY);
}

/** A device can opt out. Neither "1" nor a malformed preference can reopen a closed pilot. */
export function pilotFlagOn(value: string | null | undefined, now: Date = new Date()): boolean {
  return (value == null || value === "1") && pilotBetaOpen(now);
}
