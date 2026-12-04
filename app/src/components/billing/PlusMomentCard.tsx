import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "../ui/Icon";
import { Receipt } from "../ui/Receipt";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useEntitlement } from "../../hooks/useEntitlement";
import { track } from "../../lib/analytics";
import { fmtDay, fmtDayMonth } from "../../lib/formatDate";
import { isKidModeActive } from "../../lib/kidModeGate";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { LOOK_BACK_COPY, lookBackWeekId, type LookBackRow } from "../companion/hour/lookBackModel";
import {
  localDayKey,
  markDismissed,
  markShown,
  markUndone,
  plusMomentRecord,
  plusMomentVisible,
  readPlusMomentLedger,
  recentHardMoment,
  writePlusMomentLedger,
  type PlusMomentLedger,
  type PlusMomentRow,
} from "./plusMoment";
import "./plusMoment.css";

/**
 * H12 — The Plus moment on Now (board AB-Plus, screen 1: "What ten days
 * built"). The family's own record first; dismiss it and Arbor never raises
 * it again. Every rule about WHEN lives in plusMoment.ts; this file renders.
 *
 * It takes Now's ONE lifecycle/offer slot after the lead: while it is shown
 * (or its dismissed receipt is), NowView drops that open's lifecycle note and
 * companion offer, so Now's module budget (3) is unchanged ("one moment per
 * open"). It stamps its own data-module, in place of the moment it displaces.
 *
 * JOURNEY-07 (board AB-Plus screen 1): it shows only on the open where the
 * Sunday look-back was just kept, and NowView renders it directly under that
 * look-back's receipt. The eyebrow carries a round ✕ dismiss; the record sits
 * in a tinted panel, each row a round icon in its KIND colour (routine violet,
 * portrait blue, the other adult teal, the look-back green; a kind, never a
 * verdict); then one full-width filled button (See what Plus adds → the "What
 * Arbor Plus adds" sheet) and a text "Not now". Both dismiss paths show the
 * status line with Undo. Counts only. Never in kid mode, never beside the help lines.
 */

export type PlusMomentState = {
  /** The slot is the Plus moment's this open (the card, or its dismissed receipt). */
  active: boolean;
  card: { day: number; rows: PlusMomentRow[]; endsAt: string } | null;
  dismissedReceipt: boolean;
  /** The kept look-back's receipt line ("Look-back kept · Out the door: easier"), when one was kept today. */
  lookBackReceipt: string | null;
  dismiss: () => void;
  undo: () => void;
  open: () => void;
};

/** The look-back kept today (this week's row, answered on this local day), and whether it is the family's first. */
export function lookBackKeptToday(rows: readonly LookBackRow[], now: Date): { row: LookBackRow; first: boolean } | null {
  const week = lookBackWeekId(now);
  const row = rows.find((r) => r.id === week);
  if (!row) return null;
  const at = Date.parse(row.at);
  if (!Number.isFinite(at) || localDayKey(at) !== localDayKey(now.getTime())) return null;
  return { row, first: !rows.some((r) => r.id < row.id) };
}

