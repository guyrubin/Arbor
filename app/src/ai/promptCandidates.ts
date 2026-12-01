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
 * Open candidates:
 *   askjb45 — council_synthesis 1.5.0 carries the parent's wishes (B-ASKJB-45's
 *             council half; its live wishes case timed out on the council
 *             deadline on 1 Dec, B-AIOPS-07)
 *   askjb35 — generate_plan 1.4.1: B-ASKJB-35's first-step rules + B-ASKJB-45's
 *             wishes line (1.4.0 ran live 1 Dec: one trend restated, fixed)
 * askjb44 (coach_chat 1.10.0 + the School Brief rule) and voice_reply 1.11.0
 * passed live on 1 Dec 2026 and are the defaults; askjb44 is refused now.
 *
 * The state is module-level: createApiRouter applies the config's list once
 * (ai/prompts applyPromptCandidates); with the list empty every prompt, pin
 * and schema is byte-identical to the defaults.
 */
export const PROMPT_CANDIDATES: readonly string[] = ["askjb45", "askjb35"];
export type PromptCandidate = string;

const isCandidate = (value: string): value is PromptCandidate => PROMPT_CANDIDATES.includes(value);

/** ARBOR_PROMPT_CANDIDATES — a comma list; an unknown name throws (a typo never reads as a candidate run). */
export const parsePromptCandidates = (value: string | undefined): PromptCandidate[] => {
  const names = (value ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
  const unknown = names.filter((name) => !isCandidate(name));
  if (unknown.length) throw new Error(`Unknown ARBOR_PROMPT_CANDIDATES ${unknown.join(", ")}. Known: ${PROMPT_CANDIDATES.join(", ") || "none"}.`);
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
