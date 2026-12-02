import type { RequestHandler } from "express";
import { isQuotaStoreUnavailable, sendQuotaUnavailable, type UsageCounterStore } from "./quotaStore.js";
import { COACH_METER, TRIAL_ENDED_BODY, accessEnded, entitlementForRequest, type EntitlementStore } from "./entitlements.js";
import { logger, requestIdOf } from "./logger.js";
import { seededCard } from "../safety/seededEscalation.js";

/**
 * Per-user hourly cap on AI-generating endpoints. Guards against runaway cost
 * (looping clients, abuse) on top of the IP rate-limit. Keyed by the verified
 * Firebase uid when present, else the request IP. Counters live in the shared
 * UsageCounterStore (Firestore in prod), so the cap holds across Cloud Run
 * instances (COST-1).
 */
const WINDOW_MS = 60 * 60 * 1000;
const LIMIT = Number(process.env.AI_USER_HOURLY_LIMIT || 80);
const DAY_MS = 24 * 60 * 60 * 1000;

/** AIR-6: /api/tts is char-metered (Cloud TTS bills per character), NOT
 *  model-call-metered — spoken sentences must never starve the parent's hourly
 *  AI budget or 429 a voice conversation mid-session. Default 150k chars/day
 *  ≈ 20 ten-minute continuous voice sessions. */
const TTS_DAILY_CHAR_LIMIT = Number(process.env.TTS_DAILY_CHAR_LIMIT || 150_000);
/** Mirrors the /api/tts handler's clip so metering can never exceed synthesis. */
const TTS_MAX_CHARS_PER_CALL = 4000;

/**
 * B-AIOPS-01: a counter-store error fails CLOSED with a calm, retryable 503 —
 * never an allowed call (that was "0 used" as fact) and never the 429/402
 * "you hit your limit" copy (the parent has not). Any other error propagates
 * unchanged.
 */
const failClosedOnStoreError = (gate: string, handler: RequestHandler): RequestHandler => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    if (!isQuotaStoreUnavailable(error)) throw error;
    try {
      logger.warn("ai.gate.quota_unavailable", { requestId: requestIdOf(req), gate });
    } catch { /* telemetry must never break a request */ }
    if (!res.headersSent) sendQuotaUnavailable(res);
  }
};

const quotaKeyOf = (req: any): string => req.user?.uid || req.ip || "anon";

/** AIR-7: middleware timing goes to the observability line — a latency budget
 *  needs measured facts, and the pre-handler cost was previously invisible. */
const logGateDuration = (req: any, gate: string, startedAt: number) => {
  try {
    logger.info("ai.gate", { requestId: requestIdOf(req), gate, ms: Date.now() - startedAt });
  } catch { /* telemetry must never break a request */ }
};

const rejectOverHourlyQuota = (res: any, count: number, resetAt: number): boolean => {
  res.setHeader("X-AI-Quota-Limit", String(LIMIT));
  res.setHeader("X-AI-Quota-Remaining", String(Math.max(0, LIMIT - count)));
  if (count > LIMIT) {
    const retrySec = Math.ceil((resetAt - Date.now()) / 1000);
    res.setHeader("Retry-After", String(retrySec));
    res.status(429).json({
      error: "AI usage limit reached",
      details: `You've reached the hourly AI limit (${LIMIT} requests). Please try again in about ${Math.ceil(retrySec / 60)} minutes.`,
    });
    return true;
  }
  return false;
};

/**
 * P7-DESIGN fix r1 (sandbox mock): under MODEL_PROVIDER=mock no call leaves
 * the box (curated fixtures, zero model cost), so the per-user HOURLY AI cap
 * has nothing to protect — and it 429'd the rendered sweep (39 rate-limited
 * cells were mock calls). Exempt ONLY then; never in production
 * (config/env.ts already refuses mock when ARBOR_ENV=prod — checked again
 * here). Every other provider (vertex, gemini_dev) keeps the cap.
 */
export const aiHourlyExempt = (config: { modelProvider: string; arborEnv: string }): boolean =>
  config.modelProvider === "mock" && config.arborEnv !== "prod";

