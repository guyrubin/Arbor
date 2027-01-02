import { dayKey } from "../practice/signals";

export type ActionCapacity = "tiny" | "standard" | "roomy";
export type ActionOutcome = "helped" | "somewhat" | "not_today" | "did_not_help" | "not_attempted";

/** Provenance of an accepted action. AIX-S6: `digest` marks a step accepted
 *  from the weekly digest's AI-generated tryThisWeek text — only `generated:
 *  "ai"` digests may reach the accept seam (TODAY-1: actionLoops carry only
 *  model-generated focus text, never fallback copy). */
/** LC-22 adds `family-ritual`: the first step of a Family Formation ritual,
 *  accepted by the parent from that surface. Same class as `learn-read` —
 *  authored curriculum the parent chose, not fallback copy TODAY-1 bans. */
/** B-AI-05 adds the companion sources: `coach` (an Ask answer card),
 *  `plan` (a plan step), `vision` (a vision result) and `hard-moment` (the
 *  hard-moment offer on Today and the "Hard moment now" sheet). The controls
 *  live in the screen lanes (B-ASKJB-04 / -26 / -31); this module owns the
 *  ledger they write through. */
export type ActionSource =
  | "onboarding"
  | "today-guidance"
  | "digest"
  | "learn-read"
  | "family-ritual"
  | "coach"
  | "plan"
  | "vision"
  | "hard-moment"
  | "from-record"
  | "practice";

/** Runtime registry of every ActionSource. The mapped type fails to compile
 *  when a source is added to the union and not listed here (exhaustiveness
 *  guard: signalTimeline.actionThread.test.ts). */
const ACTION_SOURCE_MAP: { [K in ActionSource]: true } = {
  onboarding: true,
  "today-guidance": true,
  digest: true,
  "learn-read": true,
  "family-ritual": true,
  coach: true,
  plan: true,
  vision: true,
  "hard-moment": true,
  "from-record": true,
  practice: true,
};
export const ACTION_SOURCES = Object.keys(ACTION_SOURCE_MAP) as readonly ActionSource[];

/** `superseded` (B-AI-05): an unrated step the parent replaced with a newer
 *  accept. The row stays in the ledger (history), it just stops asking. */
export type ActionStatus = "accepted" | "completed" | "superseded";

export interface ActionLoopEntry {
  /** Stable explicit accept identity for retry after interrupted profile completion. */
  acceptanceKey?: string;
  /** Source identity is language-independent. Older Learn rows lack it. */
  learnCardId?: string;
  /** An explicitly chosen observation question, never an intervention rating. */
  observation?: true;
  /** Explicitly selected parent question; references the existing action ledger. */
  topicId?: string;
  id: string;
  recommendation: string;
  source: ActionSource;
  capacity: ActionCapacity;
  status: ActionStatus;
  acceptedAt: string;
  outcome?: ActionOutcome;
  outcomeAt?: string;
  /** B-ASKJB-26: a `plan`-sourced row names the step it came from, so its
   *  outcome can move that step (helped → done; somewhat → in progress). */
  planId?: string;
  phaseIdx?: number;
  stepIdx?: number;
  /** B-TODAY-28: a `from-record` row names what Today asked about
   *  (`plan:<id>` · `note:<id>` · `fact:<id>`) and the parent's answer.
   *  The reflection is the parent's read, never a score; `outcome` stays unset. */
  recordKey?: string;
  reflection?: "easier" | "hard_again" | "other";
  /** B-GROWTH-36: the say-back opener's answer (`recordKey` `said:<id>`) —
   *  did the PARENT get to say the child's words back. The parent's act,
   *  never a count or a rating of the child; `reflection` stays unset. */
  sayBack?: "yes" | "not_today";
  /** B-ASKJB-33: a `hard-moment` row's two-tap ask — did the adult hold the
   *  plan calmly, and how the child was
   *  (kept for the visit packet). The parent's own read, never a score. */
  adultAction?: AdultAction;
  familyImpact?: FamilyImpact;
  held?: HeldAnswer;
  childResponse?: ChildResponse;
  /** B-LOOP-09: a `practice` row (one per day, id `practice.<child>.<day>`)
   *  names the practice, the milestone it serves and its parent shelf. The
   *  dose is logged, never scored; tonight's question sets `outcome`. */
  practiceId?: string;
  /** Explicit owner-selected shared activity; snapshot preserves the authored wording. */
  sharedWithCoParent?: true;
  selectedByUid?: string;
  practiceDo?: string;
  practiceSay?: string;
  /** B-NEXT-18: exact authored version the parent explicitly recorded. */
  practiceAdaptation?: import("../content/practiceAdaptations").PracticeAdaptationRecord;
  milestoneId?: string;
  shelf?: import("../lib/shelves/registry").ShelfId;
  /** B-PROG-01: the program a `practice` row was served by (the active
   *  enrolment's programId when the chooser's program rule picked it). */
  programId?: string;
  /** B-PROG-01: the parent's one-tap count after a program practice (Talk
   *  Together "turns you waited": 0–5, 5 = "5+"). The parent's own count of
   *  their own waiting — never a score of the child. */
  selfCount?: number;
  /** B-LOOP-13: a `practice` row's Tonight line ("What happened?", <= 240
   *  chars) — typed by the parent in answer to Arbor's own question under the
   *  helper "This helps choose tomorrow's practice", so it may reach the
   *  todays_focus prompt as a night answer. Never the `quote` keepsake. */
  whatHappened?: string;
  /** H37 (Arbor 2.0): "How did it go?" on an area's activity — the parent's
   *  one tap (Did it · Easier · Same · Harder), on a row of its own
   *  (`areaTry.<child>.<activity>.<day>`, lib/areas/triedIt), never the daily
   *  dose row. How it felt to the family, never a score of the child. */
  triedIt?: "did" | "easier" | "same" | "harder";
  /** H37: a Daily Play activity's id on a tried-it row (practices use practiceId). */
  activityId?: string;
  /** A co-parent records the adult activity as done, without inventing an outcome. */
  completedAt?: string;
  completedByUid?: string;
  completedVia?: "co_parent";
}

