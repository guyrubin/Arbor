/**
 * H14 — the family's week, read from every child's own record.
 *
 * One reader slot per child (at most MAX_WEEK_CHILDREN, the active child
 * first), so the hook calls stay the same in every render. A slot with no
 * child reads nothing (useChildCollection skips an empty child id). The
 * active child's moments, practices and routines come from the app's own
 * state (ArborContext, which also carries the demo seed in the sandbox); a
 * sibling's are read here, read only: nothing is written to a sibling's
 * collection unless the parent acts on a queue row (Take it / Mark done),
 * and that writes the one family-plan row with Undo.
 *
 * `lite` (the Week tab's badge on Now) reads only the plan and the visits:
 * the queue's count needs nothing else.
 *
 * A2-03: the family plan is the household's (one listener, users/{uid}/householdPlanDates)
 * and the Learn reads are the parent's (users/{uid}/parentLearnReads); both stay put when
 * the child is switched.
 */
import { useMemo } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useProfileOptional } from "../../context/ProfileContext";
import { useChildCollection, type ChildCollection } from "../../hooks/useChildCollection";
import { recapWeekStartMs } from "../../hooks/useWeeklyRecap";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import { useHouseholdPlan } from "../../hooks/useFamilyPlan";
import { useScopedCollection } from "../../hooks/useScopedCollection";
import { PARENT_LEARN_READS_COLLECTION, laterRead } from "../../lib/scopeMigration";
import type { Appointment } from "../../lib/careTrack";
import { familyWeek, practiceTimes, type FamilyWeekModel, type WeekChildInput, type WeekLog, type WeekRange, type WeekRoutineRuns } from "../../lib/week/weekAtGlance";
import { routineIdOfPlan, routineStepCount } from "../../lib/routineTemplates";
import type { LearnRead } from "../../learn/learnReads";
import { MAX_TRACKED_READS } from "../../learn/learnReadState";
import { scrubMemoryProposals } from "../../server/parentWordsScrub";
import type { ActionLoopEntry } from "../../actionLoop/model";
import type { ActionPlan, BehaviorLog, ChildProfile } from "../../types";
import { useNowClock } from "../companion/useNowClock";
import { ownWords } from "../companion/hour/NowChildLines";

/** At most this many children are read (six listeners each). */
export const MAX_WEEK_CHILDREN = 6;
/** Six weeks of moments is the tiles' window; a family keeping more than this reads the newest. */
export const WEEK_LOG_MAX = 300;

type PlanCol = ChildCollection<FamilyPlanDate>;

interface Slot {
  appointments: Appointment[];
  logs: BehaviorLog[];
  loops: ActionLoopEntry[];
  confirmed: boolean;
  plans: ActionPlan[];
}

/**
 * A2-03 (household scope): the plan is the household's. A date that names children sits under
 * each of them (mergeDates reads one stored row once); a date naming none is the family's and
 * sits under every child.
 */
export function householdPlanFor(childId: string, rows: readonly FamilyPlanDate[], childIds: readonly string[]): FamilyPlanDate[] {
  return rows.filter((d) => {
    const named = Array.isArray(d.childIds) ? d.childIds.filter((c) => childIds.includes(c)) : [];
    return named.length === 0 || named.includes(childId);
  });
}

/** One child's collections; an empty id reads nothing. Sibling-only collections skip the active child. */
function useSlot(childId: string, active: boolean, lite: boolean): Slot {
  const sib = active || lite ? "" : childId;
  const appointments = useChildCollection<Appointment>(childId, "appointments");
  const logs = useChildCollection<BehaviorLog>(sib, "behaviorLogs", { orderByField: "timestamp", orderDir: "desc", max: WEEK_LOG_MAX });
  const loops = useChildCollection<ActionLoopEntry>(sib, "actionLoops", { trackConfirmation: true });
  const plans = useChildCollection<ActionPlan>(sib, "actionPlans");
  return { confirmed: loops.confirmed, appointments: appointments.items ?? [], logs: logs.items ?? [], loops: loops.items ?? [], plans: plans.items ?? [] };
}

const toLogs = (logs: readonly BehaviorLog[]): WeekLog[] => logs.map((l) => ({ id: l.id, timestamp: l.timestamp, words: ownWords(l) }));
const toRoutines = (plans: readonly ActionPlan[]): WeekRoutineRuns[] =>
  plans.filter((p) => routineIdOfPlan(p) !== null).map((p) => ({ runs: p.routineRuns ?? {}, steps: routineStepCount(p) }));

