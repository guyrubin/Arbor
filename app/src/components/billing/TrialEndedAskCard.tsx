import React from "react";
import Icon from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { track } from "../../lib/analytics";
import { isKidModeActive } from "../../lib/kidModeGate";
import { SAFETY_ROUTE_HASH } from "../../safety/escalation";
import "./plusMoment.css";

/**
 * H12 (board AB-Plus, screen 3: "Asking without Plus — calm, never a wall").
 *
 * After the trial, an everyday question to Arbor answers 402 trial_ended.
 * Instead of a modal over the conversation, this card joins the thread: the
 * question is kept (the draft is restored too), Arbor's answers are named as
 * part of Plus, and the family's record is still here. One filled button
 * (See plans); Keep as a moment opens the capture sheet with the question,
 * saved by hand (no model call); Not now removes the card. With no question
 * (the 402 came at the voice start, before a word) the card names voice and
 * offers no Keep.
 *
 * D3: Right-now help stays free — a door opens the governed hard-moment
 * guides (static do-now and say-this, no model), and Safety is one tap away.
 * A crisis message never reaches this card: the server answers it with the
 * helplines before any gate (safety/gatePassThrough.ts).
 */
export default function TrialEndedAskCard({ question, name }: { question: string; name: string }) {
  const { openPaywall, openCaptureSheet, openHardMomentNow, dismissTrialEndedAsk } = useArbor();
  const { t, uiLang } = useLanguage();
  if (isKidModeActive()) return null;
  const dir = uiLang === "he" ? "rtl" : "ltr";
  // An empty question = the 402 came at the voice start, before anything was
  // said: nothing is kept, so neither the kept line nor Keep is offered.
  const hasQuestion = question.trim().length > 0;

  const seePlans = () => { track("trial_ask_plans", {}); openPaywall("trial_ended", "plus"); };
  const keep = () => {
    track("trial_ask_keep", {});
    openCaptureSheet({ mode: "text", initialText: question, initialTextParentWritten: true });
    dismissTrialEndedAsk();
  };
  const notNow = () => { track("trial_ask_dismissed", {}); dismissTrialEndedAsk(); };
  const hard = () => { track("trial_ask_hard", {}); openHardMomentNow(); };

  return (
    <section className="plus-ask" data-testid="trial-ended-ask" dir={dir} aria-labelledby="trial-ended-ask-title">
      <p className="plus-moment-eyebrow">{t(hasQuestion ? "elev.plusMoment.ask.kept" : "elev.plusMoment.ask.voice")}</p>
      <h3 id="trial-ended-ask-title" className="plus-ask-title">{t("elev.plusMoment.ask.title")}</h3>
      <p className="plus-moment-body">{t("elev.plusMoment.ask.body", { name })}</p>
      <div className="plus-moment-actions">
        <button type="button" className="companion-primary plus-moment-btn" data-testid="trial-ended-ask-plans" aria-haspopup="dialog" onClick={seePlans}>
          {t("elev.plusMoment.ask.plans")}
        </button>
        {hasQuestion && (
          <button type="button" className="companion-secondary plus-moment-btn" data-testid="trial-ended-ask-keep" aria-haspopup="dialog" onClick={keep}>
            {t("elev.plusMoment.ask.keep")}
          </button>
        )}
        <button type="button" className="companion-text-button plus-moment-btn" data-testid="trial-ended-ask-dismiss" onClick={notNow}>
          {t("elev.plusMoment.notNow")}
        </button>
      </div>
      <div className="plus-ask-doors">
        <button type="button" className="plus-ask-door" data-testid="trial-ended-ask-hard" aria-haspopup="dialog" onClick={hard}>
          <Icon name="favorite" size={20} />
          <span className="plus-ask-door-text">
            <b>{t("elev.plusMoment.ask.hard")}</b>
            <span>{t("elev.plusMoment.ask.hardSub")}</span>
          </span>
          <Icon name="arrow_forward" size={18} className="rtl:-scale-x-100" />
        </button>
        <a className="plus-ask-safety" data-testid="trial-ended-ask-safety" href={SAFETY_ROUTE_HASH}>
          <Icon name="health_and_safety" size={18} />{t("nav.view.safety")}
        </a>
      </div>
    </section>
  );
}
