/**
 * V15 AI-05 / UX-05 — per-route AI outcome telemetry.
 *
 * `ai.usage` (ai/usage.ts) records each PROVIDER call that completes. It never
 * saw the requests that matter most when a provider slows down: on 6 Dec every
 * text route slowed ~10x at once, /api/describe-child hit its 15 s app
 * deadline and answered 504, and no line said whether the provider was still
 * working (slow), had thrown (provider error) or the app itself failed. This
 * module closes that gap with ONE structured `ai.route_outcome` line per
 * budgeted AI request (the routes that already call createRouteBudget), on the
 * existing logger and the existing daily usage rollup:
 *
 *   ok              2xx/3xx
 *   refused         a handled 4xx (validation, paywall, crisis 409, output
 *                   screen 422, quota 429, consent 451) — not an error
 *   provider_slow   the APP deadline fired while a provider call was pending
 *   provider_error  a provider call threw (non-abort) and the route answered 5xx
 *   app_deadline    the app deadline fired with no provider call pending
 *                   (our own work — screening, memory reads — ran out the clock)
 *   app_error       any other 5xx (our code, our network to a dependency)
 *   client_gone     the client disconnected first (no answer was owed)
 *
 * Provider state is read from the SAME budget object the route threads into
 * the provider (withDefaultModelDeadlines marks start/settle on it), so the
 * classification uses only what the code already knows — no new provider
 * calls, no duplicate requests, no change to provider policy. Nothing here is
 * exposed publicly: the line goes to the server log and the founder rollup.
 *
 * p50/p95 per route come from a bounded in-process window (the last
 * ROUTE_WINDOW requests per route), stamped into each line so a log query can
 * read the current percentiles without aggregation; the rollup keeps the same
 * fixed-bucket histogram as EVAL-7 (`percentileFromBuckets`) for daily reads.
 */
import type { ModelCallBudget } from "./modelRetry.js";

export type RouteOutcomeClass =
  | "ok"
  | "refused"
  | "provider_slow"
  | "provider_error"
  | "app_deadline"
  | "app_error"
  | "client_gone";

/* ── Provider-call state, keyed by the route's budget object ───────────────── */

type ProviderCallState = { pending: number; calls: number; failed: boolean };
const providerState = new WeakMap<object, ProviderCallState>();

const stateOf = (budget: ModelCallBudget): ProviderCallState => {
  let s = providerState.get(budget);
  if (!s) { s = { pending: 0, calls: 0, failed: false }; providerState.set(budget, s); }
  return s;
};

/** True when the error is the budget's own abort (deadline or client gone). */
const isAbort = (err: unknown): boolean => {
  const e = err as { name?: unknown; message?: unknown } | null;
  return e?.name === "AbortError" || /abort/i.test(String(e?.message ?? ""));
};

/**
 * Mark one provider call as started on `budget`. Returns `settle(error?)`,
 * idempotent. A non-abort error marks the budget's provider as failed.
 * A call without a budget is not tracked (it has no route outcome).
 */
export function markProviderCall(budget: ModelCallBudget | undefined): (error?: unknown) => void {
  if (!budget) return () => {};
  const s = stateOf(budget);
  s.pending += 1;
  s.calls += 1;
  let done = false;
  return (error?: unknown) => {
    if (done) return;
    done = true;
    s.pending = Math.max(0, s.pending - 1);
    if (error !== undefined && !isAbort(error)) s.failed = true;
  };
}

/** Snapshot of the provider calls made on `budget`. */
export function providerCallSnapshot(budget: ModelCallBudget): { pending: boolean; calls: number; failed: boolean } {
  const s = providerState.get(budget);
  return { pending: (s?.pending ?? 0) > 0, calls: s?.calls ?? 0, failed: s?.failed ?? false };
}

/* ── Classification (pure) ────────────────────────────────────────────────── */

export type RouteOutcomeInput = {
  status: number;
  /** The app deadline fired. */
  timedOut: boolean;
  /** A provider call was pending at the moment the deadline fired. */
  providerPendingAtDeadline: boolean;
  /** A provider call threw a non-abort error during the request. */
  providerFailed: boolean;
  /** The client went away before the response ended. */
  clientGone: boolean;
};

export function classifyRouteOutcome(i: RouteOutcomeInput): RouteOutcomeClass {
  if (i.timedOut) return i.providerPendingAtDeadline ? "provider_slow" : "app_deadline";
  if (i.clientGone) return "client_gone";
  if (i.status < 400) return "ok";
  if (i.status < 500) return "refused";
  return i.providerFailed ? "provider_error" : "app_error";
}

/* ── Rolling p50/p95 per route (in-process, bounded) ─────────────────────── */

export const ROUTE_WINDOW = 200;
const windows = new Map<string, number[]>();

/** Nearest-rank percentile of `values` (0-100); null when empty. */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(sorted.length, rank) - 1];
}

/** Add one duration to `route`'s window; returns its current p50/p95 and size. */
export function observeRouteLatency(route: string, ms: number): { p50Ms: number; p95Ms: number; window: number } {
  let w = windows.get(route);
  if (!w) { w = []; windows.set(route, w); }
  w.push(Math.max(0, Math.round(ms)));
  if (w.length > ROUTE_WINDOW) w.splice(0, w.length - ROUTE_WINDOW);
  return { p50Ms: percentile(w, 50) ?? 0, p95Ms: percentile(w, 95) ?? 0, window: w.length };
}

/** Test seam: forget every window. */
export function resetRouteLatencyWindows(): void { windows.clear(); }

/** A route label safe as a log label and a Firestore map key ("/describe-child" → "describe-child"). */
export function routeKeyOf(path: string | undefined | null): string {
  const key = String(path ?? "").replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60);
  return key || "unknown";
}

/** The structured `ai.route_outcome` body. Pure so tests can pin the shape. */
export function buildRouteOutcomeEvent(input: RouteOutcomeInput & {
  route: string;
  budgetKind: string;
  budgetMs: number;
  elapsedMs: number;
  providerCalls: number;
}): Record<string, unknown> {
  const outcome = classifyRouteOutcome(input);
  const latency = observeRouteLatency(input.route, input.elapsedMs);
  return {
    route: input.route,
    budgetKind: input.budgetKind,
    budgetMs: input.budgetMs,
    status: input.status,
    outcome,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
    providerCalls: input.providerCalls,
    ...latency,
  };
}
