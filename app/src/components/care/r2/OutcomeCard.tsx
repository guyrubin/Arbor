import React, { useState } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { fmtDayV10, fmtTimeV10, fmtDayTimeV10 } from "../../../lib/formatDate";
import type { Appointment } from "../../../lib/careTrack";
import { answerQuestion, makeOutcome, setStep, undoStep, outcomeFollowUp, SUMMARY_MAX, type OutcomeFollowUp, type OutcomeStep, type StepPlaces, type VisitOutcome, type VisitQuestion } from "../../../lib/care/visitOutcome";
import type { StepPlaced } from "../../../lib/care/stepPlacement";
import { careR2Copy } from "./careR2Copy";

/* H34 — the visit outcome in the parent's words (AB-Care-D "Visit outcome",
   AB-Care-Phone step 3). Labelled as the parent's account, never the
   professional's record. Arbor drafts the next steps from the parent's lines
   by rule (lib/care/visitOutcome draftSteps); each waits for Approve or Not
   now, lands in its own place, and Undo takes it back out. */

/** Thrown by place() when the daily cards already hold HOME_EXERCISES_MAX. */
export const CARDS_FULL = "cards_full";
/** A step write that stops for a known reason carries it as a code, never as shown text. */
export class StepStop extends Error { constructor(readonly code: string) { super(code); } }
/** The step's place took nothing (no daily cards or no plan for this person). */
const NOT_PLACED = "not_placed";

export type StepPlacer = {
  place: (step: OutcomeStep, outcome: VisitOutcome) => Promise<StepPlaced | undefined>;
  unplace: (step: OutcomeStep) => Promise<void>;
};

const toLocalInput = (iso: string | undefined) => (iso ? iso.slice(0, 16) : "");

