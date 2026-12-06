/**
 * V15 wave 2 AI-01 — the ONE field schema for Harbor conversation proposals,
 * shared by the server route (/api/conversation/proposals) and the client
 * normalization seam (lib/conversationProposals normalizeConversationProposals).
 *
 * Provider output is untrusted. Only the known fields survive; anything else a
 * model (or a prompt injection) adds — an href, an action, a payload — never
 * leaves the server. Pure, no browser or server dependencies.
 */

export type ProposalTarget = "observation" | "milestone" | "journal" | "report_fact";
export type ProposalMilestoneStatus = "yes" | "not_sure" | "not_yet";

/** The model-shaped proposal: exactly these keys, nothing else. */
export interface ProposalFields {
  target: ProposalTarget;
  summary: string;
  sourceExcerpt: string;
  confidence: number;
  occurredAt?: string;
  milestoneId?: string;
  milestoneStatus?: ProposalMilestoneStatus;
}

/** Proposals read per turn at most (server and client alike). */
export const MAX_CONVERSATION_PROPOSALS = 8;
const SUMMARY_MAX = 600;
const EXCERPT_MAX = 400;
const MILESTONE_ID_MAX = 160;

const clampConfidence = (value: unknown) => {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(1, n));
};

/** One untrusted item → the known fields, or null when it is not a proposal. */
export function proposalFields(item: unknown): ProposalFields | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const value = item as Record<string, unknown>;
  const target = value.target;
  if (target !== "observation" && target !== "milestone" && target !== "journal" && target !== "report_fact") return null;
  const summary = typeof value.summary === "string" ? value.summary.trim().slice(0, SUMMARY_MAX) : "";
  const sourceExcerpt = typeof value.sourceExcerpt === "string" ? value.sourceExcerpt.trim().slice(0, EXCERPT_MAX) : "";
  if (!summary || !sourceExcerpt) return null;
  const out: ProposalFields = { target, summary, sourceExcerpt, confidence: clampConfidence(value.confidence) };
  if (typeof value.occurredAt === "string" && !Number.isNaN(Date.parse(value.occurredAt))) out.occurredAt = value.occurredAt;
  if (typeof value.milestoneId === "string") out.milestoneId = value.milestoneId;
  const status = value.milestoneStatus;
  if (status === "yes" || status === "not_sure" || status === "not_yet") out.milestoneStatus = status;
  return out;
}

/**
 * The server seam: known fields only, capped, and a milestone id survives only
 * when it is one of the milestones the server supplied to the model for THIS
 * request. A proposal naming any other milestone — or a milestone proposal
 * naming none — is dropped whole. A non-array answer yields no proposals.
 */
export function sanitizeConversationProposals(raw: unknown, context: { milestoneIds: ReadonlySet<string> }): ProposalFields[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_CONVERSATION_PROPOSALS).flatMap((item) => {
    const fields = proposalFields(item);
    if (!fields) return [];
    if (fields.milestoneId !== undefined) {
      const id = fields.milestoneId;
      if (!id || id.length > MILESTONE_ID_MAX || !context.milestoneIds.has(id)) return [];
    } else if (fields.target === "milestone") return [];
    return [fields];
  });
}
