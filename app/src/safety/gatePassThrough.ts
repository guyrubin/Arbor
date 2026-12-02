import { screenForImmediateEscalation } from "./escalation.js";
import { seededCard } from "./seededEscalation.js";
import type { HardMomentCard } from "../content/hardMomentCards.js";
import type { ContentLocale } from "../content/governance.js";

/**
 * H12 · D3 (1 Dec 2026): what the BD-53 trial gates let through once a
 * family's trial has ended and nothing is paid.
 *
 * 1. CRISIS PASS-THROUGH. The trial gates (aiQuota.ts createCoachGate,
 *    entitlements.ts requireActiveAccess) run BEFORE the route handler, so a
 *    crisis message after the trial used to get the 402 paywall instead of the
 *    helplines. A crisis turn now passes the gate; every route this is applied
 *    to answers crisis inside its handler BEFORE any model call (/chat and
 *    /council in-band with the resources; /voice speaks the redirect and
 *    sends the resources; /extract-log, /family-plan/extract and
 *    /describe-child answer 409). The screen lives here, in safety/, so the
 *    escalation409 guard's stray-screen rule (routes/ and server/ only) holds.
 *
 * 2. RIGHT-NOW SEED. A governed hard-moment conversation (the seed names a
 *    card in the governed catalog, checked on the server: a forged title is
 *    not a seed) is the "Right now" answer kind D3 keeps free. The prompt path
 *    is the existing, evaled coach_chat seeded mode (B-AI-14); nothing new is
 *    prompted. The gate bounds it (daily cap, short conversation) — see
 *    aiQuota.ts.
 *
 * Unseeded free-typed hard moments are NOT exempt: that needs H01's
 * answer-kind classifier (G-EVAL, G-CLIN).
 */

/** The fields each gated route screens, read exactly as its handler reads them. */
const CRISIS_FIELDS: Record<string, readonly string[]> = {
  "/api/chat": ["message"],
  "/api/council": ["message"],
  "/api/voice": ["message"],
  "/api/extract-log": ["message"],
  "/api/family-plan/extract": ["text"],
  "/api/describe-child": ["text"],
};

/** Routes whose handler is proven to answer crisis before any model call (pinned by tests). */
export const CRISIS_PASS_THROUGH_ROUTES = Object.freeze(Object.keys(CRISIS_FIELDS));

/** `/api/voice` for a request on that route, without the query string. */
export const gatedRouteOf = (req: { originalUrl?: unknown; baseUrl?: unknown; path?: unknown }): string => {
  const raw = typeof req.originalUrl === "string" && req.originalUrl
    ? req.originalUrl
    : `${typeof req.baseUrl === "string" ? req.baseUrl : ""}${typeof req.path === "string" && req.path !== "/" ? req.path : ""}`;
  const route = raw.split("?")[0].replace(/\/+$/, "");
  return route || "/";
};

/**
 * True when this request is a crisis turn on a route that answers crisis
 * before any model call. Any other route (or a body without the screened
 * field) is false, so the gate keeps its 402.
 */
export function isCrisisTurn(route: string, body: unknown): boolean {
  const fields = CRISIS_FIELDS[route];
  if (!fields || !body || typeof body !== "object") return false;
  const screened: Record<string, unknown> = {};
  for (const field of fields) {
    const value = (body as Record<string, unknown>)[field];
    if (typeof value === "string" && value.trim()) screened[field] = value;
  }
  if (Object.keys(screened).length === 0) return false;
  return screenForImmediateEscalation(screened) !== null;
}

/** Parent turns a right-now conversation may hold: the seed and up to three follow-ups. */
export const RIGHT_NOW_MAX_PARENT_TURNS = 4;

/**
 * The governed card of a short seeded conversation, or null. "Short" counts
 * the parent turns in `recentTurns` plus the current message.
 */
export function rightNowSeed(body: unknown): { card: HardMomentCard; locale: ContentLocale } | null {
  if (!body || typeof body !== "object") return null;
  const { message, recentTurns } = body as { message?: unknown; recentTurns?: unknown };
  if (typeof message !== "string" || !message.trim()) return null;
  if (recentTurns !== undefined && !Array.isArray(recentTurns)) return null;
  const hit = seededCard(message, recentTurns);
  if (!hit) return null;
  const priorParentTurns = Array.isArray(recentTurns)
    ? recentTurns.filter((t) => t && typeof t === "object" && (t as { role?: unknown }).role === "parent").length
    : 0;
  if (priorParentTurns + 1 > RIGHT_NOW_MAX_PARENT_TURNS) return null;
  return hit;
}
