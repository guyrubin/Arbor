/* kpiEvents — ENG-22: the funnel families that were missing, as typed helpers.
 *
 * THE DEFECT THIS CLOSES
 * ──────────────────────
 * Six KPI families were live (lib/kpiEvents.test.ts pins them) and the growth
 * loop had its own (lib/loopEvents.ts). Between them, three whole surfaces
 * emitted NOTHING: the notification bell, the end of onboarding, and the
 * capture path — the three moments the week-2-return driver is made of. With
 * no `bell_open`, no `onboarding_completed` and no `capture_*`, D1/D7/D30 was
 * not computable from anything except `session_open`, and no funnel step
 * between "installed" and "first plan" could be seen at all.
 *
 * WHY THE HELPERS LIVE HERE AND NOT AT THE CALL SITES
 * ───────────────────────────────────────────────────
 * One choke point per family, exactly as lib/jitaiTelemetry.ts does it: the
 * projection to props is an explicit ALLOW-LIST, never a spread of a caller's
 * object. Capture and bell call sites hold a child's name and a verbatim
 * monitoring note in the very objects they would otherwise spread; a spread
 * would ship both to the analytics sink the day someone adds a field.
 *
 * CLINICAL FIREWALL / PRIVACY
 * ───────────────────────────
 * Every prop below is an ID or a COUNT. No child name, no note text, no log
 * body, no intensity, no score, no verdict, no free text of any kind. These
 * numbers describe the PRODUCT for the product team; none of them is ever
 * rendered back to a parent as a judgement about their family.
 */
import { track } from "./analytics";
import { OFFER_PRECEDENCE, OFFER_SUPPRESS_REASONS } from "./companionOffer";
import { isKidModeActive } from "./kidModeGate";

