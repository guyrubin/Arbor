/**
 * A2-03 (household scope; DS-Scope: a date names the children it concerns) — which children a
 * family-plan date is for, read from the date itself (its childIds), never from the child picked
 * in the switcher. With one child the household is that child (scope rule 3: exactly today's
 * app). With two or more, the date's named children, in the household's order; a date naming no
 * child is the family's and is put on no child's name (as the Week glance does).
 */
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import { familyNames } from "../../lib/scope";

export type PlanKid = { id: string; name?: string | null };

export function dateChildren(item: Pick<FamilyPlanDate, "childIds"> | null | undefined, kids: readonly PlanKid[]): PlanKid[] {
  if (!item) return [];
  if (kids.length === 1) return [kids[0]];
  const ids = Array.isArray(item.childIds) ? item.childIds : [];
  return kids.filter((k) => ids.includes(k.id));
}

/** "Leni" / "Dylan and Leni" / "" (a family date): the date's children by first name, in the reader's language. */
export function dateChildNames(item: Pick<FamilyPlanDate, "childIds"> | null | undefined, kids: readonly PlanKid[], lang: "en" | "he"): string {
  return familyNames(dateChildren(item, kids).map((k) => ({ id: k.id, name: k.name ?? undefined })), lang);
}
