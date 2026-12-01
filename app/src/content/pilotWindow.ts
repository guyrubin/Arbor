/**
 * The pilot beta window — ONE end date for every editorial-pilot content set.
 *
 * Guy, 1 Dec 2026: Arbor is in pilot, and every capability stays available as
 * beta while the clinical review (GA B-GA-01/02) is outstanding. The fail-closed
 * date moves from 3 Dec 2026 to 1 Mar 2027 (three months). It is still a real
 * lever: on this instant, unless renewed or signed, the pilot sets go dark on the
 * next load. Withdrawal of a single card stays available through each release's
 * `withdrawnIds`. Decision of record: ROS `CoS/decisions/log.md` 2026-12-01.
 */
export const PILOT_BETA_UNTIL = "2027-03-01T00:00:00.000+02:00";

/** The window the 4 Sep editorial pilot originally ran to (kept for history and tests). */
export const PILOT_ORIGINAL_EXPIRY = "2026-12-03T00:00:00.000Z";
