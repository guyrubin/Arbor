/* arborEvents — A2-01 (Arbor 2.0): the eleven product events the 2.0 strategy
 * measures, as typed helpers.
 *
 * WHAT IS MEASURED, AND WHAT IS NOT
 * ─────────────────────────────────
 * `meaningful_action` is the main measure. The ten others are the steps that
 * lead to it or the places it happens. Deliberately NEVER measured here (the
 * A2-01 row's exclusion list): app opens, AI messages, notifications, minutes
 * on screen. A busy screen is not a helped family.
 *
 * THE DEFINITION OF A MEANINGFUL ACTION — written here, and nowhere else
 * ───────────────────────────────────────────────────────────────────────
 * Nothing in the repo defined it, so it is defined narrowly: a parent
 * COMPLETING a kept or acted step, after the write landed (never on a press):
 *   - keep_answer   a parent saved Arbor's answer (H02, the Save under it);
 *   - keep_record   a model-proposed line was committed to the child's record
 *                   (lib/conversationProposals.noteKeepCommitted);
 *   - signup_keep   a Talk sign-up's readback was kept ("Keep these", H10);
 *   - plan_date     a family-plan date became covered: an adult has it (H06);
 *   - second_adult  a second adult accepted the family invite (co-parent);
 *   - home_card     a Care home card was marked "Tried it" for today.
 * Reading, tapping, opening, asking and listening are not on the list. A
 * meaningful action that is later undone is not retracted here: `keep_undone`
 * and the family-plan undo events already count reversals.
 *
 * WHY THESE HELPERS LIVE HERE (same law as lib/kpiEvents)
 * ───────────────────────────────────────────────────────
 * One choke point: every prop below is projected through an explicit
 * ALLOW-LIST of ids, a boolean, or a whole-number count. An unrecognised value
 * becomes the sentinel "other" and is never emitted verbatim, so a child's
 * name, a kept line, an answer or a question cannot reach the sink even if a
 * call site hands one in. There is no child id, account id or free text in any
 * prop. The source guard (analyticsProps.guard.test.ts) covers all eleven.
 * The module is separate from lib/kpiEvents only because many component tests
 * mock that module with partial factories; it still writes through the one
 * analytics choke point (lib/analytics `track`), so the opt-out (B-DATA-05) and
 * the Kid Mode egress gate apply unchanged.
 *
 * REGISTERS
 * ─────────
 * Ten events are parent-side: they never fire while Kid Mode is open (the
 * parent and kid registers never mix). `ks_session_goodbye` is the one child-
 * side event: Kids Studio's goodbye when the sitting's time is up. It fires in
 * Kid Mode, so lib/analytics tags it `kid_mode: true` and strips attribution;
 * its only prop is the minutes the PARENT planned (10 · 15 · 20), never
 * anything the child did.
 *
 * "FIRST" EVENTS AND THE DAY-2 RETURN — device-local flags only
 * ──────────────────────────────────────────────────────────────
 * `first_answer_shown` and `first_keep` fire once per device, latched by a
 * localStorage key holding only a timestamp. `session_day2` reads the install
 * stamp lib/loopEvents already writes (`arbor.installed`, an ISO timestamp,
 * device-local) and fires once, on the first session opened on a later LOCAL
 * day; its prop is the whole-day offset. No new personal data is stored and
 * nothing leaves the device but the event.
 *
 * DEVICES THAT HAD ARBOR BEFORE THESE EVENTS SHIPPED
 * ──────────────────────────────────────────────────
 * The three latches are new keys, so a device that already used Arbor has
 * none of them, and its install stamp may be months old. Left alone, its next
 * answer would send first_answer_shown, its next keep first_keep, and its next
 * session session_day2 with a day offset of months. So the boot path
 * (lib/loopEvents.trackAppStart) calls `seedFirstEventLatches` BEFORE it
 * writes the install stamp: if the stamp is already there and this device has
 * never been through this step (no `arbor.firstEventsSince`), the device
 * predates the events, and all three latches are set without emitting
 * anything. A fresh install has no stamp yet, so it only records the marker
 * and reports its real firsts. Pre-existing devices therefore never report
 * these three events: an honest under-count, never a false first.
 */
