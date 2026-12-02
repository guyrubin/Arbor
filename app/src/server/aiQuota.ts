import type { RequestHandler } from "express";
import { isQuotaStoreUnavailable, sendQuotaUnavailable, type UsageCounterStore } from "./quotaStore.js";
import { COACH_METER, TRIAL_ENDED_BODY, accessEnded, deferTrialEnded, entitlementForRequest, trialEndedDeferred, type EntitlementStore } from "./entitlements.js";
import { logger, requestIdOf } from "./logger.js";
import { gatedRouteOf, rightNowSeed } from "../safety/gatePassThrough.js";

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
/** H12 · D3: governed Right-now turns a family past its trial gets per day (right_now_daily). */
export const RIGHT_NOW_METER = "right_now_daily";
export const RIGHT_NOW_FREE_PER_DAY = Number(process.env.RIGHT_NOW_FREE_PER_DAY || 6);
/** H01/H12 · D3 (Release 2, 2 Dec 2026): the Right-now exemption is ON by
 *  default — the hard-moment door sends the governed seed (components/coach/
 *  answerModel RIGHT_NOW_ENTRY_POINT). RIGHT_NOW_FREE_AFTER_TRIAL=false is the
 *  kill switch (any other value, or unset, keeps it on). The crisis deferral
 *  below is always on. */
export const rightNowFreeEnabled = (): boolean => (process.env.RIGHT_NOW_FREE_AFTER_TRIAL || "").trim().toLowerCase() !== "false";
export const rightNowFreePerDay = (): number => {
  const n = Number(process.env.RIGHT_NOW_FREE_PER_DAY);
  return Number.isFinite(n) && n >= 0 && process.env.RIGHT_NOW_FREE_PER_DAY !== undefined && process.env.RIGHT_NOW_FREE_PER_DAY !== "" ? Math.floor(n) : 6;
};
/** Pure: is this request a governed Right-now turn on /api/chat? */
export function isRightNowRequest(req: { baseUrl?: string; originalUrl?: string; path?: string; body?: unknown }): boolean {
  return gatedRouteOf(req) === "/api/chat" && rightNowSeed(req.body) !== null;
}
/** H12 · D3: the response header that marks a Right-now answer for the client badge. */
export const ANSWER_KIND_HEADER = "X-Arbor-Answer-Kind";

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
  // H12 · D3: a deferred trial_ended request makes no model call (its handler
  // answers a crisis or the 402), so it is not charged, as before the deferral.
  if (opts.exempt || trialEndedDeferred(req)) {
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
  // with the two D3 exemptions (H12, 1 Dec 2026; safety/gatePassThrough.ts):
  if (accessEnded(entitlement)) {
    const route = gatedRouteOf(req);
    // 1. A short, governed hard-moment conversation (Right now) stays free on
    //    /chat only, capped per day; the coach meter is untouched. The counter
    //    fails closed (503) like every other meter.
    if (rightNowFreeEnabled() && route === "/api/chat" && rightNowSeed((req as any).body)) {
      const limit = rightNowFreePerDay();
      const { count } = await counters.increment(RIGHT_NOW_METER, actor.uid, DAY_MS, { limit });
      logGateDuration(req, "coach_gate", startedAt);
      if (count > limit) {
        // Over the day's cap: the ordinary after-trial answer, deferred like every
        // /chat turn so a crisis inside it still gets the helplines first.
        deferTrialEnded(req);
        next();
        return;
      }
      res.setHeader(ANSWER_KIND_HEADER, "right_now");
      next();
      return;
    }
    logGateDuration(req, "coach_gate", startedAt);
    // 2. Never the paywall in a crisis: the 402 is deferred to the handler,
    //    which answers a crisis in-band with the helplines first and then
    //    sends the 402 itself (sendDeferredTrialEnded), before any model call.
    if (deferTrialEnded(req)) { next(); return; }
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


/**
 * H18: the clip coach's own DAILY meter (clip_coach_daily), on top of the
 * hourly AI cap: each clip carries up to two minutes of audio, a pricier call
 * than a text turn. Default 6 clips a day per parent (CLIP_COACH_DAILY_LIMIT).
 * Over the cap: 429 with a calm line; the client coaches on the phone instead.
 * The counter fails closed (503) like every other meter.
 */
export const CLIP_COACH_METER = "clip_coach_daily";
export const clipCoachDailyLimit = (): number => {
  const n = Number(process.env.CLIP_COACH_DAILY_LIMIT);
  return Number.isFinite(n) && n >= 0 && process.env.CLIP_COACH_DAILY_LIMIT ? Math.floor(n) : 6;
};
export const createClipCoachMeter = (counters: UsageCounterStore): RequestHandler => failClosedOnStoreError("clip_coach_daily", async (req, res, next) => {
  const startedAt = Date.now();
  const limit = clipCoachDailyLimit();
  const { count, resetAt } = await counters.increment(CLIP_COACH_METER, quotaKeyOf(req), DAY_MS, { limit });
  res.setHeader("X-Clip-Coach-Limit", String(limit));
  res.setHeader("X-Clip-Coach-Remaining", String(Math.max(0, limit - count)));
  logGateDuration(req, "clip_coach_daily", startedAt);
  if (count > limit) {
    res.setHeader("Retry-After", String(Math.ceil((resetAt - Date.now()) / 1000)));
    res.status(429).json({ error: "Daily clip limit reached", clipLimit: true, details: `Arbor coaches up to ${limit} clips a day. The phone still counts your turns.` });
    return;
  }
  next();
});