export const KpiEvent = {
  /** The bell panel was opened (the in-app notification surface's reach). */
  BellOpen: "bell_open",
  /** A row inside the bell panel was tapped through to its route. */
  BellItemTap: "bell_item_tap",
  /** Setup finished and the profile was stamped complete. */
  OnboardingCompleted: "onboarding_completed",
  /** A capture was requested in some mode (voice/photo/text/ai-draft). */
  CaptureStarted: "capture_started",
  /** A capture actually landed as a row. */
  CaptureSaved: "capture_saved",
  /** The OS permission prompt is about to be shown. */
  PushPrompted: "push_prompted",
  PushGranted: "push_granted",
  PushDenied: "push_denied",
  /* ── Wave N1 (see the section at the foot of this file) ─────────────── */
  /** A model-proposed row was COMMITTED to the record (not a bar press). */
  KeepThis: "keep_this",
  /** A committed row was reversed from the frame it was kept in. */
  KeepUndone: "keep_undone",
  /** A coach answer became an actionPlans row. */
  PlanFromAnswer: "plan_from_answer",
  /** An actionPlans row was generated. PRE-EXISTING NAME — never rename. */
  PlanGenerated: "plan_generated",
  /** Kid Mode closed — two integers, child-generated. */
  KidSessionEnd: "kid_session_end",
  /** The browser session ended — session_open's closing partner. */
  SessionClose: "session_close",
  /** The paywall opened (once per open). */
  PaywallView: "paywall_view",
  /** Checkout was launched on web or native. */
  CheckoutStart: "checkout_start",
  /** An entitlement transitioned into an active paid tier. */
  EntitlementActive: "entitlement_active",
  /** The family returned and completed a loop on a later day. */
  Activated: "activated",
  /** A nudge passed the one scheduling choke point. */
  NudgeScheduled: "nudge_scheduled",
  /** The choke point declined to deliver, with the reason. */
  NudgeSuppressed: "nudge_suppressed",
  /** The weekly-digest email opt-in was toggled. */
  DigestEmailOptIn: "digest_email_optin",
  /** A digest send was attempted, with its fail-closed axis. */
  DigestEmailSend: "digest_email_send",
  /** B-AI-06: the single-offer coordinator rendered one proactive offer. */
  OfferShown: "offer_shown",
  /** B-AI-06: a proactive candidate in hand did not render, with the reason. */
  OfferSuppressed: "offer_suppressed",
  /** B-PROV-06: a Live voice attempt fell back to browser voice (the balance alarm). */
  LiveUnavailable: "live_unavailable",
  /** B-MEAS-02: a response was built from an outcome the parent reported (the loop closed). */
  LoopContinued: "loop_continued",
  /* ── Companion places (parity, 9 Oct) ─────────────────────────────────── */
  /** One of the three companion places rendered for a parent. */
  CompanionPlaceOpen: "companion_place_open",
  /** The persistent conversation opened, and from where. */
  CompanionPanelOpen: "companion_panel_open",
  /** Together: a world was chosen from its preview (name kept from Practice Studio). */
  PracticeStudioOpen: "practice_studio_open",
  /** Together: an away-from-the-screen idea was kept as a moment. */
  PracticeTogetherDid: "practice_together_did",
  /** H13: the Kids Studio sheet was opened, and from which door (topbar · strip · together). */
  KidsStudioOpen: "kids_studio_open",
  /* ── Everyday plans (BD-54, B-BOOK-77) ─────────────────────────────────── */
  /** "This is {name}'s plan": a parent approved an Everyday plan — the first
   *  useful action the BD-54 funnel reads. Pattern id and language only. */
  PlanApproved: "plan_approved",
  /* ── Kids books and games (B-BOOK-51, B-GAME-18) ───────────────────────── */
  /** A book opened in Kid Mode: catalogue book id, language, own|stock hero. */
  BookOpened: "book_opened",
  /** A book read to its true ending in this sitting (never a resumed END). */
  BookFinished: "book_finished",
  /** One game sitting began (a start, or a Play again). */
  GameSitting: "game_sitting",
  /* ── Arbor's answer (H01, Arbor 2.0) ─────────────────────────────────── */
  /** One of the three buttons under an answer was tapped: the answer kind,
   *  which slot (primary · second · save) and the surface. Never text. */
  AnswerButtonTap: "answer_button_tap",
} as const;

/** The capture entry modes (mirrors ArborContext's CaptureMode union). */
export type CaptureModeId = "voice" | "photo" | "text" | "ai-draft";

/** Where a saved capture came from — a short literal id, never copy. */
export type CaptureSource = "moment" | "log";

/** Bell row classes. B-SHELL-02: the bell is retired, so trackBellOpen /
 *  trackBellItemTap have no call site; the names stay for history only. */
export type BellItemKind = "nudge" | "monitoring";

/* ── Bell ──────────────────────────────────────────────────────────────── */

/** The panel was opened. `visible` is a COUNT of rows on screen — never the
 *  rows themselves (a monitoring row carries a verbatim note about a child). */
export function trackBellOpen(visibleCount: number): void {
  track(KpiEvent.BellOpen, { visible: Math.max(0, Math.trunc(visibleCount) || 0) });
}

/** A row was tapped. `kind` is the row class; `action` is a ROUTE id. The
 *  headline, body and note never leave the component. */
export function trackBellItemTap(kind: BellItemKind, action: string): void {
  track(KpiEvent.BellItemTap, { kind, action });
}

/* ── Onboarding ────────────────────────────────────────────────────────── */

/** Setup completed. Counts and booleans only — never the child's name, age,
 *  or the concern domains' labels (those are free text once localized). */
