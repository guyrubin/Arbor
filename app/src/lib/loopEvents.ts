/**
 * Canonical growth-loop events (P0-4). One typed surface for the funnel the
 * marketing plan optimizes: install → activation (profile + first plan) →
 * habit → refer → pay. Every helper goes through lib/analytics `track()`, so
 * first-touch attribution (market/source/referral_code/utm_*) is attached
 * automatically. Keep event names stable — dashboards depend on them.
 *
 * Spec: the Arbor loop engineering spec (private product record).
 */
import { track } from "./analytics";
import { trackSessionClose } from "./kpiEvents";
import { noteSessionDay2, seedFirstEventLatches } from "./arborEvents";

export const LoopEvent = {
  Install: "install",
  AppOpen: "app_open",
  ProfileCreated: "profile_created",
  FirstPlan: "first_plan",
  ShareInitiated: "share_initiated",
  ShareCompleted: "share_completed",
  InviteSent: "invite_sent",
  InviteActivated: "invite_activated",
  TrialStart: "trial_start",
  Paid: "paid",
  PlayCompleted: "play_completed",
} as const;

// B-RESID-05: "invite" is the referral link the weekly invite sends (no child
// content); it is the artifact of the share → activation chain.
export type LoopArtifact = "avatar" | "story" | "answer_card" | "growth_card" | "invite";

const LS_INSTALLED = "arbor.installed";
const LS_FIRST_PLAN = "arbor.firstPlanTracked";

/** Returns true the first time it's called for `key`, then false forever (per device). */
function once(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, new Date().toISOString());
    return true;
  } catch {
    return true; // storage blocked → don't suppress the event
  }
}

/** Emit `install` (first ever open on this device) + `app_open` (every boot). Call once at startup. */
export function trackAppStart(): void {
  // A2-01: must run BEFORE the install stamp below is written — it tells a
  // device that predates the A2-01 events (stamp already there) from a fresh
  // install, and latches the once-per-device events on the former.
  seedFirstEventLatches();
  if (once(LS_INSTALLED)) track(LoopEvent.Install);
  track(LoopEvent.AppOpen);
  // N1-01: bind the session's closing partner from the one place the app is
  // already guaranteed to run at boot (main.tsx), so `session_close` needs no
  // new call site and cannot be forgotten by a future entry point.
  bindSessionClose();
}

export function trackProfileCreated(childCount: number, band?: string): void {
  track(LoopEvent.ProfileCreated, { child_count: childCount, ...(band ? { band } : {}) });
}

/** B-GROWTH-43: true once this device has seen the family's first generated
 *  plan — the moment the referral link path redeems (ArborContext fires
 *  trackFirstPlan and maybeActivateReferral together). A typed code uses the
 *  same test, so both paths agree on "the family has a plan". */
export function hasTrackedFirstPlan(): boolean {
  try {
    return Boolean(localStorage.getItem(LS_FIRST_PLAN));
  } catch {
    return false;
  }
}

/** Activation signal — fires only on the family's FIRST generated plan (deduped per device). */
export function trackFirstPlan(props: Record<string, unknown> = {}): void {
  if (once(LS_FIRST_PLAN)) track(LoopEvent.FirstPlan, props);
}

// wired by: CoachAnswerCards.copy() ("answer_card"/"coach") + AskSpecialist.copy()
// ("story"/"ask_specialist"). Future surfaces: mk-p0-3 (avatar), mk-p2-6 (growth_card).
export const trackShareInitiated = (artifact: LoopArtifact, surface?: string): void =>
  track(LoopEvent.ShareInitiated, { artifact, ...(surface ? { surface } : {}) });

// wired by: CoachAnswerCards.copy() + AskSpecialist.copy() on clipboard success.
export const trackShareCompleted = (artifact: LoopArtifact, channel?: string): void =>
  track(LoopEvent.ShareCompleted, { artifact, ...(channel ? { channel } : {}) });

