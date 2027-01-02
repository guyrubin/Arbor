import { savedActionUntil } from "../guided/model";
import { useDeadline } from "../guided/useDeadline";
import React, { useState } from "react";
import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { isObservationAction, todayActionId, type ActionOutcome } from "../../actionLoop/model";
import HeldPlanAsk from "./HeldPlanAsk";
import { useHashQuery } from "../../hooks/useHashQuery";
import { routeHash } from "../../lib/routes";
import {
  readSkippedCarryOvers,
  rememberSkippedCarryOver,
  selectCarryOverAction,
} from "./carryOverAction";

/**
 * ENG-12 — the step that outlived its day.
 *
 * TodayActionLoop can only ever show the action whose id carries TODAY's date,
 * so a step accepted in the evening and not reported on disappeared at
 * midnight and was never asked about again. This is a SLIM strip (never a
 * card, never a second gradient CTA): it sits under the day's anchor and asks
 * the one question that closes the loop.
 *
 * Recording the outcome goes through the SAME `recordTodayOutcome` seam the
 * live card uses — no second write path — which also updates the step's row
 * in the journal thread (TJB-05).
 *
 * Skipping is LOCAL and non-destructive: the record and its thread row stay;
 * only the question stops. Deleting the entry would erase a real thing the
 * parent did.
 *
 * CLINICAL FIREWALL: counts and plain facts about the parent's own step. No
 * score, no verdict, and the three outcome buttons carry one shared neutral
 * treatment — colour-coding "helped" against "not today" would grade the day.
 */
export default function CarryOverActionAsk({ onSkip }: { onSkip?: () => void } = {}) {
  const { actionLoop, recordTodayOutcome, childProfile } = useArbor();
  const { t, uiLang } = useLanguage();
  const [skipped, setSkipped] = useState<string[]>(() => readSkippedCarryOvers());
  const observing = useHashQuery().get("observe");

  const now = new Date();
  const todayId = todayActionId(childProfile.id, now);
  const entry = selectCarryOverAction(actionLoop.filter(row => savedActionUntil(row, childProfile, now) > 0), todayId, now.getTime(), skipped);
  useDeadline(savedActionUntil(entry, childProfile, now));

  if (!entry) return null;

  const when = new Date(entry.acceptedAt).toLocaleDateString(uiLang === "he" ? "he-IL" : undefined, {
    month: "short",
    day: "numeric",
  });

  const outcomes: { value: ActionOutcome; label: string }[] = [
    { value: "helped", label: t("today.action.helped") },
    { value: "somewhat", label: t("today.action.somewhat") },
    { value: "did_not_help", label: t("companion.family-topic-sheet.outcome.did_not_help") }, { value: "not_attempted", label: t("companion.family-topic-sheet.outcome.not_attempted") },
  ];

  return (
    <section
      data-testid="carry-over-action"
      className="mt-3 rounded-[16px] p-4"
      style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}
      aria-labelledby="carry-over-action-title"
    >
      <div className="flex items-start gap-2.5">
        <Icon name="history" size={17} className="mt-0.5 flex-none" style={{ color: "var(--arbor-clay)" }} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold" style={{ color: "var(--arbor-clay-deep)" }}>
            {t("elev.closeloop.carry.eyebrow")}
          </p>
          <p
            id="carry-over-action-title"
            dir="auto"
            className="mt-1 text-[13px] font-bold leading-snug"
            style={{ color: "var(--arbor-ink)" }}
          >
            {entry.recommendation}
          </p>
          <p className="mt-1 text-xs leading-snug" style={{ color: "var(--arbor-muted)" }}>
            {isObservationAction(entry) ? t("ob.first.observation.purpose") : t("elev.closeloop.carry.ask", { date: when })}
          </p>
        </div>
      </div>
      {/* B-TODAY-37: this strip renders ON Now, so a bare #/overview link did
          nothing. It names the question: Now's plan card opens that
          question's own form and focuses it (NowView, requestedObservation);
          from Ask it lands there too, and Back returns. Once the form is
          the lead for this question, the strip stops offering the door. */}
      {isObservationAction(entry) ? (observing === entry.id ? null : <a
        href={`#${routeHash("overview", { observe: entry.id })}`}
        data-testid="carry-over-record"
        className="mt-2 inline-flex min-h-11 items-center gap-1 px-1 text-[12px] font-bold"
        style={{ color: "var(--arbor-green-ink)" }}
      >
        {t("ob.first.observation.resume")}
        <Icon name="arrow_forward" size={16} className="rtl:-scale-x-100" />
      </a>) : entry.source === "hard-moment" ? (
        /* B-ASKJB-33: a hard-moment step asks "Did you manage to hold the plan calmly?" */
        <div className="mt-3"><HeldPlanAsk row={entry} via="carry" /></div>
      ) : (
      <div className="mt-3 grid grid-cols-2 gap-2">
        {outcomes.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => { if (savedActionUntil(entry, childProfile)) recordTodayOutcome(entry.id, value, "carry"); }}
            className="min-h-11 rounded-xl px-2 text-xs font-bold transition active:scale-[0.98]"
            style={{
              border: "1px solid var(--arbor-rule-strong)",
              color: "var(--arbor-green-ink)",
              background: "var(--arbor-paper-elevated)",
            }}
          >
            {label}
          </button>
        ))}
      </div>
      )}
      <button
        type="button"
        onClick={() => { setSkipped(rememberSkippedCarryOver(entry.id)); onSkip?.(); }}
        className="mt-2 min-h-11 px-1 text-xs font-bold"
        style={{ color: "var(--arbor-muted)" }}
      >
        {t("elev.closeloop.carry.dismiss")}
      </button>
    </section>
  );
}