import { track } from "./analytics";
import { isKidModeActive } from "./kidModeGate";
import { dayIndex, dayKeyOf } from "./retention";

export const ArborEvent = {
  /** The main measure: a parent completed a kept/acted step (see the definition above). */
  MeaningfulAction: "meaningful_action",
  /** The first settled answer from Arbor this device has shown (once). */
  FirstAnswerShown: "first_answer_shown",
  /** The first keep on this device (once). */
  FirstKeep: "first_keep",
  /** The first session opened on a later local day than the first one (once). */
  SessionDay2: "session_day2",
  /** A Talk sign-up's readback was kept ("Keep these"). */
  TalkSignupKept: "talk_signup_kept",
  /** The primary button under an answer was tapped. */
  AnswerPrimaryTap: "answer_primary_tap",
  /** A family-plan date became covered (an adult has it). */
  PlanDateCovered: "plan_date_covered",
  /** A second adult accepted the family invite. */
  SecondAdultAccept: "second_adult_accept",
  /** The child's portrait (My child) opened. */
  PortraitOpen: "portrait_open",
  /** A Care home card was marked tried for today. */
  HomeCardTried: "home_card_tried",
  /** Kids Studio said goodbye when the planned time was up (child-side). */
  KsSessionGoodbye: "ks_session_goodbye",
} as const;
export type ArborEventName = (typeof ArborEvent)[keyof typeof ArborEvent];

/** Every A2-01 event with the EXACT prop keys it may carry (the guard reads this). */
export const ARBOR_EVENT_PROP_KEYS: Record<ArborEventName, readonly string[]> = {
  meaningful_action: ["via"],
  first_answer_shown: ["kind", "surface"],
  first_keep: ["via"],
  session_day2: ["day_offset"],
  talk_signup_kept: ["opening"],
  answer_primary_tap: ["kind", "surface"],
  plan_date_covered: ["by"],
  second_adult_accept: ["role"],
  portrait_open: ["lens", "layout"],
  /** No props (Guy, 7 Dec 2026): a care specialty is health-adjacent, so the event names nothing about the plan. */
  home_card_tried: [],
  ks_session_goodbye: ["minutes"],
};

/** The sentinel an unrecognised id degrades to. Never a real id. */
export const OTHER = "other";

function oneOf<T extends string>(allowed: readonly T[], value: unknown): T | typeof OTHER {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : OTHER;
}

function count(n: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.trunc(n) : 0;
  return Math.max(0, v);
}

/** Parent-side emit: nothing while Kid Mode is open (registers never mix). */
function parentTrack(event: ArborEventName, props: Record<string, unknown>): boolean {
  if (isKidModeActive()) return false;
  track(event, props);
  return true;
}

/** Returns true the first time for `key` on this device, then false. */
function firstOnDevice(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, new Date().toISOString());
    return true;
  } catch {
    return false; // storage blocked: a "first" that cannot be latched is not reported
  }
}

export const LS_FIRST_ANSWER_SHOWN = "arbor.firstAnswerShown";
export const LS_FIRST_KEEP = "arbor.firstKeep";
export const LS_SESSION_DAY2 = "arbor.sessionDay2";
/** Written by lib/loopEvents.trackAppStart on the first open (an ISO time). */
export const LS_INSTALLED = "arbor.installed";
/** Set once per device the first time the boot path runs with these events. */
export const LS_FIRST_EVENTS_SINCE = "arbor.firstEventsSince";
/** The value written into a latch that was set for a pre-existing device. */
export const PREDATES_EVENTS = "predates";

