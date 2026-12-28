import React from "react";
import { Icon } from "../../ui/Icon";
import type { Composition } from "../../../design/useComposition";
import { CoachTryIt, type CoachTodayStep, type TryItButtonProps } from "../../coach/CoachAnswerCards";
import { translate, type UiLang } from "../../../lib/i18n";
import { PLAN_CHECK_ANSWERS, offerPlanAdjust, planEchoKey, planStepStatus, weeklyCheckDue, type PlanEcho, type TodaysPlanStep } from "../../../lib/plans";
import type { PlanStepRef } from "../../../actionLoop/model";
import type { ActionPlan, PlanCheckAnswer, StepStatus } from "../../../types";
import { EMPTY_ART } from "../../../lib/parentArt";
import { plansCopy } from "./plansCopy";

/**
 * The action plan as an open book (painted home, 28 Dec 2026): its painting on one page, and on
 * the other today's step (the screen's one <h1>), today's "I'll try it" and the plan's steps as
 * numbered tabs. "I'll try it" is the same CoachTryIt control the Ask answer uses,
 * carrying the route's primary-move stamp. The weekly check-in, the echo of
 * the last outcome, the "next step" offer and "Adjust the plan" keep
 * PlanTrackCard's behaviour (B-ASKJB-26 / NEW-1g/1h); only the presentation moved.
 *
 * FIREWALL: counts of steps an adult planned and did; no outcome colour.
 */

export type FlatStep = { n: number; phaseIdx: number; stepIdx: number; text: string; status: StepStatus };

export function flatSteps(plan: ActionPlan): FlatStep[] {
  const out: FlatStep[] = [];
  plan.phases.forEach((ph, phaseIdx) => ph.steps.forEach((st, stepIdx) => out.push({ n: out.length + 1, phaseIdx, stepIdx, text: st.text, status: planStepStatus(st) })));
  return out;
}

/** The plan's steps as numbered page tabs, a gap between phases: done, today, still to come. */
export function PlanTrail({ plan, todayStep, lang }: { plan: ActionPlan; todayStep: TodaysPlanStep | null; lang: UiLang }) {
  const c = plansCopy(lang === "he" ? "he" : "en");
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const steps = flatSteps(plan);
  if (steps.length === 0) return null;
  const isToday = (s: FlatStep) => !!todayStep && todayStep.phaseIdx === s.phaseIdx && todayStep.stepIdx === s.stepIdx && s.status !== "done";
  return (
    <div className="pb-tabs">
      {steps.map((s, i) => {
        const here = isToday(s);
        const status = here ? t("elev.plans.today.chip") : t(`elev.plans.col.${s.status}`);
        const newPhase = i > 0 && steps[i - 1].phaseIdx !== s.phaseIdx;
        return (
          <i key={`${s.phaseIdx}:${s.stepIdx}`} className={`${s.status === "done" ? "d" : here ? "n" : "o"}${newPhase ? " ph" : ""}`} role="img" aria-label={c.stepToken(s.n, s.text, status)}>
            {s.n}
          </i>
        );
      })}
    </div>
  );
}

export interface ActionPlanStageProps {
  plan: ActionPlan;
  step: TodaysPlanStep | null;
  today: CoachTodayStep | null | undefined;
  lang: UiLang;
  now: number;
  composition: Composition;
  echo?: PlanEcho;
  childName?: string;
  primary?: TryItButtonProps;
  onTryIt: (text: string, ref: PlanStepRef) => void;
  onUndo: (id: string) => void;
  onCheck: (answer: PlanCheckAnswer) => void;
  onAdjust: () => void;
}

