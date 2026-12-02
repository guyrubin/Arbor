import { cardFromSeedText, seededCard } from "./seededEscalation.js";
import type { HardMomentCard } from "../content/hardMomentCards.js";
import type { ContentLocale } from "../content/governance.js";

/**
 * H12 · D3 (1 Dec 2026): what the BD-53 trial gates let through once a
 * family's trial has ended and nothing is paid.
 *
 * 1. NEVER THE PAYWALL IN A CRISIS. The trial gates (aiQuota.ts
 *    createCoachGate, entitlements.ts requireActiveAccess) run BEFORE the route
 *    handler, so a crisis message after the trial used to get the 402 paywall
 *    instead of the helplines. On the routes below the gate now DEFERS its 402
 *    to the handler: the handler runs its own crisis screen first (in the
 *    route, where B-GA-05's crisis matrix and the escalation409 guard see it),
 *    answers a crisis with the helplines, and only then answers 402
 *    (entitlements.ts sendDeferredTrialEnded) — before any model call, meter
 *    or reservation. Nothing outside the routes screens (B-GA-05).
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

/** Routes whose handler screens crisis first and then calls sendDeferredTrialEnded (pinned per route by tests). */
export const DEFERRED_TRIAL_ROUTES: readonly string[] = Object.freeze([
  "/api/chat",
  "/api/council",
  "/api/voice",
  "/api/extract-log",
  "/api/family-plan/extract",
  "/api/describe-child",
]);

/** `/api/voice` for a request on that route, without the query string. */
export const gatedRouteOf = (req: { originalUrl?: unknown; baseUrl?: unknown; path?: unknown }): string => {
  const raw = typeof req.originalUrl === "string" && req.originalUrl
    ? req.originalUrl
    : `${typeof req.baseUrl === "string" ? req.baseUrl : ""}${typeof req.path === "string" && req.path !== "/" ? req.path : ""}`;
  const route = raw.split("?")[0].replace(/\/+$/, "");
  return route || "/";
};

/** Parent turns a right-now conversation may hold: the seed and up to three follow-ups. */
export const RIGHT_NOW_MAX_PARENT_TURNS = 4;

/**
 * The governed card of a short seeded conversation, or null. The seed must be
 * the conversation's FIRST parent turn (the product shape: the guide is shared,
 * then up to three follow-ups) — a seed pasted mid-conversation, or a later
 * message that is itself a seed after other turns, is not Right now. "Short"
 * counts the parent turns in `recentTurns` plus the current message.
 *
 * Accepted bound (H12 critic, 2 Dec 2026): `recentTurns` is client-supplied
 * and the seed line is public, so the server cannot tell a real seeded
 * conversation from a forged one. A forger gets at most RIGHT_NOW_FREE_PER_DAY
 * (6) /chat turns a day, each in the evaled seeded hard-moment mode with the
 * governed escalation line — not the open coach. Tighter proof (a server-issued
 * conversation token) waits on H01's answer-kind classifier.
 */
export function rightNowSeed(body: unknown): { card: HardMomentCard; locale: ContentLocale } | null {
  if (!body || typeof body !== "object") return null;
  const { message, recentTurns } = body as { message?: unknown; recentTurns?: unknown };
  if (typeof message !== "string" || !message.trim()) return null;
  if (recentTurns !== undefined && !Array.isArray(recentTurns)) return null;
  const parentTurns = Array.isArray(recentTurns)
    ? recentTurns.filter((t): t is { role: string; text?: unknown } => !!t && typeof t === "object" && (t as { role?: unknown }).role === "parent")
    : [];
  if (parentTurns.length + 1 > RIGHT_NOW_MAX_PARENT_TURNS) return null;
  const opening = parentTurns.length > 0 ? parentTurns[0].text : message;
  if (!cardFromSeedText(opening)) return null;
  return seededCard(message, recentTurns);
}
