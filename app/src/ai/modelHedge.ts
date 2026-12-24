/**
 * W11-AI (13 Dec 2026) — hedged Vertex Gemini text calls.
 *
 * Evidence (Arbor Deploy promote checks 29 Nov – 11 Dec, 606 rows; scratchpad
 * w11-ai): production text latency on gemini-3.5-flash (europe-west3) is
 * BIMODAL, not uniformly slow. /describe-child: 148 of 296 answers in < 4 s,
 * 112 sat until the app's 15 s deadline (504), only 14 landed between 8 and
 * 14 s. /voice: 81 of 155 first answers in < 4 s, 42 sat until its 20 s
 * deadline. Coaching: 33 of 155 hit the 45 s deadline. The stuck calls cluster
 * in European daytime (09–20 UTC; none 00–07 UTC) — shared Vertex capacity —
 * and the SDK call has no per-attempt timeout, so ONE stuck request spent the
 * whole route budget while a fresh request usually answers in ~1.5 s.
 *
 * The mitigation is a hedge: when a leg has produced nothing after
 * `delayMs`, a second identical request starts (the first keeps running; the
 * first to answer wins), at most `maxLegs` legs, and only while the remaining
 * route budget can still hold a normal answer. Legs alternate between the
 * configured region and the EU multi-region endpoint (the same EU residency;
 * a different capacity pool), filtered by the route policy by the caller.
 * A losing leg is aborted on its own signal, so its late result keeps exactly
 * one endedEarly usage receipt (lateUnaryUsage / vertexStreamText) and its
 * content is never read. Kill switch: ARBOR_MODEL_HEDGE=off.
 */
import type { ModelRoute } from "./modelRouter.js";
import { isAbortError, isBillingRefusal, isTransientModelError, newAbortError, type ModelCallBudget } from "./modelRetry.js";

export type HedgePlan = {
  /** Start another leg when no leg has answered for this long. */
  delayMs: number;
  /** Most legs one call may issue (1 = no hedge). */
  maxLegs: number;
};

/**
 * Per-route hedge plans. analysis_structured (describe, voice reply, capture):
 * a normal answer/first token is ~1.2–2.5 s, so 4 s without one is the stuck
 * mode — legs at 0, 4 and 8 s fit the 15 s and 20 s budgets. Coaching streams
 * a long JSON after dynamic thinking (12–20 s in total when healthy): a leg
 * with no token after 18 s gets one partner, which still has ~27 s of the
 * 45 s budget.
 */
const PLANS: Record<ModelRoute, HedgePlan> = {
  analysis_structured: { delayMs: 4_000, maxLegs: 3 },
  handoff_structured: { delayMs: 4_000, maxLegs: 3 },
  creative_low_risk: { delayMs: 8_000, maxLegs: 2 },
  coach_high_stakes: { delayMs: 18_000, maxLegs: 2 },
};

export const hedgePlanForRoute = (route: ModelRoute, env: NodeJS.ProcessEnv = process.env): HedgePlan => {
  if (/^(?:off|0|false)$/i.test((env.ARBOR_MODEL_HEDGE || "").trim())) return { delayMs: Number.POSITIVE_INFINITY, maxLegs: 1 };
  return PLANS[route] ?? { delayMs: Number.POSITIVE_INFINITY, maxLegs: 1 };
};

/** The Vertex location of leg `leg`: the configured region, then the EU
 *  multi-region, alternating. `allowed` filters by the route policy. */
export const hedgeLocations = (primary: string, allowed: (location: string) => boolean): string[] => {
  const list = [primary];
  if (primary.trim().toLowerCase() !== "eu" && allowed("eu")) list.push("eu");
  return list;
};

export type HedgeLeg = {
  /** 0 = the original request. */
  leg: number;
  /** Aborted when the route budget ends or another leg wins. */
  signal: AbortSignal;
};

export type HedgedResult<T> = { value: T; leg: number };

/**
 * Run `start` as up to `plan.maxLegs` overlapping legs; resolve with the first
 * leg that succeeds. A leg that fails while others run is ignored; when every
 * started leg has failed, a transient failure starts the next leg at once (if
 * allowed) and any other failure rejects. A success that arrives after a
 * winner is passed to `discard` (never returned).
 */
export function hedgedCall<T>(opts: {
  plan: HedgePlan;
  budget?: ModelCallBudget;
  start: (leg: HedgeLeg) => Promise<T>;
  discard?: (value: T, leg: number) => void;
  now?: () => number;
}): Promise<HedgedResult<T>> {
  const { plan, budget, start, discard } = opts;
  const now = opts.now ?? Date.now;
  const parent = budget?.signal;
  return new Promise<HedgedResult<T>>((resolve, reject) => {
    const controllers: AbortController[] = [];
    let running = 0;
    let settled = false;
    let firstError: unknown;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
      fn();
    };
    const abortLegs = (except = -1) => controllers.forEach((c, i) => { if (i !== except) c.abort(); });
    function onParentAbort() { abortLegs(); finish(() => reject(newAbortError())); }

    /** Room for another leg: under the cap and a normal answer still fits. */
    const mayStartLeg = () => {
      if (settled || controllers.length >= plan.maxLegs) return false;
      if (parent?.aborted) return false;
      if (budget?.deadlineAt !== undefined && budget.deadlineAt - now() < plan.delayMs) return false;
      return true;
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (!Number.isFinite(plan.delayMs) || controllers.length >= plan.maxLegs) return;
      timer = setTimeout(() => { if (mayStartLeg()) launch(); }, plan.delayMs);
      (timer as { unref?: () => void }).unref?.();
    };
    const launch = () => {
      const leg = controllers.length;
      const controller = new AbortController();
      controllers.push(controller);
      running += 1;
      let promise: Promise<T>;
      try { promise = start({ leg, signal: controller.signal }); }
      catch (error) { promise = Promise.reject(error); }
      promise.then(
        (value) => {
          running -= 1;
          if (settled) { try { discard?.(value, leg); } catch { /* accounting only */ } return; }
          abortLegs(leg);
          finish(() => resolve({ value, leg }));
        },
        (error) => {
          running -= 1;
          if (settled) return;
          if (isBillingRefusal(error)) {
            // Do not wait for a slower sibling or launch the next timed leg.
            abortLegs(leg);
            finish(() => reject(error));
            return;
          }
          if (firstError === undefined) firstError = error;
          if (running > 0) return; // another leg may still answer
          if (isAbortError(error) && parent?.aborted) { finish(() => reject(newAbortError())); return; }
          if (isTransientModelError(firstError) && mayStartLeg()) { launch(); return; }
          finish(() => reject(firstError));
        },
      );
      schedule();
    };

    if (parent?.aborted) { reject(newAbortError()); return; }
    parent?.addEventListener("abort", onParentAbort, { once: true });
    launch();
  });
}

/** One signal that aborts when either input aborts (the route budget, or the hedge losing). */
export const joinSignals = (route: AbortSignal | undefined, leg: AbortSignal): AbortSignal => {
  if (!route) return leg;
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (route.aborted || leg.aborted) abort();
  else {
    route.addEventListener("abort", abort, { once: true });
    leg.addEventListener("abort", abort, { once: true });
  }
  return controller.signal;
};
