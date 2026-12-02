/** H09 (Arbor 2.0): the family-first opening ("Help me with my family": a plan
 * before any questions, one account after) is built but dark. It waits for the
 * child-data gate B-GA-08/09 (the household plan and the co-parent data move),
 * G-EVAL, G-HE and G-PRIV. Until then the kept dates land on the first child's
 * existing `familyPlanDates`, so no household model, collection or migration
 * exists yet.
 *
 * A source constant on purpose: no env value, URL, user preference or client
 * record can open it. Approval is a reviewed code change that flips this line. */
export const FAMILY_FIRST_RELEASE = false;
export function familyFirstEnabled(): boolean {
  return FAMILY_FIRST_RELEASE;
}
