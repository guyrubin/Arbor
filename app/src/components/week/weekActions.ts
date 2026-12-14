import { applyChange, dayKey, markDone, startMs, stateOf, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import type { NeedItem } from "../../lib/week/weekAtGlance";
import type { FamilyWeek } from "./useFamilyWeek";

export interface WeekWrite {
  childId: string;
  before: FamilyPlanDate;
  after: FamilyPlanDate;
}

export type WeekAction = "take" | "done" | "change" | "undo";

type PlanOf = FamilyWeek["planOf"];
const plain = (row: FamilyPlanDate): FamilyPlanDate => JSON.parse(JSON.stringify(row));

/** Freeze what the parent saw. Never rebuild a retry or Undo from a newer listener row. */
export function prepareWeekWrites(
  item: NeedItem, planOf: PlanOf, me: FamilyPlanAdult, now: Date, reaskNote = "",
): WeekWrite[] {
  const at = now.toISOString();
  const writes: WeekWrite[] = [];
  for (const { childId, dateId } of item.rows) {
    const row = planOf(childId)?.items.find(d => d.id === dateId);
    if (!row || row.status !== "open" || row.title !== item.title || startMs(row) !== item.at) continue;
    if (row.date < dayKey(now) || (row.time && startMs(row) <= now.getTime())) continue;
    let after: FamilyPlanDate;
    if (item.kind === "change" && row.pendingChange) {
      after = applyChange(row, row.pendingChange, me.uid, at, reaskNote);
    } else if (item.action === "take" && !row.pendingChange && stateOf(row) === "none") {
      after = takeIt(row, me, at);
    } else if (item.action === "done" && !row.pendingChange && row.kind === "deadline" && row.holder?.uid === me.uid) {
      after = markDone(row, me.uid, at);
    } else continue;
    writes.push({ childId, before: plain(row), after: plain(after) });
  }
  return writes;
}

export function reverseWeekWrites(writes: readonly WeekWrite[]): WeekWrite[] {
  return writes.map(({ childId, before, after }) => ({ childId, before: after, after: before }));
}

/** Each household row is acknowledged independently. A later failure must
 * leave earlier successes reversible and must never confirm a skipped row. */
export async function writeWeekRows(writes: readonly WeekWrite[], planOf: PlanOf, valid: () => boolean) {
  const changed: WeekWrite[] = [];
  const failed: WeekWrite[] = [];
  let stale = 0;
  for (const write of writes) {
    const col = planOf(write.childId);
    if (!valid() || !col) {
      stale++;
      continue;
    }
    if (!col.loaded || !col.confirmed || col.error) {
      failed.push(write);
      continue;
    }
    try {
      if (await col.replaceIfCurrent(write.before, write.after, { valid })) changed.push(write);
      else stale++;
    } catch {
      failed.push(write);
    }
  }
  return { changed, failed, stale };
}