/** Legacy v1 notices were saved before the observation flag existed. The
 * source excludes hard-moment guides; urgent keys and prior factual outcomes
 * are never reinterpreted. This is a read projection, not a migration. */
export function isObservationAction(entry: { source?: unknown; observation?: unknown; acceptanceKey?: unknown; outcome?: unknown }): boolean {
  return entry.source === "onboarding" && entry.outcome === undefined && (entry.observation === true
    || (typeof entry.acceptanceKey === "string" && entry.acceptanceKey.startsWith("onboarding-v1.")));
}

/** A first-run safety notice (urgent words at onboarding) is never a step the
 * parent chose: no outcome buttons, no "how did it go?", no coach adaptation,
 * no companion context. New setups no longer write it (lib/onboardingFirstRun
 * finish); rows saved before that fix are hidden by every reader through this
 * one predicate. A read projection, not a migration. */
export function isUrgentOnboardingAction(entry: { acceptanceKey?: unknown }): boolean {
  return typeof entry.acceptanceKey === "string" && entry.acceptanceKey.startsWith("onboarding-urgent.");
}

/** The parent explicitly keeps words against the full question. No efficacy
 * enum, practice dose, quote extraction or model request is manufactured. */
export function completeObservation(entry: ActionLoopEntry, words: string, at = new Date()): ActionLoopEntry {
  const whatHappened = words.trim();
  if (!isObservationAction(entry) || entry.status === "superseded") throw new Error("The selected observation is no longer available");
  if (!whatHappened || whatHappened.length > 240) throw new Error("A moment of up to 240 characters is required");
  if (entry.status === "completed") {
    if (entry.whatHappened !== whatHappened) throw new Error("The observation already has a recorded moment");
    return entry;
  }
  return { ...entry, observation: true, status: "completed", whatHappened, completedAt: at.toISOString() };
}

export type HeldAnswer = "yes" | "no";
export type ChildResponse = "calmer" | "same" | "harder";
export type AdultAction = "followed" | "adapted" | "skipped" | "unknown";
export const FAMILY_IMPACTS = ["easier", "same", "harder", "unsure"] as const;
export type FamilyImpact = typeof FAMILY_IMPACTS[number];

/** A2-15. Neither answer to “did you keep calm?” establishes efficacy or a skipped attempt. */
export function heldOutcome(_held: HeldAnswer): undefined {
  return undefined;
}

/** Preserve the source record. Suppress legacy synthetic outcomes at the read boundary. */
export function readAttempt(row: ActionLoopEntry) {
  const adult: AdultAction = row.adultAction ?? (row.held === "yes" ? "followed" :
    row.held === "no" ? "unknown" : row.outcome === "not_attempted" ? "skipped" : "unknown");
  const child = row.childResponse ?? "unknown";
  const impact = row.familyImpact ?? (row.triedIt && row.triedIt !== "did" ? row.triedIt : undefined);
  return { adult, child, impact } as const;
}

export function withoutInferredOutcome(row: ActionLoopEntry): ActionLoopEntry {
  if (!row.outcome || (!row.held && !row.familyImpact)) return row;
  const { outcome: _obsolete, ...facts } = row;
  return facts;
}

export function recordFamilyImpact(row: ActionLoopEntry, impact: FamilyImpact, at = new Date()): ActionLoopEntry {
  if (row.source !== "practice" || row.status !== "completed" || row.outcome === "not_today" ||
      !FAMILY_IMPACTS.includes(impact)) throw new Error("A completed practice is required");
  const { outcome: _previous, ...facts } = row;
  return { ...facts, familyImpact: impact, outcomeAt: at.toISOString() };
}

