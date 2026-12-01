/**
 * Scholar Council (v6 SAGE-2): multi-agent orchestration. Instead of one grounded
 * call, the Orchestrator selects the N most relevant scholar agents, runs each as
 * its own lensed model call (in parallel), and a synthesis step weaves the takes
 * into one coherent, non-diagnostic answer. Each scholar is a real agent with a
 * defined profile (method) from the canonical registry.
 */
import { Type } from "@google/genai";
import type { ModelCallBudget, ModelProvider } from "../ai/modelRouter.js";
import { raceWithAbort } from "../ai/modelRetry.js";
import { SCHOLARS, type ScholarEntry } from "./scholars.js";
import { NON_DIAGNOSTIC_CONTRACT } from "../contracts/coach.js";
import type { CouncilTake } from "../types.js";

export type { CouncilTake };

// Tie-break priority when domain signal is weak: lead with relationship + challenge + context.
const PRIORITY = ["bowlby", "vygotsky", "bronfenbrenner", "winnicott", "erikson", "montessori", "piaget"];
const priorityIndex = (id: string) => {
  const i = PRIORITY.indexOf(id);
  return i === -1 ? PRIORITY.length : i;
};

/**
 * Choose the council: the lead scholar (when a specific lens is active) plus the
 * scholars whose domains best match the child, to a total of `size`.
 */
export const selectCouncil = (lead: ScholarEntry, childDomains: string[] = [], size = 3): ScholarEntry[] => {
  const council: ScholarEntry[] = [];
  const seen = new Set<string>();
  const add = (s?: ScholarEntry) => {
    if (s && s.id !== "integrated" && !seen.has(s.id)) { seen.add(s.id); council.push(s); }
  };

  add(lead);

  const ranked = SCHOLARS
    .filter((s) => s.id !== "integrated" && !seen.has(s.id))
    .map((s) => ({ s, overlap: s.domains.filter((d) => childDomains.includes(d)).length }))
    .sort((a, b) => (b.overlap - a.overlap) || (priorityIndex(a.s.id) - priorityIndex(b.s.id)));

  for (const { s } of ranked) {
    if (council.length >= size) break;
    add(s);
  }
  return council.slice(0, size);
};

const TAKE_SCHEMA = {
  type: Type.OBJECT,
  required: ["takeaway", "suggestion"],
  properties: {
    takeaway: { type: Type.STRING },
    suggestion: { type: Type.STRING },
  },
};

/**
 * B-AIOPS-07: the scholar lenses get a bounded SUB-deadline inside the route
 * budget. They used to share the whole 45 s coach budget, so one slow lens
 * (30 s on gemini-3.5-flash, live eval run 46741732603) consumed the time the
 * synthesis needs and the whole council hit the calm 504 before
 * council_synthesis started. Shares (not absolute ms) so the env-tunable
 * ARBOR_BUDGET_COACH_MS scales both stages:
 *  - lenses: at most 49% of the route budget from when they start (≈22 s of
 *    45 s; measured lens calls 7–13 s, outliers 29–30 s);
 *  - synthesis: the lens window always ends at least 44% of the budget before
 *    the route deadline (≈20 s of 45 s; measured council_synthesis 13.9–14.7 s),
 *    which also covers the per-take output screen and card retrieval.
 */
export const COUNCIL_LENS_SHARE = 0.49;
export const COUNCIL_SYNTHESIS_RESERVE_SHARE = 0.44;

/** The lens window's end (epoch ms) for a route budget, or undefined without one. */
export const councilLensDeadlineAt = (route: ModelCallBudget | undefined, now = Date.now()): number | undefined => {
  if (!route?.deadlineAt || !route.totalMs) return undefined;
  return Math.min(now + route.totalMs * COUNCIL_LENS_SHARE, route.deadlineAt - route.totalMs * COUNCIL_SYNTHESIS_RESERVE_SHARE);
};

type LensWindow = { budget: ModelCallBudget; readonly expired: boolean; dispose(): void };

