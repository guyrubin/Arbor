import React, { useEffect, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import { fmtDayV10 } from "../../lib/formatDate";
import {
  activeAttempt, activeCorrection, approaches, correct, decide, journeyCounts, journeyOf, journeyStage, nextAfterKeep, notForUs,
  proposal, recolorTopic, reflect, renameTopic, restore, stepIndex, stopTrying, suggestions, tryIt, undoCorrection, type CorrectionKind,
  TOPIC_MAX,
} from "../../lib/playbookJourney";
import { TOPIC_COLORS, TOPIC_COLOR_VAR, topicOf, type PageTopic, type TopicColor } from "./weekFocus";
import { ReceiptNoteLine, undoThen, useReceiptNote, type ShownReceiptNote } from "../ui/Receipt";
import Icon from "../ui/Icon";
import { EMPTY_ART } from "../../lib/parentArt";
import { AreaForm } from "./AreaForm";
import { SpeakButton } from "../ui/SpeakButton";
import type { InsightRecord, PlaybookJourney, PlaybookReflection } from "../../types";
import { FOR_YOU_WEEK_COPY, type ForYouWeekCopy } from "./forYouWeekCopy";

/* ════════════════════════════════════════════════════════════════════════════
   H02 → H22 · H33 (Arbor 2.0) — For you › Your playbook.

   Release 1 (H02) made this the place an answer saved from Arbor lands. Release 2
   turns each saved answer into a page for the moment it is for (AB-ForYou-D):
   the five steps (Understand, Choose, Try, Reflect, Adapt), Arbor's reading in
   pencil and correctable, the parent's own words apart from it, the answer's
   lines as their tools, and the journey: "Try it this week" starts one dated
   week, Sunday asks Easier / Same / Harder / Didn't happen, and the parent
   keeps, adjusts or sets aside. "Didn't happen" is kept apart from "did not
   work". Attempts, "Not for us", set-asides and corrections persist on the
   saved-answer row (lib/playbookJourney, InsightRecord.journey); every write
   answers with one receipt and Undo.

   Not a child record and not a verdict: nothing here is scored, and the
   server never reads a saved-answer row into a prompt.
   Address: #/masterclasses?view=playbook (&sit=<id> opens one page).
   ════════════════════════════════════════════════════════════════════════════ */

const FIELD_KEY: Record<string, string> = {
  todayPlan: "answer.h.try",
  parentScript: "coach.cards.sayThis",
  observe: "answer.h.notice",
};

const CORRECTIONS: readonly CorrectionKind[] = ["wrong_reason", "not_about_this", "something_else"];

export default function YourPlaybook() {
  const arbor = useArbor();
  const savedAnswers: InsightRecord[] = arbor.savedAnswers ?? [];
  const { t, uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const c = FOR_YOU_WEEK_COPY[lang];
  const name = (arbor.childProfile?.name || "").split(" ")[0];
  const receipt = useReceiptNote();
  // H33 fix: the receipt (and its Undo) draws beside the control that wrote — Remove's in the
  // list column, a correction's under Arbor's reading, every journey write under the journey panel.
  const [receiptAt, setReceiptAt] = useState<ReceiptSlot>("list");
  const root = useRef<HTMLElement | null>(null);
  const query = useHashQuery();
  const view = query.get("view");
  const sitParam = query.get("sit");
  const [addText, setAddText] = useState("");
  useEffect(() => {
    // H22: the playbook is its own tab now; only a link to one page (&sit=) scrolls to it.
    if (view !== "playbook" || !sitParam || !root.current || typeof root.current.scrollIntoView !== "function") return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    root.current.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [view, sitParam]);

  // Pages: the moment being tried leads, then the newest saved.
  const rows = [...savedAnswers].sort((a, b) => {
    const ta = activeAttempt(journeyOf(a)) ? 1 : 0; const tb = activeAttempt(journeyOf(b)) ? 1 : 0;
    return tb - ta || (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  });
  const current = rows.find((r) => r.id === sitParam) ?? rows[0] ?? null;
  const open = (id: string) => goToRoute("masterclasses", { view: "playbook", sit: id });

  const remove = (row: InsightRecord) => {
    const write = Promise.resolve(arbor.unsaveAnswer?.(row.id));
    void write.then(() => { setReceiptAt("list"); receipt.show({
      text: t("answer.playbook.removed"),
      undo: { label: t("coach.tryIt.undo"), onUndo: undoThen(() => arbor.restoreSavedAnswer?.(row), receipt.clear) },
    }); }, () => undefined);
  };

  /** One journey write with one receipt and Undo (the previous journey written back). */
  const write = (row: InsightRecord, next: PlaybookJourney, text: string, at: ReceiptSlot) => {
    const prev = journeyOf(row);
    const run = arbor.updateSavedAnswerJourney;
    if (!run) return;
    void Promise.resolve(run(row, next)).then(
      () => { setReceiptAt(at); receipt.show({ text, undo: { label: c.undo, onUndo: undoThen(() => run({ ...row, journey: next }, prev), receipt.clear) } }); },
      () => { setReceiptAt(at); receipt.show({ text: c.receipt.failed }); },
    );
  };

  const ask = () => {
    const text = addText.trim();
    if (!text) return;
    arbor.seedCoach?.({ prompt: `${c.bookAddPrompt}${text}`, source: "playbook-add" });
    setAddText("");
  };

  return (
    <section ref={root} id="fy-playbook" className="fy-playbook" data-testid="your-playbook" aria-labelledby="fy-playbook-title" dir={lang === "he" ? "rtl" : "ltr"}>
      <h2 className="sr-only" id="fy-playbook-title">{t("answer.playbook.title")}</h2>
      {receiptAt === "list" && <ReceiptNoteLine note={receipt.note} testId="playbook-receipt" size="sm" />}
      <div className={`fyb${rows.length === 0 ? " is-empty" : ""}`}>
        <div className="fyb-list">
          <p className="fyw-p">{c.bookLede}</p>
          {rows.length === 0 ? (
            <div className="fyb-first">
              <AreaForm art={EMPTY_ART.journal} width={168} ratio={0.62} zoom={1} />
              <p className="fy-playbook__empty" data-testid="your-playbook-empty">{t("answer.playbook.empty")}</p>
            </div>
          ) : (
            <ul className="fyb-sits">
              {rows.map((row) => {
                const j = journeyOf(row);
                const trying = !!activeAttempt(j);
                const tag = trying ? c.sitTrying : j.kept.length ? c.sitKept : "";
                // S9 FORYOU-03: the page's short name and its colour (dot, tag, the open page's edge).
                const topic = topicOf(row, lang, rows);
                return (
                  <li key={row.id} data-testid="playbook-item">
                    <button type="button" className={`fyb-sit${current?.id === row.id ? " on" : ""}`} style={{ "--fyb-c": TOPIC_COLOR_VAR[topic.color] } as React.CSSProperties}
                      data-color={topic.color} aria-current={current?.id === row.id ? "true" : undefined} onClick={() => open(row.id)}>
                      <span className="fyw-row"><i className="fyb-dot" aria-hidden="true" /><b dir="auto">{topic.name}</b>{tag && <span className={`fyb-tag${trying ? " try" : ""}`}>{tag}</span>}</span>
                      <span className="fyw-small">{c.sitTools((row.lines ?? []).length + j.kept.length)} · {c.since(fmtDayV10(row.createdAt, lang))}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="fyb-add">
            <b>{c.bookAdd}</b>
            <span className="fyw-small">{c.bookAddSub}</span>
            <label className="sr-only" htmlFor="fyb-add-input">{c.bookAddLabel}</label>
            <div className="fyw-row">
              <input id="fyb-add-input" className="fyb-input" dir="auto" value={addText} placeholder={c.bookAddLabel} onChange={(e) => setAddText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ask(); }} />
              <button type="button" className="fyw-btn" disabled={!addText.trim()} onClick={ask}>{c.bookAddGo}</button>
            </div>
          </div>
        </div>
        {current && (
          <SituationPage key={current.id} row={current} topic={topicOf(current, lang, rows)} c={c} lang={lang} name={name} t={t}
            receipt={receiptAt === "list" ? null : receipt.note} receiptAt={receiptAt}
            onWrite={(next, text, at = "journey") => write(current, next, text, at)}
            onAsk={(prompt) => arbor.seedCoach?.({ prompt, source: "playbook" })}
            onRemove={() => remove(current)} />
        )}
      </div>
    </section>
  );
}

type ReceiptSlot = "list" | "reading" | "journey";

function SituationPage({ row, topic, c, lang, name, t, receipt, receiptAt, onWrite, onAsk, onRemove }: {
  row: InsightRecord; topic: PageTopic; c: ForYouWeekCopy; lang: "en" | "he"; name: string; t: (k: string) => string;
  /** The last write's receipt, drawn in `receiptAt` (next to the control that wrote). */
  receipt: ShownReceiptNote | null; receiptAt: ReceiptSlot;
  onWrite: (next: PlaybookJourney, receipt: string, at?: ReceiptSlot) => void; onAsk: (prompt: string) => void; onRemove: () => void;
}) {
  const receiptLine = (at: ReceiptSlot) => (receiptAt === at ? <ReceiptNoteLine note={receipt} testId="playbook-receipt" size="sm" /> : null);
  const j = journeyOf(row);
  const stage = journeyStage(row, j);
  const ci = stepIndex(stage);
  const active = activeAttempt(j);
  const sugg = suggestions(row, j);
  const now = () => new Date();
  const day = (iso: string) => fmtDayV10(iso, lang);
  const [corOpen, setCorOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const correction = activeCorrection(j);
  const counts = journeyCounts(j);
  const word = (r: PlaybookReflection) => c.reflectWords[r];

  const stepSubs = [
    c.stepSubs.understand,
    stage === "choose" || stage === "empty" ? c.stepSubs.choose : active?.text ?? j.kept[j.kept.length - 1]?.text ?? c.stepSubs.choose,
    active ? c.stepSubs.tryWeek(day(active.startedAt), fmtDayV10(active.endsOn, lang)) : c.stepSubs.tryNext,
    active?.reflection ? c.stepSubs.reflectSaid(word(active.reflection).toLocaleLowerCase()) : c.stepSubs.reflectAsk,
    stage === "done" ? c.stepSubs.kept : c.stepSubs.adapt,
  ];

  const reading = correction
    ? c.readingCorrected(c.readOpts[correction])
    : counts.tried === 0
      ? c.readingNone
      : `${c.readingCounts(counts)}${counts.easier ? c.readingEasier(counts.easier) : ""}${counts.missed ? c.readingMissed(counts.missed) : ""}`;

  const words = [
    { q: row.title ?? "", d: c.wordsQuestion(day(row.createdAt)) },
    ...j.attempts.filter((a) => a.reflection && a.reflectedAt).map((a) => ({ q: "", d: c.wordsSaid(word(a.reflection!), day(a.reflectedAt!)) })),
  ];

  return (
    <article className="fyb-page" aria-labelledby={`fyb-t-${row.id}`} data-testid="playbook-page" data-stage={stage} data-color={topic.color}
      style={{ "--fyb-c": TOPIC_COLOR_VAR[topic.color] } as React.CSSProperties}>
      <div className="fyw-row fyb-head">
        <h2 className="fyb-title" id={`fyb-t-${row.id}`} dir="auto" data-testid="playbook-topic">{topic.name}</h2>
        <span className="fyw-small">{c.since(day(row.createdAt))}</span>
        <button type="button" className="fy-playbook__btn fyb-rename" data-testid="playbook-rename" aria-label={c.topicRename} aria-expanded={naming} onClick={() => setNaming((v) => !v)}><Icon name="edit" size={16} /><span className="lbl">{c.topicRename}</span></button>
        <button type="button" className="fy-playbook__btn" data-testid="playbook-ask" onClick={() => onAsk(row.title ?? "")}><Icon name="forum" size={16} />{t("answer.playbook.ask")}</button>
        <button type="button" className="fy-playbook__btn" data-testid="playbook-remove" onClick={onRemove}><Icon name="delete" size={16} />{t("answer.playbook.remove")}</button>
      </div>
      {naming && (
        <TopicEditor c={c} topic={topic} lang={lang}
          onSave={(nameText) => { setNaming(false); onWrite(renameTopic(j, nameText), c.receiptRenamed, "journey"); }}
          onColor={(color) => onWrite(recolorTopic(j, color), c.receiptRecolored, "journey")}
          onCancel={() => setNaming(false)} />
      )}
      <ol className="fyb-steps" aria-label={c.where}>
        {c.steps.map((s, i) => {
          const done = i < ci || (i === 3 && !!active?.reflection);
          return (
            <li key={s} aria-current={i === ci ? "step" : undefined} className={i === ci ? "cur" : done ? "done" : undefined}>
              <span className="fyw-row"><span className="n" aria-hidden="true">{done ? "✓" : i + 1}</span><b>{s}</b></span>
              <span className="s" dir="auto">{stepSubs[i]}</span>
            </li>
          );
        })}
      </ol>
      <div className="fyb-two fyb-rw">
        <section className="fyb-reading" aria-label={c.readingKicker}>
          <span className="fyw-ai on-dark">{c.readingKicker}</span>
          <p dir="auto">{reading}</p>
          <div className="fyw-row">
            {correction && <span className="fyw-small on-dark">{c.readCorrected}</span>}
            <button type="button" className="fyw-q on-dark" aria-expanded={correction ? undefined : corOpen}
              onClick={() => (correction ? onWrite(undoCorrection(j), c.receipt.uncorrected, "reading") : setCorOpen((v) => !v))}>
              {correction ? c.readingUndo : c.readNotRight}
            </button>
          </div>
          {corOpen && !correction && (
            <div className="fyw-row" role="group" aria-label={c.readWhatsOff}>
              {CORRECTIONS.map((k) => <button key={k} type="button" className="fyw-q on-dark" onClick={() => { setCorOpen(false); onWrite(correct(j, k, now()), c.receipt.corrected, "reading"); }}>{c.readOpts[k]}</button>)}
            </div>
          )}
        </section>
        <section className="fyb-words" aria-label={c.wordsKicker}>
          <span className="fyw-ai">{c.wordsKicker}</span>
          {words.map((w, i) => (
            <div key={i} className="fyw-col">{w.q && <span className="q" dir="auto">“{w.q}”</span>}<span className="fyw-small" dir="auto">{w.d}</span></div>
          ))}
          <span className="fyw-small">{c.wordsNote(name)}</span>
        </section>
      </div>
      {/* A correction's receipt, directly under Arbor's reading (kept off the dark panel). */}
      {receiptLine("reading")}
      <div className="fyb-two">
        <section className="fyb-tools" aria-label={c.toolsKicker}>
          <span className="fyw-hd"><i aria-hidden="true" />{c.toolsKicker}</span>
          {/* polish 2 Dec (AB-ForYou-D): each tool is a row with its kind, where it stands and its own action. */}
          <ul className="fyb-toolrows" data-testid="playbook-tools">
            {(row.lines ?? []).map((line, i) => (
              <ToolRow key={i} kind={line.field} label={t(FIELD_KEY[line.field] ?? "answer.h.try")} text={line.text} c={c} lang={lang}
                where={active && active.text === line.text ? c.toolTrying(fmtDayV10(active.endsOn, lang)) : c.toolSaved(day(row.createdAt))} />
            ))}
            {j.kept.map((k, i) => (
              <ToolRow key={`k${i}`} kind="kept" label={c.toolKept.split(" · ")[0]} text={k.text} c={c} lang={lang} where={c.toolKeptOn(day(k.at))} />
            ))}
          </ul>
          <span className="fyw-small">{c.toolsNote}</span>
        </section>
        <section className="fyb-journey" aria-label={c.steps.join(", ")} data-testid="playbook-journey">
          {stage === "choose" && sugg[0] && (
            <div className="fyw-col fyb-panel">
              <span className="fyw-ai">{j.restored ? c.suggestsRestored : c.suggests}</span>
              <b dir="auto">{sugg[0]}</b>
              <div className="fyw-row">
                <button type="button" className="fyw-btn pri" data-testid="playbook-try" onClick={() => onWrite(tryIt(j, sugg[0], now()), c.receipt.tried)}>{c.tryIt}</button>
                <button type="button" className="fyw-btn" data-testid="playbook-not-for-us" onClick={() => onWrite(notForUs(j, sugg[0], now()), c.receipt.declined)}>{c.notForUs}</button>
              </div>
              <span className="fyw-small">{c.tryNote}</span>
            </div>
          )}
          {stage === "empty" && (
            <div className="fyw-col fyb-panel">
              <b>{c.emptyT}</b>
              <span className="fyw-small">{c.emptyD}</span>
              <div className="fyw-row"><button type="button" className="fyw-btn" onClick={() => onAsk(row.title ?? "")}>{c.emptyAsk}</button></div>
            </div>
          )}
          {(stage === "try" || stage === "reflect-missed" || stage === "adapt") && active && (
            <div className="fyw-col fyb-panel">
              <div className="fyw-row">
                <span className="fyw-ai">{(active.adjusted ? c.tryingAdjusted : c.trying)(`${day(active.startedAt)} – ${fmtDayV10(active.endsOn, lang)}`)}</span>
                {stage === "try" && <button type="button" className="fyw-q" data-testid="playbook-stop" onClick={() => onWrite(stopTrying(j, now()), c.receipt.stopped)}>{c.stopTrying}</button>}
              </div>
              <b dir="auto">{active.text}</b>
              {stage === "try" && (
                <>
                  <span className="fyw-small">{c.reminderNote}</span>
                  <span className="fyw-small"><b>{c.asks(fmtDayV10(active.endsOn, lang))}</b></span>
                  <div className="fyw-row fyb-reflect" role="group" aria-label={c.asks(fmtDayV10(active.endsOn, lang))}>
                    {(["easier", "same", "harder"] as const).map((r) => (
                      <button key={r} type="button" className="fyw-btn" data-reflect={r} onClick={() => onWrite(reflect(j, r, now()), c.receipt.reflected)}>{c.reflectWords[r]}</button>
                    ))}
                    <span className="fyb-apart" aria-hidden="true" />
                    <button type="button" className="fyw-btn missed" data-reflect="did_not_happen" onClick={() => onWrite(reflect(j, "did_not_happen", now()), c.receipt.reflected)}>{c.reflectWords.did_not_happen}</button>
                  </div>
                  <span className="fyw-small">{c.reflectApart}</span>
                </>
              )}
              {(stage === "adapt" || stage === "reflect-missed") && active.reflection && (
                <AdaptPanel c={c} reflection={active.reflection} onDecide={(d) => onWrite(decide(j, d, now()), c.receipt[d === "keep" ? "kept" : d === "adjusted" ? "adjusted" : d === "aside" ? "aside" : "again"])}
                  onStop={() => onWrite(stopTrying(j, now()), c.receipt.stopped)} word={c.youSaid(word(active.reflection))} />
              )}
            </div>
          )}
          {stage === "done" && (
            <div className="fyw-col fyb-panel">
              <span className="fyw-ai">{c.keptKicker(day(j.kept[j.kept.length - 1]?.at ?? row.createdAt))}</span>
              <b dir="auto">{c.keptT(j.kept[j.kept.length - 1]?.text ?? "")}</b>
              <div className="fyw-row"><button type="button" className="fyw-btn pri" onClick={() => onWrite(nextAfterKeep(j), c.receipt.reflected)}>{c.nextSuggestion}</button></div>
            </div>
          )}
          {receiptLine("journey")}
          {j.declined.length > 0 && (
            <div className="fyw-col fyb-no">
              <span className="fyw-small">{c.noList(j.declined.map((d) => `“${d.text}”`).join(", "))}</span>
              <div className="fyw-row">{j.declined.map((d) => <button key={d.text} type="button" className="fyw-q" onClick={() => onWrite(restore(j, d.text), c.receipt.restored)}>{c.restoreNo} “{trim(d.text)}”</button>)}</div>
            </div>
          )}
          <div className="fyw-col fyb-aside">
            <span className="fyw-hd"><i aria-hidden="true" />{c.asideTitle}</span>
            {j.aside.length === 0 ? <span className="fyw-small">{c.asideEmpty}</span> : j.aside.map((a) => (
              <div key={a.text} className="fyw-row">
                <span dir="auto"><b>{a.text}</b> · {c.asideLine(day(a.at), a.why ? word(a.why) : "")}</span>
                <button type="button" className="fyw-q" onClick={() => onWrite(restore(j, a.text), c.receipt.restored)}>{c.restore}</button>
              </div>
            ))}
          </div>
          {approaches(row).length === 0 && <span className="fyw-small">{c.emptyD}</span>}
        </section>
      </div>
    </article>
  );
}

/** S9 FORYOU-03: the parent names the page and picks its colour; their question is never touched. */
function TopicEditor({ c, topic, lang, onSave, onColor, onCancel }: {
  c: ForYouWeekCopy; topic: PageTopic; lang: "en" | "he"; onSave: (name: string) => void; onColor: (color: TopicColor) => void; onCancel: () => void;
}) {
  const [text, setText] = useState(topic.name);
  const id = "fyb-topic-input";
  return (
    <div className="fyb-name" data-testid="playbook-topic-editor" dir={lang === "he" ? "rtl" : "ltr"}>
      <label className="fyw-small" htmlFor={id}>{c.topicRenameLabel}</label>
      <div className="fyw-row">
        <input id={id} className="fyb-input" dir="auto" maxLength={TOPIC_MAX} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") onSave(text); if (e.key === "Escape") onCancel(); }} />
        <button type="button" className="fyw-btn pri" data-testid="playbook-topic-save" onClick={() => onSave(text)}>{c.topicSave}</button>
        <button type="button" className="fyw-btn" onClick={onCancel}>{c.topicCancel}</button>
      </div>
      <div className="fyw-row" role="radiogroup" aria-label={c.topicColour}>
        <span className="fyw-small">{c.topicColour}</span>
        {TOPIC_COLORS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={topic.color === k} aria-label={c.topicColourName[k]} className="fyb-swatch"
            data-color={k} style={{ "--fyb-c": TOPIC_COLOR_VAR[k] } as React.CSSProperties} onClick={() => onColor(k)} />
        ))}
      </div>
      <span className="fyw-small">{c.topicNote}</span>
    </div>
  );
}

const TOOL_ICON: Record<string, string> = { todayPlan: "lightbulb", parentScript: "chat_bubble", observe: "visibility", kept: "bookmark" };

/** One tool: its kind, the line, where it stands, and its own action (Send for the words, Listen for the rest). */
function ToolRow({ kind, label, text, where, c, lang }: { kind: string; label: string; text: string; where: string; c: ForYouWeekCopy; lang: "en" | "he" }) {
  const [sent, setSent] = useState(false);
  const send = async () => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") await navigator.share({ text });
      else await navigator.clipboard?.writeText(text);
      setSent(true);
    } catch { /* the share sheet was closed: nothing was sent */ }
  };
  return (
    <li className={`fyb-tool k-${kind}`} data-tool={kind}>
      <span className="ic" aria-hidden="true"><Icon name={TOOL_ICON[kind] ?? "lightbulb"} size={16} /></span>
      <span className="fyw-col tx">
        <span className="k">{label}</span>
        <b dir="auto">{text}</b>
        <span className="w" dir="auto">{where}</span>
      </span>
      {kind === "parentScript" ? (
        <button type="button" className={`fyb-tool-go${sent ? " on" : ""}`} aria-pressed={sent} data-testid="playbook-tool-send" onClick={() => { void send(); }}>
          {sent && <Icon name="check" size={14} />}{sent ? c.toolSent : c.toolSend}
        </button>
      ) : (
        <span className="fyb-tool-go speak"><SpeakButton text={text} lang={lang} label={c.toolListen} size="sm" /></span>
      )}
    </li>
  );
}

const trim = (s: string) => (s.length > 32 ? `${s.slice(0, 31)}…` : s);

function AdaptPanel({ c, reflection, onDecide, onStop, word }: { c: ForYouWeekCopy; reflection: PlaybookReflection; onDecide: (d: "keep" | "adjusted" | "aside" | "again") => void; onStop: () => void; word: string }) {
  const prop = proposal(reflection)!;
  const choices: ("keep" | "adjusted" | "aside" | "again")[] = reflection === "did_not_happen" ? ["again"] : ["keep", "adjusted", "aside"];
  return (
    <div className="fyw-col fyb-adapt" data-testid="playbook-adapt" data-proposal={prop}>
      <span className="fyw-ai">{word}</span>
      <b>{c.propose[prop]}</b>
      <span className="fyw-small">{c.proposeD[prop]}</span>
      <div className="fyw-row">
        {choices.map((d) => <button key={d} type="button" className={d === prop ? "fyw-btn pri" : "fyw-btn"} data-decide={d} onClick={() => onDecide(d)}>{c.decide[d]}</button>)}
        {reflection === "did_not_happen" && <button type="button" className="fyw-btn" onClick={onStop}>{c.stopTrying}</button>}
      </div>
    </div>
  );
}
