import React, { useEffect, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { goToRoute } from "../../hooks/useHashQuery";
import { fmtDayTimeV10, fmtDayV10 } from "../../lib/formatDate";
import { guidedTierOn } from "../../lib/entitlementsGuided";
import { activeAttempt, journeyOf } from "../../lib/playbookJourney";
import { savesAbout, topicInSentence, topicOf, weekFocus, type WeekFocus } from "./weekFocus";
import { routineStepsThisWeek } from "../together/routinesWeek";
import { ReceiptNoteLine, undoThen, useReceiptNote } from "../ui/Receipt";
import Icon from "../ui/Icon";
import type { ProgramPageModel } from "../../lib/programPage";
import type { InsightRecord } from "../../types";
import { FOR_YOU_WEEK_COPY, type ForYouWeekCopy } from "./forYouWeekCopy";
import { ATLAS_COPY } from "./atlas/atlasCopy";
import { EMERGENCY_HELPLINE_IDS, FIND_A_HELPLINE_URL, HELPLINE_DIRECTORY, helplineOrderFor, type HelplineEntry } from "../../safety/escalation";
import { loadAttribution } from "../../lib/attribution";
import { track } from "../../lib/analytics";

/* ════════════════════════════════════════════════════════════════════════════
   H22 (Arbor 2.0, AB-ForYou-D / AB-ForYou-Phone) — For you › This week.

   The parent's own place: Arbor's read on THEIR week (from their own taps and
   words, never from other families, never about the child), the brief (in
   Masterclasses, beside the read), a script made for them, their path, a
   private check-in, what is next for them, and the coach only with the guided
   tier. Nothing here is a generic library.
   ════════════════════════════════════════════════════════════════════════════ */

/** The week a read or a check-in belongs to: that week's Monday, local. */
export function weekId(now: Date): string {
  const back = (now.getDay() + 6) % 7;
  const m = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(m.getDate()).padStart(2, "0")}`;
}

const READ_KEY = "arbor.forYou.readSetAside";
const CHECKIN_KEY = "arbor.forYou.checkin";
type Stored<T> = { week: string } & T;
function readStored<T>(key: string, week: string): (Stored<T>) | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v && v.week === week ? v : null;
  } catch { return null; }
}
function writeStored(key: string, v: unknown | null) {
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
}

/* ── The two tabs ─────────────────────────────────────────────────────────── */

// V15 Lane A: a third view, the Atlas (`?view=atlas`); This week stays the default.
export type ForYouViewId = "week" | "playbook" | "atlas";
export function forYouViewOf(q: URLSearchParams): ForYouViewId {
  if (q.get("view") === "atlas") return "atlas";
  return q.get("view") === "playbook" ? "playbook" : "week";
}

export function ForYouViews({ view, c, count }: { view: ForYouViewId; c: ForYouWeekCopy; count: number }) {
  const go = (v: ForYouViewId) => goToRoute("masterclasses", v === "week" ? {} : { view: v });
  const atlasTab = ATLAS_COPY[c === FOR_YOU_WEEK_COPY.he ? "he" : "en"].tab;
  return (
    <div className="fyw-views" role="group" aria-label={c.views} data-testid="foryou-views">
      {/* AB-Atlas-D: This week · Atlas · Your playbook, one switch (not new tabs). */}
      <button type="button" aria-pressed={view === "week"} onClick={() => go("week")}>{c.tabWeek}</button>
      <button type="button" aria-pressed={view === "atlas"} onClick={() => go("atlas")} data-testid="foryou-view-atlas">{atlasTab}</button>
      <button type="button" aria-pressed={view === "playbook"} onClick={() => go("playbook")}>
        {c.tabBook}{count > 0 && <span className="n">{count}</span>}
      </button>
    </div>
  );
}

/* ── Arbor's read on your week ────────────────────────────────────────────── */

export interface WeekSignals {
  saved: number;
  notes: number;
  steps: number;
  program: ProgramPageModel | null;
  trying: { text: string; row: InsightRecord; endsOn: string } | null;
  focusRow: InsightRecord | null;
  /** The focus's short topic name (S9: never the raw question). */
  focus: string | null;
  /** S9 FORYOU-01: the week's ONE focus (trying page > newest saved > open question). */
  weekFocus: WeekFocus | null;
  /** The newest note this week (its day), for the dated chip. */
  newestNoteAt: string | null;
  /** Another page whose latest try the parent said was easier / harder (last three weeks). */
  eased: { name: string; own: boolean; at: string } | null;
  harder: { name: string; own: boolean; at: string } | null;
  /** Saved pages about the focus's moment. */
  savesAbout: number;
  /** When the open family question was asked (focus from the question). */
  questionAt: string | null;
}

/** The parent's own signals this week (last seven days). Never another family's, never a score. */
export function weekSignals(input: {
  now: Date; savedAnswers: readonly InsightRecord[]; behaviorLogs: readonly { timestamp: string }[];
  actionPlans: Parameters<typeof routineStepsThisWeek>[0]; program: ProgramPageModel | null;
  /** Kept for callers; the focus never falls back to the brief's title (S9 FORYOU-01). */
  briefTitle?: string | null;
  familyTopic?: { title: string; createdAt?: string } | null;
  lang?: "en" | "he";
}): WeekSignals {
  const lang = input.lang ?? "en";
  const since = input.now.getTime() - 7 * 86_400_000;
  const inWeek = (iso: string | undefined) => { const ms = Date.parse(iso ?? ""); return Number.isFinite(ms) && ms >= since && ms <= input.now.getTime(); };
  const saved = input.savedAnswers.filter((r) => inWeek(r.createdAt));
  const weekNotes = input.behaviorLogs.filter((l) => inWeek(l.timestamp));
  const newestNoteAt = weekNotes.map((l) => l.timestamp).sort().pop() ?? null;
  const steps = routineStepsThisWeek(input.actionPlans, input.now).steps;
  const focus = weekFocus({ savedAnswers: input.savedAnswers, familyTopic: input.familyTopic ?? null, lang });
  const focusRow = focus?.row ?? null;
  const active = focusRow ? activeAttempt(journeyOf(focusRow)) : null;
  const trying = focus?.source === "trying" && focusRow && active ? { text: active.text, row: focusRow, endsOn: active.endsOn } : null;
  // What the parent said about their last finished try on another page (their word, dated; never a measure of the child).
  const said = (want: "easier" | "harder") => {
    const recent = input.now.getTime() - 21 * 86_400_000;
    let best: { name: string; own: boolean; at: string } | null = null;
    for (const row of input.savedAnswers) {
      if (focusRow && row.id === focusRow.id) continue;
      const done = journeyOf(row).attempts.filter((a) => a.reflection && a.reflectedAt);
      const last = done[done.length - 1];
      if (!last || last.reflection !== want || Date.parse(last.reflectedAt!) < recent) continue;
      if (!best || last.reflectedAt! > best.at) { const t = topicOf(row, lang, input.savedAnswers); best = { name: t.name, own: t.own, at: last.reflectedAt! }; }
    }
    return best;
  };
  return {
    saved: saved.length, notes: weekNotes.length, steps,
    program: input.program?.status === "active" ? input.program : null,
    trying, focusRow, focus: focus?.topic.name ?? null, weekFocus: focus, newestNoteAt,
    eased: said("easier"), harder: said("harder"),
    savesAbout: focus && focus.source !== "question" ? savesAbout(focus, input.savedAnswers, lang).length : 0,
    questionAt: focus?.source === "question" ? input.familyTopic?.createdAt ?? null : null,
  };
}

const capFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/**
 * S9 FORYOU-02 (AB-ForYou-D): Arbor's read, at most two plain sentences from
 * the parent's own records, built on SHORT topic names (never quoted raw
 * text): what went easier or harder after a try, what they are trying or
 * saved about the focus, then "So this week is about <focus>."
 */
export function weekReadText(s: WeekSignals, c: ForYouWeekCopy, lang: "en" | "he" = "en"): string | null {
  const f = s.weekFocus;
  const fName = f ? topicInSentence(f.topic, lang) : "";
  const clauses: string[] = [];
  if (s.eased) clauses.push(c.clauseEased(s.eased.own ? topicInSentence(s.eased, lang) : s.eased.name));
  if (s.harder) clauses.push(c.clauseHarder(topicInSentence(s.harder, lang)));
  if (f && s.trying) clauses.push(c.clauseTrying(fName, fmtDayV10(s.trying.endsOn, lang)));
  else if (f && f.source === "question") clauses.push(c.clauseQuestion(fName));
  else if (f) clauses.push(c.clauseSaves(Math.max(1, s.savesAbout), fName));
  if (s.notes > 0) clauses.push(c.readNotes(s.notes));
  if (s.steps > 0) clauses.push(c.readSteps(s.steps));
  if (s.program) clauses.push(c.readProgram(s.program.name, s.program.week));
  if (clauses.length === 0) return null;
  // English: a leading derived topic is capitalised by the sentence, mid-sentence it stays lower case.
  const first = c.readJoin(capFirst(clauses[0]), clauses[1] ?? null);
  return f ? `${first} ${c.readAbout(fName)}` : first;
}

export function WeekRead({ c, name, signals, onOpenBook, lang = "en", onNotThisBrief }: {
  c: ForYouWeekCopy; name: string; signals: WeekSignals; onOpenBook: () => void; lang?: "en" | "he";
  /** S9 FORYOU-05: "Not this one" lives in this menu (the brief's row fits one line). */
  onNotThisBrief?: (() => void) | null;
}) {
  const [now] = useState(() => new Date());
  const week = weekId(now);
  const [aside, setAside] = useState<string | null>(() => readStored<{ kind: string }>(READ_KEY, week)?.kind ?? null);
  const [open, setOpen] = useState(false);
  const receipt = useReceiptNote();
  const text = weekReadText(signals, c, lang);
  const day = (iso: string) => fmtDayV10(iso, lang);
  const f = signals.weekFocus;
  // S9 FORYOU-02: each chip names its source and its day (or program week).
  const chips = [
    signals.trying ? c.chipTry(day(signals.trying.endsOn)) : null,
    f && f.source !== "question" && signals.savesAbout > 1 ? c.chipSaves(signals.savesAbout, topicInSentence(f.topic, lang)) : null,
    f && f.source === "saved" && signals.savesAbout <= 1 && f.row ? c.chipSaved(day(f.row.createdAt)) : null,
    f && f.source === "question" && signals.questionAt ? c.chipQuestion(day(signals.questionAt)) : null,
    signals.eased ? c.chipSaid(c.reflectWords.easier.toLocaleLowerCase(), day(signals.eased.at)) : null,
    signals.harder ? c.chipSaid(c.reflectWords.harder.toLocaleLowerCase(), day(signals.harder.at)) : null,
    signals.notes > 0 && signals.newestNoteAt ? (signals.notes === 1 ? c.chipNote(day(signals.newestNoteAt)) : c.chipNotes(signals.notes, day(signals.newestNoteAt))) : null,
    signals.steps > 0 ? c.chipSteps(signals.steps) : null,
    signals.program ? c.sigProgram(signals.program.name, signals.program.week) : null,
  ].filter((x): x is string => !!x);
  const setKind = (kind: string | null) => {
    setAside(kind); writeStored(READ_KEY, kind ? { week, kind } : null); setOpen(false);
  };
  const correct = (kind: keyof ForYouWeekCopy["readOpts"]) => {
    const prev = aside;
    setKind(kind);
    receipt.show({ text: c.receipt.corrected, undo: { label: c.undo, onUndo: undoThen(() => setKind(prev), receipt.clear) } });
  };
  return (
    <section className="fyw-read" aria-labelledby="fyw-read-k" data-testid="foryou-week-read">
      <span className="fyw-read-mark" aria-hidden="true"><Icon name="auto_awesome" size={20} /></span>
      <div className="fyw-col">
        <h2 className="fyw-ai" id="fyw-read-k">{c.readKicker(name)}</h2>
        <p className="fyw-read-text" dir="auto">{aside ? c.readSetAside : text ?? c.readEmpty}</p>
        <div className="fyw-from">
          {chips.length > 0 && <span className="lbl">{c.readFrom}</span>}
          {chips.map((g) => <span key={g} className="fyw-sig" dir="auto">{g}</span>)}
          <span className="never">{c.readNever}</span>
          {(text || onNotThisBrief) && !aside && <button type="button" className="fyw-q" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{c.readNotRight}</button>}
        </div>
        {signals.focusRow && f && <div className="fyw-row"><button type="button" className="fyw-q fyw-open" data-testid="foryou-read-open" onClick={onOpenBook}><span dir="auto">{c.readOpenPage(topicInSentence(f.topic, lang))}</span> ›</button></div>}
        {open && !aside && (
          <div className="fyw-off" role="group" aria-label={c.readWhatsOff}>
            <span className="lbl">{c.readWhatsOff}</span>
            {text && (Object.keys(c.readOpts) as (keyof ForYouWeekCopy["readOpts"])[]).map((k) => <button key={k} type="button" className="fyw-q on-dark" onClick={() => correct(k)}>{c.readOpts[k]}</button>)}
            {onNotThisBrief && (
              <button type="button" className="fyw-q on-dark" data-testid="academy-pick-not-this"
                onClick={() => { onNotThisBrief(); setOpen(false); receipt.show({ text: c.notThisBriefDone }); }}>{c.notThisBrief}</button>
            )}
            <span className="fyw-off-note">{c.readOnlyArbor}</span>
          </div>
        )}
        {aside && <div className="fyw-off"><span className="lbl">{c.readCorrected}</span><button type="button" className="fyw-q on-dark" onClick={() => setKind(null)}>{c.undo}</button></div>}
        <ReceiptNoteLine note={receipt.note} testId="foryou-read-receipt" size="sm" />
      </div>
    </section>
  );
}

/* ── Made for you: the script ─────────────────────────────────────────────── */

/** polish 2 Dec: the script the parent kept (its lines, and when). Device-only, like the check-in. */
const SCRIPT_KEPT_KEY = "arbor.forYou.scriptKept";
function readKept(): { text: string; at: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(SCRIPT_KEPT_KEY) || "null");
    return v && typeof v.text === "string" && typeof v.at === "string" ? v : null;
  } catch { return null; }
}

export function ScriptCard({ c, focusRow, briefTitle, focusName, compact = false, lang = "en" }: {
  c: ForYouWeekCopy; focusRow: InsightRecord | null; briefTitle: string | null;
  /** S9 FORYOU-01: the week's focus by its short name (the read's, the brief's). */
  focusName?: string | null;
  /** The phone: the short "Keep" label (AB-ForYou-Phone). */
  compact?: boolean; lang?: "en" | "he";
}) {
  const { savedAnswers = [], seedCoach } = useArbor();
  const receipt = useReceiptNote();
  // S9 FORYOU-01: the script comes from the week's focus page only, so the read,
  // the brief and the words tell one story. No lines there → Arbor offers to draft them.
  const pick = (row: InsightRecord | null) => (row?.lines ?? []).filter((l) => l.field === "parentScript").map((l) => l.text);
  const fromRow = pick(focusRow).length ? focusRow : null;
  const fromName = fromRow ? topicOf(fromRow, lang, savedAnswers).name : null;
  const lines = pick(fromRow);
  const text = lines.join("\n");
  // polish 2 Dec (AB-ForYou-D): Arbor's draft stays in pencil until the parent keeps it; Undo after.
  const [kept, setKept] = useState(() => readKept());
  const isKept = !!kept && kept.text === text && text.length > 0;
  const keep = () => {
    const prev = kept;
    const next = { text, at: new Date().toISOString() };
    setKept(next); writeStored(SCRIPT_KEPT_KEY, next);
    receipt.show({ text: c.scriptKeptReceipt, undo: { label: c.undo, onUndo: undoThen(() => { setKept(prev); writeStored(SCRIPT_KEPT_KEY, prev); }, receipt.clear) } });
  };
  const send = async () => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") { await navigator.share({ text }); receipt.show({ text: c.scriptSent }); return; }
      await navigator.clipboard?.writeText(text);
      receipt.show({ text: c.scriptCopied });
    } catch { /* the parent closed the share sheet: nothing was sent */ }
  };
  const focus = focusName ?? (focusRow ? topicOf(focusRow, lang, savedAnswers).name : null) ?? briefTitle;
  return (
    <section className={`fyw-card fyw-script${isKept ? " kept" : ""}`} aria-labelledby="fyw-script-t" data-testid="foryou-script" data-kept={isKept ? "true" : undefined}>
      <div className="fyw-row"><span className="fyw-ai">{isKept ? c.scriptKeptKicker : c.scriptKicker}</span>{fromName && <span className="fyw-small fyw-script-from" dir="auto">{c.scriptFrom(fromName)}</span>}</div>
      <h2 className="fyw-card-t" id="fyw-script-t">{c.scriptTitle}</h2>
      {lines.length > 0 ? (
        <>
          <blockquote className="fyw-quote" dir="auto">{lines.map((l, i) => <p key={i}>“{l}”</p>)}</blockquote>
          <div className="fyw-row">
            {isKept ? (
              <>
                <span className="fyw-kept" data-testid="foryou-script-kept"><Icon name="check" size={16} />{c.scriptKeptNote(fmtDayV10(kept!.at, lang))}</span>
                <button type="button" className="fyw-btn pri" onClick={() => { void send(); }}>{c.scriptSend}</button>
              </>
            ) : (
              <>
                <button type="button" className="fyw-btn pri" data-testid="foryou-script-keep" onClick={keep}>{compact ? c.scriptKeepShort : c.scriptKeep}</button>
                <button type="button" className="fyw-btn" onClick={() => { void send(); }}>{c.scriptSend}</button>
              </>
            )}
          </div>
          <span className="fyw-small">{c.scriptNever}</span>
        </>
      ) : (
        <>
          <p className="fyw-p">{c.scriptNone}</p>
          {focus && <div className="fyw-row"><button type="button" className="fyw-btn pri" onClick={() => seedCoach?.({ prompt: c.scriptDraftPrompt(focus), source: "foryou-script" })}>{c.scriptDraft}</button></div>}
        </>
      )}
      <ReceiptNoteLine note={receipt.note} testId="foryou-script-receipt" size="sm" />
    </section>
  );
}

/* ── Your path ────────────────────────────────────────────────────────────── */

export function YourPath({ c, programs, courses, programDays, onOpenPrograms, onOpenCourse }: {
  c: ForYouWeekCopy; programs: ProgramPageModel[]; courses: { done: number; total: number; next: { title: string; min: number } | null; name: string | null };
  programDays: number; onOpenPrograms: () => void; onOpenCourse: (() => void) | null;
}) {
  const empty = programs.length === 0 && courses.done === 0;
  return (
    <section className="fyw-card" aria-labelledby="fyw-path-t" data-testid="foryou-path">
      <div className="fyw-row"><h2 className="fyw-hd" id="fyw-path-t"><i aria-hidden="true" />{c.pathTitle}</h2><span className="fyw-small">{c.pathSub}</span></div>
      {programs.map((m) => (
        <div key={m.programId} className="fyw-col" style={{ gap: 8 }}>
          <div className="fyw-row"><b dir="auto">{m.name}</b><span className="fyw-small">{c.pathWeek(m.week, m.weeks)}</span></div>
          <div className="fyw-stones" role="img" aria-label={c.pathWeek(m.week, m.weeks)}>
            {Array.from({ length: m.weeks }, (_, i) => <span key={i} className={i < m.week - 1 ? "d" : i === m.week - 1 ? "n" : undefined}>{i + 1}</span>)}
          </div>
        </div>
      ))}
      {courses.done > 0 && courses.name && (
        <div className="fyw-col" style={{ gap: 6 }}>
          <div className="fyw-row"><b dir="auto">{courses.name}</b><span className="fyw-small">{c.pathCourse(courses.done, courses.total)}</span></div>
          {courses.next && <span className="fyw-small" dir="auto">{c.pathNext(courses.next.title, courses.next.min)}</span>}
        </div>
      )}
      {empty && <p className="fyw-p">{c.pathEmpty}</p>}
      <div className="fyw-row">
        {empty || programs.length > 0 ? <button type="button" className="fyw-btn" onClick={onOpenPrograms}>{c.pathOpenPrograms}</button> : null}
        {onOpenCourse && courses.next && <button type="button" className="fyw-btn" onClick={onOpenCourse}>{c.pathOpenCourse}</button>}
      </div>
      {!empty && <span className="fyw-small">{c.pathCounts(programDays, courses.done)}</span>}
    </section>
  );
}

/* ── The private check-in ─────────────────────────────────────────────────── */

type Mood = "ok" | "stretched" | "help";

/** H22 (fix): the line a parent who said "I need help" can call from the
 *  check-in itself, from the same directory and market order Safety uses
 *  (attribution market, else the UI language). The family region's first
 *  talk line (IL ער״ן 1201, NL 113, BE 1813, US 988); a region with none (an
 *  unknown market, EU-wide) falls back to its emergency number, with the
 *  by-country finder beside it. Never a foreign country's talk line. */
export type ParentHelpLine = { entry: HelplineEntry; emergency: boolean };
export function parentHelpLine(uiLang: string): ParentHelpLine {
  let market: string | null = null;
  try { market = loadAttribution()?.market ?? null; } catch { market = null; }
  const hint = market && ["il", "nl", "be"].includes(market) ? market : uiLang;
  const region = helplineOrderFor(hint)[0];
  const talk = HELPLINE_DIRECTORY.find((h) => h.region === region && !EMERGENCY_HELPLINE_IDS.has(h.id));
  if (talk) return { entry: talk, emergency: false };
  const sos = HELPLINE_DIRECTORY.find((h) => h.region === region && EMERGENCY_HELPLINE_IDS.has(h.id))
    ?? HELPLINE_DIRECTORY.find((h) => h.id === "eu_112")!;
  return { entry: sos, emergency: true };
}

/** The help state's words for the line, resolved by the caller's i18n. */
export type CheckInHelpWords = { call: string; name: string; find: string };

export function CheckIn({ c, lang, onSafety, helpLine, helpWords }: { c: ForYouWeekCopy; lang: "en" | "he"; onSafety: () => void; helpLine: ParentHelpLine; helpWords: CheckInHelpWords }) {
  const [now] = useState(() => new Date());
  const week = weekId(now);
  const [saved, setSaved] = useState<{ mood: Mood; at: string } | null>(() => readStored<{ mood: Mood; at: string }>(CHECKIN_KEY, week));
  const [breath, setBreath] = useState(false);
  useEffect(() => {
    if (!breath) return;
    const t = window.setTimeout(() => setBreath(false), 60_000);
    return () => window.clearTimeout(t);
  }, [breath]);
  const choose = (mood: Mood) => { const v = { mood, at: new Date().toISOString() }; setSaved(v); writeStored(CHECKIN_KEY, { week, ...v }); };
  const change = () => { setSaved(null); setBreath(false); writeStored(CHECKIN_KEY, null); };
  return (
    <section className="fyw-card" aria-labelledby="fyw-check-t" data-testid="foryou-checkin">
      <h2 className="fyw-hd" id="fyw-check-t"><i aria-hidden="true" />{c.checkTitle}</h2>
      {!saved ? (
        <>
          <div className="fyw-moods" role="group" aria-labelledby="fyw-check-t">
            {(["ok", "stretched", "help"] as const).map((m) => <button key={m} type="button" className={`fyw-mood${m === "help" ? " help" : ""}`} onClick={() => choose(m)}>{c.moods[m]}</button>)}
          </div>
          <span className="fyw-small">{c.checkNote}</span>
        </>
      ) : (
        <div className={`fyw-mood-done ${saved.mood}`} data-testid="foryou-checkin-saved">
          <b>{c.moodT[saved.mood]}</b>
          <span>{c.moodD[saved.mood]}</span>
          {/* H22 (fix): "I need help" puts a parent line on screen, one tap
              to call; Safety (whose fold opens on the child's crisis card) is
              the second door, never the only one. */}
          {saved.mood === "help" && (
            <div className="fyw-col" style={{ gap: 8 }}>
              <a
                className="fyw-btn pri fyw-call"
                data-testid="foryou-checkin-call"
                href={`tel:${helpLine.entry.tel}`}
                onClick={() => track("safety_helpline_tel_tap", { code: helpLine.entry.tel, from: "foryou_checkin" })}
              >
                <Icon name="call" size={18} />
                <span className="fyw-col" style={{ gap: 0, alignItems: "flex-start" }}>
                  <span>{helpWords.call}</span>
                  <span className="fyw-call-name">{helpWords.name}</span>
                </span>
              </a>
              {helpLine.emergency && (
                <a className="fyw-link" data-testid="foryou-checkin-find" href={FIND_A_HELPLINE_URL} target="_blank" rel="noopener noreferrer">
                  <Icon name="public" size={16} /> {helpWords.find}
                </a>
              )}
              <button type="button" className="fyw-btn" data-testid="foryou-checkin-safety" onClick={onSafety}>{c.safety}</button>
            </div>
          )}
          <span className="fyw-small">{c.savedForYou(fmtDayTimeV10(saved.at, lang))}</span>
          {(saved.mood === "stretched" || saved.mood === "help") && (
            <div className="fyw-breath">
              <button type="button" className="fyw-breath-go" aria-pressed={breath} aria-label={breath ? c.breathStop : c.breathStart} onClick={() => setBreath((v) => !v)}>
                <span className={breath ? "dot on" : "dot"} aria-hidden="true" />
              </button>
              <span className="fyw-col"><b>{breath ? c.breathOn : c.breathOffer}</b><span className="fyw-small">{c.breathRhythm}</span></span>
              {breath && <button type="button" className="fyw-btn" onClick={() => setBreath(false)}>{c.breathStop}</button>}
              <span className="fyw-small fyw-breath-note">{c.breathNote}</span>
            </div>
          )}
          <button type="button" className="fyw-btn" onClick={change}>{c.change}</button>
        </div>
      )}
    </section>
  );
}

/* ── Next for you, and the coach ──────────────────────────────────────────── */

export type NextItem = { day: Date; kind: string; title: string; go: () => void };

/** The day tile: "Tue 17" (EN) / "ג׳ 17" (HE), the board's lilac square. */
export function dayTile(d: Date, lang: "en" | "he"): string {
  if (lang === "he") {
    const wd = new Intl.DateTimeFormat("he-IL", { weekday: "narrow" }).format(d).replace(/^יום\s*/, "");
    return `${wd}׳ ${d.getDate()}`.replace(/׳׳/, "׳");
  }
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric" }).format(d);
}

const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

/** S9 FORYOU-06: an all-day calendar entry for one item (the web's fallback for the phone's calendar). */
export function nextItemIcs(item: Pick<NextItem, "day" | "kind" | "title">, stamp: Date = new Date()): string {
  const next = new Date(item.day.getFullYear(), item.day.getMonth(), item.day.getDate() + 1);
  const uid = `${ymd(item.day)}-${item.title.length}-${Array.from(item.title).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)}@arbor`;
  const dt = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Arbor//For you//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${uid}`, `DTSTAMP:${dt}`, `DTSTART;VALUE=DATE:${ymd(item.day)}`, `DTEND;VALUE=DATE:${ymd(next)}`,
    `SUMMARY:${icsText(item.title)}`, `DESCRIPTION:${icsText(item.kind)}`, "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

