import type { BehaviorLog, Milestone } from "../types";
import { trackKeepThis, type KeepFieldId } from "./kpiEvents";
import { noteKept } from "./arborEvents";
import { MAX_CONVERSATION_PROPOSALS, proposalFields } from "./conversationProposalFields";

export type ConversationProposalTarget = "observation" | "milestone" | "journal" | "report_fact";
export type ConversationProposalStatus = "draft" | "confirmed" | "discarded" | "committed" | "undone";

export type ConversationProposal = {
  id: string;
  sessionId: string;
  turnId: string;
  childId: string;
  target: ConversationProposalTarget;
  summary: string;
  sourceExcerpt: string;
  sourceLanguage: "en" | "he";
  confidence: number;
  occurredAt?: string;
  milestoneId?: string;
  milestoneStatus?: "yes" | "not_sure" | "not_yet";
  /** B-AI-14 (route): the approved fact a kept coach step was written from (contract.todayPlanProvenance). */
  memoryId?: string;
  conflict?: { code: "duplicate" | "milestone_change" | "missing_milestone"; existing: string };
  status: ConversationProposalStatus;
  createdAt: string;
  committedAt?: string;
  commitRef?: { collection: "behaviorLogs" | "milestones" | "conversationChanges"; id: string };
  previousValue?: unknown;
};

const OBSERVATION_STATUSES: ReadonlySet<string> = new Set(["yes", "not_sure", "not_yet"]);

/**
 * B-DATA-08 — the shape check an Undo runs before it writes a milestone back.
 * `previousValue` is an untrusted audit field (a Firestore document, or a
 * localStorage row a stale client wrote); only a value that is still a whole
 * Milestone of THIS record's id may be upserted. Anything else → null, and
 * the caller keeps the audit row and says the undo did not happen.
 */
export function restorableMilestone(previous: unknown, expectedId: string): Milestone | null {
  if (!previous || typeof previous !== "object" || Array.isArray(previous)) return null;
  const m = previous as Record<string, unknown>;
  if (typeof m.id !== "string" || m.id !== expectedId) return null;
  if (typeof m.domain !== "string" || !m.domain) return null;
  if (typeof m.ageGroup !== "string") return null;
  if (typeof m.title !== "string" || !m.title.trim()) return null;
  if (typeof m.description !== "string") return null;
  if (typeof m.checked !== "boolean") return null;
  if (m.observationStatus !== undefined && !OBSERVATION_STATUSES.has(String(m.observationStatus))) return null;
  if (m.observationUpdatedAt !== undefined && typeof m.observationUpdatedAt !== "string") return null;
  if (m.ageMonths !== undefined && (typeof m.ageMonths !== "number" || !Number.isFinite(m.ageMonths))) return null;
  return m as unknown as Milestone;
}

export type ConversationChangeRecord = ConversationProposal & {
  id: string;
  status: "committed" | "undone";
  confirmedBy: "parent";
  confirmedAt: string;
  providerCanWrite: false;
};

/** Provider output is untrusted. This is the single client normalization seam;
 *  the field schema is shared with the server route (lib/conversationProposalFields). */
export function normalizeConversationProposals(
  raw: unknown,
  context: { sessionId: string; turnId: string; childId: string; language: "en" | "he"; now?: string },
): ConversationProposal[] {
  if (!Array.isArray(raw)) return [];
  const now = context.now ?? new Date().toISOString();
  return raw.slice(0, MAX_CONVERSATION_PROPOSALS).flatMap((item, index) => {
    const fields = proposalFields(item);
    if (!fields) return [];
    return [{
      id: `${context.turnId}-${index}`,
      sessionId: context.sessionId,
      turnId: context.turnId,
      childId: context.childId,
      target: fields.target,
      summary: fields.summary,
      sourceExcerpt: fields.sourceExcerpt,
      sourceLanguage: context.language,
      confidence: fields.confidence,
      occurredAt: fields.occurredAt,
      milestoneId: fields.milestoneId,
      milestoneStatus: fields.milestoneStatus,
      status: "draft" as const,
      createdAt: now,
    }];
  });
}

const normalized = (text: string) => text.trim().toLocaleLowerCase();