export function trackOnboardingCompleted(args: { domainCount: number; hasAvatar: boolean; opening?: "child" | "family"; mode?: "tap" | "talk"; topic?: string }): void {
  // Arbor 2.0 (H09/H10/H11): the path is three closed ids, never words.
  const topic = ["mornings", "sleep", "words", "feelings", "know"].includes(args.topic ?? "") ? args.topic : undefined;
  track(KpiEvent.OnboardingCompleted, {
    domain_count: Math.max(0, Math.trunc(args.domainCount) || 0),
    avatar: !!args.hasAvatar,
    ...(args.opening === "child" || args.opening === "family" ? { opening: args.opening } : {}),
    ...(args.mode === "tap" || args.mode === "talk" ? { mode: args.mode } : {}),
    ...(topic ? { topic } : {}),
  });
}

/* ── Capture ───────────────────────────────────────────────────────────── */

/**
 * The mode of the capture currently in flight. A save happens in a different
 * component from the request (bar/bell → hub → composer → save), so the mode
 * is carried here rather than threaded through four props. Module state, not
 * storage: a mode that never resolves into a save simply dies with the tab.
 */
let pendingCaptureMode: CaptureModeId | null = null;

/** Test seam — resets the in-flight mode. */
export function resetCaptureFunnel(): void {
  pendingCaptureMode = null;
}

/** B-TODAY-15: is a capture request already in flight (so an opener that
 *  was reached THROUGH a request — the ENG-01 nudge — does not start twice)? */
export function captureRequestPending(): boolean {
  return pendingCaptureMode !== null;
}

/** B-TODAY-15: the sheet closed without a save — the request dies here, so a
 *  later save elsewhere is never attributed to this mode. */
export function abandonCaptureRequest(): void {
  pendingCaptureMode = null;
}

/** Someone asked for a capture in this entry mode (bar, bell nudge, link). */
export function trackCaptureStarted(mode: CaptureModeId): void {
  pendingCaptureMode = mode;
  track(KpiEvent.CaptureStarted, { mode });
}

/**
 * A capture landed. The reported mode is the one that started it, when a
 * request is known — otherwise "text", the direct-composer path. Consumes the
 * in-flight request so a second save is not attributed to the same one.
 */
export function trackCaptureSaved(source: CaptureSource): void {
  const mode: CaptureModeId = pendingCaptureMode ?? "text";
  pendingCaptureMode = null;
  track(KpiEvent.CaptureSaved, { mode, source });
}

/* ── Push permission ───────────────────────────────────────────────────── */

/** The OS prompt is about to be shown (the denominator of opt-in rate). */
export function trackPushPrompted(): void {
  track(KpiEvent.PushPrompted);
}

/** Resolve the prompt. Anything that is not a grant is counted as a decline —
 *  "unavailable" outcomes never reach here (see lib/push.ts). */
export function trackPushOutcome(granted: boolean): void {
  track(granted ? KpiEvent.PushGranted : KpiEvent.PushDenied);
}

/* ══════════════════════════════════════════════════════════════════════════
   WAVE N1 — the loop, billing, activation, return-loop and undo families.
   ══════════════════════════════════════════════════════════════════════════

   WHY THESE ARE HERE AND NOT AT THE CALL SITES (same law as above)
   ────────────────────────────────────────────────────────────────
   Wave N1 adds thirteen event families across four builders. If each builder
   called `track()` directly, the ALLOW-LIST discipline would be re-derived
   thirteen times and would be wrong at least once — the wave's own §0 found
   that every nudge already carries a child's first name in its `vars`. So the
   projection lives here, once, and the builders import a NAME.

   THE SANITISER LAW
   ─────────────────
   Every id below passes through `shortId()` or an explicit allow-list. An
   unrecognised value becomes the sentinel `"other"` — it is NEVER emitted
   verbatim. That is what makes "free text cannot reach the sink" a property of
   the code rather than a promise in a comment: a child's name, a kept line or
   a monitoring note fails `SHORT_ID` (spaces, capitals, punctuation, length)
   and degrades to `"other"`. The guard in kpiEvents.test.ts proves it with a
   child-name fixture as the negative control.
*/

/** The sentinel an unrecognised id degrades to. Never a real id. */
export const UNKNOWN_ID = "other";

