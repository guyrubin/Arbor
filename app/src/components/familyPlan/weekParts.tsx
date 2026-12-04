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
import { itemKindLabel } from "../../lib/familyPlan/kindLabel";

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

/** AB-Family-Week: each block's kind icon (form, kindergarten house, family, gift, payment). Kinds by icon and word, in one neutral ink. */
export function kindIcon(item: Pick<FamilyPlanDate, "kind" | "title" | "sourceLine" | "origin">): string {
  if (item.origin === "visit") return "stethoscope";
  const k = itemKindLabel(item);
  if (k === "pay") return "paid";
  if (k === "form") return "description";
  if (k === "due") return "event_upcoming";
  return item.kind === "join" ? "groups" : "home";
}

/** A block's short label: the title cut at a word boundary (the full title rides the button's name). */
export function shortLabel(title: string, max = 14): string {
  const t = title.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > 4 ? cut.slice(0, sp) : t.slice(0, max)).replace(/[,.;:·-]+$/, "")}…`;
}
