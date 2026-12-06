import { useEffect } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { useChildCollection, type ChildCollection } from "../../../hooks/useChildCollection";
import { appointmentRoleLabel } from "../../../lib/appointmentLabel";
import type { Appointment } from "../../../lib/careTrack";
import type { FamilyPlanDate } from "../../../lib/familyPlan/model";
import { visitPlanWrites } from "../../../lib/care/visitPlanSync";

/** H20 (Arbor 2.0 R2): keep every upcoming Care visit as a Family plan date,
 *  so who takes the child lives in the family's week (lib/care/visitPlanSync).
 *  Runs where either side is open (Care, and Family › Next two weeks) with
 *  the plan that screen already reads. Writes only when both reads are loaded
 *  and only what differs. A2-03: the plan is the household's, so only this
 *  child's visit dates are synced (a sibling's are never cancelled from here). */
export function useVisitPlanSync(childId: string, plan: { loaded: boolean; all: readonly FamilyPlanDate[]; collection?: ChildCollection<FamilyPlanDate>; me: { uid: string } }): void {
  const { t } = useLanguage();
  const appts = useChildCollection<Appointment>(childId, "appointments");
  const col = plan.collection;
  useEffect(() => {
    if (!col || !appts.loaded || appts.error || !plan.loaded || col.error) return;
    const writes = visitPlanWrites({ appts: appts.items, dates: plan.all, titleOf: (a) => appointmentRoleLabel(a, t), byUid: plan.me.uid, nowMs: Date.now(), childId });
    // A refused write (firestore.rules refuses a date naming an erased child) is rolled back by the
    // SDK; the next read recomputes from the plan as it stands, and the household upsert drops a
    // child the live erase record names, so the refusal is not retried (A2-10).
    for (const w of writes) col.upsert(w).catch(() => { /* rolled back; the next read decides again */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId, appts.loaded, appts.error, appts.items, plan.loaded, plan.all, col, plan.me.uid]);
}
