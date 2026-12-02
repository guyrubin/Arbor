import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useEntitlement } from "../../hooks/useEntitlement";
import { track } from "../../lib/analytics";
import { fmtDay } from "../../lib/formatDate";
import { isKidModeActive } from "../../lib/kidModeGate";
import {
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
 * One filled button (See what Plus adds → the "What Arbor Plus adds" sheet);
 * Not now dismisses, with a status line and Undo. Neutral ink icons, counts
 * only, no verdict colour. Never in kid mode, never beside the help lines.
 */

export type PlusMomentState = {
  /** The slot is the Plus moment's this open (the card, or its dismissed receipt). */
  active: boolean;
  card: { day: number; rows: PlusMomentRow[]; endsAt: string } | null;
  dismissedReceipt: boolean;
  dismiss: () => void;
  undo: () => void;
  open: () => void;
};

export function usePlusMoment({ lead, now }: { lead?: string | null; now: Date }): PlusMomentState {
  const { entitlement, loading } = useEntitlement();
  const { childProfile, actionPlans, behaviorLogs, playLogs, checkedMilestones, approvedMemoryItems, openPaywall } = useArbor();
  const [ledger, setLedger] = useState<PlusMomentLedger | null>(() => readPlusMomentLedger());
  const [dismissedReceipt, setDismissedReceipt] = useState(false);
  const nowMs = now.getTime();
  const name = childProfile?.name?.split(" ")[0] ?? "";
  const rows = useMemo(
    () => plusMomentRecord({ actionPlans, behaviorLogs, playLogs, checkedMilestones, approvedMemoryItems, name, now: nowMs }),
    [actionPlans, behaviorLogs, playLogs, checkedMilestones, approvedMemoryItems, name, nowMs],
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
  });
  const endsAt = entitlement.trialEndsAt ?? "";
  const day = visibility.show ? visibility.day : 0;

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
    dismiss,
    undo,
    open,
  };
}

export default function PlusMomentCard({ moment, name }: { moment: PlusMomentState; name: string }) {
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

  return (
    <section className="plus-moment arbor-depth-card" data-module="now-plus-moment" data-testid="plus-moment" data-state="card" aria-labelledby={`${id}-title`} dir={dir}>
      <p className="plus-moment-eyebrow">{t("elev.plusMoment.eyebrow", { date: fmtDay(card.endsAt, uiLang) })}</p>
      <h2 id={`${id}-title`} className="plus-moment-title" dir={dir}>{t("elev.plusMoment.title", { n: Math.max(1, card.day - 1), name })}</h2>
      <ul className="plus-moment-rows" aria-label={t("elev.plusMoment.recordAria")}>
        {card.rows.map((row) => (
          <li key={row.id} className="plus-moment-row" data-row={row.id}>
            <span className="plus-moment-icon" aria-hidden="true"><Icon name={row.icon} size={20} /></span>
            <span className="plus-moment-row-text">
              <b dir={dir}>{t(row.line.key, row.line.vars)}</b>
              <span className="plus-moment-detail" dir="auto">{t(row.detail.key, row.detail.vars)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="plus-moment-body">{t("elev.plusMoment.body")}</p>
      <div className="plus-moment-actions">
        <button type="button" className="companion-primary plus-moment-btn" data-testid="plus-moment-open" aria-haspopup="dialog" onClick={moment.open}>
          {t("elev.plusMoment.open")}
        </button>
        <button type="button" className="companion-secondary plus-moment-btn" data-testid="plus-moment-dismiss" onClick={moment.dismiss}>
          {t("elev.plusMoment.notNow")}
        </button>
      </div>
    </section>
  );
}