export interface FamilyWeek {
  model: FamilyWeekModel;
  children: ChildProfile[];
  /** The family-plan collection of each child read (for the queue's in-place writes). */
  planOf: (childId: string) => PlanCol | null;
  meUid: string;
  now: Date;
  /** A cached or pending practice ledger cannot establish a count. */
  practicesConfirmed?: boolean;
  planLoaded?: boolean;
  planError?: boolean;
}

export function useFamilyWeek(opts: { lite?: boolean; range?: WeekRange; now?: Date } = {}): FamilyWeek {
  const lite = !!opts.lite;
  const arbor = useArbor();
  const { childProfile } = arbor;
  const profileCtx = useProfileOptional();
  const { user } = useAuth();
  const meUid = user?.uid ?? "local-sandbox";
  const all = profileCtx?.profiles?.length ? profileCtx.profiles : [childProfile as ChildProfile];
  const ordered = [...all.filter((p) => p.id === childProfile.id), ...all.filter((p) => p.id !== childProfile.id)].slice(0, MAX_WEEK_CHILDREN);
  const id = (i: number) => ordered[i]?.id ?? "";
  // Fixed slots: the hook calls never change in number or order.
  const s0 = useSlot(id(0), id(0) === childProfile.id, lite);
  const s1 = useSlot(id(1), id(1) === childProfile.id, lite);
  const s2 = useSlot(id(2), id(2) === childProfile.id, lite);
  const s3 = useSlot(id(3), id(3) === childProfile.id, lite);
  const s4 = useSlot(id(4), id(4) === childProfile.id, lite);
  const s5 = useSlot(id(5), id(5) === childProfile.id, lite);
  const slots = [s0, s1, s2, s3, s4, s5];
  // A2-03: one household plan and the parent's own reads, whichever child is in view.
  const plan = useHouseholdPlan(childProfile.id);
  const parentReads = useScopedCollection<LearnRead>(PARENT_LEARN_READS_COLLECTION, ordered.map((p) => p.id), { orderByField: "readAt", orderDir: "desc", max: MAX_TRACKED_READS, prefer: laterRead, enabled: !lite });
  const reads = lite ? [] : parentReads.items ?? [];

  const activeLogs = arbor.behaviorLogs;
  const activeLoops = arbor.actionLoop;
  const activePlans = arbor.actionPlans;
  const pending = arbor.pendingMemoryItems;
  const clock = useNowClock();
  const now = opts.now ?? clock;
  const minute = Math.floor(now.getTime() / 60_000);
  const practicesConfirmed = !lite && ordered.every((p, i) =>
    p.id === childProfile.id ? !!arbor.actionLoopConfirmed : slots[i].confirmed);

  const model = useMemo(() => {
    // Include an answer just confirmed within the current minute.
    const at = now;
    const children: WeekChildInput[] = ordered.map((p, i) => {
      const s = slots[i];
      const active = p.id === childProfile.id;
      return {
        id: p.id,
        name: (p.name || "").trim().split(/\s+/)[0] ?? "",
        active,
        plan: householdPlanFor(p.id, plan.items ?? [], ordered.map((o) => o.id)),
        appointments: s.appointments,
        logs: lite ? [] : toLogs(active ? activeLogs ?? [] : s.logs),
        practiceAts: !practicesConfirmed ? [] : practiceTimes(active ? activeLoops ?? [] : s.loops),
        routines: lite ? [] : toRoutines(active ? activePlans ?? [] : s.plans),
        // The parent's reads are counted once, on the first line (they are the parent's, not a child's).
        readAts: i === 0 ? reads.map((r) => r.readAt).filter((r): r is string => typeof r === "string") : [],
        notesToCheck: active ? scrubMemoryProposals((pending ?? []).filter(m => m.childId === p.id && m.status === "pending")).length : 0,
      };
    });
    return familyWeek({ children, now: at, weekStartMs: recapWeekStartMs(at), meUid, range: opts.range ?? "week" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute, practicesConfirmed, meUid, opts.range, lite, childProfile.id, ordered.map((p) => `${p.id}:${p.name}`).join("|"),
    plan.items, reads,
    s0.appointments, s1.appointments, s2.appointments, s3.appointments, s4.appointments, s5.appointments,
    s0.logs, s1.logs, s2.logs, s3.logs, s4.logs, s5.logs, s0.loops, s1.loops, s2.loops, s3.loops, s4.loops, s5.loops,
    s0.plans, s1.plans, s2.plans, s3.plans, s4.plans, s5.plans,
    activeLogs, activeLoops, activePlans, pending]);

  // Every child's date is a row of the one household plan.
  const planOf = (childId: string) => (ordered.some((p) => p.id === childId) && typeof plan.replaceIfCurrent === "function" ? plan : null);
  return { model, children: ordered, planOf, meUid, now, practicesConfirmed, planLoaded: plan.loaded, planError: plan.error };
}
