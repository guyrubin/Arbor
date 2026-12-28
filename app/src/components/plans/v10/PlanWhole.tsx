import React, { useState } from "react";
import { Icon } from "../../ui/Icon";
import { RouteHead } from "../../../design/primitives";
import { useArbor } from "../../../context/ArborContext";
import { translate, type UiLang } from "../../../lib/i18n";
import { demoteObservationSteps } from "../../../lib/plans/stepOrder";
import { NEXT_STATUS } from "../PlanSteps";
import { PlanDeleteModal, PlanStepEditModal, type StepTarget } from "../PlanStepModals";
import type { ActionPlan } from "../../../types";
import type { TodaysPlanStep } from "../../../lib/plans";
import { flatSteps, type FlatStep } from "./ActionPlanStage";
import { plansCopy } from "./plansCopy";

/**
 * The whole plan (the plan's only home): "Working on:", then each phase as one fold over its
 * step list, the phase with today's step open. A step's token is its 44 px status button — one
 * tap moves it on (not started → in progress → done, TJB-16) — and each row keeps its edit
 * pencil; "Delete plan" closes the plan.
 */

/** "Phase 1 · Safe home departure", unless the plan's own name already says "Phase 1: …". */
export function phaseLabel(numbered: string, name?: string): string {
  if (!name) return numbered;
  return /^\s*(phase|stage|שלב)\s*\d+/i.test(name) ? name : `${numbered} · ${name}`;
}

function StepToken({ s, today, planId, lang, size }: { s: FlatStep; today: boolean; planId: string; lang: UiLang; size?: "sm" }) {
  const { setPlanStepStatus } = useArbor();
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const status = t(`elev.plans.col.${s.status}`);
  const state = s.status === "done" ? "" : today ? " here" : " open";
  return (
    <button
      type="button"
      className="ds-plans-tokbtn"
      onClick={() => setPlanStepStatus(planId, s.phaseIdx, s.stepIdx, NEXT_STATUS[s.status])}
      aria-label={t("elev.plans.step.advance", { step: s.text, status })}
      data-step-status={s.status}
    >
      <i className={`tok plan${state}${size ? ` ${size}` : ""}`} aria-hidden="true" />
    </button>
  );
}

function Phase({ plan, phaseIdx, steps, todayStep, lang, open, onEdit }: { plan: ActionPlan; open: boolean; phaseIdx: number; steps: FlatStep[]; todayStep: TodaysPlanStep | null; lang: UiLang; onEdit: (s: StepTarget) => void }) {
  const c = plansCopy(lang === "he" ? "he" : "en");
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const name = plan.phases[phaseIdx]?.name;
  const isToday = (s: FlatStep) => !!todayStep && todayStep.phaseIdx === s.phaseIdx && todayStep.stepIdx === s.stepIdx && s.status !== "done";
  // B-ASKJB-35 (b): act-first display order inside the phase.
  const rows = demoteObservationSteps(steps.map((s) => ({ ...s, id: `${s.phaseIdx}:${s.stepIdx}` })));
  const done = steps.filter((s) => s.status === "done").length;
  return (
    <details className="pl-phase" open={open}>
      <summary>
        <span>
          <b className="ds-plans-phase" dir="auto">{phaseLabel(c.phaseN(phaseIdx + 1), name)}</b>
          <span className="small">{c.phaseDone(done, steps.length)}</span>
        </span>
        <Icon name="expand_more" size={24} className="pl-chev" />
      </summary>
      <ol className="nx-steps" aria-label={t("elev.plans.steps.title")}>
        {rows.map((s) => {
          const today = isToday(s);
          return (
            <li key={s.id} className={s.status === "done" ? "done" : today ? "here" : "open"} data-plan-step={s.id} data-today-step={today ? "true" : undefined}>
              <StepToken s={s} today={today} planId={plan.id} lang={lang} size="sm" />
              <span dir="auto">
                {s.text}
                <span className="sx" data-step-chip={today ? "today" : s.status}>{today ? t("elev.plans.today.chip") : t(`elev.plans.col.${s.status}`)}</span>
              </span>
              <button type="button" className="ed" aria-label={t("aria.editStep")} onClick={() => onEdit({ phaseIdx: s.phaseIdx, stepIdx: s.stepIdx, text: s.text })}>
                <Icon name="edit" size={15} />
              </button>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function PlanWhole({ plan, todayStep, lang }: { plan: ActionPlan; todayStep: TodaysPlanStep | null; lang: UiLang }) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const [editing, setEditing] = useState<StepTarget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const steps = flatSteps(plan);
  const phases = plan.phases.map((_, i) => i).filter((i) => steps.some((s) => s.phaseIdx === i));
  const working = plan.issue ? t("elev.plans.focusIssue", { issue: plan.issue }) : null;
  const openPhase = todayStep?.phaseIdx ?? phases[0];
  return (
    <div className="stack ds-col" style={{ gap: 12 }} data-testid="plan-header">
      <RouteHead title={<bdi dir="auto">{plan.title}</bdi>} />
      {working && <p className="pl-lede" dir="auto">{working}</p>}
      <div className="pl-card">
        {phases.map((i) => (
          <Phase key={i} plan={plan} phaseIdx={i} open={i === openPhase} steps={steps.filter((s) => s.phaseIdx === i)} todayStep={todayStep} lang={lang} onEdit={setEditing} />
        ))}
      </div>
      <p className="small">{t("elev.plans.hint")}</p>
      <button type="button" className="ds-link min-h-11" style={{ alignSelf: "flex-start" }} onClick={() => setConfirmDelete(true)}>
        <Icon name="delete" size={18} />
        {t("elev.plans.delete.cta")}
      </button>
      <PlanStepEditModal plan={plan} editing={editing} onClose={() => setEditing(null)} />
      <PlanDeleteModal plan={plan} open={confirmDelete} onClose={() => setConfirmDelete(false)} />
    </div>
  );
}
