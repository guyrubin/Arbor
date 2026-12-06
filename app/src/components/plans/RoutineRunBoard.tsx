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
  routineStepCount,
  toggleRoutineStep,
} from "../../lib/routineTemplates";
import type { ActionPlan, RoutineOfflineTick } from "../../types";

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
  status: "pending" | "queued" | "saved" | "failed";
  /** How it was sent: an offline step write retries as the same step write. */
  send?: Send;
  /** Wave 4: the words of each held tick a fold could not place (its step changed elsewhere). */
  lost?: string[];
};
type Send = (offline: { onQueued: () => void; onSynced: () => void; onRejected: () => void }) => Promise<void> | void;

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

export default function RoutineRunBoard({ plan, primaryProps, now, variant = "board", doneLabel, focusCurrent = false, currentAside }: {
  plan: ActionPlan;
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
  const { setRoutineRun, setRoutineRunStep, plansConfirmed } = useArbor();
  const { t, uiLang } = useLanguage();
  const online = useOnline();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  /** V15 slice B: the step this board's current-step control last marked (its Undo reverses exactly that). */
  const [marked, setMarked] = useState<{ planId: string; day: string; idx: number } | null>(null);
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
  const base: ActionPlan = live && live.status !== "failed" ? withRun(plan, live.next) : plan;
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
  const { style: stampStyle, ...stampAttrs } = primaryProps ?? {};

  const write = (next: ActionPlan, celebrates: boolean, send: Send = (offline) => setRoutineRun(next, offline), lost: string[] = []) => {
    const id = ++latest.current;
    const planId = plan.id;
    setAttempt({ id, planId, day, next, celebrates, status: "pending", send, lost });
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
    let request: Promise<void>;
    try {
      request = Promise.resolve(send({
        onQueued: () => { queued = true; settle("queued"); },
        onSynced: saved,
        onRejected: () => { settle("failed"); },
      }));
    } catch (error) { request = Promise.reject(error); }
    request.then(
      () => {
        // Kept on this phone: the receipt waits for onSynced.
        if (queued) return;
        saved();
      },
      () => {
        if (!mounted.current || latest.current !== id) return;
        setAttempt((a) => (a && a.id === id ? { ...a, status: "failed" } : a));
      },
    );
  };
  const toggle = (idx: number) => {
    if (routineIdOfPlan(plan) === null) return;
    const next = toggleRoutineStep(view, day, idx);
    if (next === view) return;
    // Celebrate only the write that finishes a day not yet celebrated anywhere.
    const finishes = !isRoutineRunComplete(view, day) && isRoutineRunComplete(next, day);
    const celebrates = finishes && !routineCelebrated(view, day);
    if (!online) {
      // B-DATA-14 (wave 4): only this step is written. The celebration waits
      // for the fold that lands the run on the server (below). Tapping a step
      // this phone already holds a tick for takes it back (null): the server's
      // value stands, so another phone's tick is never overridden.
      const mine = base.routineOfflineTicks?.[day]?.[String(idx)];
      const tick: RoutineOfflineTick | null = mine ? null : { text: steps[idx], done: !ticked.includes(idx), at: new Date(now ?? Date.now()).toISOString() };
      const ticks = { ...(base.routineOfflineTicks ?? {}), [day]: { ...(base.routineOfflineTicks?.[day] ?? {}), [String(idx)]: tick } };
      write({ ...base, routineOfflineTicks: ticks }, false, (offline) => setRoutineRunStep(base, day, idx, tick, offline));
      return;
    }
    write(celebrates ? markRoutineCelebrated(next, day) : next, celebrates);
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
    write(withRun(plan, live.next), live.celebrates && !routineCelebrated(plan, day), live.next.routineOfflineTicks ? live.send : undefined);
  };

  // V15 slice B: the current step's own control. It ticks through the same owner
  // path as the list (toggle → setRoutineRun / setRoutineRunStep), and its Undo
  // reverses that one step only while it is still ticked on this plan and day.
  const markCurrent = () => {
    if (firstOpen < 0) return;
    setMarked({ planId: plan.id, day, idx: firstOpen });
    toggle(firstOpen);
  };
  const undoable = marked && marked.planId === plan.id && marked.day === day && ticked.includes(marked.idx) && live?.status === "saved" ? marked.idx : null;
  const undoMarked = () => {
    if (undoable === null) return;
    setMarked(null);
    toggle(undoable);
  };
  const dayLabel = (() => {
    const [y, m, d] = day.split("-").map(Number);
    return fmtDayV10(new Date(y, (m || 1) - 1, d || 1), uiLang === "he" ? "he" : "en", new Date(y, (m || 1) - 1, d || 1));
  })();
  const nextOpen = firstOpen < 0 ? -1 : steps.findIndex((_, i) => i > firstOpen && !ticked.includes(i));

  const focus = variant === "focus";
  return (
    <div data-testid="routine-run-board" data-variant={focus ? "focus" : undefined} className="space-y-3">
      {focus ? (
        <ol className="nh-rf-steps" aria-label={t("elev.plans.routineRun.title")}>
          {steps.map((text, i) => {
            const on = ticked.includes(i);
            const state = on ? "done" : i === firstOpen ? "current" : "next";
            return (
              <li key={i} data-state={state}>
                <button type="button" role="switch" aria-checked={on} data-testid={`routine-run-step-${i}`} onClick={() => toggle(i)} className="nh-rf-step">
                  <span className="nh-rf-mark" aria-hidden="true">{on ? <Icon name="check" size={16} /> : i + 1}</span>
                  <span dir="auto" className="nh-rf-text">{text}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}
      {focus && firstOpen >= 0 && (
        <button type="button" data-testid="routine-run-done" className="nh-rf-done" {...stampAttrs} onClick={() => toggle(firstOpen)}>
          <Icon name="check" size={19} />{doneLabel ?? t("elev.plans.routineRun.title")}
        </button>
      )}
      {!focus && (
        <section ref={currentRef} data-testid="routine-run-current" tabIndex={-1} aria-labelledby={dayHeadingId} className="space-y-2 rounded-2xl px-4 py-3"
          style={{ background: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-rule)" }}>
          <p id={dayHeadingId} data-testid="routine-run-current-day" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.plans.routineRun.current.day", { date: dayLabel })}</p>
          {firstOpen >= 0 && (
            <>
              <p className="t-sm font-semibold" style={{ color: "var(--arbor-ink-soft)" }}>{t("elev.plans.routineRun.current.step", { n: firstOpen + 1 })}</p>
              <p data-testid="routine-run-current-text" dir="auto" className="t-lg font-semibold" style={{ color: "var(--arbor-ink)" }}>{steps[firstOpen]}</p>
              {nextOpen >= 0 && <p data-testid="routine-run-current-next" dir="auto" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.plans.routineRun.current.next", { step: steps[nextOpen] })}</p>}
              <button type="button" data-testid="routine-run-current-done" {...stampAttrs} onClick={markCurrent} disabled={pending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full px-4 t-base font-semibold"
                style={{ minBlockSize: "var(--touch-min)", border: "1px solid var(--arbor-rule)", background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", ...(stampStyle ?? {}) }}>
                <Icon name="check" size={20} />{t("elev.plans.routineRun.current.done")}
              </button>
              {currentAside?.({ index: firstOpen, text: steps[firstOpen], day })}
            </>
          )}
          {undoable !== null && (
            <button type="button" data-testid="routine-run-undo" onClick={undoMarked}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 t-sm font-semibold"
              style={{ color: "var(--arbor-clay-deep)", border: "1px solid var(--arbor-rule)" }}>
              <Icon name="undo" size={18} /><span dir="auto">{t("elev.plans.routineRun.current.undo", { step: steps[undoable] })}</span>
            </button>
          )}
        </section>
      )}
      {!focus && <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="t-base font-semibold" style={{ color: "var(--arbor-ink)" }}>{t("elev.plans.routineRun.title")}</h3>
        <p data-testid="routine-run-count" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.plans.routineRun.today", { done, left })}</p>
      </div>}
      {!focus && <ol className="space-y-2" aria-label={t("elev.plans.routineRun.title")}>
        {steps.map((text, i) => {
          const on = ticked.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                data-testid={`routine-run-step-${i}`}
                onClick={() => { setMarked(null); toggle(i); }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start t-base"
                style={{
                  minBlockSize: "var(--touch-min)",
                  background: on ? "var(--arbor-paper-deep)" : "var(--arbor-paper-elevated)",
                  border: "1px solid var(--arbor-rule)",
                  color: "var(--arbor-ink)",
                }}
              >
                {on ? (
                  <Icon name="check_circle" size={22} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-block flex-none rounded-full"
                    style={{ inlineSize: 22, blockSize: 22, border: "2px solid currentColor" }}
                  />
                )}
                <span dir="auto" className="min-w-0 flex-1" style={on ? { textDecoration: "line-through", color: "var(--arbor-muted)" } : undefined}>{text}</span>
              </button>
            </li>
          );
        })}
      </ol>}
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