/** A short literal id: lowercase, no spaces, no punctuation beyond -_ , <= 32. */
const SHORT_ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;

/** Projects a caller's id to a safe short id, or to the sentinel. */
export function shortId(value: unknown): string {
  return typeof value === "string" && SHORT_ID.test(value) ? value : UNKNOWN_ID;
}

/**
 * A server-issued CAPABILITY id (`advancedPlans`, `coach_unlimited`,
 * `maxChildren`, …). Same law as shortId, one character class wider, because
 * these ids are camelCase and the set is open — the server can name a new
 * capability without a client release, and degrading every new one to "other"
 * would make the paywall's reason column useless within a month.
 *
 * What it still refuses is the thing the item forbids: the 402's MESSAGE. Copy
 * carries spaces and punctuation and cannot pass, in any language.
 */
export function capabilityId(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/.test(value)
    ? value
    : UNKNOWN_ID;
}

/** Projects a caller's value to a member of an allow-list, or to the sentinel. */
function oneOf<T extends string>(allowed: readonly T[], value: unknown): T | typeof UNKNOWN_ID {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : UNKNOWN_ID;
}

/** Non-negative whole number. NaN/Infinity/junk degrade to 0, never to NaN. */
function count(n: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.trunc(n) : 0;
  return Math.max(0, v);
}

/* ── Loop events (N1-01) ───────────────────────────────────────────────── */

/** The fields a Keep can commit. The first three mirror KeepableField. */
export const KEEP_FIELDS = [
  "todayPlan",
  "parentScript",
  "observe",
  "journal",
  "milestone",
  "observation",
] as const;
export type KeepFieldId = (typeof KEEP_FIELDS)[number];

/** Delivery channels a nudge can take. */
export const NUDGE_CHANNELS = ["bell", "local"] as const;
export type NudgeChannel = (typeof NUDGE_CHANNELS)[number];

/** Why planNudge declined to deliver (N1-06's four reasons). */
// B-MEAS-06: the EMIT allow-list carries three. `no_candidate` ("nothing to
// say") is a planNudge outcome that is deliberately never emitted (silence is
// a feature, not an event), so it stays in the plan type below but off the
// wire; a stray emission folds to UNKNOWN_ID like any off-list value.
export const NUDGE_SUPPRESS_REASONS = [
  "quiet_hours",
  "ceiling",
  "type_off",
] as const;
export type NudgeSuppressReason = (typeof NUDGE_SUPPRESS_REASONS)[number] | "no_candidate";

/** Checkout launch channels. */
export const CHECKOUT_CHANNELS = ["web", "native"] as const;
export type CheckoutChannel = (typeof CHECKOUT_CHANNELS)[number];

/** B-SHELL-12: the purchase surfaces that start a checkout (useCheckout reports). */
export const CHECKOUT_SURFACES = ["paywall", "settings"] as const;
export type CheckoutSurface = (typeof CHECKOUT_SURFACES)[number];

/** The fail-closed axes of the digest send route (N1-07), plus success. */
export const DIGEST_SEND_RESULTS = [
  "sent",
  "provider_disabled",
  "not_opted_in",
  "unverified_address",
  "already_sent_this_week",
  "send_failed",
] as const;
export type DigestSendResult = (typeof DIGEST_SEND_RESULTS)[number];

/**
 * A row was COMMITTED to the record from a model proposal (N1-01, critic C8).
 * `field` is which contract line landed; `surface` is a short id of where the
 * keep happened. The kept TEXT never appears — that is the whole point of the
 * event living here: contentaction { verb: "save" } measures a press, this
 * measures the record.
 */
export function trackKeepThis(args: { field: string; surface: string }): void {
  track(KpiEvent.KeepThis, {
    field: oneOf(KEEP_FIELDS, args.field),
    surface: shortId(args.surface),
  });
}

