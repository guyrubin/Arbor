import React from "react";
import { Icon } from "../../ui/Icon";
import type { UiLang } from "../../../lib/i18n";
import { TOGETHER_ART } from "../../../lib/parentArt";
import { plansCopy } from "./plansCopy";

/**
 * "Start another plan" (V77: two ways; Challenge Plans are one tab
 * under "Your plans", their own home).
 *  1. Start from a routine — the ready-made routines (one tap makes a plan,
 *     B-GROWTH-25), one link to Together › Routines, and the family's own
 *     routines with "Add a routine" (RoutinesCard, unchanged).
 *  2. Create a plan for a specific challenge — production's composer input
 *     (the host passes it in, with its suggestions and the crisis card).
 */

export interface StartAnotherProps {
  lang: UiLang;
  childName: string;
  readyMadeCount: number;
  /** The ready-made routine chips (RoutineTemplates). */
  readyMade: React.ReactNode;
  onTogether: () => void;
  /** The family's own routines and "Add a routine" (RoutinesCard). */
  routines: React.ReactNode;
  writeOwn: React.ReactNode;
}

export function StartAnother(p: StartAnotherProps) {
  const l = p.lang === "he" ? "he" : "en";
  const c = plansCopy(l);

  const readyMadeList = p.readyMadeCount > 0 && (
    <details className="group" data-testid="plans-ready-made">
      <summary className="ds-link" style={{ paddingInline: 0, listStyle: "none", cursor: "pointer" }}>
        {c.showReadyMade}
        <Icon name="expand_more" size={20} className="transition group-open:rotate-180" />
      </summary>
      <div style={{ paddingTop: 8 }}>{p.readyMade}</div>
    </details>
  );

  return (
    <div className="pl-ways">
      <section className="pl-card" aria-labelledby="plans-start-routine">
        <button type="button" className="ds-plans-linkrow" onClick={p.onTogether}>
          <span className="pf" aria-hidden="true" data-art><img src={TOGETHER_ART.src} srcSet={TOGETHER_ART.srcSet} width={TOGETHER_ART.width} height={TOGETHER_ART.height} alt="" loading="lazy" decoding="async" /></span>
          <span>
            <b id="plans-start-routine">{c.fromRoutine}</b>
            <small>{p.readyMadeCount > 0 ? c.readyMadeInTogether(p.readyMadeCount) : c.togetherRoutines}</small>
          </span>
          <Icon name="chevron_right" size={22} className="rtl:-scale-x-100" />
        </button>
        {readyMadeList}
        <div className="pl-own">{p.routines}</div>
      </section>
      <section className="pl-card pl-write" aria-labelledby="plans-start-write">
        <h3 className="pl-h" id="plans-start-write">{c.writeOwn}</h3>
        <p className="pl-lede">{c.writeOwnLede}</p>
        <div className="stack ds-col" style={{ gap: 12 }}>{p.writeOwn}</div>
        <span className="small">{c.draftLabel}</span>
      </section>
    </div>
  );
}
