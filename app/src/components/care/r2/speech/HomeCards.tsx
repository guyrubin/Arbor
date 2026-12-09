import React, { useMemo, useState } from "react";
import { useLanguage } from "../../../../context/LanguageContext";
import { fmtDayV10 } from "../../../../lib/formatDate";
import { exerciseDoneToday, type HomeProgramEnrolment } from "../../../../content/programs/homeProgram";
import { cardDiff, diffIsEmpty } from "../../../../lib/care/cardDiff";
import { careR2Copy } from "../careR2Copy";

/* H18 — the therapist's home sheet as three daily cards (CAP-Speech "Sheet to
   daily cards"). The sheet's words are kept (a photographed sheet is sent to
   Arbor's AI via /api/vision to be read as text; neither the server nor
   lib/programImport keeps the file bytes; ADR 0008);
   each card has Tried it, counted as practice days for the visit screen. */

export const DAILY_CARDS = 3;

export function HomeCards({ enrolment, roleLabel, nextLabel, sinceLabel, practiced, toGo, words, onTried, onAdd, onFix, onFeeds, hideHead = false }: {
  enrolment: HomeProgramEnrolment | null;
  roleLabel: string;
  nextLabel: string;
  sinceLabel: string;
  practiced: number;
  toGo: number | null;
  words: number;
  onTried: (exerciseId: string) => void;
  onAdd: () => void;
  /** CAP-Speech "Fix something": reopen the sheet flow on the cards kept. */
  onFix?: () => void;
  /** CAP-Speech "These counts feed the visit screen in Care ›". */
  onFeeds?: () => void;
  /** The Home practice screen carries the title as its h1. */
  hideHead?: boolean;
}) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang).home;
  const p = careR2Copy(uiLang).practice;
  if (!enrolment) {
    return (
      <section className="c2-card tint" aria-labelledby="c2-home-none" data-testid="care-home-none">
        <h3 id="c2-home-none" className="c2-t">{c.none}</h3>
        <p className="c2-body">{c.noneBody}</p>
        <button type="button" className="c2-btn fill" style={{ alignSelf: "flex-start" }} onClick={onAdd} data-testid="care-home-add">{c.add}</button>
      </section>
    );
  }
  const src = enrolment.home.source;
  const cards = enrolment.home.exercises.slice(0, DAILY_CARDS);
  const firstOpen = cards.find((e) => !exerciseDoneToday(enrolment, e.id))?.id;
  return (
    <section className="c2-card" aria-labelledby="c2-home-t" data-testid="care-home-cards">
      {hideHead ? <h2 id="c2-home-t" className="sr-only">{c.title(nextLabel)}</h2> : <>
        <span className="c2-small">{c.kicker(roleLabel, sinceLabel)}</span>
        <h3 id="c2-home-t" className="c2-t">{c.title(nextLabel)}</h3>
      </>}
      <div className="c2-from c2-set">
        <div className="c2-between">
          <b className="c2-hd kicker"><i aria-hidden="true" />{c.setHead}</b>
          {src?.kind === "photo" && <span className="c2-chip pdf" data-testid="care-home-d4">{c.d4}</span>}
        </div>
        <p className="c2-small">{src ? (src.kind === "photo" ? c.setPhoto(fmtDayV10(src.confirmedAt, lang)) : c.setText(fmtDayV10(src.confirmedAt, lang))) : c.setYours}</p>
        <div className="c2-row">
          {src?.sourceText && (
            <details>
              <summary className="c2-link" style={{ cursor: "pointer" }}>{c.seeWords}</summary>
              <p dir="auto" className="c2-body" style={{ whiteSpace: "pre-wrap" }}>{src.sourceText}</p>
            </details>
          )}
          {onFix && <button type="button" className="c2-link" onClick={onFix} data-testid="care-home-fix">{p.fix}</button>}
        </div>
      </div>
      <h4 className="c2-hd"><i aria-hidden="true" />{c.cards}</h4>
      <ul className="flex flex-col gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {cards.map((e, i) => {
          const done = exerciseDoneToday(enrolment, e.id);
          return (
            <li key={e.id} className={`c2-hc${done ? " done" : ""}`} data-testid="care-home-card">
              <span className="k" aria-hidden="true">{i + 1}</span>
              <span className="min-w-0"><b dir="auto">{e.text}</b></span>
              <button type="button" aria-pressed={done} aria-label={done ? c.undoTried(e.text) : undefined} className={`c2-btn ${done ? "ok" : e.id === firstOpen ? "fill" : "line"}`} onClick={() => onTried(e.id)} data-testid="care-home-tried">
                {done ? c.done : c.tried}
              </button>
            </li>
          );
        })}
      </ul>
      <ul className="c2-counts" aria-label={c.feeds}>
        <li>{c.practiced(practiced)}</li>
        {toGo != null && <li>{c.toGo(toGo)}</li>}
        <li>{c.words(words)}</li>
      </ul>
      {onFeeds ? <button type="button" className="c2-link" onClick={onFeeds} data-testid="care-home-feeds">{c.feeds}</button> : <p className="c2-small">{c.feeds}</p>}
    </section>
  );
}

