/**
 * H06 / H08 — the small shared pieces of the Next two weeks views: a state
 * mark (shape, never a verdict colour), the state word, and the one-line
 * reason a date still needs someone. Pure over the plan; no writes.
 */
import React from "react";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import type { FortnightRow, FortnightState } from "../../lib/familyPlan/week";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel } from "./format";

export function StateMark({ state }: { state: FortnightState }) {
  return <i className={`fp-mark ${state}`} aria-hidden="true" />;
}

export function stateWord(state: FortnightState, c: FamilyPlanCopy): string {
  const w = state === "covered" ? c.stateCovered : state === "asked" ? c.stateAskedShort : state === "clash" ? c.stateClash : state === "done" ? c.stateDoneShort : c.stateNone;
  return w.charAt(0).toLocaleUpperCase() + w.slice(1);
}

/** The adult a uid names, for a line: the roster first, then what the row itself knows. */
export function nameOf(uid: string, item: FamilyPlanDate | null, plan: FamilyPlanApi, c: FamilyPlanCopy): string {
  const adult = plan.roster.adults.find((a) => a.uid === uid)
    ?? (item?.holder?.uid === uid ? item.holder : null)
    ?? (item?.request?.toUid === uid ? { uid, email: item.request.toEmail } : null);
  return adult ? adultLabel(adult, plan.me.uid, c) : c.coParent;
}

/** Why a date still needs someone: the clash, the open ask, a "not this one", or nobody yet. */
export function reasonLine(row: FortnightRow, plan: FamilyPlanApi, c: FamilyPlanCopy): string {
  const { item } = row;
  if (row.clash) {
    const other = plan.all.find((d) => d.id === row.clash!.otherId);
    return c.clashWith(other?.title ?? "", nameOf(row.clash.uid, item, plan, c));
  }
  if (item.request?.status === "asked") return c.queueAsked(nameOf(item.request.toUid, item, plan, c));
  if (item.request?.status === "declined" && !item.holder) return c.queueDeclined(nameOf(item.request.toUid, item, plan, c));
  return c.queueNobody;
}

/** Who a covered row is with ("You have it" / "Parent.two has it"). */
export function coveredLine(item: FamilyPlanDate, plan: FamilyPlanApi, c: FamilyPlanCopy): string {
  if (item.status === "done") return c.done;
  if (!item.holder) return c.stateNone;
  return item.holder.uid === plan.me.uid ? c.stateHasYou : c.stateHas(adultLabel(item.holder, plan.me.uid, c));
}

/** Whose a row is, for the one-person filter: the adult who has it, or the adult asked. */
export function rowBelongsTo(item: FamilyPlanDate, uid: string): boolean {
  return item.holder?.uid === uid || (item.request?.status === "asked" && item.request.toUid === uid);
}