// wired by: mk-p0-2-referral-loop (invite UI owner). Signature frozen here; do
// not add a placeholder call-site — that mission calls it at "invite sent".
export const trackInviteSent = (channel?: string): void =>
  track(LoopEvent.InviteSent, channel ? { channel } : {});

// wired by: mk-p0-2-referral-loop. Fired on the REFERRED side after
// /api/referral/activate succeeds (role:"referred"); the referrer's grant is a
// server-side event. Abuse-resistant: fires only after real activation (child
// profile + first coach interaction), never at registration.
// Signature frozen — ArborContext.tsx:1102 calls with a role string.
export const trackInviteActivated = (role: "referrer" | "referred"): void =>
  track(LoopEvent.InviteActivated, { role });

// wired by: lib/billingTransition.recordBillingTransition() (App BillingReturnWatcher),
// on the free/beta → in_trial entitlement transition. Beta/comp excluded.
export const trackTrialStart = (tier: string): void => track(LoopEvent.TrialStart, { tier });

// wired by: lib/billingTransition.recordBillingTransition() (App BillingReturnWatcher),
// on the transition into active on a real paid plan (provider ≠ comp/none, enforced).
export const trackPaid = (tier: string): void => track(LoopEvent.Paid, { tier });

// wired by: c2-daily-play (ArborContext.logPlayCompletion) on a genuine activity
// completion — the highest-intent "this worked today" moment, fired once per
// activity per day (the caller dedupes via the idempotent PlayLog id).
export const trackPlayCompleted = (domain: string, reason: string, source: string): void =>
  track(LoopEvent.PlayCompleted, { domain, reason, source });

/* ── M0.8 KPI instrumentation (N8) ─────────────────────────────────────────
 * The six launch-KPI event families. Three were already live at their call
 * sites (raw track() — names pinned, do not rename):
 *   2. since-strip     → "sincevisit_shown" / "sincevisit_row_tap"  (WhatChanged, B-TODAY-21)
 *   3b. action accept  → "today_action_accepted" / "today_action_outcome" (ArborContext)
 *   4. recap           → "recap_opened" (RecapStoryCards) + share via
 *                        trackShareInitiated/Completed above (lib/share ← ShareButton)
 *   5. tel: taps       → "safety_helpline_tel_tap" / "safety_contact_tel_tap" (SafetyTab)
 * The helpers below add the missing three. Metadata is ids/counts ONLY —
 * analytics is an external sink: NO child content, no free text, no copy.
 * All six names are source-scan pinned by lib/kpiEvents.test.ts. */

const SS_SESSION_OPEN = "arbor.sessionOpen";

/** KPI 1 — session open. Fired at auth-ready (AuthContext), once per browser
 * session: `app_open` above fires at module load, BEFORE setAnalyticsUser has
 * a uid, so in prod it is dropped by track()'s uid gate — this one lands. */
export function trackSessionOpen(): void {
  try {
    if (sessionStorage.getItem(SS_SESSION_OPEN)) return;
    sessionStorage.setItem(SS_SESSION_OPEN, new Date().toISOString());
  } catch {
    /* storage blocked → don't suppress the event */
  }
  track("session_open");
  // A2-01: the first session on a later local day than the install stamp
  // (`arbor.installed`, above) emits session_day2 once per device.
  noteSessionDay2();
}

/* ── N1-01: session_close ──────────────────────────────────────────────────
 * `session_open` had no closing partner, so session LENGTH — the denominator
 * of every "did they actually use it" question — was not computable. The pair
 * is guarded by the SAME sessionStorage stamp, so open and close are counted
 * over the same unit: one browser session.
 *
 * `pagehide` is the reliable one (it fires on bfcache eviction too);
 * `visibilitychange`→hidden is the Safari/iOS fallback, where pagehide is not
 * dependable. Both route through emitSessionClose(), which fires AT MOST ONCE
 * — a second pagehide, a bfcache restore-then-hide, or both listeners racing
 * on the same close all emit nothing. */

const SS_SESSION_CLOSE = "arbor.sessionClose";

