import type { EntitlementInfo } from "../../lib/api";
import type { ActionPlan, BehaviorLog } from "../../types";
import { isIncidentType } from "../../content/behaviorTaxonomy";
import { routineDayKey, routineDaysComplete, routineIdOfPlan } from "../../lib/routineTemplates";
import { trialDaysLeft } from "./trialNotice";

/**
 * H12 — The Plus moment (board AB-Plus): "Ask when the value is visible.
 * Never in a hard moment."
 *
 * The pure view-model behind PlusMomentCard (node-tested, no React). The
 * server owns the trial (server/entitlements.ts); the client reads `source`,
 * `trialEndsAt`, `trialDays`, `accessEnded` and `isAdmin` from
 * /api/entitlement and never runs a trial clock of its own.
 *
 * Fourteen days, one mention: days 1–10 say nothing about Plus; from day 11
 * ONE card on Now, on the open where a Sunday look-back was just kept
 * (JOURNEY-07: "One card on day 11, after the look-back"), directly under its
 * receipt, opened by the family's own record; dismiss it and Arbor never
 * raises it again (Settings and the ask-time card remain). The card shows on
 * the local day it first appears, and never again in that trial.
 *
 * Every hide rule is a named reason, so a test can pin each branch.
 */

export const PLUS_MOMENT_DAY = 11;
/** The server's default when an older server omits `trialDays`. */
export const DEFAULT_TRIAL_DAYS = 14;
/** An incident logged this recently means a hard moment: no Plus card. */
export const HARD_MOMENT_QUIET_MS = 3 * 60 * 60 * 1000;
/**
 * Account-level, device-local ledger (arbor-prefixed, so DeleteAccountModal's
 * sweep removes it; not child-scoped: one card per trial, not per child).
 * Per device only: a second phone can show the card once more (noted in H12).
 */
export const PLUS_MOMENT_KEY = "arbor.plusMoment";

export type PlusMomentLedger = { endsAt: string; shownDay: string; dismissed?: boolean };

export type PlusMomentHideReason =
  | "loading"
  | "unverified"
  | "admin"
  | "not_trial"
  | "ended"
  | "no_end_date"
  | "too_early"
  | "dismissed"
  | "shown_before"
  | "hard_moment"
  | "kid_mode"
  | "no_look_back"
  | "empty_record";

export type PlusMomentVisibility = { show: true; day: number } | { show: false; reason: PlusMomentHideReason };

export type PlusMomentEntitlement = Pick<EntitlementInfo, "source" | "trialEndsAt" | "trialDays" | "accessEnded" | "isAdmin">;