/** A Keep was reversed (N1-08). Pairs 1:1 with a preceding `keep_this`. */
export function trackKeepUndone(surface: string): void {
  track(KpiEvent.KeepUndone, { surface: shortId(surface) });
}

/**
 * A coach answer became an `actionPlans` row (N1-01). Fires ONLY on that
 * conversion — not on every save, or the rate means nothing.
 */
export function trackPlanFromAnswer(surface: string): void {
  track(KpiEvent.PlanFromAnswer, { surface: shortId(surface) });
}

/**
 * An actionPlans row was generated (N1-01-R6 — PRIVACY).
 *
 * `plan_generated` predates this file and shipped with `{ title: planData.title }`:
 * a MODEL-GENERATED plan title, free text, which routinely names the child's
 * difficulty ("Calming Maya's bedtime meltdowns"). That is the exact class of
 * prop this module exists to prevent, and it reached the sink twice — the same
 * object was handed to `trackFirstPlan` one line below.
 *
 * The replacement is a COUNT and a surface id. The steps count says how much
 * plan the model produced (the only thing the title was ever read for at a
 * dashboard); `source` says which surface generated it. The sanitised props are
 * RETURNED so the `first_plan` loop event reports the identical allow-listed
 * object rather than re-deriving one — one projection, two events.
 */
export function trackPlanGenerated(args: { steps: number; source: string }): {
  steps: number;
  source: string;
} {
  const props = { steps: count(args.steps), source: shortId(args.source) };
  track(KpiEvent.PlanGenerated, props);
  return props;
}

/**
 * Kid Mode closed (N1-01). TWO INTEGERS, by construction (critic C9): a child
 * generated this event, so there is nothing here that could carry a child's
 * content even if a call site wanted it to. `KID_MODE_PROP` in lib/analytics
 * tags and strips at the one choke point; this wave does not touch it.
 */
export function trackKidSessionEnd(args: { seconds: number; activities: number }): void {
  track(KpiEvent.KidSessionEnd, {
    seconds: count(args.seconds),
    activities: count(args.activities),
  });
}

/** The browser session ended (N1-01). The closing partner of `session_open`. */
export function trackSessionClose(seconds: number): void {
  track(KpiEvent.SessionClose, { seconds: count(seconds) });
}

/* ── Billing funnel (N1-02) ────────────────────────────────────────────── */

/**
 * The paywall opened (N1-02). Once per OPEN, never per render. `reason` is the
 * 402 capability id — never its message, never a price, never an email.
 */
export function trackPaywallView(args: { plan: string; reason: string }): void {
  track(KpiEvent.PaywallView, { plan: shortId(args.plan), reason: capabilityId(args.reason) });
}

/** Checkout was launched (N1-02). No amount, no currency, no customer id. */
export function trackCheckoutStart(args: { plan: string; channel: string; surface?: string }): void {
  track(KpiEvent.CheckoutStart, {
    plan: shortId(args.plan),
    channel: oneOf(CHECKOUT_CHANNELS, args.channel),
    // B-SHELL-12: which surface's tap started it (allow-listed id, never copy).
    ...(args.surface !== undefined ? { surface: oneOf(CHECKOUT_SURFACES, args.surface) } : {}),
  });
}

/**
 * An entitlement became active (N1-02). Fired from `recordBillingTransition`
 * on a TIER CHANGE only — firing it on every read of the entitlement would
 * inflate the funnel's last stage and make the one real purchase unreadable
 * (critic C13). `from` is the previous tier id.
 */
export function trackEntitlementActive(args: { plan: string; from: string }): void {
  track(KpiEvent.EntitlementActive, { plan: shortId(args.plan), from: shortId(args.from) });
}

/* ── Activation (N1-03) ────────────────────────────────────────────────── */

/**
 * The family activated (N1-03). `via` is the qualifying event NAME, `day_offset`
 * the whole-day gap from the onboarding day. Fires at most once per family.
 * Never rendered back to a parent: a parent who has not returned is not failing.
 */