/** A child budget that aborts at the lens deadline OR when the route budget aborts. */
const openLensWindow = (route: ModelCallBudget | undefined): LensWindow | undefined => {
  const now = Date.now();
  const deadlineAt = councilLensDeadlineAt(route, now);
  if (deadlineAt === undefined) return undefined;
  const ms = Math.max(0, Math.floor(deadlineAt - now));
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => { expired = true; controller.abort(); }, ms);
  (timer as { unref?: () => void }).unref?.();
  const onRouteAbort = () => controller.abort();
  route?.signal?.addEventListener("abort", onRouteAbort, { once: true });
  if (route?.signal?.aborted) controller.abort();
  return {
    budget: { signal: controller.signal, deadlineAt, totalMs: ms },
    get expired() { return expired && !route?.signal?.aborted; },
    dispose() { clearTimeout(timer); route?.signal?.removeEventListener("abort", onRouteAbort); },
  };
};

/** A convened lens that produced no take, and why. Never replaced by an invented take. */
export type MissingCouncilLens = { scholarId: string; name: string; reason: "timeout" | "unavailable" };

export type ScholarTakesResult = {
  takes: CouncilTake[];
  missing: MissingCouncilLens[];
};

/**
 * Run each scholar agent in parallel under the lens sub-deadline. A lens that
 * misses it (or fails) is DROPPED and reported in `missing` — the synthesis
 * integrates only the takes that actually returned.
 */
export const runScholarTakes = async (
  provider: ModelProvider,
  scholars: ScholarEntry[],
  ctx: { message: string; childProfile: unknown; language?: string; budget?: ModelCallBudget; companionContext?: string },
): Promise<ScholarTakesResult> => {
  const languageDirective = ctx.language === "he" ? "\nWrite takeaway and suggestion in warm Hebrew (עברית)." : "";
  const lens = openLensWindow(ctx.budget);
  const lensBudget = lens?.budget ?? ctx.budget;
  try {
    const outcomes = await Promise.all(
      scholars.map(async (s): Promise<{ take: CouncilTake } | { missing: MissingCouncilLens }> => {
        const base: CouncilTake = { scholarId: s.id, name: s.name, concept: s.concept, takeaway: "", suggestion: "" };
        const prompt = `${NON_DIAGNOSTIC_CONTRACT}
You are ${s.name}, one voice on a parenting council. Apply ONLY your lens.
Your method: ${s.method}
Child: ${JSON.stringify(ctx.childProfile)}
${ctx.companionContext || ""}
The parent's request or question: "${ctx.message}"
A question is not a report that something happened. Do not invent the child's feelings, behavior, traits, previous attempts or outcomes. Where the parent has not reported an experience, use conditional language and offer an experiment, never a claim about this child.
Give one short takeaway (a possibility from your lens) and one concrete, doable suggestion for this week. Never a diagnosis. Return JSON {takeaway, suggestion}.${languageDirective}`;
        try {
          // Raced at the lens seam too, so a signal-ignoring provider cannot
          // hold the council past the lens window.
          const r = (await raceWithAbort(provider.generateJson({
            route: "creative_low_risk",
            eligibility: { capability: "structured_text", audience: "parent", dataClasses: ["account", "child_profile"] },
            prompt,
            schema: TAKE_SCHEMA,
            temperature: 0.5,
            budget: lensBudget,
          }), lensBudget?.signal)) as { takeaway?: string; suggestion?: string };
          const take = { ...base, takeaway: r.takeaway || "", suggestion: r.suggestion || "" };
          if (take.takeaway || take.suggestion) return { take };
          return { missing: { scholarId: s.id, name: s.name, reason: "unavailable" } };
        } catch {
          return { missing: { scholarId: s.id, name: s.name, reason: lens?.expired ? "timeout" : "unavailable" } };
        }
      }),
    );
    return {
      takes: outcomes.flatMap((o) => ("take" in o ? [o.take] : [])),
      missing: outcomes.flatMap((o) => ("missing" in o ? [o.missing] : [])),
    };
  } finally {
    lens?.dispose();
  }
};

/** Render the council's takes into a prompt block the synthesizer integrates. */
export const renderCouncilForSynthesis = (takes: CouncilTake[]) =>
  takes.length
    ? `SCHOLAR COUNCIL DELIBERATION (integrate these distinct expert lenses into one coherent answer; do not just list them):
${takes.map((t) => `- ${t.name} (${t.concept}): ${t.takeaway} → suggests: ${t.suggestion}`).join("\n")}`
    : "";
