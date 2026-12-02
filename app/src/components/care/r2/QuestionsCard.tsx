import React, { useState } from "react";
import { Icon } from "../../ui/Icon";
import { useLanguage } from "../../../context/LanguageContext";
import type { AppointmentProfession } from "../../../lib/careTrack";
import { answerQuestion, makeQuestion, moveQuestion, questionsFor, reopenQuestion, QUESTION_MAX, type VisitQuestion } from "../../../lib/care/visitOutcome";
import { careR2Copy } from "./careR2Copy";

/* H21 — "Your questions for them" (AB-Care-D): kept between visits, in the
   parent's order (move up / down), ticked answered in the room; the open ones
   count on the visit screen and carry to the next visit. */

export default function QuestionsCard({ role, all, onWrite, bare = false }: {
  /** Inside another card (AB-Care-D: beside "From their side"). */
  bare?: boolean;
  role: AppointmentProfession;
  all: readonly VisitQuestion[];
  onWrite: (rows: VisitQuestion[]) => Promise<void> | void;
}) {
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang).questions;
  const mine = questionsFor(all, role);
  const open = mine.filter((q) => !q.answeredAt);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const q = makeQuestion(role, text, all, `vq-${Date.now().toString(36)}`, new Date().toISOString());
    if (!q) return;
    void onWrite([q]);
    setText("");
    setAdding(false);
  };
  const saveEdit = (q: VisitQuestion) => {
    const t = editText.replace(/\s+/g, " ").trim().slice(0, QUESTION_MAX);
    if (t && t !== q.text) void onWrite([{ ...q, text: t }]);
    setEditing(null);
  };

  return (
    <section className={bare ? "flex flex-col gap-2 min-w-0" : "c2-card"} aria-labelledby="c2-q-t" data-testid="care-questions">
      <div className="c2-between">
        <h3 id="c2-q-t" className="c2-hd kicker"><i aria-hidden="true" />{c.title}</h3>
        {!adding && <button type="button" className="c2-link" onClick={() => setAdding(true)} data-testid="care-question-add">{c.add}</button>}
      </div>
      {adding && (
        <form className="c2-form" onSubmit={add}>
          <label htmlFor="c2-q-new" className="sr-only">{c.placeholder}</label>
          <input id="c2-q-new" className="c2-input" dir="auto" autoFocus maxLength={QUESTION_MAX} placeholder={c.placeholder} value={text} onChange={(e) => setText(e.target.value)} data-testid="care-question-input" />
          <div className="c2-row">
            <button type="submit" className="c2-btn fill" disabled={!text.trim()} data-testid="care-question-keep">{c.keep}</button>
            <button type="button" className="c2-btn line" onClick={() => { setAdding(false); setText(""); }}>{c.cancel}</button>
          </div>
        </form>
      )}
      {mine.length === 0 && !adding && <p className="c2-small">{c.empty}</p>}
      <ul className="c2-qs">
        {mine.map((q) => {
          const ans = !!q.answeredAt;
          const i = open.findIndex((o) => o.id === q.id);
          return (
            <li key={q.id} className={`c2-q${ans ? " ans" : ""}`} data-testid="care-question">
              <div className="tx">
                {editing === q.id ? (
                  <input className="c2-input" dir="auto" autoFocus aria-label={c.placeholder} maxLength={QUESTION_MAX} value={editText} onChange={(e) => setEditText(e.target.value)} onBlur={() => saveEdit(q)} onKeyDown={(e) => { if (e.key === "Enter") saveEdit(q); if (e.key === "Escape") setEditing(null); }} />
                ) : (
                  <button type="button" className="text-start w-full min-h-[44px]" style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: ans ? "default" : "text" }} disabled={ans} onClick={() => { setEditing(q.id); setEditText(q.text); }}>
                    <p dir="auto">{q.text}</p>
                    <small>{ans ? c.answered : i === 0 ? c.first : c.open}</small>
                  </button>
                )}
              </div>
              {!ans && <button type="button" className="c2-ib" aria-label={c.up} disabled={i <= 0} onClick={() => void onWrite(moveQuestion(open, q.id, -1))}><Icon name="expand_less" size={20} /></button>}
              {!ans && <button type="button" className="c2-ib" aria-label={c.down} disabled={i >= open.length - 1} onClick={() => void onWrite(moveQuestion(open, q.id, 1))}><Icon name="expand_more" size={20} /></button>}
              <button type="button" className={`c2-ib${ans ? " on" : ""}`} aria-pressed={ans} aria-label={ans ? c.reopen : c.mark} data-testid="care-question-answered"
                onClick={() => void onWrite([ans ? reopenQuestion(q) : answerQuestion(q, "", undefined, new Date().toISOString())])}>
                <Icon name="check" size={20} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
