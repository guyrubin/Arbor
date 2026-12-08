import React from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { liveLearnCards } from "../../learn/learnCards";
import { cardConcerns, learnCategoryById, matchLearnCards, type LearnCard } from "../../learn/learnLibrary";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { localized, type Routine } from "../../lib/routines";
import type { RoutineSelectedStep } from "../plans/RoutineRunBoard";
import { useAskAbout } from "../coach/objects/askAbout";
import { ROUTINE_SEQUENCE_COPY } from "../plans/routineSequenceCopy";
import Icon from "../ui/Icon";
import { markReadEntry, routineAskDraft, routineWhyCard, routineWhyHref, RoutineWhy, writeRoutineReturn } from "./routineWhy";

/* ════════════════════════════════════════════════════════════════════════════
   Arbor 3.0 V15 lane B2 — what connects to a routine.

   RoutineStepDoors: under a selected step that is not the step now, the same
   quiet "why" door the current step has (RoutineWhy: the routine's approved
   read, or Ask Arbor when there is none) and, when the read stands, Ask Arbor
   about that step too (the existing composer, prefilled, never sent).

   RoutineKnowledge: the routine's connected reads. The routine's own approved
   read (ROUTINE_WHY_CARD) first, then up to three more from the LIVE catalogue
   (liveLearnCards: withdrawn or expired cards never appear) matched to that
   read's concern tags (matchLearnCards). An editorial link, never a cause. Each
   read opens through requestLearnRead and leaves the same child-scoped return
   marker as the why door, so Back lands on the same routine, day and step.
   No read: Ask Arbor about the routine stands alone, never an empty shelf.
   ════════════════════════════════════════════════════════════════════════════ */

/** The routine's connected reads at `now`: its own read first, then same-shelf reads (live catalogue only). */
export function routineKnowledgeCards(routineId: string, ageYears: number | null, now: Date = new Date(), max = 4): LearnCard[] {
  const why = routineWhyCard(routineId, now);
  if (!why) return [];
  const others = matchLearnCards(liveLearnCards(now).filter((c) => c.id !== why.id), { concerns: cardConcerns(why), ageYears }, max - 1);
  return [why, ...others];
}

const doorCls = "inline-flex items-center gap-1.5 rounded-full px-3 t-sm font-semibold underline-offset-4 hover:underline";
const doorStyle: React.CSSProperties = { minBlockSize: "var(--touch-min)", color: "var(--arbor-clay-deep)" };

export function RoutineStepDoors({ routine, step, onAsk }: { routine: Routine; step: RoutineSelectedStep; onAsk?: () => void }) {
  const askAbout = useAskAbout();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const card = routineWhyCard(routine.id);
  return (
    <div className="flex flex-wrap items-center gap-x-1" data-testid="routine-seq-doors">
      <RoutineWhy routine={routine} current={step} onAsk={onAsk} />
      {card && (
        <button type="button" data-testid="routine-seq-ask" className={doorCls} style={doorStyle}
          onClick={() => { onAsk?.(); askAbout({ kind: "routine", id: routine.id, step: step.index + 1 }, routineAskDraft(t("elev.plans.routineRun.why.askDraft"), localized(routine.title, lang), step.text), "routine-step"); }}>
          <Icon name="chat_bubble" size={18} /><span dir="auto">{t("elev.plans.routineRun.why.ask")}</span>
        </button>
      )}
    </div>
  );
}

export function RoutineKnowledge({ routine, day, step, onAsk }: {
  routine: Routine;
  /** The day and step the reader is on (the return marker brings them back here). */
  day: string;
  step: number;
  onAsk?: () => void;
}) {
  const { childProfile, requestLearnRead } = useArbor();
  const askAbout = useAskAbout();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const sq = ROUTINE_SEQUENCE_COPY[lang];
  const months = childProfile ? ageMonthsFromProfile(childProfile) : null;
  const cards = routineKnowledgeCards(routine.id, months === null ? null : Math.floor(months / 12));
  const title = localized(routine.title, lang);
  const stepWords = routine.steps.map((s) => localized(s.label, lang)).join(", ");
  const open = (card: LearnCard) => (e: React.MouseEvent) => {
    e.preventDefault();
    const childId = childProfile?.id;
    if (childId) writeRoutineReturn({ childId, routine: routine.id, day, step });
    requestLearnRead?.({ cardId: card.id, source: "routine-knowledge" });
    markReadEntry(card.id);
  };
  return (
    <section className="rk" aria-labelledby={`rk-${routine.id}`} data-testid="routine-knowledge">
      <div className="rk-head">
        <h3 id={`rk-${routine.id}`}>{sq.knowledge}</h3>
        <p>{cards.length > 0 ? sq.knowledgeNote : sq.noRead}</p>
      </div>
      <ul className="rk-grid">
        {cards.map((card) => {
          const cat = learnCategoryById(card.category);
          return (
            <li key={card.id}>
              <a href={routineWhyHref()} className="rk-card" data-tone={cat.tone} data-card={card.id} data-testid="routine-knowledge-card" onClick={open(card)}>
                <span className="rk-body">
                  <span className="rk-title" dir="auto">{localized(card.title, lang)}</span>
                  <span className="rk-sub" dir="auto">{localized(cat.label, lang)} · {sq.minutes(card.minutes)}</span>
                </span>
                <Icon name="chevron_right" size={20} className="rs-chev rtl:-scale-x-100" />
              </a>
            </li>
          );
        })}
        <li className="rk-wide">
          <button type="button" className="rk-card rk-ask" data-testid="routine-knowledge-ask"
            onClick={() => { onAsk?.(); askAbout({ kind: "routine", id: routine.id }, sq.askRoutineDraft(title, stepWords), "routine-object"); }}>
            <span className="rk-ic" aria-hidden="true"><Icon name="chat_bubble" size={18} /></span>
            <span className="rk-body">
              <span className="rk-title">{sq.askRoutine}</span>
              <span className="rk-sub">{sq.askRoutineSub}</span>
            </span>
            <Icon name="chevron_right" size={20} className="rs-chev rtl:-scale-x-100" />
          </button>
        </li>
      </ul>
    </section>
  );
}
