/**
 * The inbox's sources (H05): the plan's dates grouped by the message they were
 * kept from, newest first, then the dates added by hand.
 */
import type { FamilyPlanDate } from "../../lib/familyPlan/model";

export interface MessageGroup {
  /** The message id, or "manual" for the dates added by hand. */
  id: string;
  byHand: boolean;
  /** When the first of its dates was kept. */
  createdAt: string;
  /** Its dates in the message's line order (by-hand dates soonest first). */
  dates: FamilyPlanDate[];
}

/** H05: what came in, newest first — each pasted message with the dates kept from it, then the dates added by hand. */
export function messageGroups(all: readonly FamilyPlanDate[]): MessageGroup[] {
  const groups = new Map<string, FamilyPlanDate[]>();
  const manual: FamilyPlanDate[] = [];
  for (const d of all) {
    if (d.status === "cancelled") continue;
    if (d.origin === "message" && d.messageId) groups.set(d.messageId, [...(groups.get(d.messageId) ?? []), d]);
    else manual.push(d);
  }
  const first = (ds: FamilyPlanDate[]) => ds.reduce((m, d) => (d.createdAt < m ? d.createdAt : m), ds[0].createdAt);
  const out: MessageGroup[] = [...groups.entries()].map(([id, ds]) => ({
    id, byHand: false, createdAt: first(ds), dates: [...ds].sort((a, b) => (a.sourceLineNo ?? 99) - (b.sourceLineNo ?? 99) || a.createdAt.localeCompare(b.createdAt)),
  })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (manual.length) out.push({ id: "manual", byHand: true, createdAt: first(manual), dates: [...manual].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "")) });
  return out;
}