/** "What the therapist changed": say it, see the before and after, keep it (Undo after). */
export function CardUpdate({ enrolment, fromLabel, onKeep }: {
  enrolment: HomeProgramEnrolment;
  fromLabel: string;
  onKeep: (next: string[]) => Promise<void>;
}) {
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang).update;
  const [said, setSaid] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const diff = useMemo(() => (shown ? cardDiff(enrolment.home.exercises.map((e) => ({ id: e.id, text: e.text })), shown) : null), [shown, enrolment]);
  const keep = async () => {
    if (!diff) return;
    setBusy(true);
    try { await onKeep(diff.next); setShown(null); setSaid(""); } finally { setBusy(false); }
  };
  return (
    <section className="c2-card" aria-labelledby="c2-upd-t" data-testid="care-card-update">
      <h3 id="c2-upd-t" className="c2-t">{c.title}</h3>
      {!diff ? (
        <form className="c2-form" onSubmit={(e) => { e.preventDefault(); if (said.trim()) setShown(said); }}>
          <label htmlFor="c2-upd-say">{c.say}</label>
          <textarea id="c2-upd-say" className="c2-input" dir="auto" maxLength={600} placeholder={c.placeholder} value={said} onChange={(e) => setSaid(e.target.value)} data-testid="care-card-update-input" />
          <button type="submit" className="c2-btn fill" style={{ alignSelf: "flex-start" }} disabled={!said.trim()} data-testid="care-card-update-go">{c.go}</button>
        </form>
      ) : (
        <>
          <span className="c2-small">{c.from(fromLabel)}</span>
          {diffIsEmpty(diff.rows) ? <p role="status" className="c2-body">{c.nothing}</p> : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }} data-testid="care-card-diff">
              {diff.rows.map((r, i) => (
                <li key={i} className="c2-diff" data-sign={r.sign}>
                  <span className={`sg ${r.sign === "+" ? "add" : r.sign === "-" ? "del" : "same"}`} aria-label={r.sign === "+" ? c.signAdded : r.sign === "-" ? c.signRemoved : c.signSame} role="img">{r.sign === "-" ? "−" : r.sign}</span>
                  <span className={`tx ${r.sign === "+" ? "add" : r.sign === "-" ? "del" : ""}`} dir="auto">{r.text}{r.sign === "-" ? ` (${c.retired})` : ""}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="c2-row">
            {!diffIsEmpty(diff.rows) && <button type="button" className="c2-btn fill" disabled={busy || diff.next.length === 0} onClick={() => void keep()} data-testid="care-card-update-keep">{c.keep}</button>}
            <button type="button" className="c2-btn line" onClick={() => setShown(null)}>{c.edit}</button>
          </div>
        </>
      )}
    </section>
  );
}
