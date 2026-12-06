import React, { useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { Receipt, undoThen } from "../../ui/Receipt";
import { localized } from "../../../lib/routines";
import { isolate } from "../../../lib/bidi";
import { useMorningRoutine } from "./useRoutineNow";
import {
  LOOK_BACK_COPY, LOOK_BACK_FEELS, lastKeptLookBack, upcomingLookBackWeekId, weekdayAskDay, weekdayAskRow,
  type LookBackFeel, type LookBackRow,
} from "./lookBackModel";

/**
 * NOW-04 (AB-Now-D evening "Arbor asks · one tap", AB-Phone "One tap · for Sunday’s
 * look-back"): on a weekday evening, one question about the week in three answers.
 * The answer is the parent's word, written to the coming Sunday's look-back row
 * (the `lookBacks` row SundayLookBack reads), with a receipt and Undo in place.
 * Nothing is computed from it and nothing about the child is graded.
 */
export interface WeekdayAskModel {
  available: boolean;
  /** The routine the question is about (the started morning routine), else the week. */
  mornings: boolean;
  subject: string;
  answer: LookBackRow | null;
  last: LookBackRow | null;
  keep: (feel: LookBackFeel) => Promise<boolean>;
  undo: () => Promise<void>;
}

export function useWeekdayAsk(now: Date, lang: "en" | "he"): WeekdayAskModel {
  const { childProfile } = useArbor();
  const rows = useChildCollection<LookBackRow>(childProfile.id, "lookBacks");
  const morning = useMorningRoutine(now, lang);
  const week = upcomingLookBackWeekId(now);
  const answer = rows.items.find((row) => row.id === week) ?? null;
  const c = LOOK_BACK_COPY[lang];
  const subject = answer?.subject || (morning ? localized(morning.routine.title, lang) : c.weekSubject);
  return {
    available: rows.loaded && weekdayAskDay(now),
    mornings: !!morning,
    subject,
    answer,
    last: lastKeptLookBack(rows.items, now),
    keep: async (feel) => {
      try { await rows.upsert(weekdayAskRow(new Date(), feel, subject)); return true; } catch { return false; }
    },
    undo: async () => { await rows.remove(week); },
  };
}

export function WeekdayAsk({ model, lang, name, phone }: { model: WeekdayAskModel; lang: "en" | "he"; name: string; phone?: boolean }) {
  const c = LOOK_BACK_COPY[lang];
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const who = isolate(name, lang);
  const keep = async (feel: LookBackFeel) => {
    if (busy) return;
    setBusy(true); setFailed(false);
    const ok = await model.keep(feel);
    setBusy(false); setFailed(!ok);
  };
  const question = model.mornings ? c.ask.mornings(who) : c.ask.week(who);
  return <div className="nh-ask" data-testid="now-weekday-ask" data-phone={phone ? "true" : undefined}>
    {phone && <p className="nh-item-eyebrow">{c.ask.eyebrowPhone}</p>}
    <p id="now-weekday-ask-q" className="nh-item-title"><span dir="auto">{question}</span></p>
    {model.answer ? <Receipt testId="now-weekday-ask-receipt" undo={{ label: c.undo, onUndo: undoThen(() => model.undo(), () => undefined) }}>
      {c.ask.kept(c.feel[model.answer.feel])}
    </Receipt> : <>
      <div className="nh-ask-opts" role="group" aria-labelledby="now-weekday-ask-q">
        {LOOK_BACK_FEELS.map((feel) => <button key={feel} type="button" className="nh-ask-opt" disabled={busy} data-testid={`now-weekday-ask-${feel}`} onClick={() => void keep(feel)}>{c.feel[feel]}</button>)}
      </div>
      <p className="nh-item-sub nh-ask-note">{model.last ? c.ask.last(c.feel[model.last.feel]) : ""}{c.ask.note}</p>
      {failed && <p role="alert" className="now-inline-status">{c.saveError}</p>}
    </>}
  </div>;
}
