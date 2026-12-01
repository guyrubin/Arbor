/**
 * B-AIOPS-04 — dark prompt candidates.
 *
 * A prompt change ships with its live eval, and the live evaluator only
 * authenticates from `main` (the WIF provider admits refs/heads/main alone).
 * So a bumped prompt reaches `main` DARK: production keeps today's pinned
 * versions, and the candidate text renders only when an eval run names it in
 * ARBOR_PROMPT_CANDIDATES (config/env.ts; refused when ARBOR_ENV=prod, never
 * set by cloudbuild.prod.yaml). After the candidate passes live, a follow-up
 * commit makes it the default and removes the switch for that row.
 *
 *   askjb44 — coach_chat 1.10.0 (HANDOFF_NOTES_RULE) + the School Brief's
 *             HANDOFF_BRIEF_RULE on /api/generate-handoff
 *   askjb45 — voice_reply 1.11.0, council_synthesis 1.5.0 and generate_plan
 *             1.3.0 carry the parent's wishes (PARENT_WISHES_RULE)
 *   askjb35 — generate_plan 1.4.0: PLAN_FIRST_STEP_RULES, no successIndicators
 *             asked for, plus the wishes line (one plan version for both rows)
 *
 * The state is module-level: createApiRouter applies the config's list once
 * (ai/prompts applyPromptCandidates); with the list empty every prompt, pin
 * and schema is byte-identical to the defaults.
 */
export const PROMPT_CANDIDATES = ["askjb44", "askjb45", "askjb35"] as const;
export type PromptCandidate = (typeof PROMPT_CANDIDATES)[number];

const isCandidate = (value: string): value is PromptCandidate => (PROMPT_CANDIDATES as readonly string[]).includes(value);

/** ARBOR_PROMPT_CANDIDATES — a comma list; an unknown name throws (a typo never reads as a candidate run). */
export const parsePromptCandidates = (value: string | undefined): PromptCandidate[] => {
  const names = (value ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
  const unknown = names.filter((name) => !isCandidate(name));
  if (unknown.length) throw new Error(`Unknown ARBOR_PROMPT_CANDIDATES ${unknown.join(", ")}. Known: ${PROMPT_CANDIDATES.join(", ")}.`);
  return PROMPT_CANDIDATES.filter((c) => names.includes(c));
};

let active: ReadonlySet<PromptCandidate> = new Set();

/** Set the active candidates (ai/prompts applyPromptCandidates is the caller). */
export const setActivePromptCandidates = (list: readonly string[] | undefined): PromptCandidate[] => {
  const parsed = parsePromptCandidates((list ?? []).join(","));
  active = new Set(parsed);
  return parsed;
};

export const promptCandidateOn = (candidate: PromptCandidate): boolean => active.has(candidate);
export const activePromptCandidates = (): PromptCandidate[] => PROMPT_CANDIDATES.filter((c) => active.has(c));