export const createAiQuota = (counters: UsageCounterStore, opts: { exempt?: boolean } = {}): RequestHandler => failClosedOnStoreError("ai_hourly", async (req, res, next) => {
  // B-AIOPS-02: a Live renewal is bounded by the family voice allowance, not
  // this cap (isLiveRenewalRequest below; the token route verifies it).
  if (isLiveRenewalRequest(req)) {
    next();
    return;
  }
  if (opts.exempt) {
    next();
    return;
  }
  const startedAt = Date.now();
  const key = quotaKeyOf(req);
  const { count, resetAt } = await counters.increment("ai_hourly", key, WINDOW_MS, { limit: LIMIT });
  logGateDuration(req, "ai_hourly", startedAt);
  if (rejectOverHourlyQuota(res, count, resetAt)) return;
  next();
});

/**
 * D3 (Arbor 2.0 decision, 1 Dec; H01): Right-now answers stay free after the
 * trial — short and safety-first. Once BD-53's trial has ended with nothing
 * paid, /api/chat still answers a conversation the SERVER recognises as a
 * governed hard moment (`seededCard`: the message or an earlier parent turn
 * carries a governed hard-moment card's seed, safety/seededEscalation.ts),
 * which the coach answers in the short governed shape with the card's
 * escalation sentence verbatim. Never /api/council; never a free-typed
 * question (a model-chosen "right now" kind is gated: G-EVAL + G-CLIN).
 *
 * Bounded: at most RIGHT_NOW_FREE_PER_DAY such answers per account per UTC
 * day (default 6), counted on the `right_now_daily` meter; past that, the
 * usual 402 trial_ended. GATED: off unless RIGHT_NOW_FREE_AFTER_TRIAL=true
 * (below) — no production door sends the seed yet; BD-01 / G-COMMERCE owns
 * the proof on a real expired account. A store error fails closed through the gate's wrapper (503).
 */
export const RIGHT_NOW_METER = "right_now_daily";
const RIGHT_NOW_PATH = /^\/api\/chat(?:$|[/?])/;
/** OFF unless RIGHT_NOW_FREE_AFTER_TRIAL=true (critic r1): no production
 *  caller sends the governed seed yet (B-ASKJB-31 clinical veto; see
 *  components/coach/answerModel RIGHT_NOW_ENTRY_POINT), so on by default the
 *  exemption would serve only a hand-typed seed. Switch it on with the
 *  governed entry point, keyed then on a server-validated card reference for
 *  the CURRENT turn rather than any earlier turn's text. */