export function trackActivated(args: { dayOffset: number; via: string }): void {
  track(KpiEvent.Activated, { day_offset: count(args.dayOffset), via: shortId(args.via) });
}

/* ── Return loop (N1-06, N1-07) ────────────────────────────────────────── */

/** A nudge passed planNudge and was delivered on a channel (N1-06). */
export function trackNudgeScheduled(args: { kind: string; channel: string }): void {
  track(KpiEvent.NudgeScheduled, {
    kind: shortId(args.kind),
    channel: oneOf(NUDGE_CHANNELS, args.channel),
  });
}

/** planNudge declined to deliver (N1-06). The contract's audit trail. */
export function trackNudgeSuppressed(args: { kind: string; reason: string }): void {
  track(KpiEvent.NudgeSuppressed, {
    kind: shortId(args.kind),
    reason: oneOf(NUDGE_SUPPRESS_REASONS, args.reason),
  });
}

/** The weekly-digest email opt-in was toggled (N1-07). A boolean, nothing else. */
export function trackDigestEmailOptIn(on: boolean): void {
  track(KpiEvent.DigestEmailOptIn, { on: !!on });
}

/** A digest send was attempted (N1-07). `result` is a fail-closed axis or "sent". */
export function trackDigestEmailSend(result: string): void {
  track(KpiEvent.DigestEmailSend, { result: oneOf(DIGEST_SEND_RESULTS, result) });
}

/* ── Single-offer coordinator (B-AI-06) ────────────────────────────────── */

/** The surfaces that render the coordinator's one offer. */
export const OFFER_SURFACES = ["today", "coach"] as const;

/** The coordinator rendered its one offer (once per kind per surface per day). */
export function trackOfferShown(args: { kind: string; surface: string }): void {
  track(KpiEvent.OfferShown, {
    kind: oneOf(OFFER_PRECEDENCE, args.kind),
    surface: oneOf(OFFER_SURFACES, args.surface),
  });
}

/** A candidate in hand was not rendered: quiet hours, ceiling, snoozed,
 *  dismissed today, or the 7-day suppression after three dismissals. A
 *  lower-precedence candidate losing to a higher one is arbitration, not
 *  suppression, and is never emitted. */
export function trackOfferSuppressed(args: { kind: string; reason: string; surface: string }): void {
  track(KpiEvent.OfferSuppressed, {
    kind: oneOf(OFFER_PRECEDENCE, args.kind),
    reason: oneOf(OFFER_SUPPRESS_REASONS, args.reason),
    surface: oneOf(OFFER_SURFACES, args.surface),
  });
}

/* ── Live voice availability (B-PROV-06) ────────────────────────────────── */

/** Why a Live voice attempt fell back to browser voice. Closed enum, no text. */
export const LIVE_UNAVAILABLE_REASONS = ["closed_before_open", "closed_during_start", "token_error"] as const;
export type LiveUnavailableReason = (typeof LIVE_UNAVAILABLE_REASONS)[number];

/**
 * Maps a failed Live start to its reason, or null when the failure is not an
 * availability signal (a mic denial, a paywall, a quota/consent refusal and a
 * mid-start timeout are told to the parent elsewhere and are not counted).
 * `stage` is where the attempt was: opening the microphone (B-AIOPS-02: it
 * opens BEFORE any token is minted), minting the token, or opening the socket.
 * Nothing that fails at the microphone stage is an availability signal — a
 * refused, missing or stuck microphone says nothing about Live.
 * "live-closed-before-open" is the depleted-prepay signature (the provider
 * accepts the socket handshake and closes it before setup).
 */
export function liveUnavailableReason(err: unknown, stage: "mic" | "mint" | "socket"): LiveUnavailableReason | null {
  if (stage === "mic") return null;
  const message = err instanceof Error ? err.message : "";
  if (message === "live-closed-before-open") return "closed_before_open";
  if (message === "live-closed-during-start") return "closed_during_start";
  if (stage === "mint") return "token_error";
  return null;
}