/** Deterministic conflicts are computed from canonical records, never trusted to the model. */
export function attachProposalConflicts(
  proposals: ConversationProposal[],
  state: { behaviorLogs: BehaviorLog[]; milestones: Milestone[]; committedChanges?: ConversationChangeRecord[] },
): ConversationProposal[] {
  return proposals.map((proposal) => {
    if (proposal.target === "milestone") {
      const milestone = state.milestones.find((item) => item.id === proposal.milestoneId);
      if (!milestone) return { ...proposal, conflict: { code: "missing_milestone", existing: "No matching milestone was found." } };
      const current = milestone.observationStatus ?? (milestone.checked ? "yes" : "not_yet");
      if (proposal.milestoneStatus && current !== proposal.milestoneStatus) {
        return { ...proposal, conflict: { code: "milestone_change", existing: current } };
      }
      return proposal;
    }
    const text = normalized(proposal.summary);
    const duplicateLog = state.behaviorLogs.some((log) => normalized(`${log.trigger} ${log.response} ${log.notes ?? ""}`).includes(text));
    const duplicateChange = state.committedChanges?.some((item) => item.status === "committed" && normalized(item.summary) === text);
    return duplicateLog || duplicateChange
      ? { ...proposal, conflict: { code: "duplicate", existing: proposal.summary } }
      : proposal;
  });
}

/* ── N1-01: keep_this ──────────────────────────────────────────────────────
 * WHY THIS IS NOT A BUTTON HANDLER (critic C8). `ContentActionBar` already
 * fires `contentaction { verb: "save" }` and reusing it would have been free —
 * but it measures a PRESS. The vision's §6 row is about the RECORD: how often
 * a model-proposed line actually becomes something the family keeps. A press
 * that throws, hits a conflict, or is undone before it lands is not a keep.
 *
 * So the event is emitted from a COMMITTED record and the function refuses
 * anything else: `status === "committed"` plus a `commitRef` is structural
 * proof that a row exists in behaviorLogs or milestones. There is no way to
 * call this from a press handler and have it fire.
 *
 * The kept TEXT never travels: `summary` and `sourceExcerpt` are on the record
 * in front of us and neither is passed on. Only the field class and a surface
 * id reach lib/kpiEvents, which sanitises both again. */

/** Which keep class a committed proposal target belongs to. */
export const KEEP_FIELD_BY_TARGET: Record<ConversationProposalTarget, KeepFieldId> = {
  journal: "journal",
  milestone: "milestone",
  observation: "observation",
  // A report fact lands as a behaviorLogs row exactly as an observation does;
  // the wave's field union has no `report_fact` member, so it is counted as the
  // row it becomes rather than invented (FOLLOW-UPS-N1 N1-01-R4).
  report_fact: "observation",
};

/**
 * Report a COMMITTED keep. Returns whether it counted, so a caller can be
 * source-pinned on the result. `field` overrides the target mapping for the
 * typed-coach path, where the contract line (todayPlan/parentScript/observe) is
 * the more truthful class.
 */
export function noteKeepCommitted(
  record: Pick<ConversationChangeRecord, "status" | "target" | "commitRef">,
  surface: string,
  field?: KeepFieldId,
): boolean {
  if (record.status !== "committed" || !record.commitRef) return false;
  noteKept("keep_record"); // A2-01: a meaningful action, and first_keep once per device
  trackKeepThis({ field: field ?? KEEP_FIELD_BY_TARGET[record.target], surface });
  return true;
}

export function proposalConfidenceLabel(confidence: number): "clear" | "check" | "uncertain" {
  if (confidence >= 0.85) return "clear";
  if (confidence >= 0.6) return "check";
  return "uncertain";
}

/**
 * UX-04 / AI-03 — the exact effect a parent approves. Derived from the same
 * fields `ArborContext.commitConversationProposal` writes, so the preview can
 * never promise a different change than the owner write makes: a milestone
 * proposal sets ONLY that milestone's observation status; every other target
 * becomes one Journal row, dated `occurredAt` when the parent said a date.
 */
export type ConversationProposalEffect =
  | { kind: "milestone"; milestoneId: string; status: "yes" | "not_sure" | "not_yet" }
  | { kind: "journal"; occurredAt?: string };

export function conversationProposalEffect(proposal: ConversationProposal): ConversationProposalEffect | null {
  if (proposal.target === "milestone") {
    if (!proposal.milestoneId || !proposal.milestoneStatus) return null;
    return { kind: "milestone", milestoneId: proposal.milestoneId, status: proposal.milestoneStatus };
  }
  return { kind: "journal", ...(proposal.occurredAt ? { occurredAt: proposal.occurredAt } : {}) };
}
