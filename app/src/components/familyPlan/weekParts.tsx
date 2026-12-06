/**
 * H06 / H08 — the small shared pieces of the Next two weeks views: a state
 * mark (a shape in the state's colour — FAMILY-01; a date's state, never a
 * child's), the state word, and the one-line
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

/** Leading words a lane label skips: the verb or article before the thing itself. */
const LANE_SKIP = new Set(["the", "a", "an", "to", "return", "bring", "send", "sign", "pay", "fill", "את", "להחזיר", "להביא", "לשלוח", "לחתום", "לשלם", "למלא"]);

/**
 * FAMILY-02 (AB-Family-Week "Form", "Speech", "Visit 11:30"): a lane block's
 * label is whole words that fit a narrow day column — never a word cut with
 * an ellipsis. A form or a payment is named by its kind word; otherwise the
 * title's first words (skipping a leading verb or article), at most two lines
 * of about `line` characters each. The full title rides the block's name.
 */
export function laneLabel(item: Pick<FamilyPlanDate, "kind" | "title" | "sourceLine" | "origin">, c: Pick<FamilyPlanCopy, "kindLabel">, line = 7): string {
  const k = itemKindLabel(item);
  if (item.origin !== "visit" && (k === "form" || k === "pay")) return c.kindLabel[k];
  const words = item.title.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < words.length - 1 && LANE_SKIP.has(words[i].toLocaleLowerCase())) i++;
  const rest = words.slice(i);
  const lines: string[] = [];
  for (const w of rest) {
    const cur = lines[lines.length - 1];
    if (cur !== undefined && cur.length + 1 + w.length <= line) lines[lines.length - 1] = `${cur} ${w}`;
    else if (lines.length < 2 && (lines.length === 0 || w.length <= line)) lines.push(w);
    else break;
  }
  const out = lines.join(" ").replace(/[,.;:·-]+$/, "");
  return out.charAt(0).toLocaleUpperCase() + out.slice(1);
}
