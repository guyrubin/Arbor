import React, { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { PendingLine, Receipt } from "../ui/Receipt";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { celebrate } from "../../lib/celebrate";
import { savedOnPhoneKey } from "../../lib/firestoreWrite";
import { useOnline } from "../../hooks/useSyncStatus";
import { fmtDayV10 } from "../../lib/formatDate";
import { localized, ROUTINES } from "../../lib/routines";
import {
  foldRoutineOfflineTicks,
  heldRoutineTicks,
  isRoutineRunComplete,
  markRoutineCelebrated,
  resetRoutineToday,
  routineCelebrated,
  routineDayKey,
  routineDaysComplete,
  routineIdOfPlan,
  routineRunToday,
  applyRoutineStep,
  routineStepCount,
  type RoutineStepRef,
  type RoutineStepResult,
} from "../../lib/routineTemplates";
import type { ActionPlan, RoutineOfflineTick } from "../../types";
import { routineSlot } from "../companion/togetherRhythm";
import { ROUTINE_SEQUENCE_COPY } from "./routineSequenceCopy";
import { compactIndices, historyDays, sequenceStates, type SequenceSelection, type StepState } from "./routineSequenceModel";
import "./routineSequence.css";

/* ════════════════════════════════════════════════════════════════════════════
   RoutineRunBoard — v3 FEAT-07: a routine plan runs again every day.

   The ONE place a routine plan's steps are ticked (on #/plans and in the
   Together routine sheet). Each tick writes `plan.routineRuns[today]` through
   ArborContext.setRoutineRun, which waits for the server: the "Saved" receipt,
   the done-for-today line and the celebration all follow a write that
   resolved, never the tap. `step.completed` is never written, so the plan
   starts fresh tomorrow. The celebration is once per day on any device: the
   write that finishes the day also stores `routineCelebratedOn`, and a day
   already marked never celebrates again (after a reload or on a second phone).

   Counts only: ticked today and still to go, and the days every step was run
   in the last two weeks. That record line reads the plan AS STORED, so it
   moves only after a write resolved. No share, no bar, no streak, no colour
   verdict.
   B-DATA-14: offline (or with no server answer in bounded time) a tick is
   kept on this phone: the board says "Saved on this phone. Sending when
   you're back online." (then "Still sending…" once reconnected), never an
   endless "Saving…"; the "Saved" receipt and the celebration wait for the
   server's acknowledgement, and a later rejection shows the retry.
   B-DATA-14 (wave 4): offline a tick writes only its own step (a merge write
   of routineOfflineTicks[day][step], ArborContext.setRoutineRunStep), never
   the whole cached plan, so a second phone's ticks survive. Back online, on a
   confirmed server read, the held ticks are folded into the day's run and
   written once (foldRoutineOfflineTicks); that write carries the celebration.
   Parent register: tokens only, logical properties, 44 px switches.
   The host passes its contract stamp (primaryProps) for the first step still
   to do; this file never names the move itself.
   V15 CC-03 (two caregivers, two tabs): every tap SETS a step to the state the
   caregiver saw it going to, named by index AND words (setRoutineStep, a
   read-modify-write of the plan as stored). Marking a done step is a no-op
   with the same receipt; a step whose words moved is refused with "This
   changed on another device; here's the current step." and the board shows
   the stored plan. Undo is offered only for this board's own mark that
   actually wrote (not a no-op) and is still on that step.
   ════════════════════════════════════════════════════════════════════════════ */

/** The host's contract stamp + primary fill (the same shape PlanTrackCard takes). */
export type RunStampProps = { style?: React.CSSProperties } & { [attr: `data-${string}`]: string };

type Attempt = {
  id: number;
  planId: string;
  day: string;
  /** The plan as this attempt writes it (only its run fields are read back). */
  next: ActionPlan;
  /** True when this write finishes today's run AND marks the day celebrated. */
  celebrates: boolean;
  /** queued: kept on this phone, not yet acknowledged (B-DATA-14). */
  status: "pending" | "queued" | "saved" | "failed" | "stale";
  /** CC-03: the stored plan's run fields when this attempt began; a snapshot that moved since wins over `next`. */
  seen: string;
  /** CC-03: a step write, retried as the same set (never rebuilt from a later view). */
  step?: { ref: RoutineStepRef; done: boolean };
  /** CC-03: the step was already in that state: same receipt, nothing written, no Undo. */
  noop?: boolean;
  /** How it was sent: an offline step write retries as the same step write. */
  send?: Send;
  /** Wave 4: the words of each held tick a fold could not place (its step changed elsewhere). */
  lost?: string[];
};
type Send = (offline: { onQueued: () => void; onSynced: () => void; onRejected: () => void }) => Promise<void | RoutineStepResult> | void;

/** CC-03: the stored plan's run fields, to tell when another device's write has arrived. */
const runKey = (plan: ActionPlan) => JSON.stringify([plan.routineRuns ?? null, plan.routineOfflineTicks ?? null, plan.routineCelebratedOn ?? null]);

/** The stored plan with an attempt's run (and celebrated day) laid over it.
 *  An offline attempt carries this phone's held ticks; a fold carries none. */
function withRun(plan: ActionPlan, from: ActionPlan): ActionPlan {
  const out: ActionPlan = { ...plan, routineRuns: from.routineRuns ?? {} };
  if (from.routineCelebratedOn) out.routineCelebratedOn = from.routineCelebratedOn;
  if (from.routineOfflineTicks) out.routineOfflineTicks = from.routineOfflineTicks;
  else delete out.routineOfflineTicks;
  return out;
}

/** The routine's title in the reader's language (the plan's title is frozen
 *  in the language it was started in); the plan's own title otherwise. */
function routineTitle(plan: ActionPlan, lang: "en" | "he"): string {
  const id = routineIdOfPlan(plan);
  const routine = id === null ? undefined : ROUTINES.find((r) => r.id === id);
  return routine ? localized(routine.title, lang) : plan.title;
}

/** V15 IA-04: what the host may hang under the current step (its quiet "why" door). */
export type RoutineCurrentStep = { index: number; text: string; day: string };
/** V15 lane B2: the step the sequence's inspector shows, with its state on the day it shows. */
export type RoutineSelectedStep = RoutineCurrentStep & { state: StepState };

export default function RoutineRunBoard({ plan, primaryProps, now, variant = "board", doneLabel, focusCurrent = false, currentAside, header = false, who, selection, onSelect, stepAside }: {
  plan: ActionPlan;
  /** V15 lane B2: the object's day/instance header (part of day, template time, steps, date, who). */
  header?: boolean;
  /** V15 lane B2: who runs it, when the host has a record of that (else "Not assigned"). */
  who?: React.ReactNode;
  /** V15 lane B2: the selected step and the day the sequence shows (host-held, e.g. in the address); absent → board-held. */
  selection?: SequenceSelection;
  onSelect?: (next: SequenceSelection) => void;
  /** V15 lane B2: the host's doors for a selected step that is not the step now (its why read, Ask). */
  stepAside?: (step: RoutineSelectedStep) => React.ReactNode;
  /** V15 IA-04: move focus to the current-step block once, on mount (a return only, never a normal open). */
  focusCurrent?: boolean;
  /** V15 IA-04: a quiet secondary control under the current step (the host's "why" door). */
  currentAside?: (current: RoutineCurrentStep) => React.ReactNode;
  primaryProps?: RunStampProps;
  /** JOURNEY-11: "focus" is Now's routine focus card — the steps as done, current and next,
   *  and ONE filled Done that ticks the current step (it carries the host's stamp). */
  variant?: "board" | "focus";
  doneLabel?: string;
  /** The clock (ms); the local day decides which run is today's. */
  now?: number;
}) {
  const { setRoutineRun, setRoutineRunStep, setRoutineStep, plansConfirmed } = useArbor();
  const { t, uiLang } = useLanguage();
  const online = useOnline();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  /** V15 slice B: the step this board's current-step control last marked (its Undo reverses exactly that). */
  const [marked, setMarked] = useState<{ planId: string; day: string; idx: number; text: string; attempt: number } | null>(null);
  /** V15 lane B2: the selection when no host holds it, and the sequence's compact/full state. */
  const [ownSelection, setOwnSelection] = useState<SequenceSelection>({ step: null, day: null });
  const [collapsed, setCollapsed] = useState(false);
  const paneId = useId();
  const dayHeadingId = useId();
  const currentRef = useRef<HTMLElement | null>(null);
  // V15 IA-04: back from a "why" read, focus lands on the step the parent left,
  // once. The dialog stack places its own focus in a microtask after the
  // sheet registers, and a re-registration (StrictMode's effect replay) blurs
  // whatever was inside, so the focus waits one task (after that reconcile)
  // and a cleared timer is retried, never marked done.
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!focusCurrent || focusedOnce.current) return;
    const timer = setTimeout(() => {
      focusedOnce.current = true;
      currentRef.current?.focus({ preventScroll: false });
    }, 0);
    return () => clearTimeout(timer);
  }, [focusCurrent]);
  const latest = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const day = routineDayKey(now ?? Date.now());
  const live = attempt && attempt.planId === plan.id && attempt.day === day ? attempt : null;
  const pending = live?.status === "pending";
  // Today's run as this board last wrote it (on its way, or accepted by the
  // server) so a second tap never builds on a snapshot that has not caught up;
  // after a failed write, the plan as stored. Ticks this phone holds from
  // offline are laid over the run (B-DATA-14).
  // CC-03: once the stored plan moved since the attempt began (another tab or
  // device, or this write landing), the stored plan wins; a stale refusal
  // always shows the stored plan.
  const seen = runKey(plan);
  const base: ActionPlan = live && live.status !== "failed" && live.status !== "stale" && live.seen === seen ? withRun(plan, live.next) : plan;
  const view: ActionPlan = foldRoutineOfflineTicks(base).plan;
  const held = heldRoutineTicks(base) > 0;
  // The record as persisted: the stored plan, or this board's write once the
  // server accepted it, never a write still on its way.
  const stored: ActionPlan = live?.status === "saved" ? view : plan;
  const steps = (plan.phases ?? []).flatMap((ph) => (ph.steps ?? []).map((s) => s.text));
  const ticked = routineRunToday(view, day);
  const total = routineStepCount(plan);
  const done = ticked.length;
  const left = Math.max(0, total - done);
  const complete = isRoutineRunComplete(view, day);
  const days = routineDaysComplete(stored, day);
  const title = routineTitle(plan, uiLang === "he" ? "he" : "en");
  const firstOpen = steps.findIndex((_, i) => !ticked.includes(i));
  // The hero owns its colours (white on the dark current-step hero, V16): the
  // host keeps its contract stamp (data attributes) but never repaints the button.
  const { style: _hostStyle, ...stampAttrs } = primaryProps ?? {};
  void _hostStyle;

  const write = (next: ActionPlan, celebrates: boolean, send: Send = (offline) => setRoutineRun(next, offline), lost: string[] = [], step?: Attempt["step"]) => {
    const id = ++latest.current;
    const planId = plan.id;
    setAttempt({ id, planId, day, next, celebrates, status: "pending", send, lost, seen, step });
    const settle = (status: Attempt["status"]) => {
      if (!mounted.current || latest.current !== id) return false;
      setAttempt((a) => (a && a.id === id ? { ...a, status } : a));
      return true;
    };
    let queued = false;
    const saved = () => {
      // Persisted with the day marked: the one moment for this day.
      if (settle("saved") && celebrates) celebrate({ kind: "routine" });
    };
    let request: Promise<void | RoutineStepResult>;
    try {
      request = Promise.resolve(send({
        onQueued: () => { queued = true; settle("queued"); },
        onSynced: saved,
        onRejected: () => { settle("failed"); },
      }));
    } catch (error) { request = Promise.reject(error); }
    request.then(
      (result) => {
        // Kept on this phone: the receipt waits for onSynced.
        if (queued) return;
        if (result && typeof result === "object" && "outcome" in result) {
          if (!mounted.current || latest.current !== id) return;
          if (result.outcome === "stale") { settle("stale"); return; }
          // The owner's answer from the plan as stored: what it wrote and whether it finished the day.
          setAttempt((a) => (a && a.id === id ? { ...a, next: result.outcome === "set" ? result.plan : a.next, celebrates: result.celebrates, noop: result.outcome === "noop" } : a));
          if (settle("saved") && result.celebrates) celebrate({ kind: "routine" });
          return;
        }
        saved();
      },
      () => {
        if (!mounted.current || latest.current !== id) return;
        setAttempt((a) => (a && a.id === id ? { ...a, status: "failed" } : a));
      },
    );
  };
  /** CC-03: set step `idx` (as this board shows it) done or not done. Never a toggle. */
  const setStep = (idx: number, done: boolean, text: string | undefined = steps[idx]): number | null => {
    if (routineIdOfPlan(plan) === null || text === undefined) return null;
    const ref: RoutineStepRef = { idx, text };
    if (!online) {
      // B-DATA-14 (wave 4): only this step is written. The celebration waits
      // for the fold that lands the run on the server (below). Setting a step
      // back to what the server holds takes this phone's held tick back (null):
      // the server's value stands, so another phone's tick is never overridden.
      const mine = base.routineOfflineTicks?.[day]?.[String(idx)];
      if (mine && mine.text === text && mine.done === done) return null;
      const tick: RoutineOfflineTick | null = mine ? null : { text, done, at: new Date(now ?? Date.now()).toISOString() };
      if (!mine && ticked.includes(idx) === done) return null;
      const ticks = { ...(base.routineOfflineTicks ?? {}), [day]: { ...(base.routineOfflineTicks?.[day] ?? {}), [String(idx)]: tick } };
      write({ ...base, routineOfflineTicks: ticks }, false, (offline) => setRoutineRunStep(base, day, idx, tick, offline));
      return latest.current;
    }
    const local = applyRoutineStep(view, day, ref, done);
    const next = local.outcome === "set" ? local.plan : view;
    write(next, local.celebrates, (offline) => setRoutineStep(view, day, ref, done, offline), [], { ref, done });
    return latest.current;
  };
  // B-DATA-14 (wave 4): back online on a confirmed read, the ticks the plan
  // holds from offline are folded into its runs and written once (the field
  // goes). A write still on its way folds after it settles.
  const folded = useRef<string | null>(null);
  const liveStatus = live?.status;
  useEffect(() => {
    if (!online || !plansConfirmed || !plan.routineOfflineTicks || routineIdOfPlan(plan) === null || liveStatus === "pending") return;
    const key = JSON.stringify([plan.id, plan.routineOfflineTicks]);
    if (folded.current === key) return;
    folded.current = key;
    const { plan: next, lost } = foldRoutineOfflineTicks(plan);
    const celebrates = isRoutineRunComplete(next, day) && !routineCelebrated(plan, day);
    const marked = celebrates ? markRoutineCelebrated(next, day) : next;
    write(marked, celebrates, (offline) => setRoutineRun(marked, offline), lost);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, plansConfirmed, plan, liveStatus, day]);
  const reset = () => {
    if (routineIdOfPlan(plan) === null) return;
    setMarked(null);
    write(resetRoutineToday(view, day), false);
  };
  const retry = () => {
    if (!live || live.status !== "failed") return;
    // CC-03: a step write retries as the same set, against the plan as stored then.
    if (live.step) { setStep(live.step.ref.idx, live.step.done, live.step.ref.text); return; }
    write(withRun(plan, live.next), live.celebrates && !routineCelebrated(plan, day), live.next.routineOfflineTicks ? live.send : undefined);
  };

  // V15 slice B: the current step's own control. It sets the step done through
  // the same owner path as the list (setRoutineStep / setRoutineRunStep), and
  // its Undo sets that one step not done only while this board's own mark is
  // the last write here, actually wrote (CC-03: not a no-op over another
  // caregiver's tick), and the step still has the same words and is still done.
  const markCurrent = () => {
    if (firstOpen < 0) return;
    const text = steps[firstOpen];
    const attemptId = setStep(firstOpen, true, text);
    setMarked(attemptId === null ? null : { planId: plan.id, day, idx: firstOpen, text, attempt: attemptId });
  };
  const undoable = marked && marked.planId === plan.id && marked.day === day && live?.id === marked.attempt && live.status === "saved" && !live.noop
    && steps[marked.idx] === marked.text && ticked.includes(marked.idx) ? marked.idx : null;
  const undoMarked = () => {
    if (undoable === null || !marked) return;
    const { idx, text } = marked;
    setMarked(null);
    setStep(idx, false, text);
  };
  const dayLabel = (() => {
    const [y, m, d] = day.split("-").map(Number);
    return fmtDayV10(new Date(y, (m || 1) - 1, d || 1), uiLang === "he" ? "he" : "en", new Date(y, (m || 1) - 1, d || 1));
  })();
  const nextOpen = firstOpen < 0 ? -1 : steps.findIndex((_, i) => i > firstOpen && !ticked.includes(i));

  const focus = variant === "focus";

  // ── V15 lane B2: the routine as a sequence object ─────────────────────────
  // Every state below reads the board's own view of today (the same ticks the
  // list always drew) or, for an earlier day, the plan AS STORED. The strip is
  // drawn only when the record reaches an earlier day.
  const lang = uiLang === "he" ? "he" : "en";
  const sq = ROUTINE_SEQUENCE_COPY[lang];
  const routineId = routineIdOfPlan(plan);
  const template = routineId === null ? undefined : ROUTINES.find((r) => r.id === routineId);
  const history = focus ? [] : historyDays(stored, day);
  const sel = selection ?? ownSelection;
  const viewDay = sel.day && sel.day !== day && history.some((h) => h.day === sel.day && h.marks !== null) ? sel.day : day;
  const today = viewDay === day;
  const viewMarks = today ? ticked : routineRunToday(stored, viewDay);
  const states = sequenceStates(steps.length, viewMarks, today);
  const selStep = sel.step !== null && sel.step >= 0 && sel.step < steps.length ? sel.step : null;
  // Today, the step now (or no choice) is shown by the current-step block itself.
  const showCurrent = today && (selStep === null || selStep === firstOpen || (firstOpen < 0 && selStep === null));
  const picked = selStep ?? (today && firstOpen >= 0 ? firstOpen : null);
  const shown = collapsed ? compactIndices(states) : steps.map((_, i) => i);
  const select = (next: SequenceSelection) => {
    if (onSelect) onSelect(next); else setOwnSelection(next);
    // On a phone the inspector sits above the sequence: bring it into view (no smooth scroll under reduced motion).
    try {
      const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (typeof window !== "undefined") window.requestAnimationFrame?.(() => currentRef.current?.scrollIntoView?.({ block: "nearest", behavior: reduce ? "auto" : "smooth" }));
    } catch { /* no layout here */ }
  };
  const pick = (i: number) => select({ step: today && i === firstOpen ? null : i, day: today ? null : viewDay });
  const dateOf = (key: string, withToday = false) => {
    const [y, m, d] = key.split("-").map(Number);
    const at = new Date(y, (m || 1) - 1, d || 1);
    const [ty, tm, td] = day.split("-").map(Number);
    return fmtDayV10(at, lang, withToday ? at : new Date(ty, (tm || 1) - 1, td || 1));
  };
  const viewLabel = today ? dayLabel : dateOf(viewDay);
  const stateWord = (st: StepState) => (today
    ? st === "done" ? sq.state.done : st === "current" ? sq.state.current : sq.state.upcoming
    : st === "done" ? sq.state.doneThen : sq.state.unmarkedThen);
  const partOfDay = template ? sq.part[routineSlot(template.id)] : null;
  const templateTime = template ? localized(template.time, lang) : plan.routineSchedule?.time ?? null;
  // DS-Spec › status: the hero's one save word. Never "Saved" before the server answered;
  // a tick held on this phone is still on its way (Saving), a rejected one Didn't save.
  const heroState: "none" | "pend" | "ack" | "fail" = live?.status === "failed" ? "fail"
    : pending || live?.status === "queued" || (!live && held) ? "pend"
    : live?.status === "saved" || complete ? "ack"
    : "none";
  return (
    <div data-testid="routine-run-board" data-variant={focus ? "focus" : undefined} className={focus ? "space-y-3" : "rs space-y-3"}>
      {focus ? (
        <ol className="nh-rf-steps" aria-label={t("elev.plans.routineRun.title")}>
          {steps.map((text, i) => {
            const on = ticked.includes(i);
            const state = on ? "done" : i === firstOpen ? "current" : "next";
            return (
              <li key={i} data-state={state}>
                <button type="button" role="switch" aria-checked={on} data-testid={`routine-run-step-${i}`} onClick={() => setStep(i, !on)} className="nh-rf-step">
                  <span className="nh-rf-mark" aria-hidden="true">{on ? <Icon name="check" size={16} /> : i + 1}</span>
                  <span dir="auto" className="nh-rf-text">{text}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}
      {focus && firstOpen >= 0 && (
        <button type="button" data-testid="routine-run-done" className="nh-rf-done" {...stampAttrs} onClick={() => setStep(firstOpen, true)}>
          <Icon name="check" size={19} />{doneLabel ?? t("elev.plans.routineRun.title")}
        </button>
      )}
      {!focus && header && (
        <header className="rs-head" data-testid="routine-seq-head">
          <p className="rs-meta" data-testid="routine-seq-meta">{sq.meta(partOfDay, templateTime, total)}</p>
          <dl className="rs-facts">
            <div className="rs-fact"><dt><Icon name="today" size={16} /><span className="sr-only">{sq.date}</span></dt><dd data-testid="routine-seq-date">{t("elev.plans.routineRun.current.day", { date: dayLabel })}</dd></div>
            <div className="rs-fact"><dt><Icon name="person" size={16} /><span>{sq.who}</span></dt><dd data-testid="routine-seq-who">{who ?? sq.notAssigned}</dd></div>
          </dl>
        </header>
      )}
      {!focus && history.length > 0 && (
        <nav className="rs-days" aria-label={sq.lookBack} data-testid="routine-seq-days">
          <div className="rs-days-head"><b>{sq.lookBack}</b><span>{sq.lookBackNote}</span></div>
          <ol className="rs-days-row">
            {history.map((h) => {
              const [y, m, d] = h.day.split("-").map(Number);
              const at = new Date(y, (m || 1) - 1, d || 1);
              let wd = "";
              try { wd = at.toLocaleDateString(lang === "he" ? "he-IL" : "en-GB", { weekday: "short" }); } catch { /* no Intl */ }
              const on = h.day === viewDay;
              return (
                <li key={h.day}>
                  <button type="button" className="rs-day" data-testid={`routine-seq-day-${h.day}`} aria-pressed={on} disabled={h.marks === null}
                    aria-label={sq.dayAria(h.isToday ? dayLabel : dateOf(h.day), h.marks === null ? null : h.marks.length)}
                    onClick={() => select({ step: selStep, day: h.isToday ? null : h.day })}>
                    <span className="rs-day-wd" aria-hidden="true">{wd}</span>
                    <span className="rs-day-n" aria-hidden="true">{d}</span>
                    <span className="rs-day-dots" aria-hidden="true">
                      {h.marks === null ? <i className="none" /> : steps.map((_, i) => <i key={i} className={h.marks!.includes(i) ? "d" : undefined} />)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      {!focus && <div className="rs-grid" data-view={today ? "today" : "past"}>
      <div className="rs-pane" id={paneId}>
      {showCurrent && (
        /* AB-Routine-Phone › Now first: the step you're on is the screen's one dark hero —
           "Now · step n of m" and the day, the step in display type, what follows, the
           step segments, ONE big control and the save state in the four honest words. */
        <section ref={currentRef} data-testid="routine-run-current" tabIndex={-1} aria-labelledby={dayHeadingId} className="rs-current" data-state={firstOpen < 0 ? "done" : "now"}>
          <div className="rs-now-top">
            {firstOpen >= 0 && <p data-testid="routine-run-current-step" className="rs-now-eb">{t("elev.plans.routineRun.current.step", { n: firstOpen + 1, m: steps.length })}</p>}
            <p id={dayHeadingId} data-testid="routine-run-current-day" className="rs-now-day">{t("elev.plans.routineRun.current.day", { date: dayLabel })}</p>
          </div>
          {firstOpen >= 0
            ? <p data-testid="routine-run-current-text" dir="auto" className="rs-now-title">{steps[firstOpen]}</p>
            : <p data-testid="routine-run-current-all" className="rs-now-title">{sq.allDone(steps.length)}</p>}
          {firstOpen >= 0 && nextOpen >= 0 && <p data-testid="routine-run-current-next" dir="auto" className="rs-now-sub">{t("elev.plans.routineRun.current.next", { step: steps[nextOpen] })}</p>}
          {steps.length > 1 && (
            <span className="rs-now-segs" role="img" aria-label={sq.segments(done, steps.length)} data-testid="routine-run-current-segs">
              {steps.map((_, i) => <i key={i} className={ticked.includes(i) ? "d" : i === firstOpen ? "n" : undefined} />)}
            </span>
          )}
          {firstOpen >= 0 && (
            <>
              <button type="button" data-testid="routine-run-current-done" {...stampAttrs} onClick={markCurrent} disabled={pending}
                className="rs-now-go" style={{ minBlockSize: "var(--touch-min)" }}>
                <Icon name="check" size={20} /><span dir="auto">{t("elev.plans.routineRun.current.done", { step: steps[firstOpen] })}</span>
              </button>
              {currentAside?.({ index: firstOpen, text: steps[firstOpen], day })}
            </>
          )}
          <div className="rs-now-state" role="status" data-testid="routine-run-current-state">
            <span className="arbor-status" data-state={heroState}>{sq.status[heroState]}</span>
            {undoable !== null && (
              <button type="button" data-testid="routine-run-undo" onClick={undoMarked} className="rs-now-undo">
                <Icon name="undo" size={18} /><span dir="auto">{t("elev.plans.routineRun.current.undo", { step: steps[undoable] })}</span>
              </button>
            )}
          </div>
        </section>
      )}
      {!showCurrent && (
        <section ref={currentRef} data-testid="routine-seq-inspector" tabIndex={-1} aria-labelledby={`${paneId}-h`} className="rs-insp" data-state={picked === null ? undefined : states[picked]}>
          <p className="rs-eyebrow">{today ? t("elev.plans.routineRun.current.day", { date: dayLabel }) : viewLabel}{picked !== null && <> · {sq.stepOf(picked + 1, steps.length)}</>}</p>
          {picked !== null ? (
            <>
              <h3 id={`${paneId}-h`} dir="auto" className="rs-insp-text" data-testid="routine-seq-inspector-text">{steps[picked]}</h3>
              <p className="rs-pill" data-state={states[picked]} data-testid="routine-seq-inspector-state">
                <Icon name={states[picked] === "done" ? "check_circle" : "radio_button_unchecked"} size={16} />{stateWord(states[picked])}
              </p>
              {today && (
                <button type="button" data-testid="routine-seq-inspector-act" className="rs-act" disabled={pending}
                  onClick={() => { setMarked(null); setStep(picked, states[picked] !== "done"); }}>
                  <Icon name={states[picked] === "done" ? "undo" : "check"} size={20} />{states[picked] === "done" ? sq.unmark : sq.markEarly}
                </button>
              )}
              {!today && <p className="rs-note" data-testid="routine-seq-readonly"><Icon name="lock" size={16} />{sq.readOnly}</p>}
              {stepAside?.({ index: picked, text: steps[picked], day: viewDay, state: states[picked] })}
            </>
          ) : (
            <>
              <h3 id={`${paneId}-h`} className="rs-insp-text">{sq.daySummary(viewMarks.length, Math.max(0, total - viewMarks.length))}</h3>
              <p className="rs-note" data-testid="routine-seq-readonly"><Icon name="lock" size={16} />{sq.readOnly}</p>
            </>
          )}
          <div className="rs-insp-back">
            {today && firstOpen >= 0 && (
              <button type="button" className="rs-link" data-testid="routine-seq-back-now" onClick={() => select({ step: null, day: null })}>
                <Icon name="keyboard_return" size={18} className="rs-flip" />{sq.backToNow}
              </button>
            )}
            {!today && (
              <button type="button" className="rs-link" data-testid="routine-seq-back-today" onClick={() => select({ step: selStep, day: null })}>
                <Icon name="today" size={18} />{sq.backToToday}
              </button>
            )}
          </div>
        </section>
      )}
      </div>
      <section className="rs-seq" aria-labelledby={`${paneId}-seq`} data-collapsed={collapsed ? "true" : "false"}>
        <div className="rs-seq-head flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 id={`${paneId}-seq`} className="t-base font-semibold" style={{ color: "var(--arbor-ink)" }}>{today ? t("elev.plans.routineRun.title") : sq.stepsOn(viewLabel)}</h3>
          {today
            ? <p data-testid="routine-run-count" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.plans.routineRun.today", { done, left })}</p>
            : <p data-testid="routine-seq-day-count" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{sq.daySummary(viewMarks.length, Math.max(0, total - viewMarks.length))}</p>}
        </div>
        <ol className="rs-nodes" aria-label={t("elev.plans.routineRun.title")}>
          {shown.map((i) => {
            const text = steps[i];
            const st = states[i];
            const on = st === "done";
            const chosen = picked === i;
            const badge = <span className="rs-badge" aria-hidden="true">{on ? <Icon name="check" size={18} /> : String(i + 1).padStart(2, "0")}</span>;
            return (
              <li key={i} className="rs-node" data-state={st} data-selected={chosen ? "true" : undefined} data-testid={`routine-seq-node-${i}`}>
                {today ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    data-testid={`routine-run-step-${i}`}
                    aria-label={text}
                    onClick={() => { setMarked(null); setStep(i, !on); }}
                    className="rs-mark"
                    style={{ minBlockSize: "var(--touch-min)", minInlineSize: "var(--touch-min)" }}
                  >{badge}</button>
                ) : <span className="rs-mark">{badge}</span>}
                <button type="button" className="rs-pick" aria-pressed={chosen} aria-controls={paneId} data-testid={`routine-seq-pick-${i}`} onClick={() => pick(i)}>
                  <span className="rs-pick-body">
                    <span dir="auto" className="rs-step">{text}</span>
                    <span className="rs-state">{stateWord(st)}</span>
                  </span>
                  <Icon name="chevron_right" size={20} className="rs-chev rtl:-scale-x-100" />
                </button>
              </li>
            );
          })}
        </ol>
        {steps.length > 2 && (
          <button type="button" className="rs-link rs-fold" data-testid="routine-seq-fold" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            <Icon name={collapsed ? "expand_more" : "expand_less"} size={18} />{collapsed ? sq.showAll(steps.length) : sq.showLess}
          </button>
        )}
      </section>
      </div>}
      {days > 0 && (
        <p data-testid="routine-run-days" className="t-sm" style={{ color: "var(--arbor-muted)" }}>
          {days === 1 ? t("elev.plans.routineRun.days.one") : t("elev.plans.routineRun.days", { n: days })}
        </p>
      )}
      <PendingLine active={pending} testId="routine-run-pending">{t("elev.plans.routineRun.saving")}</PendingLine>
      {(live?.status === "queued" || (!live && held)) && (
        <Receipt testId="routine-run-queued" size="sm">{t(savedOnPhoneKey(online))}</Receipt>
      )}
      {live?.status === "saved" && (
        <Receipt testId="routine-run-saved" size="sm">
          {complete ? t("elev.plans.routineRun.doneToday", { routine: title }) : t("elev.plans.routineRun.saved")}
        </Receipt>
      )}
      {complete && (!live || live.status === "failed" || live.status === "queued") && (
        <p data-testid="routine-run-done-today" className="t-sm" style={{ color: "var(--arbor-ink-soft)" }}>
          {t("elev.plans.routineRun.doneToday", { routine: title })}
        </p>
      )}
      {!!live?.lost?.length && live.status === "saved" && (
        <div role="alert" data-testid="routine-run-lost" className="t-sm" style={{ color: "var(--arbor-ink-soft)" }}>
          {live.lost.map((step, n) => <p key={n} dir="auto">{t("elev.closeloop.routines.lostStep", { step })}</p>)}
        </div>
      )}
      {live?.status === "stale" && (
        <p role="status" data-testid="routine-run-stale" className="t-sm" style={{ color: "var(--arbor-ink-soft)" }}>{t("elev.plans.routineRun.stale")}</p>
      )}
      {live?.status === "failed" && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="alert" data-testid="routine-run-failed" className="t-sm" style={{ color: "var(--arbor-ink)" }}>{t("elev.plans.routineRun.failed")}</p>
          <button
            type="button"
            data-testid="routine-run-retry"
            onClick={retry}
            className="inline-flex min-h-11 items-center rounded-full px-3 t-sm font-semibold"
            style={{ color: "var(--arbor-clay-deep)", border: "1px solid var(--arbor-rule)" }}
          >
            {t("elev.plans.routineRun.retry")}
          </button>
        </div>
      )}
      {done > 0 && (
        <button
          type="button"
          data-testid="routine-run-reset"
          onClick={reset}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 t-sm font-semibold"
          style={{ color: "var(--arbor-clay-deep)", border: "1px solid var(--arbor-rule)" }}
        >
          <Icon name="restart_alt" size={18} />
          {t("elev.plans.routineRun.reset")}
        </button>
      )}
    </div>
  );
}
