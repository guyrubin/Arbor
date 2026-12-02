/** H09 (Arbor 2.0): the family-first opening ("Help me with my family": a plan
 * before any questions, one account after) is ON (Release 2, 2 Dec 2026: Guy
 * lifted the child-data gate B-GA-08/09, G-EVAL, G-HE and G-PRIV). The kept
 * dates land on the first child's existing `familyPlanDates` (the per-child
 * plan; no household collection or migration).
 *
 * A source constant on purpose: no env value, URL, user preference or client
 * record can switch it. Closing it again is a reviewed code change. */
export const FAMILY_FIRST_RELEASE = true;
export function familyFirstEnabled(): boolean {
  return FAMILY_FIRST_RELEASE;
}
