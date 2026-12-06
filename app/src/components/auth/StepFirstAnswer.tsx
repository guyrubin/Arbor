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
  // JOURNEY-02 (AB-Onboard step 2): no card box. The eyebrow, then "What's often
  // going on" (blue rule) with its line as the serif headline, "Try this" (violet
  // rule, the first number filled), "Say this" (teal rule) as a quote panel.
  // Topics without a reviewed going-on line keep their title as the headline,
  // and the routine topics keep their reviewed board's steps until the
  // clinically reviewed three steps and say line land (notNow: JOURNEY-02 content).
  const headline = !answer.urgent && answer.going ? answer.going : answer.title;
  return <section className="first-run-step first-run-answer" data-testid="onboarding-answer" data-topic={answer.topic}>
    <p className="first-run-answer-eyebrow" data-testid="onboarding-answer-eyebrow" dir="auto">{answer.eyebrow}</p>
    {answer.urgent ? <>
      <h1 dir="auto">{answer.title}</h1>
      <div role="alert" className="flex flex-col gap-3.5">
        <p className="first-run-notice" dir="auto">{answer.steps[0]}</p>
        <UrgentSupport showInstructions={false} />
      </div>
    </> : <>
      {answer.going && <h2 className="first-run-hd" data-tone="going">{t("ob.answer.going")}</h2>}
      <h1 className="first-run-going" dir="auto" data-testid="onboarding-answer-headline">{headline}</h1>
      <h2 className="first-run-hd" data-tone="try">{t("ob.answer.try")}</h2>
      {answer.steps.length > 1
        ? <ol className="first-run-try" data-testid="onboarding-answer-steps">{answer.steps.map((step, i) => <li key={i} dir="auto" data-first={i === 0 ? "true" : undefined}><span aria-hidden="true">{i + 1}</span><span>{step}</span></li>)}</ol>
        : <p className="first-run-notice" dir="auto">{answer.steps[0]}</p>}
      {answer.say && <><h2 className="first-run-hd" data-tone="say">{t("ob.answer.say")}</h2><p className="first-run-say-panel" dir="auto" data-testid="onboarding-answer-say">{answer.say}</p></>}
      {answer.why && <p className="first-run-hint first-run-why" dir="auto"><span className="sr-only">{t("ob.answer.why")}: </span>{answer.why}</p>}
      {answer.pilot && <p className="first-run-hint">{answer.pilot}</p>}
      {answer.escalation && <p className="first-run-hint" data-testid="onboarding-escalation">{answer.escalation}</p>}
    </>}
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