export default function OutcomeCard({ roleLabel, last, followUp, questions, nextVisit, onSaveFollowUp, onSaveQuestions, placer, places }: {
  roleLabel: string;
  last: Appointment | null;
  followUp: OutcomeFollowUp | null;
  questions: readonly VisitQuestion[];
  nextVisit: Appointment | null;
  onSaveFollowUp: (f: OutcomeFollowUp) => Promise<void>;
  onSaveQuestions: (q: VisitQuestion[]) => Promise<void>;
  placer: StepPlacer;
  /** Where this person's steps can land (lib/care/visitScreen stepPlacesForRole). */
  places?: StepPlaces;
}) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang).outcome;
  const [summary, setSummary] = useState("");
  const [recs, setRecs] = useState("");
  const [next, setNext] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<false | "failed" | "full" | "notPlaced">(false);

  if (!last) {
    return (
      <section className="c2-card c2-empty" data-testid="care-outcome-empty" aria-labelledby="c2-oe-t">
        <h3 id="c2-oe-t" className="c2-t">{c.emptyTitle}</h3>
        <p className="c2-body">{c.emptyBody}</p>
      </section>
    );
  }

  const visitDate = last.whenIso ? fmtDayTimeV10(last.whenIso, lang) : last.when;
  const outcome: VisitOutcome | null = followUp?.outcome ?? (followUp ? { summary: followUp.note, recs: [], steps: [], at: followUp.createdAt } : null);
  const nextDateLabel = (iso: string) => fmtDayTimeV10(iso.length === 16 ? `${iso}:00` : iso, lang);
  const carriedTo = nextVisit?.whenIso ? fmtDayV10(nextVisit.whenIso, lang) : "";
  const firstOpen = followUp?.outcome?.steps.find((s) => s.state === "open")?.id;
  const asked = questions.filter((q) => !q.answeredAt || q.apptId === last.id);

  const draft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(false);
    const nowIso = new Date().toISOString();
    const made = makeOutcome({ summary, recs, nextVisit: next || undefined, nextLabel: next ? c.nextLabel(nextDateLabel(next)) : "" }, (i) => `st-${Date.now().toString(36)}-${i}`, nowIso, places);
    if (!made) return;
    setBusy("draft");
    try {
      await onSaveFollowUp(outcomeFollowUp(last.id, made, followUp?.id ?? `fu-${last.id}-${Date.now().toString(36)}`));
      const answered = questions.filter((q) => !q.answeredAt && answers[q.id]?.trim()).map((q) => answerQuestion(q, answers[q.id], last.id, nowIso));
      if (answered.length) await onSaveQuestions(answered);
    } catch {
      setError("failed");
    } finally {
      setBusy(null);
    }
  };

  const act = async (step: OutcomeStep, what: "approve" | "notnow" | "undo") => {
    if (!outcome || !followUp) return;
    setBusy(step.id);
    setError(false);
    try {
      let nextOutcome: VisitOutcome;
      if (what === "approve") {
        const placed = await placer.place(step, outcome);
        // H34 fix: a practice or plan step that wrote nothing is not approved —
        // the receipt ("Added to the daily cards", "Asked …") would be false.
        if (!placed && (step.place === "practice" || step.place === "plan")) throw new StepStop(NOT_PLACED);
        nextOutcome = setStep(outcome, step.id, { state: "approved", at: new Date().toISOString(), ...(placed ?? {}) });
      } else if (what === "notnow") {
        nextOutcome = setStep(outcome, step.id, { state: "notnow", at: new Date().toISOString() });
      } else {
        if (step.state === "approved") await placer.unplace(step);
        nextOutcome = undoStep(outcome, step.id);
      }
      await onSaveFollowUp({ ...followUp, outcome: nextOutcome });
    } catch (e) {
      const code = e instanceof StepStop ? e.code : null;
      setError(code === CARDS_FULL ? "full" : code === NOT_PLACED ? "notPlaced" : "failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="c2-card primary" aria-labelledby="c2-out-t" data-testid="care-outcome">
      {/* AB-Care-Phone step 3 (polish 2 Dec): the title and visit, then the yellow "in your words" label. */}
      <div className="flex flex-col gap-1">
        <h3 id="c2-out-t" className="c2-t">{c.title}</h3>
        <p className="c2-small">{c.sub(roleLabel, visitDate)}</p>
        <span className="c2-chip label" style={{ alignSelf: "flex-start" }}>{c.label}</span>
      </div>
      {!outcome ? (
        <form className="c2-form" onSubmit={(e) => void draft(e)} data-testid="care-outcome-form">
          <p className="c2-small">{c.emptyBody}</p>
          <label htmlFor="c2-o-sum">{c.formSummary}</label>
          <textarea id="c2-o-sum" className="c2-input" dir="auto" maxLength={SUMMARY_MAX} value={summary} onChange={(e) => setSummary(e.target.value)} data-testid="care-outcome-summary" />
          <label htmlFor="c2-o-recs">{c.formRecs}</label>
          <textarea id="c2-o-recs" className="c2-input" dir="auto" maxLength={1200} value={recs} onChange={(e) => setRecs(e.target.value)} data-testid="care-outcome-recs" />
          {questions.filter((q) => !q.answeredAt).map((q) => (
            <React.Fragment key={q.id}>
              <label htmlFor={`c2-o-a-${q.id}`}>{c.formAnswer(q.text)}</label>
              <input id={`c2-o-a-${q.id}`} className="c2-input" dir="auto" maxLength={200} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
            </React.Fragment>
          ))}
          <label htmlFor="c2-o-next">{c.formNext}</label>
          <input id="c2-o-next" className="c2-input" type="datetime-local" value={next} min={toLocalInput(new Date().toISOString())} onChange={(e) => setNext(e.target.value)} />
          <button type="submit" className="c2-btn fill" style={{ alignSelf: "flex-start" }} disabled={busy === "draft" || (!summary.trim() && !recs.trim())} data-testid="care-outcome-draft">{c.draft}</button>
        </form>
      ) : (
        <>
          {outcome.summary && (
            <div className="c2-sum">
              <span className="k">{c.summary(fmtTimeV10(outcome.at, lang))}</span>
              <p className="c2-say" dir="auto">“{outcome.summary}”</p>
            </div>
          )}
          {outcome.recs.length > 0 && (
            <div className="flex flex-col gap-1">
              <h4 className="c2-hd"><i aria-hidden="true" />{c.recs}</h4>
              <ul className="flex flex-col gap-1" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {outcome.recs.map((r, i) => <li key={i} className="c2-from"><span className="c2-small">{c.recPrefix}</span><p dir="auto">{r}</p></li>)}
              </ul>
            </div>
          )}
          {asked.length > 0 && (
            <div className="flex flex-col gap-1" data-testid="care-outcome-questions">
              <h4 className="c2-hd"><i aria-hidden="true" />{c.questions}</h4>
              {asked.map((q) => (
                <div key={q.id} className="c2-from">
                  <span className={`c2-chip ${q.answeredAt ? "done" : "open"}`} style={{ alignSelf: "flex-start" }}>{q.answeredAt ? c.qAnswered : c.qOpen}</span>
                  <p dir="auto">{q.text}</p>
                  <p className="c2-small" dir="auto">{q.answeredAt ? q.answer ?? "" : c.qCarried(carriedTo)}</p>
                </div>
              ))}
            </div>
          )}
          {outcome.steps.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="c2-hd c2-hd-steps"><i aria-hidden="true" />{c.steps}</h4>
              <ul className="c2-steps">
                {outcome.steps.map((s) => (
                  <li key={s.id} className="c2-step" data-testid="care-outcome-step" data-place={s.place} data-state={s.state}>
                    <span className="min-w-0">
                      <b className="block text-sm" dir="auto">{s.text}</b>
                      <span className="d">{c.place[s.place]}</span>
                    </span>
                    {s.state === "open" ? (
                      <span className="c2-row" style={{ flexWrap: "nowrap" }}>
                        <button type="button" className={`c2-btn ${s.id === firstOpen ? "fill" : "line"}`} disabled={busy === s.id} onClick={() => void act(s, "approve")} data-testid="care-step-approve">{c.approve}</button>
                        <button type="button" className="c2-btn line" disabled={busy === s.id} onClick={() => void act(s, "notnow")}>{c.notNow}</button>
                      </span>
                    ) : (
                      <span className="c2-row" style={{ flexWrap: "nowrap" }}>
                        <span className={`r ${s.state === "approved" ? "ok" : "no"}`}>{s.state === "approved" ? (s.place === "plan" ? (s.planned === "asked" ? c.placed.plan : s.planned === "yours" ? c.placed.planYours : c.placed.planAdded) : c.placed[s.place]) : c.notNowLine}</span>
                        <button type="button" className="c2-link" disabled={busy === s.id} onClick={() => void act(s, "undo")} data-testid="care-step-undo">{c.undo}</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="c2-small">{c.foot}</p>
        </>
      )}
      {error && <p role="alert" className="c2-small" data-testid="care-outcome-error">{error === "full" ? c.cardsFull : error === "notPlaced" ? c.notPlaced : c.failed}</p>}
    </section>
  );
}