export const rightNowFreeEnabled = (): boolean => (process.env.RIGHT_NOW_FREE_AFTER_TRIAL || "").trim().toLowerCase() === "true";
export const rightNowFreePerDay = (): number => {
  const n = Number(process.env.RIGHT_NOW_FREE_PER_DAY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 6;
};
/** Pure: is this request a governed Right-now turn on /api/chat? */
export function isRightNowRequest(req: { baseUrl?: string; originalUrl?: string; body?: unknown }): boolean {
  const path = String(req.baseUrl || req.originalUrl || "");
  if (!RIGHT_NOW_PATH.test(path)) return false;
  const body = (req.body ?? {}) as { message?: unknown; recentTurns?: unknown };
  return seededCard(body.message, body.recentTurns) !== null;
}

/**
 * AIR-7: ONE combined gate for /chat and /council, replacing the serial
 * aiQuota → coachMeter middleware pair (which cost 4-6 sequential Firestore
 * round-trips before any model token). The hourly-quota increment and the
 * entitlement resolution run CONCURRENTLY; the coach-meter increment (free
 * plans only) follows once — and each increment itself is now one round-trip
 * (quotaStore fast path). Enforcement semantics, headers, and payloads are
 * byte-identical to createAiQuota + createCoachMeter.
 */
export const createCoachGate = (
  counters: UsageCounterStore,
  entitlementStore: EntitlementStore,
  opts: { exemptHourly?: boolean } = {},
): RequestHandler => failClosedOnStoreError("coach_gate", async (req, res, next) => {
  const startedAt = Date.now();
  const key = quotaKeyOf(req);
  const actor = { uid: (req as any).user?.uid || "local-sandbox", email: ((req as any).user?.email as string | null) || null };

  const [quota, entitlement] = await Promise.all([
    // fix r1: the hourly AI cap is skipped under the mock provider (aiHourlyExempt); the coach meter below still applies
    opts.exemptHourly ? Promise.resolve(null) : counters.increment("ai_hourly", key, WINDOW_MS, { limit: LIMIT }),
    entitlementForRequest(req, entitlementStore),
  ]);
  (req as any).entitlement = entitlement;

  if (quota && rejectOverHourlyQuota(res, quota.count, quota.resetAt)) {
    logGateDuration(req, "coach_gate", startedAt);
    return;
  }

  // BD-53: the trial is over and nothing is paid — the coach answers with the paywall,
  // except a governed Right-now turn within its daily cap (D3, above).
  if (accessEnded(entitlement)) {
    if (rightNowFreeEnabled() && isRightNowRequest(req as any)) {
      const limit = rightNowFreePerDay();
      const { count } = await counters.increment(RIGHT_NOW_METER, actor.uid, DAY_MS, { limit });
      if (count <= limit) {
        logGateDuration(req, "coach_gate", startedAt);
        res.setHeader("X-Arbor-Answer-Kind", "right_now");
        next();
        return;
      }
    }
    logGateDuration(req, "coach_gate", startedAt);
    res.status(402).json(TRIAL_ENDED_BODY);
    return;
  }

  const limit = entitlement.limits.coachMessagesPerDay;
  if (limit === null) {
    logGateDuration(req, "coach_gate", startedAt);
    next();
    return;
  }

  const { count, resetAt } = await counters.increment(COACH_METER, actor.uid, DAY_MS, { limit });
  res.setHeader("X-Coach-Limit", String(limit));
  res.setHeader("X-Coach-Remaining", String(Math.max(0, limit - count)));
  logGateDuration(req, "coach_gate", startedAt);
  if (count > limit) {
    res.status(402).json({
      error: "Daily coaching limit reached",
      details: `The free plan includes ${limit} coach messages per day. Arbor Plus removes the limit.`,
      upgrade: { feature: "coach_unlimited", plan: "plus", resetAt: new Date(resetAt).toISOString() },
    });
    return;
  }
  next();
});

/**
 * AIR-6: character-based DAILY meter for /api/tts. Neural TTS sentence calls
 * previously each burned one unit of the 80/hr model-call quota, so a voice
 * conversation (~5-10 sentences per answer) exhausted the hour in ~7-10 turns
 * and died mid-session. TTS is not a model call: it is billed per character,
 * so it is metered per character — and spoken sentences leave
 * X-AI-Quota-Remaining untouched. The safety posture is unchanged: the lexical
 * screen runs UNCONDITIONALLY inside the /tts handler regardless of metering.
 */
export const createTtsQuota = (counters: UsageCounterStore): RequestHandler => failClosedOnStoreError("tts_chars", async (req, res, next) => {
  const startedAt = Date.now();
  const key = quotaKeyOf(req);
  const text = typeof (req as any).body?.text === "string" ? (req as any).body.text : "";
  // Meter what synthesis will actually see (the handler clips to the same cap);
  // meter at least 1 char so empty/malformed calls can't loop free.
  const chars = Math.max(1, Math.min(text.length, TTS_MAX_CHARS_PER_CALL));

  const { count, resetAt } = await counters.add("tts_chars_daily", key, chars, DAY_MS, { limit: TTS_DAILY_CHAR_LIMIT });
  res.setHeader("X-TTS-Quota-Limit", String(TTS_DAILY_CHAR_LIMIT));
  res.setHeader("X-TTS-Quota-Remaining", String(Math.max(0, TTS_DAILY_CHAR_LIMIT - count)));
  logGateDuration(req, "tts_chars", startedAt);

  if (count > TTS_DAILY_CHAR_LIMIT) {
    const retrySec = Math.ceil((resetAt - Date.now()) / 1000);
    res.setHeader("Retry-After", String(retrySec));
    // Calm parent register; the client falls back to the on-device voice.
    res.status(429).json({
      error: "Daily voice limit reached",
      details: "Arbor's natural voice is resting for today. Conversations continue with the standard voice and refresh tomorrow.",
    });
    return;
  }
  next();
});

/**
 * B-AIOPS-02: a Live RENEWAL (a mint that names the caller's own opened
 * session in `renewOf`) is already bounded by the family's daily voice
 * allowance — at most a couple per talk — so it never spends the per-user
 * hourly AI cap; a long talk must not be cut by its own seams. The token
 * route verifies `renewOf` before anything is reserved or minted (409
 * otherwise), so naming it on any other request gains nothing.
 */
export function isLiveRenewalRequest(req: { method?: string; originalUrl?: string; body?: unknown }): boolean {
  return req.method === "POST"
    && (req.originalUrl ?? "").split("?")[0] === "/api/live/token"
    && typeof (req.body as { renewOf?: unknown } | undefined)?.renewOf === "string";
}

