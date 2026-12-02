/**
 * H04 Phase B — the Sunday look-back as Now's Focus (AB-Now-D "sunday"):
 * "Sunday look-back · two minutes", "{routine}, this week?", three counts from
 * the family's own record, one filled "Easier" and "Same or harder" beside it.
 * The answer is kept as the parent's word (lookBacks, one row per week) with a
 * receipt and Undo. Pure counts and the parent's words: no score, no trend.
 */
import React, { useMemo, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { Fig } from "../../../design/primitives";
import { Icon } from "../../ui/Icon";
import { Receipt, undoThen } from "../../ui/Receipt";
import { useRoutineNow } from "./useRoutineNow";
import { localized } from "../../../lib/routines";
import {
  LOOK_BACK_COLLECTION, LOOK_BACK_COPY, lookBackAvailable, lookBackCounts, lookBackRow, lookBackWeekId, previousLookBack,
  type LookBackCounts, type LookBackFeel, type LookBackRow,
} from "./sundayLookBack";

export interface SundayLookBackModel {
  available: boolean;
  counts: LookBackCounts;
  subject: string;
  /** True when the question is about a started routine (else the week itself). */
  routine: boolean;
  answer: LookBackRow | null;
  previous: LookBackRow | null;
  keep: (feel: LookBackFeel) => Promise<boolean>;
  undo: () => Promise<void>;
}

/** The week's look-back for the active child (one cached collection listener). */
export function useSundayLookBack(now: Date, lang: "en" | "he", _name?: string): SundayLookBackModel {
  const { childProfile, behaviorLogs = [], milestones = [], actionPlans = [], actionLoop = [] } = useArbor();
  // The literal name keeps the CHILD_SUBCOLLECTIONS sink scan exact (LOOK_BACK_COLLECTION).
  const rows = useChildCollection<LookBackRow>(childProfile.id, "lookBacks");
  const routine = useRoutineNow(now, lang);
  const dayStamp = Math.floor(now.getTime() / 3_600_000);
  const counts = useMemo(() => lookBackCounts({ logs: behaviorLogs, milestones, plans: actionPlans, loop: actionLoop }, now),
    // Re-read when the record changes or the hour turns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [behaviorLogs, milestones, actionPlans, actionLoop, dayStamp]);
  const week = lookBackWeekId(now);
  const answer = rows.items.find((row) => row.id === week) ?? null;
  const c = LOOK_BACK_COPY[lang];
  const subject = answer?.subject || (routine ? localized(routine.routine.title, lang) : c.weekSubject);
  return {
    available: rows.loaded && lookBackAvailable(now, counts, !!answer),
    counts,
    subject,
    routine: !!routine || (!!answer && answer.subject !== c.weekSubject),
    answer,
    previous: previousLookBack(rows.items, now),
    keep: async (feel) => {
      try { await rows.upsert(lookBackRow(new Date(), feel, subject)); return true; } catch { return false; }
    },
    undo: async () => { await rows.remove(week); },
  };
}

export function SundayLookBack({ model, lang, primaryAttrs }: { model: SundayLookBackModel; lang: "en" | "he"; primaryAttrs?: Record<string, string> }) {
  const c = LOOK_BACK_COPY[lang];
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { counts, answer } = model;
  const keep = async (feel: LookBackFeel) => {
    if (busy) return;
    setBusy(true); setFailed(false);
    const ok = await model.keep(feel);
    setBusy(false); setFailed(!ok);
    if (ok) setMore(false);
  };
  const figs = ([["kept", counts.kept], ["steps", counts.steps], ["leaves", counts.leaves]] as const).filter(([, n]) => n > 0);
  return <section className="now-lead arbor-depth-primary nh-lookback" data-module="now-look-back" aria-labelledby="now-look-back-title">
    <p className="nh-lookback-kicker">{c.eyebrow}</p>
    <h2 id="now-look-back-title" className="nh-lookback-title" dir="auto">{model.routine ? c.title(model.subject) : c.weekTitle}</h2>
    <p className="now-lead-body">{c.sub}</p>
    {figs.length > 0 && <div className="nh-lookback-figs" role="group" aria-label={c.countsLabel} data-testid="now-look-back-counts">
      {figs.map(([key, n]) => <Fig key={key} size="md" n={n} unit={c[key](n)} />)}
    </div>}
    {answer ? <Receipt testId="now-look-back-receipt" undo={{ label: c.undo, onUndo: undoThen(() => model.undo(), () => undefined) }}>
      {c.keptReceipt(model.subject, c.feel[answer.feel])}
    </Receipt> : <>
      {model.previous && <p className="now-lead-body nh-lookback-last">{c.last(c.feel[model.previous.feel])}</p>}
      <div className="now-lead-actions" role="group" aria-label={c.question}>
        <button type="button" className="companion-primary" {...primaryAttrs} disabled={busy} onClick={() => void keep("easier")} data-testid="now-look-back-easier">{c.feel.easier}</button>
        {!more
          ? <button type="button" className="companion-secondary" disabled={busy} aria-expanded={false} onClick={() => setMore(true)} data-testid="now-look-back-more">{c.sameOrHarder}</button>
          : (["same", "harder"] as const).map((feel) => <button key={feel} type="button" className="companion-secondary" disabled={busy} onClick={() => void keep(feel)} data-testid={`now-look-back-${feel}`}>{c.feel[feel]}</button>)}
      </div>
      {failed && <p role="alert" className="now-inline-status">{c.saveError}</p>}
    </>}
    <p className="nh-lookback-foot"><span className="nh-lookback-thread"><b>1</b>{c.thread}</span><span>{c.note}</span></p>
  </section>;
}