const CAL_KEY = "arbor.forYou.calAdded";
/** The day and a short hash of the title: which rows were added, never what they say. */
const calKey = (n: Pick<NextItem, "day" | "title">) => `${ymd(n.day)}|${Array.from(n.title).reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7).toString(36)}`;
function readCal(): string[] {
  try { const v = JSON.parse(localStorage.getItem(CAL_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}

export function NextForYou({ c, lang, items }: { c: ForYouWeekCopy; lang: "en" | "he"; items: NextItem[] }) {
  const [added, setAdded] = useState<string[]>(() => readCal());
  const add = (n: NextItem) => {
    try {
      const blob = new Blob([nextItemIcs(n)], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `arbor-${ymd(n.day)}.ics`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { /* no download support: nothing was added */ return; }
    const next = [...added.filter((k) => k !== calKey(n)), calKey(n)].slice(-20);
    setAdded(next); writeStored(CAL_KEY, next);
  };
  return (
    <section className="fyw-card" aria-labelledby="fyw-next-t" data-testid="foryou-next">
      <h2 className="fyw-hd" id="fyw-next-t"><i aria-hidden="true" />{c.nextTitle}</h2>
      {items.length === 0 ? <p className="fyw-p">{c.nextEmpty}</p> : (
        <ul className="fyw-next">
          {items.map((n, i) => {
            const on = added.includes(calKey(n));
            const dayLong = fmtDayV10(n.day, lang);
            return (
              <li key={i}>
                <button type="button" className="fyw-next-go" onClick={n.go}>
                  <span className="day" aria-label={dayLong}>{dayTile(n.day, lang)}</span>
                  <span className="fyw-col"><span className="k">{n.kind}</span><b dir="auto">{n.title}</b></span>
                </button>
                <button type="button" className={`fyw-cal${on ? " on" : ""}`} data-testid="foryou-next-cal" aria-pressed={on}
                  aria-label={on ? c.calAdded : c.calAdd(n.title, dayLong)} title={on ? c.calAdded : c.calAdd(n.title, dayLong)} onClick={() => add(n)}>
                  <Icon name={on ? "event_available" : "calendar_month"} size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function CoachEntry({ c, onOpen }: { c: ForYouWeekCopy; onOpen: () => void }) {
  const [on] = useState(() => guidedTierOn());
  if (!on) return null;
  return (
    <section className="fyw-card" aria-labelledby="fyw-coach-t" data-testid="foryou-coach">
      <h2 className="fyw-hd" id="fyw-coach-t"><i aria-hidden="true" />{c.coachTitle}</h2>
      <span className="fyw-small">{c.coachBody}</span>
      <button type="button" className="fyw-btn" onClick={onOpen}>{c.coachOpen}</button>
    </section>
  );
}