/**
 * Called by lib/loopEvents.trackAppStart BEFORE the install stamp is written.
 * On a device that already had Arbor (install stamp present, marker absent),
 * latches the three once-per-device events without emitting anything, so they
 * never fire at the wrong moment after the release. Emits nothing, ever.
 * Returns true when it latched a pre-existing device.
 */
export function seedFirstEventLatches(nowMs: number = Date.now()): boolean {
  try {
    if (localStorage.getItem(LS_FIRST_EVENTS_SINCE)) return false;
    const predates = Boolean(localStorage.getItem(LS_INSTALLED));
    if (predates) {
      for (const key of [LS_FIRST_ANSWER_SHOWN, LS_FIRST_KEEP, LS_SESSION_DAY2]) {
        if (!localStorage.getItem(key)) localStorage.setItem(key, PREDATES_EVENTS);
      }
    }
    localStorage.setItem(LS_FIRST_EVENTS_SINCE, new Date(nowMs).toISOString());
    return predates;
  } catch {
    return false; // storage blocked: firstOnDevice reports nothing either
  }
}

/* ── the main measure ───────────────────────────────────────────────────── */

export const MEANINGFUL_ACTION_VIA = ["keep_answer", "keep_record", "signup_keep", "plan_date", "second_adult", "home_card"] as const;
export type MeaningfulActionVia = (typeof MEANINGFUL_ACTION_VIA)[number];

/** The definition as one printable line (for reports beside the number). */
export const MEANINGFUL_ACTION_DEFINITION =
  "A meaningful action is a parent completing a kept or acted step after the write landed: " +
  MEANINGFUL_ACTION_VIA.join(", ") +
  ". Opens, reads, taps, AI messages, notifications and minutes on screen never count.";

export function trackMeaningfulAction(via: MeaningfulActionVia): void {
  parentTrack(ArborEvent.MeaningfulAction, { via: oneOf(MEANINGFUL_ACTION_VIA, via) });
}

/* ── the answer ─────────────────────────────────────────────────────────── */

export const ANSWER_EVENT_KINDS = ["right_now", "try", "understand", "care"] as const;
export const ANSWER_EVENT_SURFACES = ["coach", "council"] as const;

/** A settled answer with its buttons rendered. Fires `first_answer_shown`
 *  once per device; returns whether it fired. */
export function noteAnswerShown(args: { kind: string; surface: string }): boolean {
  if (isKidModeActive() || !firstOnDevice(LS_FIRST_ANSWER_SHOWN)) return false;
  return parentTrack(ArborEvent.FirstAnswerShown, {
    kind: oneOf(ANSWER_EVENT_KINDS, args.kind),
    surface: oneOf(ANSWER_EVENT_SURFACES, args.surface),
  });
}

/** The primary button under an answer was tapped (ids only, never text). */
export function trackAnswerPrimaryTap(args: { kind: string; surface: string }): void {
  parentTrack(ArborEvent.AnswerPrimaryTap, {
    kind: oneOf(ANSWER_EVENT_KINDS, args.kind),
    surface: oneOf(ANSWER_EVENT_SURFACES, args.surface),
  });
}

/* ── keeps ──────────────────────────────────────────────────────────────── */

export const KEEP_VIA = ["keep_answer", "keep_record", "signup_keep"] as const;
export type KeepVia = (typeof KEEP_VIA)[number];

/** A keep LANDED (call after the write resolves): a meaningful action every
 *  time, and `first_keep` the first time on this device. */
export function noteKept(via: KeepVia): void {
  if (isKidModeActive()) return;
  const safe = oneOf(KEEP_VIA, via);
  if (safe === OTHER) return;
  trackMeaningfulAction(safe);
  if (firstOnDevice(LS_FIRST_KEEP)) parentTrack(ArborEvent.FirstKeep, { via: safe });
}

/** H10: a Talk sign-up's readback was kept. `opening` is the first screen's
 *  door (child · family). Also a keep (signup_keep). */