export function ActionPlanStage({ plan, step, today, lang, now, composition, echo = null, childName = "", primary, onTryIt, onUndo, onCheck, onAdjust }: ActionPlanStageProps) {
  const c = plansCopy(lang === "he" ? "he" : "en");
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const desk = composition === "desk";
  const steps = flatSteps(plan);
  const done = steps.filter((s) => s.status === "done");
  const todayFlat = step ? steps.find((s) => s.phaseIdx === step.phaseIdx && s.stepIdx === step.stepIdx) : undefined;
  const due = weeklyCheckDue(plan, now);
  const adjust = offerPlanAdjust(plan);
  const lastCheck = plan.weeklyChecks?.[plan.weeklyChecks.length - 1];
  const ref = (s: PlanStepRef) => ({ planId: s.planId, phaseIdx: s.phaseIdx, stepIdx: s.stepIdx });
  // Once-only: a "progress" echo restates the steps-done figure beside it, so the stage keeps only
  // the echoes that say something new (the last outcome, or "change this step").
  const echoLine = echo && echo.kind === "progress" ? null : echo && echo.kind === "not-yet-twice" ? (
    <button type="button" data-testid="plan-echo" data-echo={echo.kind} onClick={onAdjust} className="ds-link min-h-11" style={{ paddingInline: 0 }}>
      {t(planEchoKey(echo))}
    </button>
  ) : echo ? (
    <p data-testid="plan-echo" data-echo={echo.kind} dir="auto"
      className={echo.kind === "progress" ? "t-base leading-relaxed" : "t-sm leading-snug"}
      style={{ fontFamily: echo.kind === "progress" ? "var(--font-sans)" : "var(--font-editorial)", color: "var(--arbor-ink-soft)" }}>
      <span className="min-w-0 line-clamp-2">{t(planEchoKey(echo), { step: "step" in echo ? echo.step : "", n: "done" in echo ? echo.done : 0, name: childName })}</span>
    </p>
  ) : null;

  /* Today's move and what the plan asks back. */
  const actions = (
      <div className="pb-act stack ds-col">
        {step && (
          <div className="ds-plans-try">
            <CoachTryIt step={step.text} today={today} lang={lang} onTryIt={(text) => onTryIt(text, ref(step))} onUndo={onUndo} buttonProps={primary} />
          </div>
        )}
        {/* V77: "Done so far" left the stage (the trail and the whole plan say it). */}
        {step?.offerNext && step.next && (
          <div data-testid="plan-offer-next" className="stack ds-col" style={{ gap: 4 }}>
            <p className="small">{t("elev.plans.today.next")}</p>
            <p dir="auto" style={{ fontSize: "var(--fs-body)", fontWeight: 600, color: "var(--ink)" }}>{step.next.text}</p>
            <CoachTryIt step={step.next.text} today={today} lang={lang} onTryIt={(text) => onTryIt(text, ref(step.next!))} onUndo={onUndo} />
          </div>
        )}
        {due && (
          <div data-testid="plan-weekly-check" className="stack ds-col" style={{ gap: 8 }}>
            <p style={{ fontSize: "var(--fs-body)", fontWeight: 600, color: "var(--ink)" }}>{t("elev.plans.check.q")}</p>
            <p data-testid="plan-will-ask" className="small">{t("elev.words.plans.willAsk")}</p>
            <div className="line" style={{ gap: 8, flexWrap: "wrap" }} role="group" aria-label={t("elev.plans.check.q")}>
              {PLAN_CHECK_ANSWERS.map((a) => (
                <button key={a} type="button" data-check-answer={a} onClick={() => onCheck(a)} className="btn ghost sm min-h-11" style={{ background: "var(--card)" }}>
                  {t(`elev.plans.check.${a}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        {!due && lastCheck && <p className="small">{t("elev.plans.check.saved")}</p>}
        {adjust && (
          <button type="button" data-testid="plan-adjust" onClick={onAdjust} className="btn ghost sm min-h-11" style={{ background: "var(--card)", alignSelf: "flex-start" }}>
            <Icon name="auto_awesome" size={15} /> {t("elev.plans.adjust")}
          </button>
        )}
      </div>
  );

  return (
    <section className={`pb${desk ? "" : " m"}`} data-testid="plan-track-card">
      <span className="pb-cover" aria-hidden="true" data-art><img src={EMPTY_ART.plans.src} srcSet={EMPTY_ART.plans.srcSet} width={EMPTY_ART.plans.width} height={EMPTY_ART.plans.height} alt="" decoding="async" /></span>
      <div className="pb-page">
        <div className="pb-words" data-testid={step ? "plan-today-step" : undefined}>
          <p className="pb-at">{todayFlat ? c.stepOf(todayFlat.n, steps.length) : c.actionPlan}</p>
          {step ? (
            <>
              {/* Once-only (V73/V77): the plan's title lives on its row and the whole plan's
                  head; here only the practice day, from Day 2 (critic r1: never "Day 1"). */}
              {step.day > 1 && <p data-testid="plan-today-eyebrow" className="small">{c.dayN(step.day)}</p>}
              {echoLine}
              <h1 className="hero" dir="auto">{step.text}</h1>
            </>
          ) : (
            <>
              <h1 className="hero" dir="auto">{plan.title}</h1>
              <p className="line pb-done-line"><Icon name="check_circle" size={20} />{t("plan.complete")}</p>
              <p className="small">{t("plan.completeHint")}</p>
              {echoLine}
            </>
          )}
        </div>
        {actions}
        <div className="pb-foot">
          <PlanTrail plan={plan} todayStep={step} lang={lang} />
          <p className="pb-count"><b>{done.length}</b><span>{c.ofSteps(steps.length)}</span></p>
        </div>
      </div>
    </section>
  );
}