export function usePlusMoment({ lead, now }: { lead?: string | null; now: Date }): PlusMomentState {
  const { entitlement, loading } = useEntitlement();
  const { uiLang } = useLanguage();
  const { user } = useAuth();
  const { childProfile, actionPlans, behaviorLogs, playLogs, checkedMilestones, openPaywall } = useArbor();
  const [ledger, setLedger] = useState<PlusMomentLedger | null>(() => readPlusMomentLedger());
  const [dismissedReceipt, setDismissedReceipt] = useState(false);
  const [adultJoinedAt, setAdultJoinedAt] = useState<string | null>(null);
  const nowMs = now.getTime();
  const name = childProfile?.name?.split(" ")[0] ?? "";
  const lang = uiLang === "he" ? "he" : "en";
  // The literal name keeps the CHILD_SUBCOLLECTIONS sink scan exact (one cached listener, shared with Now's look-back).
  const lookBacks = useChildCollection<LookBackRow>(childProfile?.id ?? "", "lookBacks");
  const kept = lookBacks.loaded ? lookBackKeptToday(lookBacks.items, now) : null;
  const keptWord = kept ? LOOK_BACK_COPY[lang].feel[kept.row.feel] : "";
  const lookBack = kept ? { subject: kept.row.subject, word: lang === "en" ? keptWord.toLocaleLowerCase("en") : keptWord, first: kept.first } : null;
  const adultJoinedOn = adultJoinedAt ? fmtDayMonth(adultJoinedAt, uiLang) : null;
  const rows = useMemo(
    () => plusMomentRecord({ actionPlans, behaviorLogs, playLogs, checkedMilestones, adultJoinedOn, lookBack, name, now: nowMs }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [actionPlans, behaviorLogs, playLogs, checkedMilestones, adultJoinedOn, lookBack?.subject, lookBack?.word, lookBack?.first, name, nowMs],
  );
  const visibility = plusMomentVisible({
    entitlement,
    entitlementLoading: loading,
    now: nowMs,
    lead,
    recentHardMoment: recentHardMoment(behaviorLogs, nowMs),
    kidMode: isKidModeActive(),
    ledger,
    recordRows: rows.length,
    lookBackKept: !!kept,
  });
  const endsAt = entitlement.trialEndsAt ?? "";
  const day = visibility.show ? visibility.day : 0;

  // The other adult who joined (an accepted family invite), asked only once the card shows.
  const childId = childProfile?.id ?? "";
  const signedIn = !!user;
  useEffect(() => {
    if (!visibility.show || !childId || !signedIn) return;
    let live = true;
    api.listShares(childId).then((r) => {
      const joined = (r.shares || []).filter((g) => g.accessMode === "family_workspace" && g.role === "co_parent" && !g.revokedAt && g.acceptedAt)
        .map((g) => g.acceptedAt!).sort();
      if (live) setAdultJoinedAt(joined[0] ?? null);
    }).catch(() => { /* the row is simply left out */ });
    return () => { live = false; };
  }, [visibility.show, childId, signedIn]);

  // Once per trial: the first render stamps the day (the card stays that day only).
  const shownFor = useRef<string | null>(null);
  useEffect(() => {
    if (!visibility.show || !endsAt) return;
    const next = markShown(ledger, endsAt, nowMs);
    if (next !== ledger) { writePlusMomentLedger(next); setLedger(next); }
    if (shownFor.current !== endsAt) {
      shownFor.current = endsAt;
      track("plus_moment_shown", { day });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibility.show, endsAt]);

  const dismiss = () => {
    const next = markDismissed(ledger, endsAt, nowMs);
    writePlusMomentLedger(next);
    setLedger(next);
    setDismissedReceipt(true);
    track("plus_moment_dismissed", { day });
  };
  const undo = () => {
    const next = markUndone(ledger, endsAt, nowMs);
    writePlusMomentLedger(next);
    setLedger(next);
    setDismissedReceipt(false);
    track("plus_moment_undo", {});
  };
  const open = () => {
    track("plus_moment_open", { day });
    openPaywall("plus_moment", "plus");
  };

  const kid = isKidModeActive();
  return {
    active: !kid && (visibility.show || dismissedReceipt),
    card: !kid && visibility.show && endsAt ? { day: visibility.day, rows, endsAt } : null,
    dismissedReceipt: !kid && dismissedReceipt,
    lookBackReceipt: kept ? LOOK_BACK_COPY[lang].keptReceipt(kept.row.subject, LOOK_BACK_COPY[lang].feel[kept.row.feel]) : null,
    dismiss,
    undo,
    open,
  };
}

/**
 * `withLookBackReceipt`: Now's lead is not the look-back (a later open the same
 * day, or past the look-back hour), so the kept receipt is not on screen above
 * the card. The card then carries that receipt line itself, keeping the board's
 * composition (receipt, then the card) on every open the card shows.
 */
export default function PlusMomentCard({ moment, name, withLookBackReceipt = false }: { moment: PlusMomentState; name: string; withLookBackReceipt?: boolean }) {
  const { t, uiLang } = useLanguage();
  const id = useId();
  const dir = uiLang === "he" ? "rtl" : "ltr";
  if (!moment.active || isKidModeActive()) return null;

  if (moment.dismissedReceipt && !moment.card) {
    return (
      <section className="plus-moment plus-moment-done" data-module="now-plus-moment" data-testid="plus-moment" data-state="dismissed" dir={dir}>
        <div role="status">
          <p className="plus-moment-done-title">{t("elev.plusMoment.dismissed.title")}</p>
          <p className="plus-moment-done-sub">{t("elev.plusMoment.dismissed.sub")}</p>
        </div>
        <button type="button" className="companion-secondary plus-moment-btn" data-testid="plus-moment-undo" aria-label={t("elev.plusMoment.undoAria")} onClick={moment.undo}>
          <Icon name="undo" size={18} />{t("elev.keep.undo")}
        </button>
      </section>
    );
  }
  const card = moment.card;
  if (!card) return null;

  const receipt = withLookBackReceipt && moment.lookBackReceipt
    ? <Receipt testId="plus-moment-look-back-receipt" announce={false} className="plus-moment-receipt">{moment.lookBackReceipt}</Receipt>
    : null;
  return (<>
    {receipt}
    <section className="plus-moment arbor-depth-card" data-module="now-plus-moment" data-testid="plus-moment" data-state="card" aria-labelledby={`${id}-title`} dir={dir}>
      <div className="plus-moment-top">
        <p className="plus-moment-eyebrow">{t("elev.plusMoment.eyebrow", { date: fmtDay(card.endsAt, uiLang) })}</p>
        <button type="button" className="plus-moment-btn plus-moment-close" data-testid="plus-moment-close" aria-label={t("elev.plusMoment.dismissAria")} onClick={moment.dismiss}>
          <span aria-hidden="true"><Icon name="close" size={16} /></span>
        </button>
      </div>
      <h2 id={`${id}-title`} className="plus-moment-title" dir={dir}>{t("elev.plusMoment.title", { n: Math.max(1, card.day - 1), name })}</h2>
      <ul className="plus-moment-rows" aria-label={t("elev.plusMoment.recordAria")}>
        {card.rows.map((row) => (
          <li key={row.id} className="plus-moment-row" data-row={row.id}>
            <span className="plus-moment-icon" data-kind={row.id} aria-hidden="true"><Icon name={row.icon} size={15} /></span>
            <span className="plus-moment-row-text" dir="auto">
              <b dir={dir}>{t(row.line.key, row.line.vars)}</b>
              <span className="plus-moment-sep" aria-hidden="true"> · </span>
              <span className="plus-moment-detail" dir="auto">{t(row.detail.key, row.detail.vars)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="plus-moment-body">{t("elev.plusMoment.body")}</p>
      <div className="plus-moment-actions">
        <button type="button" className="companion-primary plus-moment-btn plus-moment-open" data-testid="plus-moment-open" aria-haspopup="dialog" onClick={moment.open}>
          {t("elev.plusMoment.open")}
        </button>
        <button type="button" className="companion-text-button plus-moment-btn plus-moment-notnow" data-testid="plus-moment-dismiss" onClick={moment.dismiss}>
          {t("elev.plusMoment.notNow")}
        </button>
      </div>
    </section>
  </>);
}