export function trackTalkSignupKept(opening: string): void {
  if (isKidModeActive()) return;
  parentTrack(ArborEvent.TalkSignupKept, { opening: oneOf(["child", "family"] as const, opening) });
  noteKept("signup_keep");
}

/* ── the family plan ────────────────────────────────────────────────────── */

export const PLAN_DATE_COVERED_BY = ["self", "co_parent", "carer"] as const;

/** A family-plan date became covered after the write landed. `by` is which
 *  adult role has it now — never who, never the date's title. */
export function trackPlanDateCovered(by: string): void {
  if (isKidModeActive()) return;
  parentTrack(ArborEvent.PlanDateCovered, { by: oneOf(PLAN_DATE_COVERED_BY, by) });
  trackMeaningfulAction("plan_date");
}

/** A second adult accepted the family invite (first acceptance only). */
export function trackSecondAdultAccept(role: string): void {
  if (isKidModeActive()) return;
  parentTrack(ArborEvent.SecondAdultAccept, { role: oneOf(["co_parent"] as const, role) });
  trackMeaningfulAction("second_adult");
}

/* ── My child and Care ──────────────────────────────────────────────────── */

/** The child's portrait opened. `lens` and `layout` are view ids only. */
export function trackPortraitOpen(args: { lens: string; layout: string }): void {
  parentTrack(ArborEvent.PortraitOpen, {
    lens: oneOf(["rings", "map"] as const, args.lens),
    layout: oneOf(["desk", "phone"] as const, args.layout),
  });
}

/** A Care home card was marked tried for today (off → on only). It carries
 *  no props: not the card's words, and not the plan's profession (Guy, 7 Dec
 *  2026: a care specialty says something about the child's care). */
export function trackHomeCardTried(): void {
  if (isKidModeActive()) return;
  parentTrack(ArborEvent.HomeCardTried, {});
  trackMeaningfulAction("home_card");
}

/* ── the day-2 return ───────────────────────────────────────────────────── */

const localDayKey = (ms: number): string | null => dayKeyOf(ms, -new Date(ms).getTimezoneOffset());

/**
 * Called from lib/loopEvents.trackSessionOpen (once per browser session).
 * Fires `session_day2` once per device, on the first session opened on a later
 * local day than the install stamp; `day_offset` is the whole-day gap (1 is
 * the next day). Reads only the existing device-local install stamp.
 */
export function noteSessionDay2(nowMs: number = Date.now()): boolean {
  if (isKidModeActive()) return false;
  try {
    if (localStorage.getItem(LS_SESSION_DAY2)) return false;
    const installed = localStorage.getItem(LS_INSTALLED);
    const firstMs = installed ? Date.parse(installed) : Number.NaN;
    if (!Number.isFinite(firstMs)) return false;
    const first = localDayKey(firstMs);
    const today = localDayKey(nowMs);
    const offset = first && today ? dayIndex(first, today) : null;
    if (offset === null || offset < 1) return false;
    localStorage.setItem(LS_SESSION_DAY2, new Date(nowMs).toISOString());
    return parentTrack(ArborEvent.SessionDay2, { day_offset: count(offset) });
  } catch {
    return false;
  }
}

/* ── Kids Studio (child-side) ───────────────────────────────────────────── */

export const KS_GOODBYE_MINUTES = [10, 15, 20] as const;

/** Kids Studio's goodbye when the planned time ran out. Child-side: fires in
 *  Kid Mode (tagged kid_mode, no attribution by lib/analytics). The one prop
 *  is the minutes the parent planned; an unknown plan sends no prop. */
export function trackKsSessionGoodbye(minutes: unknown): void {
  const planned = (KS_GOODBYE_MINUTES as readonly unknown[]).includes(minutes) ? (minutes as number) : null;
  track(ArborEvent.KsSessionGoodbye, planned === null ? {} : { minutes: planned });
}