let sessionCloseBound = false;
let sessionClosed = false;
let sessionStartFallbackMs = 0;

/** Structural subset of window we bind to (a plain object in tests). */
export interface SessionCloseTarget {
  addEventListener(type: string, listener: () => void): void;
  document?: { visibilityState?: string };
}

function sessionStartedAtMs(): number {
  try {
    const raw = sessionStorage.getItem(SS_SESSION_OPEN);
    const parsed = raw ? Date.parse(raw) : Number.NaN;
    if (Number.isFinite(parsed)) return parsed;
  } catch {
    /* storage blocked → the in-memory bind time is the honest start */
  }
  return sessionStartFallbackMs;
}

/** Emits `session_close` once per browser session. Returns whether it fired. */
export function emitSessionClose(nowMs: number = Date.now()): boolean {
  if (sessionClosed) return false;
  sessionClosed = true;
  try {
    sessionStorage.setItem(SS_SESSION_CLOSE, new Date(nowMs).toISOString());
  } catch {
    /* storage blocked → the module-level flag is still the fire-once guard */
  }
  const startedAt = sessionStartedAtMs();
  trackSessionClose(Math.max(0, Math.round((nowMs - startedAt) / 1000)));
  return true;
}

/** Binds the two close signals exactly once. Idempotent; no-op without a window. */
export function bindSessionClose(target?: SessionCloseTarget): void {
  const win = target ?? (typeof window === "undefined" ? undefined : (window as unknown as SessionCloseTarget));
  if (sessionCloseBound || !win || typeof win.addEventListener !== "function") return;
  sessionCloseBound = true;
  sessionStartFallbackMs = Date.now();
  try {
    if (sessionStorage.getItem(SS_SESSION_CLOSE)) sessionClosed = true;
  } catch {
    /* ignore */
  }
  win.addEventListener("pagehide", () => {
    emitSessionClose();
  });
  win.addEventListener("visibilitychange", () => {
    if (win.document?.visibilityState === "hidden") emitSessionClose();
  });
}

/** Test seam — forgets the binding and the fire-once flag. */
export function resetSessionClose(): void {
  sessionCloseBound = false;
  sessionClosed = false;
  sessionStartFallbackMs = 0;
}

// wired by: TodayRecommendation — fires once per mount when the accept row is
// actually rendered (a real AI focus exists). Pairs with ArborContext's
// "today_action_accepted"/"today_action_outcome" to complete offered→accepted→
// outcome. `surface` is a short id, never the recommendation text.
export const trackActionOffered = (surface: string): void =>
  track("today_action_offered", { surface });

/** B-TODAY-15: where a Today step's outcome was rated. */
export type TodayOutcomeVia = "card" | "carry";

/**
 * B-TODAY-15 — the `today_action_outcome` prop bag: ids, enums and counts only.
 * `via` says whether the parent rated the step on its own card or on the
 * carry-over ask; `daysLate` is whole LOCAL days between accepting the step
 * and rating it (0 = same day), so the carry-over strip's yield is readable.
 */
export function todayOutcomeProps(input: {
  outcome: string;
  capacity: string;
  via: TodayOutcomeVia;
  acceptedAt: string;
  now?: Date;
}): { outcome: string; capacity: string; via: TodayOutcomeVia; daysLate: number } {
  const now = input.now ?? new Date();
  const accepted = new Date(input.acceptedAt);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const raw = Number.isNaN(accepted.getTime()) ? 0 : Math.round((midnight(now) - midnight(accepted)) / 86_400_000);
  return {
    outcome: input.outcome,
    capacity: input.capacity,
    via: input.via === "carry" ? "carry" : "card",
    daysLate: Math.max(0, raw),
  };
}

// wired by: ui/ErrorState on mount — every degraded-surface banner (incl. the
// N2 Today-focus banner) counts once. `surface` is a short id; the banner's
// headline/body copy must never ride along.
export const trackErrorBannerShown = (surface?: string): void =>
  track("error_banner_shown", surface ? { surface } : {});