/** One event per failed Live attempt. Kid Mode never emits (kid egress gate). */
export function trackLiveUnavailable(reason: string): void {
  if (isKidModeActive()) return;
  track(KpiEvent.LiveUnavailable, { reason: oneOf(LIVE_UNAVAILABLE_REASONS, reason) });
}

/* ── The pilot's primary metric (B-MEAS-02) ─────────────────────────────── */

/** Where the continued response came from. */
export const LOOP_SOURCES = ["today-focus", "coach"] as const;

/**
 * A focus/coach response came back built from a parent-reported outcome
 * (`inputsUsed.lastActionOutcome`): accept → outcome → continued. The prop
 * bag is `{source}` and nothing else — never the step, never the outcome.
 * cohort-report `--funnel loop` reads it per family per ISO week.
 */
export function trackLoopContinued(source: string): void {
  track(KpiEvent.LoopContinued, { source: oneOf(LOOP_SOURCES, source) });
}

/* ── Companion places (parity, 9 Oct 2026) ───────────────────────────────
 * The three-place rewrite (Now · My child · Together + one conversation)
 * shipped with no event at all, so neither per-place reach nor the panel
 * could be read. One family, ids only, the same allow-list law as above.
 * Kid Mode never emits (kid egress gate). */
export const COMPANION_PLACE_IDS = ["now", "child", "together"] as const;
// H03: "line" is the Arbor Line; "launcher" stays accepted for the series history.
export const COMPANION_PANEL_VIA = ["launcher", "seed", "route", "line"] as const;
export const PRACTICE_OPEN_VIA = ["kidmode", "direct", "hero", "kids-studio"] as const;

export function trackCompanionPlaceOpen(place: string): void {
  if (isKidModeActive()) return;
  track(KpiEvent.CompanionPlaceOpen, { place: oneOf(COMPANION_PLACE_IDS, place) });
}

export function trackCompanionPanelOpen(via: string): void {
  if (isKidModeActive()) return;
  track(KpiEvent.CompanionPanelOpen, { via: oneOf(COMPANION_PANEL_VIA, via) });
}

/** Practice Studio's names and keys, unchanged, so the old series continues. */
export function trackPracticeStudioOpen(world: string, via: string): void {
  if (isKidModeActive()) return;
  track(KpiEvent.PracticeStudioOpen, { world: shortId(world), via: oneOf(PRACTICE_OPEN_VIA, via) });
}

/** H13: the Kids Studio sheet opened. `source` is the door, never the child. */
export const KIDS_STUDIO_OPEN_VIA = ["topbar", "strip", "together"] as const;
export function trackKidsStudioOpen(source: string): void {
  if (isKidModeActive()) return;
  track(KpiEvent.KidsStudioOpen, { via: oneOf(KIDS_STUDIO_OPEN_VIA, source) });
}

export function trackPracticeTogetherDid(card: string): void {
  if (isKidModeActive()) return;
  track(KpiEvent.PracticeTogetherDid, { card: shortId(card) });
}

/* ── Everyday plans (BD-54) ─────────────────────────────────────────────── */

/** Whose words the plan's optional own step came from: none, the parent's
 *  own, or a step relayed from the professional who works with the child. */
export type PlanOwnStepOrigin = "none" | "parent" | "practitioner";

/** A parent approved an Everyday plan (the composer's explicit tap, after the
 *  server saved it). Props are IDS: the pattern, the language, the own-step
 *  origin. Never the child's name, never the parent's typed words, never the
 *  phrased line. The acquisition `source` (a practitioner's link reads
 *  `utm_source=practitioner`) rides in from the global attribution props, so
 *  BD-54 reads "first useful action = plan" per source without a second seam. */
