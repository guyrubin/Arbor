/**
 * V15 UX-05 / AI-05 — how long an AI wait honestly is, and what a failed one was.
 *
 * Evidence (6 Dec production promote checks): normal /describe-child ≈ 1.5 s,
 * normal coaching ≈ 14–18 s; in the slow episode every text route slowed ~10x,
 * /describe-child hit its 15 s app deadline (504) and coaching reached ~45 s
 * (its budget). The numbers below are those budgets (src/routes/api.ts
 * ROUTE_BUDGET_DEFAULTS_MS: analysis 15 000, coach 45 000) and the observed
 * normal times — the wait meter states them, it never guesses progress.
 *
 *  usualMs      what a normal answer takes (said as "usually about …")
 *  slowAfterMs  when the "taking longer than usual" state appears
 *  limitMs      when Arbor stops waiting (the server deadline) — the bound
 *
 * Pure: no React, no I/O, no imports.
 */

export type AiWaitSurface = "describe" | "coach";

export const AI_WAIT: Record<AiWaitSurface, { usualMs: number; slowAfterMs: number; limitMs: number }> = {
  describe: { usualMs: 2_000, slowAfterMs: 5_000, limitMs: 15_000 },
  coach: { usualMs: 18_000, slowAfterMs: 22_000, limitMs: 45_000 },
};

/** What the parent is told about a failed AI request. */
export type AiWaitFailure = "timeout" | "offline" | "error";

/**
 * 504 (the server's calm deadline answer), or the client's own backstop
 * timeout ("describe-timeout"), is a TIMEOUT: Arbor was slow, the parent's
 * words were fine. A fetch that never left the device is OFFLINE. Everything
 * else is a plain error. Escalation (409) and the other owned statuses are
 * routed before this is asked.
 */
export function aiWaitFailureOf(error: unknown, online: boolean = browserOnlineSafe()): AiWaitFailure {
  if (!online) return "offline";
  // ApiError (lib/api) carries `status`; duck-typed so this stays import-free
  // (lib/describeChild, which the server also reads, depends on it).
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 504) return "timeout";
  const message = String((error as { message?: unknown } | null)?.message ?? "");
  if (message === "describe-timeout") return "timeout";
  return "error";
}

function browserOnlineSafe(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: unknown } }).navigator;
  return typeof nav?.onLine === "boolean" ? nav.onLine : true;
}

/** Whole seconds for the meter, never 0 once waiting has started. */
export const waitSeconds = (ms: number): number => Math.max(1, Math.round(ms / 1000));

/**
 * One request per tap: while a run is in flight every further call is
 * dropped (returns false), so a double tap — or Retry pressed again before
 * the re-render disables it — never sends a second model request.
 */
export function singleFlight(): (run: () => Promise<unknown>) => Promise<boolean> {
  let busy = false;
  return async (run) => {
    if (busy) return false;
    busy = true;
    try { await run(); return true; } finally { busy = false; }
  };
}