/** B-ASKJB-26: the plan step an accept came from. */
export interface PlanStepRef {
  planId: string;
  phaseIdx: number;
  stepIdx: number;
}

export const capacityMinutes: Record<ActionCapacity, number> = { tiny: 2, standard: 5, roomy: 10 };

/** The one accepted-step id for a child's LOCAL calendar day. OBJ-TODAY-03: the
 *  id used to derive from `toISOString()` (UTC) while Today's greeting and
 *  `dayPartFor` read the local hour — so between local and UTC midnight an
 *  accepted step belonged to "yesterday" and the carry-over strip never
 *  rendered. Same local key helper as the practice lane (practice/signals.ts). */
export function todayActionId(childId: string, at = new Date()): string {
  return `today.${childId}.${dayKey(at)}`;
}

/** True for the day's base id and its `.{n}` history suffixes (B-AI-05). */
export function isTodayActionId(id: string, todayId: string): boolean {
  return id === todayId || id.startsWith(`${todayId}.`);
}

/** The first free id for a new accept today: the base id while it is unused,
 *  else `{base}.{n}` (n ≥ 2). B-AI-05: a second accept the same day used to
 *  overwrite the first — including a step whose outcome was already recorded. */
export function nextTodayActionId(items: readonly ActionLoopEntry[], todayId: string): string {
  const taken = new Set(items.map((item) => item.id));
  if (!taken.has(todayId)) return todayId;
  let n = 2;
  while (taken.has(`${todayId}.${n}`)) n += 1;
  return `${todayId}.${n}`;
}

/** B-AI-05 — what an accept writes. Never overwrites an existing row (so a
 *  completed outcome survives). Framer ruling (1 Oct, applied with B-TODAY-18's
 *  carry-over slot): accepting a new step does NOT retire an older unrated
 *  step from a PREVIOUS day — that step is the carry-over question, and it
 *  keeps asking until the parent rates it or MAX_CARRY_DAYS (3) pass, then
 *  expires silently (selectCarryOverAction stops asking; no write). Only
 *  TODAY's still-unrated rows become `superseded` — the live card holds one
 *  step per day. Pure: the caller persists `entry` and each row in
 *  `superseded`. */
export function planAcceptedAction(
  items: readonly ActionLoopEntry[],
  input: { recommendation: string; source: ActionSource; capacity: ActionCapacity; planStep?: PlanStepRef; observation?: true },
  todayId: string,
  at: Date = new Date(),
): { entry: ActionLoopEntry; superseded: ActionLoopEntry[] } {
  const entry: ActionLoopEntry = {
    id: nextTodayActionId(items, todayId),
    recommendation: input.recommendation.trim(),
    source: input.source,
    capacity: input.capacity,
    status: "accepted",
    acceptedAt: at.toISOString(),
    ...(input.observation && input.source === "onboarding" ? { observation: true as const } : {}),
    ...(input.planStep ? { planId: input.planStep.planId, phaseIdx: input.planStep.phaseIdx, stepIdx: input.planStep.stepIdx } : {}),
  };
  const superseded = items
    .filter((item) => item.status === "accepted" && !item.outcome && isTodayActionId(item.id, todayId))
    .map((item) => ({ ...item, status: "superseded" as const }));
  return { entry, superseded };
}

/** Today's live step: the newest non-superseded row of today's day key. */
export function activeActionFor(items: readonly ActionLoopEntry[], todayId: string): ActionLoopEntry | null {
  return (
    sortActionLoop(items.filter((item) => item.status !== "superseded" && isTodayActionId(item.id, todayId)))[0] ?? null
  );
}

export function sortActionLoop(items: readonly ActionLoopEntry[]): ActionLoopEntry[] {
  return [...items].sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
}

export function latestAction(items: ActionLoopEntry[]): ActionLoopEntry | null {
  return sortActionLoop(items)[0] ?? null;
}

/** An explicit correction returns to the same question. A linked plan has
 * separate completion state and must be edited in its own surface. */
export function reopenRatedStep(stored: ActionLoopEntry | undefined, expected: ActionLoopEntry): ActionLoopEntry {
  if (!stored || stored.id !== expected.id || stored.acceptedAt !== expected.acceptedAt ||
      !stored.outcome || !stored.outcomeAt || stored.outcomeAt !== expected.outcomeAt ||
      stored.outcome !== expected.outcome || stored.status !== "completed" ||
      stored.adultAction || stored.held || stored.familyImpact || stored.observation ||
      stored.source === "plan" || stored.source === "practice" || stored.source === "from-record" ||
      stored.source === "hard-moment") throw new Error("This report has changed");
  const { outcome, outcomeAt, ...rest } = stored;
  return { ...rest, status: "accepted" };
}
