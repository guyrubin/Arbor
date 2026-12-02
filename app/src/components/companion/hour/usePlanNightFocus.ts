import { useRef } from "react";
import { dayKey as localDayKey, nightRecorded, type ActivePlan } from "../../../lib/plans/planWeek";

/**
 * H04: whether tonight's night of the plan book may hold the Focus. It is open
 * while tonight is unanswered; once the parent records the night from the Focus
 * (seen open during this mount, same book, same day) it keeps the Focus for the
 * rest of that evening, so the done receipt, its Undo and "Keep tonight in the
 * journal" render where the answer was given and keyboard focus is not lost to
 * an unmount (the same hold useRoutineFocus gives a finished routine).
 */
export function usePlanNightFocus(plan: ActivePlan | null, now: Date): boolean {
  const seenOpen = useRef<{ docId: string; day: string } | null>(null);
  if (!plan || plan.review) return false;
  const day = localDayKey(now);
  if (!nightRecorded(plan.doc, now)) {
    seenOpen.current = { docId: plan.doc.id, day };
    return true;
  }
  const held = seenOpen.current;
  return !!held && held.docId === plan.doc.id && held.day === day;
}