export function trackPlanApproved(args: { pattern: string; lang: string; ownStep: PlanOwnStepOrigin }): void {
  const id = (v: string) => String(v).replace(/[^a-z0-9_-]/gi, "").slice(0, 40);
  track(KpiEvent.PlanApproved, { pattern: id(args.pattern), lang: id(args.lang), own_step: args.ownStep });
}

/* ── Kids books and games (B-BOOK-51, B-GAME-18) ─────────────────────────────
 * Fired by the child's surfaces, so `track` tags them `kid_mode: true` and
 * strips attribution (the kid egress gate). The projection is an explicit
 * ALLOW-LIST of catalogue ids: a book id is the CATALOGUE id (a composed plan
 * book is reported by its pattern: `plan-<pattern>`, never its per-child row
 * id), a game is the activity id. Never a child id, never the path or choice
 * the child took, never a count of anything the child got right — play is not
 * evidence about the child (no developmental inference). The guard
 * (kidPlayEvents.guard.test.ts) fails if a choice id or child id gets in.
 */
export type BookHero = "own" | "stock";
export const KID_PLAY_EVENT_KEYS = { book: ["book_id", "lang", "hero"], game: ["game", "replay", "prompted"] } as const;
/** A catalogue id: lowercase letter words joined by '-' (no catalogue id has a
 *  digit), 3+ characters — a timestamp, a generated row id, a production child
 *  id or a one-letter choice id never passes. */
const CATALOGUE_ID = /^[a-z]+(?:-[a-z]+)*$/;
export const catalogueId = (v: unknown): string | null =>
  typeof v === "string" && v.length >= 3 && v.length <= 64 && CATALOGUE_ID.test(v) && !/^child\b|child-/.test(v) ? v : null;
const bookProps = (args: { bookId: string; lang: string; hero: BookHero }): Record<string, unknown> | null => {
  const book = catalogueId(args.bookId);
  if (!book) return null;
  return { book_id: book, lang: args.lang === "he" ? "he" : "en", hero: args.hero === "own" ? "own" : "stock" };
};
export function trackBookOpened(args: { bookId: string; lang: string; hero: BookHero }): void {
  const props = bookProps(args);
  if (props) track(KpiEvent.BookOpened, props);
}
export function trackBookFinished(args: { bookId: string; lang: string; hero: BookHero }): void {
  const props = bookProps(args);
  if (props) track(KpiEvent.BookFinished, props);
}
/** ONE event per sitting. `replay`: the child chose Play again in this visit.
 *  `prompted`: a grown-up's door opened Kid Mode straight onto this game (the
 *  way in, never anything about the child) — the admin return count reads
 *  only the sittings the child opened themselves. Call sites go through
 *  lib/gameSittings, which keeps it to one event per sitting across remounts,
 *  reloads and back-navigation. */
export function trackGameSitting(args: { game: string; replay: boolean; prompted?: boolean }): void {
  const game = catalogueId(args.game);
  if (game) track(KpiEvent.GameSitting, { game, replay: args.replay === true, prompted: args.prompted === true });
}

/* ── H01: the three buttons under Arbor's answer ─────────────────────────── */
export const ANSWER_KINDS = ["right_now", "try", "understand", "care"] as const;
export const ANSWER_SLOTS = ["primary", "second", "save"] as const;
export const ANSWER_SURFACES = ["coach", "council"] as const;

/** A button under Arbor's answer was tapped (the primary-tap rate is
 *  slot == "primary"). Allow-listed ids only: no answer text, no question. */
export function trackAnswerButtonTap(args: { kind: string; slot: string; surface: string }): void {
  track(KpiEvent.AnswerButtonTap, {
    kind: oneOf(ANSWER_KINDS, args.kind),
    slot: oneOf(ANSWER_SLOTS, args.slot),
    surface: oneOf(ANSWER_SURFACES, args.surface),
  });
}
