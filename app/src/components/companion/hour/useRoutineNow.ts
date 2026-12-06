import { useMemo, useRef } from "react";
import { useArbor } from "../../../context/ArborContext";
import { ageMonthsFromProfile } from "../../../lib/childAge";
import { isRoutineRunComplete, routineDayKey, routineIdOfPlan, routineTemplatesForAge } from "../../../lib/routineTemplates";
import type { ActionPlan } from "../../../types";
import { dayPart, routineForPart } from "../rightNowModel";
import { todaysRhythm, type RhythmCard } from "../togetherRhythm";

/**
 * The started routine of this part of the day with a step still open today
 * (Together's rule: only a stored plan is part of the rhythm, the newest plan
 * started from each routine). Shared by Right now and Now by the hour (H04).
 */
export function useRoutineNow(now: Date, lang: "en" | "he"): RhythmCard | null {
  const { childProfile, actionPlans = [] } = useArbor();
  const months = ageMonthsFromProfile(childProfile, now);
  const templates = useMemo(() => routineTemplatesForAge(months), [months]);
  const day = routineDayKey(now);
  const part = dayPart(now.getHours());
  return useMemo(() => {
    const planFor = (routineId: string): ActionPlan | null => actionPlans.find((plan) => routineIdOfPlan(plan) === routineId) ?? null;
    return routineForPart(todaysRhythm(templates, planFor, day, lang), part);
  }, [templates, actionPlans, day, lang, part]);
}

/** When a routine plan was started (its id ends in the creation epoch), or null. */
export function routineStartedAt(plan: { id: string }): Date | null {
  const m = /-(\d{10,})$/.exec(plan.id);
  if (!m) return null;
  const d = new Date(Number(m[1]));
  return Number.isFinite(d.getTime()) ? d : null;
}

/** H04 "Before tomorrow": the started morning routine (finished today or not), or null. */
export function useMorningRoutine(now: Date, lang: "en" | "he"): RhythmCard | null {
  const { childProfile, actionPlans = [] } = useArbor();
  const months = ageMonthsFromProfile(childProfile, now);
  const templates = useMemo(() => routineTemplatesForAge(months), [months]);
  const day = routineDayKey(now);
  return useMemo(() => {
    const planFor = (routineId: string): ActionPlan | null => actionPlans.find((plan) => routineIdOfPlan(plan) === routineId) ?? null;
    return todaysRhythm(templates, planFor, day, lang).find((card) => card.slot === "morning") ?? null;
  }, [templates, actionPlans, day, lang]);
}

/** How long a routine finished from Now keeps the Focus (its last write, receipt and celebration land first). */
export const ROUTINE_LEASE_MS = 90_000;

/**
 * H04: the routine the Focus card holds. While a step is open it is useRoutineNow's card;
 * once the run finishes (its last tick written from the board in the Focus), the same
 * routine keeps the Focus for ROUTINE_LEASE_MS, so the write in flight is never unmounted
 * mid-save and its "done for today" receipt is read. Then it leaves the list.
 */
export function useRoutineFocus(now: Date, lang: "en" | "he"): RhythmCard | null {
  const open = useRoutineNow(now, lang);
  const { childProfile, actionPlans = [] } = useArbor();
  const lease = useRef<{ childId: string; planId: string; doneAt: number | null } | null>(null);
  if (open) {
    lease.current = { childId: childProfile.id, planId: open.plan.id, doneAt: null };
    return open;
  }
  const held = lease.current;
  if (!held || held.childId !== childProfile.id) return null;
  const plan = actionPlans.find((p) => p.id === held.planId);
  const day = routineDayKey(now);
  if (!plan || !isRoutineRunComplete(plan, day)) { lease.current = null; return null; }
  const at = now.getTime();
  if (held.doneAt === null) held.doneAt = at;
  if (at - held.doneAt > ROUTINE_LEASE_MS) { lease.current = null; return null; }
  const months = ageMonthsFromProfile(childProfile, now);
  const routine = routineTemplatesForAge(months).find((r) => r.id === routineIdOfPlan(plan));
  if (!routine) return null;
  return todaysRhythm([routine], () => plan, day, lang)[0] ?? null;
}

/** NOW-03: tonight's started bedtime routine (finished or not), for the evening strip; or null. */
export function useBedtimeRoutine(now: Date, lang: "en" | "he"): RhythmCard | null {
  const { childProfile, actionPlans = [] } = useArbor();
  const months = ageMonthsFromProfile(childProfile, now);
  const templates = useMemo(() => routineTemplatesForAge(months), [months]);
  const day = routineDayKey(now);
  return useMemo(() => {
    const planFor = (routineId: string): ActionPlan | null => actionPlans.find((plan) => routineIdOfPlan(plan) === routineId) ?? null;
    return todaysRhythm(templates, planFor, day, lang).find((card) => card.routine.id === "bedtime") ?? null;
  }, [templates, actionPlans, day, lang]);
}
