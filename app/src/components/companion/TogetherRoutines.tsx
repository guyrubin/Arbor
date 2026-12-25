import React, { useEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { track } from "../../lib/analytics";
import { useHashQuery } from "../../hooks/useHashQuery";
import { routeHash } from "../../lib/routes";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { localized, type Routine } from "../../lib/routines";
import { routineDayKey, routineIdOfPlan, routineTemplatesForAge, routineToPlan } from "../../lib/routineTemplates";
import type { ActionPlan } from "../../types";
import Icon from "../ui/Icon";
import type { Composition } from "../../design/useComposition";
import RoutineRunSheet, { type RoutineStart } from "./RoutineRunSheet";
import { takeRoutineReturn } from "./routineWhy";
import { RoutineOwner } from "./routineOwner";
import { ROUTINE_SEQUENCE_COPY } from "../plans/routineSequenceCopy";
import RoutineRunBoard from "../plans/RoutineRunBoard";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { Modal } from "../ui/Modal";
import { daysLabel } from "../coach/answerModel";
import { routineSlot, todaysRhythm, type RhythmCard, type RhythmSlot } from "./togetherRhythm";
import { FITS_COPY } from "./nowV41Copy";
import { clockOf, dayPart, routineForPart } from "./rightNowModel";
import { routineForm } from "../together/togetherArt";
import { domainSoft } from "../../lib/domains/visuals";
import { routineAreas } from "../together/togetherFrameModel";
import { TOGETHER_COPY } from "../together/togetherCopy";
import "../together/together.css";

/* ════════════════════════════════════════════════════════════════════════════
   TogetherRoutines — Together › Routines, v10.1: the day map.

   Every ready-made routine offered at the child's age is drawn ONCE, as a card
   in the band of the day it belongs to (Morning · Afternoon · Evening · When
   it comes up — the production part of the day, togetherRhythm.ROUTINE_SLOT).
   A card shows the routine's steps as a small path of marks; once the routine
   is a plan, the marks ticked today fill in (the run board's own ticks).

   v4.1 Fits right now stays: the started routine of this part of the day with
   a step still open (rightNowModel.routineForPart, the same rule as Now) is
   that same card, opened in place, with its steps numbered and the one move.

   Adopt first, then run (v3 FEAT-07, unchanged): a card opens the routine's
   sheet; "Start as a plan" writes ONE plan-routine-<id>-<ms> plan and waits for
   the server; a retry rewrites the same plan id; the plan appears under
   Now › Plans. Counts only — never a share or a score.
   ════════════════════════════════════════════════════════════════════════════ */

export type Band = "morning" | "afternoon" | "evening" | "anytime";
export const BANDS: readonly Band[] = ["morning", "afternoon", "evening", "anytime"];
export const BAND_OF: Readonly<Record<RhythmSlot, Band>> = {
  morning: "morning",
  midday: "afternoon",
  afternoon: "afternoon",
  evening: "evening",
  night: "evening",
  anytime: "anytime",
};
export const BAND_ICON: Readonly<Record<Band, string>> = { morning: "wb_sunny", afternoon: "light_mode", evening: "dark_mode", anytime: "bolt" };

export default function TogetherRoutines({ composition, headingId, primaryMoveProps }: {
  composition: Composition;
  headingId?: string;
  /** The route's one move (#/practice "start-routine"), stamped on each routine card by the screen. */
  primaryMoveProps?: Record<string, string>;
}) {
  const { childProfile, actionPlans = [], startRoutinePlan } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = TOGETHER_COPY[lang];
  const phone = composition === "phone";
  const childName = childProfile.name?.split(" ")[0] || t("companion.together-view.your-child");
  const months = ageMonthsFromProfile(childProfile);
  const templates = useMemo(() => routineTemplatesForAge(months), [months]);
  const [openedState, setOpenedState] = useState<{ childId: string; routineId: string | null }>({ childId: childProfile.id, routineId: null });
  const openedId = openedState.childId === childProfile.id ? openedState.routineId : null;
  const [startState, setStartState] = useState<RoutineStart | null>(null);
  const start = startState && startState.childId === childProfile.id ? startState : null;
  const latest = useRef(0);
  // One start at a time, even for a second tap that lands before a re-render.
  const inFlight = useRef<number | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Read per render (as the day key always was); the map is not a long-lived clock face.
  const clockNow = new Date();
  const day = routineDayKey(clockNow.getTime());
  /** The stored plan started from this routine (newest first), else null. */
  const planFor = (routineId: string): ActionPlan | null => {
    // A start still on its way, or one that failed, is not "in your plan" yet.
    const unconfirmed = start && start.status !== "saved" ? start.plan.id : null;
    const stored = actionPlans.find((p) => p.id !== unconfirmed && routineIdOfPlan(p) === routineId);
    if (stored) return stored;
    return start && start.status === "saved" && start.routineId === routineId ? start.plan : null;
  };
  const rhythm = todaysRhythm(templates, planFor, day, lang);
  const fits = routineForPart(rhythm, dayPart(clockNow.getHours()));
  const opened = openedId ? templates.find((r) => r.id === openedId) ?? null : null;
  // V15 lane B2: a card expands into the routine's object; the step chosen inside it
  // writes its address (#/practice?routine=<id>&step=<n>, RoutineRunSheet), the same
  // id and context the address opens.
  const open = (routineId: string) => setOpenedState({ childId: childProfile.id, routineId });

  // v4.1: Now's Right now opens a routine by address (#/practice?routine=<id>),
  // once per child and routine; closing the sheet drops the routine from the
  // address, so Back never reopens it.
  const requestedRoutine = useHashQuery().get("routine");
  const handledRoutine = useRef<string | null>(null);
  useEffect(() => {
    if (!requestedRoutine || !templates.some((r) => r.id === requestedRoutine)) return;
    const key = `${childProfile.id}:${requestedRoutine}`;
    if (handledRoutine.current === key) return;
    handledRoutine.current = key;
    setOpenedState({ childId: childProfile.id, routineId: requestedRoutine });
  }, [requestedRoutine, templates, childProfile.id]);
  // V15 IA-04: back from a step's "why" read, the same child's marker (read
  // once, then gone) reopens that routine on the same day key and focuses its
  // current step; the step itself comes from the stored plan. Another child or
  // another day restores nothing.
  const [returnedTo, setReturnedTo] = useState<{ childId: string; routineId: string; step: number } | null>(null);
  useEffect(() => {
    const mark = takeRoutineReturn(childProfile.id, routineDayKey(Date.now()));
    if (!mark || !templates.some((r) => r.id === mark.routine)) return;
    setOpenedState({ childId: childProfile.id, routineId: mark.routine });
    setReturnedTo({ childId: childProfile.id, routineId: mark.routine, step: mark.step });
    // Mount only (per child): a consumed marker is never read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childProfile.id]);
  const closeRoutine = () => {
    setOpenedState({ childId: childProfile.id, routineId: null });
    if (typeof window !== "undefined" && window.location?.hash?.includes("routine=")) {
      window.history.replaceState(window.history.state, "", `#${routeHash("practice")}`);
      // The address readers (useHashQuery) learn the routine is gone, so asking for it again reopens it.
      try { if (typeof Event === "function") window.dispatchEvent?.(new Event("hashchange")); } catch { /* no events here */ }
    }
    setReturnedTo(null);
    // V15 lane B2: the same routine can be asked for again (a card's "Open the steps").
    handledRoutine.current = null;
  };

  const startRoutine = (routine: Routine) => {
    if (inFlight.current !== null || start?.status === "pending" || planFor(routine.id)) return;
    // A retry rewrites the failed start's plan, so the id never changes.
    const plan = start && start.routineId === routine.id && start.status === "failed"
      ? start.plan
      : routineToPlan(routine, lang, childName, Date.now());
    const id = ++latest.current;
    inFlight.current = id;
    const childId = childProfile.id;
    setStartState({ id, childId, routineId: routine.id, plan, status: "pending" });
    let request: Promise<void>;
    try { request = Promise.resolve(startRoutinePlan(plan)); } catch (error) { request = Promise.reject(error); }
    request.then(
      () => {
        if (inFlight.current === id) inFlight.current = null;
        // Counts and an id only — never the plan text.
        try { track("plan_template_start", { surface: "together", template: routine.id }); } catch { /* noop */ }
        if (!mounted.current || latest.current !== id) return;
        setStartState((s) => (s && s.id === id ? { ...s, status: "saved" } : s));
      },
      () => {
        if (inFlight.current === id) inFlight.current = null;
        if (!mounted.current || latest.current !== id) return;
        setStartState((s) => (s && s.id === id ? { ...s, status: "failed" } : s));
      },
    );
  };

  // H01: routines made from Arbor's answers ("Make it a routine",
  // plan-routine-answer-<ms>) are listed here too, with their days and time,
  // and run on the same board (RoutineRunBoard) as every routine.
  const answerRoutines = actionPlans.filter((p) => routineIdOfPlan(p) === "answer");
  const [openAnswerId, setOpenAnswerId] = useState<string | null>(null);
  const openAnswer = answerRoutines.find((p) => p.id === openAnswerId) ?? null;
  const compact = useCompactSurface();
  const AnswerSurface = compact ? Sheet : Modal;
  const scheduleLine = (plan: ActionPlan) => {
    const sched = plan.routineSchedule;
    if (!sched) return "";
    const days = daysLabel(sched.days ?? [], lang, t);
    return sched.time ? `${days}, ${sched.time}` : days;
  };
  const fromAnswers = answerRoutines.length > 0 && (
    <section className="tgb" id="band-answers" aria-labelledby={`${headingId ?? "routines"}-band-answers`} data-band="answers" data-testid="together-answer-routines">
      <div className="tgbh">
        <i className="tg" aria-hidden="true"><Icon name="forum" size={18} /></i>
        <b id={`${headingId ?? "routines"}-band-answers`} role="heading" aria-level={3}>{t("answer.routines.fromAnswers")}</b>
      </div>
      <ul className="tgg">
        {answerRoutines.map((plan) => (
          <li key={plan.id}>
            <button type="button" className="dm-c" data-answer-routine={plan.id} aria-haspopup="dialog" onClick={() => setOpenAnswerId(plan.id)}>
              <span className="nm" dir="auto">{plan.title}</span>
              {plan.routineSchedule && <span className="meta">{scheduleLine(plan)}</span>}
              <span className="go"><Icon name="play_arrow" size={14} />{t("answer.routines.open")}</span>
            </button>
          </li>
        ))}
      </ul>
      {openAnswer && (
        <AnswerSurface open onClose={() => setOpenAnswerId(null)} title={openAnswer.title}>
          <div className="companion-preview together-routine-sheet" data-testid="together-answer-routine-sheet" dir={lang === "he" ? "rtl" : "ltr"}>
            {openAnswer.routineSchedule && <p className="companion-caption">{scheduleLine(openAnswer)}</p>}
            <RoutineRunBoard plan={openAnswer} />
          </div>
        </AnswerSurface>
      )}
    </section>
  );

  if (templates.length === 0) return fromAnswers ? <div className="tg-stack" style={{ gap: 14 }} data-testid="together-routines" data-mode="answers">{fromAnswers}</div> : null;
  const cardOf = new Map<string, RhythmCard>(rhythm.map((card) => [card.routine.id, card]));
  const bandName: Record<Band, string> = { morning: copy.bandMorning, afternoon: copy.bandAfternoon, evening: copy.bandEvening, anytime: copy.bandAnytime };

  const steps = (routine: Routine, card: RhythmCard | undefined) => {
    const total = card ? card.total : routine.steps.length;
    return (
      <span className="tg-steps" role="img" aria-label={card
        ? t("companion.together-view.rhythm-steps-aria", { done: card.done.length, total: card.total })
        : copy.routineStepsAria(total)}>
        {Array.from({ length: total }, (_, i) => <i key={i} className={card?.done.includes(i) ? "d" : undefined} />)}
      </span>
    );
  };

  // The routine's picture on its area's own ground: what the card is, before a word is read.
  const face = (routine: Routine) => {
    const form = routineForm(routine.id);
    return <span className="face" data-art aria-hidden="true" style={{ background: domainSoft(routineAreas(routine.id)[0]) }}><img src={form.src} srcSet={form.srcSet} width={form.width} height={form.height} alt="" loading="lazy" decoding="async" /></span>;
  };

  const routineCard = (routine: Routine) => {
    const card = cardOf.get(routine.id);
    const title = localized(routine.title, lang);
    return (
      <button
        type="button"
        className="dm-c"
        data-routine-tile={routine.id}
        data-in-plan={card ? "true" : "false"}
        data-complete={card?.complete ? "true" : "false"}
        {...primaryMoveProps}
        aria-haspopup="dialog"
        onClick={() => open(routine.id)}
      >
        {face(routine)}
        <span className="nm" dir="auto">{title}</span>
        <span className="meta">
          {localized(routine.time, lang)}
          {!phone && card && <span className="ct" dir="auto"> · {card.nextStep ? t("companion.together-view.rhythm-next-step", { step: card.nextStep }) : t("companion.together-view.rhythm-all-done")}</span>}
        </span>
        {steps(routine, card)}
        <span className="go">
          {card ? <><Icon name="check_circle" size={14} fill={1} className="ic-in" />{t("companion.together-view.routines-in-plan")}</>
            : <><Icon name="add" size={14} />{t("companion.together-view.routines-start")}</>}
        </span>
      </button>
    );
  };

  const fitsCard = (card: RhythmCard) => {
    const { routine } = card;
    const why = localized(routine.why, lang).replace(/\{name\}/g, childName);
    const label = <span className="tg-pen"><Icon name="schedule" size={14} />{FITS_COPY[lang].label(clockOf(clockNow.getHours() * 60 + clockNow.getMinutes()))}</span>;
    const head = <>
      {face(routine)}
      <div className="mid">
        {label}
        <h3 dir="auto">{localized(routine.title, lang)}</h3>
        {!phone && <p className="why" dir="auto">{why}</p>}
        <span className="meta">{localized(routine.time, lang)}</span>
      </div>
    </>;
    return (
      <article className="dm-x" data-testid="together-fits" data-routine={routine.id}>
        {phone ? <div className="top">{head}</div> : head}
        {phone && <p className="why" dir="auto">{why}</p>}
        <ol className="stn" aria-label={t("companion.together-view.routines-preview")}>
          {routine.steps.map((step, i) => (
            <li key={step.key} data-ticked={card.done.includes(i) ? "true" : "false"}>
              <span className={card.done.includes(i) ? "tg-stn sm done" : "tg-stn sm"} aria-hidden="true">{card.done.includes(i) ? <Icon name="check" size={16} /> : i + 1}</span>
              <span dir="auto">{localized(step.label, lang)}</span>
            </li>
          ))}
        </ol>
        <div className="dm-act">
          <button type="button" className="btn primary nowrap" data-testid="together-fits-start" aria-haspopup="dialog" onClick={() => open(routine.id)}>
            <Icon name="play_arrow" size={18} />{card.done.length > 0 ? FITS_COPY[lang].continue : FITS_COPY[lang].start}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className={phone ? "tg-stack dm-pm" : "tg-stack"} style={{ gap: 14 }} data-testid="together-routines" data-mode={rhythm.length > 0 ? "rhythm" : "library"}>
      {BANDS.map((band) => {
        // The routine that fits right now opens first in its band; the rest keep the library's order.
        const inBand = templates.filter((routine) => BAND_OF[routineSlot(routine.id)] === band)
          .sort((a, b) => Number(b.id === fits?.routine.id) - Number(a.id === fits?.routine.id));
        if (inBand.length === 0) return null;
        const titleId = `${headingId ?? "routines"}-band-${band}`;
        return (
          <section key={band} className="tgb" id={`band-${band}`} aria-labelledby={titleId} data-band={band}>
            <div className="tgbh">
              <i className="tg" aria-hidden="true"><Icon name={BAND_ICON[band]} size={18} /></i>
              <b id={titleId} role="heading" aria-level={3}>{bandName[band]}</b>
              <em>{copy.bandCount(inBand.length)}</em>
            </div>
            <ul className={inBand.length === 2 ? "tgg two" : "tgg"}>
              {inBand.map((routine) => (
                fits && fits.routine.id === routine.id
                  ? <li key={routine.id} className="wide">{fitsCard(fits)}</li>
                  : <li key={routine.id}>{routineCard(routine)}</li>
              ))}
            </ul>
          </section>
        );
      })}
      {fromAnswers}
      {opened && (
        <RoutineRunSheet
          routine={opened}
          plan={planFor(opened.id)}
          start={start && start.routineId === opened.id ? start : null}
          childName={childName}
          onStart={() => startRoutine(opened)}
          onClose={closeRoutine}
          returning={returnedTo !== null && returnedTo.childId === childProfile.id && returnedTo.routineId === opened.id}
          who={<RoutineOwner childId={childProfile.id} title={localized(opened.title, lang)} fallback={ROUTINE_SEQUENCE_COPY[lang].notAssigned} />}
          returnStep={returnedTo !== null && returnedTo.childId === childProfile.id && returnedTo.routineId === opened.id ? returnedTo.step : null}
        />
      )}
    </div>
  );
}

