import React, { useRef, useState } from "react";
import type { PlanParentPanel } from "../../../lib/library/types";
import type { ActivePlan } from "../../../lib/plans/planWeek";
import { checkInSummary, reactions, type Reaction } from "../../../lib/plans/planFeedback";
import { requestKidsStudio } from "../../../lib/kidsStudioBus";
import { planName } from "../../../lib/plans/planNames";

export type SaveCheckIn = (plan: ActivePlan, day: string, answer: Reaction | null) => Promise<void>;

const copy = {
  en: {
    prompt: "How did the plan feel today?", helped: "It helped", hard: "Still hard", noTime: "No time",
    hint: "Tap to save one answer per day in this plan. Keep up to 14 answers. You can change today’s answer.",
    remove: "Clear today", pending: "Saving…", failed: "Couldn’t save. Check your connection and refresh the plan.",
    prepare: "Before you start", comfort: "Try the comfort step", rehearse: "Rehearse it together",
    review: "You marked it hard twice. Revisit the plan together.", repeat: "Repeat the first step",
    edit: "Adjust a step", together: "For everyone helping", play: "Choose a game together",
    preview: "Preview the caregiver copy", care: "Notes for a visit", week: "Parent check-ins over the last seven days",
    question: "What should we keep or change next time?", open: "Read and play together",
    playHint: "Choose an activity in Kids Studio. Your answers stay out of the game.",
    saved: "Saved for today", noPressure: "Our no-pressure step",
  },
  he: {
    prompt: "איך הייתה התוכנית היום?", helped: "זה עזר", hard: "עדיין קשה", noTime: "לא היה זמן",
    hint: "לחיצה שומרת תשובה אחת ליום בתוכנית. נשמרות עד 14 תשובות. אפשר לשנות את התשובה של היום.",
    remove: "מחיקת התשובה להיום", pending: "שומרים…", failed: "השמירה נכשלה. כדאי לבדוק את החיבור ולרענן את התוכנית.",
    prepare: "לפני שמתחילים", comfort: "אפשר לנסות את שלב ההרגעה", rehearse: "מתרגלים יחד",
    review: "פעמיים סימנתם שעדיין קשה. כדאי לעבור יחד על התוכנית.", repeat: "חוזרים על השלב הראשון",
    edit: "שינוי שלב", together: "לכל מי שעוזר", play: "בוחרים משחק יחד",
    preview: "תצוגה מקדימה של התוכנית למטפלים", care: "נקודות לפגישה", week: "תשובות ההורים בשבעת הימים האחרונים",
    question: "מה כדאי לשמור או לשנות בפעם הבאה?", open: "קוראים ומשחקים יחד",
    playHint: "בחרו פעילות בסטודיו לילדים. התשובות שלכם לא עוברות למשחק.",
    saved: "נשמר להיום", noPressure: "השלב שלנו בלי לחץ",
  },
};

const touch: React.CSSProperties = { minHeight: 44, whiteSpace: "normal", maxWidth: "100%" };
function SectionLabel({ children }: { children: string }) {
  return <summary style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontWeight: 600, paddingBlock: 12, minHeight: 44, borderBlockStart: "1px solid var(--rule)" }}>
    {children}
    <svg className="pl-chev" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </summary>;
}

export function PlanCoach({ plan, day, lang, panel, save, edit, preview }: {
  plan: ActivePlan; day: string; lang: "en" | "he"; panel: PlanParentPanel;
  save: SaveCheckIn; edit: () => void; preview: () => void;
}) {
  const c = copy[lang];
  const { last, history, focus } = checkInSummary(plan.doc.parentCheckIns, day);
  const today = last?.day === day ? last.answer : null;
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const lock = useRef(false);
  const update = async (value: Reaction | null) => {
    if (lock.current || value === today) return;
    lock.current = true;
    setState("saving");
    try {
      await save(plan, day, value);
      setState("idle");
    } catch {
      setState("failed");
    } finally {
      lock.current = false;
    }
  };
  // Only the plan's authored or explicitly approved wording can become a next step.
  const [act, comfort, release] = panel.planSteps;
  const guidance = focus === "comfort" ? comfort : focus === "review" ? release :
    focus === "rehearse" ? panel.together : focus === "prepare" ? panel.tomorrow : act;
  return (
    <section className="pl-sec" aria-label={c.prompt} data-testid="plan-coach">
      <div className="pl-card" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, paddingBlock: 18, minWidth: 0, overflowWrap: "anywhere" }}>
        <b className="cp-sh">{c.prompt}</b>
        <div role="group" aria-label={c.prompt} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {reactions.map(value => (
            <button key={value} type="button" className="btn ghost" style={{ ...touch, ...(value === today ? { boxShadow: "inset 0 0 0 2px currentColor" } : {}) }}
              disabled={state === "saving"} aria-pressed={value === today} onClick={() => void update(value)}>
              {value === today && <span aria-hidden="true">✓ </span>}{c[value]}
            </button>
          ))}
          {today && <button type="button" className="btn text sm" style={touch} disabled={state === "saving"} onClick={() => void update(null)}>{c.remove}</button>}
        </div>
        <p className="small" role="status">{state === "saving" ? c.pending : state === "failed" ? c.failed : today ? c.saved : c.hint}</p>
        <div aria-live="polite">
          <b>{c[focus]}</b>
          <p dir="auto">{(guidance ?? act)[lang]}</p>
          {(focus === "comfort" || focus === "review" || focus === "rehearse") &&
            <button className="btn ghost" type="button" style={touch} onClick={edit}>{c.edit}</button>}
        </div>
        <details>
          <SectionLabel>{c.together}</SectionLabel>
          <p dir="auto">{act[lang]}</p>
          <p dir="auto">{comfort[lang]}</p>
          <b>{c.noPressure}</b>
          <p dir="auto">{release[lang]}</p>
          <button type="button" className="btn ghost" style={touch} onClick={preview}>{c.preview}</button>
        </details>
        <details>
          <SectionLabel>{c.open}</SectionLabel>
          {panel.together && <p dir="auto">{panel.together[lang]}</p>}
          <p className="small">{c.playHint}</p>
          <button type="button" className="btn ghost" style={touch} onClick={() => requestKidsStudio({ source: "together" })}>{c.play}</button>
        </details>
        {history.length > 0 && <details>
          <SectionLabel>{c.care}</SectionLabel>
          <b>{planName(plan.def.id, lang) ?? plan.def.title[lang]}</b>
          <p dir="auto">{act[lang]}</p>
          <p className="small">{c.week}</p>
          <ul>{history.map(row => <li key={row.day}><bdi>{row.day}</bdi> · {c[row.answer]}</li>)}</ul>
          <p>{c.question}</p>
        </details>}
      </div>
    </section>
  );
}
