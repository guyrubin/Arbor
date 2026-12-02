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
 */
import { useMemo } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useProfileOptional } from "../../context/ProfileContext";
import { useChildCollection, type ChildCollection } from "../../hooks/useChildCollection";
import { recapWeekStartMs } from "../../hooks/useWeeklyRecap";
import { FAMILY_PLAN_COLLECTION, type FamilyPlanDate } from "../../lib/familyPlan/model";
import type { Appointment } from "../../lib/careTrack";
import { familyWeek, type FamilyWeekModel, type WeekChildInput, type WeekLog, type WeekRange, type WeekRoutineRuns } from "../../lib/week/weekAtGlance";
import { routineIdOfPlan, routineStepCount } from "../../lib/routineTemplates";
import { LEARN_READS, type LearnRead } from "../../learn/learnReads";
import { MAX_TRACKED_READS } from "../../learn/learnReadState";
import { scrubMemoryProposals } from "../../server/parentWordsScrub";
import type { ActionLoopEntry } from "../../actionLoop/model";
import type { ActionPlan, BehaviorLog, ChildProfile } from "../../types";
import { ownWords } from "../companion/hour/NowChildLines";

/** At most this many children are read (six listeners each). */
export const MAX_WEEK_CHILDREN = 6;
/** Six weeks of moments is the tiles' window; a family keeping more than this reads the newest. */
export const WEEK_LOG_MAX = 300;

type PlanCol = ChildCollection<FamilyPlanDate>;

interface Slot {
  plan: PlanCol;
  appointments: Appointment[];
  logs: BehaviorLog[];
  loops: ActionLoopEntry[];
  plans: ActionPlan[];
  reads: LearnRead[];
}

/** One child's collections; an empty id reads nothing. Sibling-only collections skip the active child. */
function useSlot(childId: string, active: boolean, lite: boolean): Slot {
  const sib = active || lite ? "" : childId;
  const plan = useChildCollection<FamilyPlanDate>(childId, FAMILY_PLAN_COLLECTION, { trackConfirmation: true });
  const appointments = useChildCollection<Appointment>(childId, "appointments");
  const logs = useChildCollection<BehaviorLog>(sib, "behaviorLogs", { orderByField: "timestamp", orderDir: "desc", max: WEEK_LOG_MAX });
  const loops = useChildCollection<ActionLoopEntry>(sib, "actionLoops");
  const plans = useChildCollection<ActionPlan>(sib, "actionPlans");
  const reads = useChildCollection<LearnRead>(lite ? "" : childId, LEARN_READS, { orderByField: "readAt", orderDir: "desc", max: MAX_TRACKED_READS });
  return { plan, appointments: appointments.items ?? [], logs: logs.items ?? [], loops: loops.items ?? [], plans: plans.items ?? [], reads: reads.items ?? [] };
}

const toLogs = (logs: readonly BehaviorLog[]): WeekLog[] => logs.map((l) => ({ id: l.id, timestamp: l.timestamp, words: ownWords(l) }));
const toPractice = (loops: readonly ActionLoopEntry[]): string[] =>
  loops.filter((r) => r.source === "practice" && !!r.shelf && !!r.practiceId && r.outcome !== "not_today").map((r) => r.acceptedAt);
const toRoutines = (plans: readonly ActionPlan[]): WeekRoutineRuns[] =>
  plans.filter((p) => routineIdOfPlan(p) !== null).map((p) => ({ runs: p.routineRuns ?? {}, steps: routineStepCount(p) }));

export interface FamilyWeek {
  model: FamilyWeekModel;
  children: ChildProfile[];
  /** The family-plan collection of each child read (for the queue's in-place writes). */
  planOf: (childId: string) => PlanCol | null;
  meUid: string;
  now: Date;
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

  const activeLogs = arbor.behaviorLogs;
  const activeLoops = arbor.actionLoop;
  const activePlans = arbor.actionPlans;
  const pending = arbor.pendingMemoryItems;
  const now = opts.now ?? new Date();
  const minute = Math.floor(now.getTime() / 60_000);

  const model = useMemo(() => {
    const at = new Date(minute * 60_000);
    const children: WeekChildInput[] = ordered.map((p, i) => {
      const s = slots[i];
      const active = p.id === childProfile.id;
      return {
        id: p.id,
        name: (p.name || "").trim().split(/\s+/)[0] ?? "",
        active,
        plan: s.plan.items ?? [],
        appointments: s.appointments,
        logs: lite ? [] : toLogs(active ? activeLogs ?? [] : s.logs),
        practiceAts: lite ? [] : toPractice(active ? activeLoops ?? [] : s.loops),
        routines: lite ? [] : toRoutines(active ? activePlans ?? [] : s.plans),
        readAts: s.reads.map((r) => r.readAt).filter((r): r is string => typeof r === "string"),
        notesToCheck: active ? scrubMemoryProposals(pending ?? []).length : 0,
      };
    });
    return familyWeek({ children, now: at, weekStartMs: recapWeekStartMs(at), meUid, range: opts.range ?? "week" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute, meUid, opts.range, lite, childProfile.id, ordered.map((p) => `${p.id}:${p.name}`).join("|"),
    s0.plan.items, s1.plan.items, s2.plan.items, s3.plan.items, s4.plan.items, s5.plan.items,
    s0.appointments, s1.appointments, s2.appointments, s3.appointments, s4.appointments, s5.appointments,
    s0.logs, s1.logs, s2.logs, s3.logs, s4.logs, s5.logs, s0.loops, s1.loops, s2.loops, s3.loops, s4.loops, s5.loops,
    s0.plans, s1.plans, s2.plans, s3.plans, s4.plans, s5.plans, s0.reads, s1.reads, s2.reads, s3.reads, s4.reads, s5.reads,
    activeLogs, activeLoops, activePlans, pending]);

  const planOf = (childId: string) => {
    const i = ordered.findIndex((p) => p.id === childId);
    return i >= 0 && typeof slots[i].plan.upsert === "function" ? slots[i].plan : null;
  };
  return { model, children: ordered, planOf, meUid, now: new Date(minute * 60_000) };
}