/** A local-calendar day key (YYYY-M-D), the parent's own time zone. */
export const localDayKey = (now: number): string => {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/**
 * Day of the trial, 1-based, from the server's length and end date: sign-up
 * is day 1 (`trialDays` calendar days left), so day 11 has four days left.
 * null when the end date is missing. Counted in
 * local calendar days (trialNotice.trialDaysLeft), so a DST change never
 * skips or repeats a day.
 */
export function trialDay(e: Pick<EntitlementInfo, "trialEndsAt" | "trialDays">, now: number): number | null {
  const left = trialDaysLeft(e.trialEndsAt, now);
  if (left === null) return null;
  const days = typeof e.trialDays === "number" && e.trialDays > 0 ? e.trialDays : DEFAULT_TRIAL_DAYS;
  return days - left + 1;
}

/** A running trial whose day is `day` or later (days 1–10 say nothing about Plus). */
export function trialReached(e: PlusMomentEntitlement, now: number, day = PLUS_MOMENT_DAY): boolean {
  if (e.source !== "trial" || e.accessEnded === true) return true;
  const d = trialDay(e, now);
  return d !== null && d >= day;
}

/** True while a running trial is still in its quiet days (1–10): no Plus mention anywhere but Settings. */
export const inQuietTrialDays = (e: PlusMomentEntitlement, now: number): boolean =>
  e.source === "trial" && e.accessEnded !== true && !trialReached(e, now);

// ── The family's own record ─────────────────────────────────────────────────

/**
 * The board's rows (AB-Plus screen 1), each a kind with its own colour (a
 * kind, never a verdict): a routine running, the portrait's first leaf, the
 * other adult joined, the look-back just kept. A missing kind falls back to
 * the moments kept, so the card never invents a row.
 */
export type PlusMomentRowId = "routines" | "portrait" | "adult" | "lookBack" | "moments";
export type PlusMomentRow = {
  id: PlusMomentRowId;
  icon: string;
  /** i18n key + vars for the bold line and its detail. Counts only. */
  line: { key: string; vars: Record<string, string | number> };
  detail: { key: string; vars: Record<string, string | number> };
};

export type PlusMomentRecordInput = {
  actionPlans?: readonly ActionPlan[] | null;
  behaviorLogs?: readonly unknown[] | null;
  playLogs?: readonly unknown[] | null;
  /** The count of milestones the parent checked (ArborContext.checkedMilestones): the portrait's leaves. */
  checkedMilestones?: number | null;
  /** A co-parent who accepted the family invite: the day it was accepted, already formatted. */
  adultJoinedOn?: string | null;
  /** The look-back kept on this open: what it was about and the parent's own word. */
  lookBack?: { subject: string; word: string; first: boolean } | null;
  name: string;
  now: number;
};

const count = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const plural = (base: string, n: number) => (n === 1 ? `${base}.one` : base);

/**
 * At most four rows, in the board's order, each hidden when it has nothing:
 * routines running, the portrait's leaves, the adult who joined, the
 * look-back; then moments kept fills a missing one. A count is never shown
 * against a total ("x of y"), as a streak or as a comparison.
 */
export function plusMomentRecord(input: PlusMomentRecordInput): PlusMomentRow[] {
  const rows: PlusMomentRow[] = [];
  const day = routineDayKey(input.now);
  const routines = (input.actionPlans ?? [])
    .filter((plan) => routineIdOfPlan(plan) !== null)
    .map((plan) => ({ plan, days: routineDaysComplete(plan, day) }))
    .filter((r) => r.days > 0);
  if (routines.length > 0) {
    const top = routines.reduce((best, r) => (r.days > best.days ? r : best), routines[0]);
    rows.push({
      id: "routines",
      icon: "arrow_forward",
      line: { key: plural("elev.plusMoment.row.routines", routines.length), vars: { n: routines.length } },
      detail: { key: plural("elev.plusMoment.row.routines.detail", top.days), vars: { routine: top.plan.title, days: top.days } },
    });
  }
  const leaves = count(input.checkedMilestones);
  if (leaves > 0) {
    rows.push({
      id: "portrait",
      icon: "eco",
      line: { key: "elev.plusMoment.row.portrait", vars: { name: input.name } },
      detail: { key: plural("elev.plusMoment.row.portrait.detail", leaves), vars: { n: leaves } },
    });
  }
  if (input.adultJoinedOn) {
    rows.push({
      id: "adult",
      icon: "group",
      line: { key: "elev.plusMoment.row.adult", vars: {} },
      detail: { key: "elev.plusMoment.row.adult.detail", vars: { date: input.adultJoinedOn } },
    });
  }
  if (input.lookBack) {
    rows.push({
      id: "lookBack",
      icon: "check",
      line: { key: input.lookBack.first ? "elev.plusMoment.row.lookBack.first" : "elev.plusMoment.row.lookBack", vars: {} },
      detail: { key: "elev.plusMoment.row.lookBack.detail", vars: { subject: input.lookBack.subject, word: input.lookBack.word } },
    });
  }
  const moments = (input.behaviorLogs?.length ?? 0) + (input.playLogs?.length ?? 0);
  if (rows.length < 4 && moments > 0) {
    rows.push({
      id: "moments",
      icon: "edit_note",
      line: { key: plural("elev.plusMoment.row.moments", moments), vars: { n: moments } },
      detail: { key: "elev.plusMoment.row.moments.detail", vars: { name: input.name } },
    });
  }
  return rows.slice(0, 4);
}

/** An incident (the hard-moment sheet's types) logged in the last three hours. */
export function recentHardMoment(behaviorLogs: readonly Pick<BehaviorLog, "behaviorType" | "timestamp">[] | null | undefined, now: number): boolean {
  return (behaviorLogs ?? []).some((log) => {
    if (!log || typeof log.behaviorType !== "string" || !isIncidentType(log.behaviorType)) return false;
    const at = Date.parse(log.timestamp);
    return Number.isFinite(at) && at <= now && now - at < HARD_MOMENT_QUIET_MS;
  });
}

export type PlusMomentInput = {
  entitlement: PlusMomentEntitlement;
  entitlementLoading?: boolean;
  now: number;
  /** Now's lead (selectNowLead); "urgent" is the help lines. */
  lead?: string | null;
  recentHardMoment?: boolean;
  kidMode?: boolean;
  ledger: PlusMomentLedger | null;
  recordRows: number;
  /** JOURNEY-07: a Sunday look-back was kept on this open (today). The card sits under its receipt. */
  lookBackKept?: boolean;
};

/** Whether the day-11 card shows on this open, and why not when it does not. */
export function plusMomentVisible(input: PlusMomentInput): PlusMomentVisibility {
  const { entitlement: e, now } = input;
  if (input.kidMode) return { show: false, reason: "kid_mode" };
  if (input.entitlementLoading) return { show: false, reason: "loading" };
  if (e.source === "client_fallback") return { show: false, reason: "unverified" };
  if (e.isAdmin === true) return { show: false, reason: "admin" };
  if (e.accessEnded === true) return { show: false, reason: "ended" };
  if (e.source !== "trial") return { show: false, reason: "not_trial" };
  const day = trialDay(e, now);
  if (day === null || !e.trialEndsAt) return { show: false, reason: "no_end_date" };
  if (day < PLUS_MOMENT_DAY) return { show: false, reason: "too_early" };
  const ledger = input.ledger && input.ledger.endsAt === e.trialEndsAt ? input.ledger : null;
  if (ledger?.dismissed) return { show: false, reason: "dismissed" };
  if (ledger && ledger.shownDay !== localDayKey(now)) return { show: false, reason: "shown_before" };
  if (input.lead === "urgent" || input.recentHardMoment) return { show: false, reason: "hard_moment" };
  // Once stamped for today the card stays for the rest of that day; before that, only under a kept look-back.
  if (!input.lookBackKept && !ledger) return { show: false, reason: "no_look_back" };
  if (input.recordRows <= 0) return { show: false, reason: "empty_record" };
  return { show: true, day };
}

// ── The device ledger ───────────────────────────────────────────────────────

type StorageLike = Pick<Storage, "getItem" | "setItem">;
const storage = (): StorageLike | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function readPlusMomentLedger(store: StorageLike | null = storage()): PlusMomentLedger | null {
  try {
    const raw = store?.getItem(PLUS_MOMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlusMomentLedger>;
    if (typeof parsed?.endsAt !== "string" || typeof parsed.shownDay !== "string") return null;
    return { endsAt: parsed.endsAt, shownDay: parsed.shownDay, ...(parsed.dismissed === true ? { dismissed: true } : {}) };
  } catch {
    return null;
  }
}

export function writePlusMomentLedger(ledger: PlusMomentLedger, store: StorageLike | null = storage()): void {
  try {
    store?.setItem(PLUS_MOMENT_KEY, JSON.stringify(ledger));
  } catch {
    /* private mode: the card may come back once after a reload */
  }
}

/** The ledger after the card's first render this trial (unchanged when it already names this trial). */
export const markShown = (ledger: PlusMomentLedger | null, endsAt: string, now: number): PlusMomentLedger =>
  ledger && ledger.endsAt === endsAt ? ledger : { endsAt, shownDay: localDayKey(now) };

export const markDismissed = (ledger: PlusMomentLedger | null, endsAt: string, now: number): PlusMomentLedger =>
  ({ ...markShown(ledger, endsAt, now), dismissed: true });

/** Undo: the card is back for the rest of the day it was shown. */
export const markUndone = (ledger: PlusMomentLedger | null, endsAt: string, now: number): PlusMomentLedger => {
  const { dismissed: _gone, ...rest } = markShown(ledger, endsAt, now);
  return rest;
};
