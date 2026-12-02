/** H11 (Arbor 2.0) step 2 on the tap path: the first useful answer, under two
 * minutes from the first screen. Built by lib/onboardingFirstAnswer.ts from
 * existing reviewed content only (routine boards, hard-moment guides, the
 * first-run question), and the board's "What's often going on" line for the
 * topic (FIRST_ANSWER_REVIEWS, on since Release 2). One filled button; "Save it for later" keeps nothing.
 * No Plus, plan or upgrade copy belongs on this surface (noPlusBeforeDay11). */
import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import type { FirstAnswer } from "../../lib/onboardingFirstAnswer";
import type { FirstAnswerKept, FirstRunState } from "../../lib/onboardingFirstRun";
import { UrgentSupport } from "../safety/UrgentSupport";
import { Icon } from "../ui/Icon";

export function StepFirstAnswer({ state, answer, onKeep, ready }: {
  state: FirstRunState; answer: FirstAnswer;
  onKeep: (kept: FirstAnswerKept) => void;
  /** The child's collections are loaded (a routine keep writes a plan). */
  ready: boolean;
}) {
  const { t } = useLanguage();
  const name = state.name.trim();
  const disabled = state.busy || !ready;
  return <section className="first-run-step" data-testid="onboarding-answer" data-topic={answer.topic}>
    <p className="first-run-kicker" data-testid="onboarding-answer-eyebrow">{answer.eyebrow}</p>
    <h1 dir="auto">{answer.title}</h1>
    <div className="first-run-authored-card first-run-answer">
      {answer.urgent ? <div role="alert" className="flex flex-col gap-3.5">
        <p className="first-run-notice" dir="auto">{answer.steps[0]}</p>
        <UrgentSupport showInstructions={false} />
      </div> : <>
        {answer.going && <div><h2 className="first-run-subhead">{t("ob.answer.going")}</h2><p dir="auto">{answer.going}</p></div>}
        <div>
          <h2 className="first-run-subhead">{t("ob.answer.try")}</h2>
          {answer.steps.length > 1
            ? <ol className="first-run-try">{answer.steps.map((step, i) => <li key={i} dir="auto"><span aria-hidden="true">{i + 1}</span><span>{step}</span></li>)}</ol>
            : <p className="first-run-notice" dir="auto">{answer.steps[0]}</p>}
        </div>
        {answer.say && <div><h2 className="first-run-subhead">{t("ob.answer.say")}</h2><p className="first-run-say" dir="auto">{answer.say}</p></div>}
        {answer.why && <div><h2 className="first-run-subhead">{t("ob.answer.why")}</h2><p className="first-run-hint" dir="auto">{answer.why}</p></div>}
        {answer.pilot && <p className="first-run-hint">{answer.pilot}</p>}
        {answer.escalation && <p className="first-run-hint" data-testid="onboarding-escalation">{answer.escalation}</p>}
      </>}
    </div>
    {!answer.urgent && <p className="first-run-hint first-run-general"><Icon name="edit" size={16} /><span>{t("ob.answer.general", { name })}</span></p>}
    <div className="first-run-footer first-run-footer-pair">
      <button type="button" className="first-run-primary" disabled={disabled} aria-busy={state.busy}
        onClick={() => onKeep(answer.urgent ? "none" : answer.kept)}>
        {state.busy ? t("ob.settingUp") : t(answer.primaryKey)}
      </button>
      {!answer.urgent && <button type="button" className="first-run-text" disabled={disabled} onClick={() => onKeep("none")} data-testid="onboarding-answer-later">{t("ob.answer.later")}</button>}
    </div>
  </section>;
}
