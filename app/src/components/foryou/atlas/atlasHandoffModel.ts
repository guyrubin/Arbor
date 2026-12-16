import { isTodayActionId, todayActionId, type ActionLoopEntry } from "../../../actionLoop/model";
import type { DomainId } from "../../../lib/domains/registry";
import type { MemoryReviewItem } from "../../../types";

type Slot =
  | { kind: "view" | "added" | "empty" }
  | { kind: "compare"; current: ActionLoopEntry };

/** The live slot, never yesterday's match or a comparison of translated words. */
export function learnSlot(rows: readonly ActionLoopEntry[], confirmed: boolean, childId: string, now: Date, cardId: string): Slot {
  if (!confirmed || !childId) return { kind: "view" };
  const id = todayActionId(childId, now);
  const open = rows.filter(row => isTodayActionId(row.id, id) && row.status === "accepted" && !row.outcome);
  if (!open.length) return { kind: "empty" };
  const current = open[0];
  if (open.length !== 1 || !current.recommendation?.trim()) return { kind: "view" };
  if (current.source === "learn-read") {
    if (!current.learnCardId?.trim()) return { kind: "view" };
    if (current.learnCardId === cardId) return { kind: "added" };
  }
  return { kind: "compare", current };
}

/** A selected reference is valid only for this exact approved revision. */
export type NoteRef = Pick<MemoryReviewItem, "memoryId" | "latestEventId">;

export function areaNotes(rows: readonly MemoryReviewItem[] | undefined, childId: string, area: DomainId) {
  return (rows ?? []).filter(row => row.status === "approved" && row.childId === childId && row.domains?.includes(area)
    && row.memoryId && row.latestEventId && row.fact?.trim());
}

export function resolveNote(rows: readonly MemoryReviewItem[], ref: NoteRef | null) {
  return ref && rows.find(row => row.memoryId === ref.memoryId && row.latestEventId === ref.latestEventId);
}
