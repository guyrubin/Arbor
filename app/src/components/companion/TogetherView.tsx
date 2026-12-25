import React, { useEffect, useId, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useHashQuery } from "../../hooks/useHashQuery";
import { routeHash } from "../../lib/routes";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { localized } from "../../lib/routines";
import { isRoutineRunComplete, markRoutineCelebrated, routineCelebrated, routineDayKey, routineIdOfPlan, routineRunToday, routineStepCount, routineTemplatesForAge, toggleRoutineStep } from "../../lib/routineTemplates";
import { useOnline } from "../../hooks/useSyncStatus";
import { celebrate } from "../../lib/celebrate";
import type { ActionPlan } from "../../types";
import { trackCompanionPlaceOpen } from "../../lib/kpiEvents";
import Icon from "../ui/Icon";
import { DsRoot, scrollToSection } from "../../design/primitives";
import "../moments/mychild.css";
import { useComposition } from "../../design/useComposition";
import { openFamilyTopicSheet } from "./familyTopicEvents";
import TogetherRoutines, { BAND_OF } from "./TogetherRoutines";
import { RHYTHM_SLOTS, routineSlot, type RhythmSlot } from "./togetherRhythm";
import { dayPart, type DayPart } from "./rightNowModel";
import "../together/together.css";
import TogetherFrame, { routinePlanTitle, useRoutineBoard, type TogetherCard } from "../together/TogetherFrame";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import { routineAreas, routineDaysThisWeek } from "../together/togetherFrameModel";
import { routineForm } from "../together/togetherArt";
// The question chip's phone rules (@container together) live here.
import "./companionExperience.css";
// FEAT-05: the shared question-chip rules (44px hit area, pill) live here.
import "./companionWorkspace.css";

/** The part of the day it is now, as the routine slot whose band leads the ready-made cards. */
const DAY_PART_SLOT: Readonly<Record<DayPart, RhythmSlot>> = { morning: "morning", midday: "midday", afternoon: "afternoon", evening: "evening" };

/* ════════════════════════════════════════════════════════════════════════════
   TogetherView — Together › Routines (#/practice), Arbor 2.0 (AB-Together-D).

   The shell owns the place title and the pill row (Routines · Play · Stories ·
   Programs); this screen renders the Together frame (H19: Tonight first, the
   family's routines as cards that name their areas, count what was ticked and
   offer one action, the last seven days, who runs what, Kids Studio) and,
   under it, ONE disclosure: "Start a ready-made routine", the catalog by time
   of day where "Start as a plan" lives. It is open while the family has no
   routine yet (the frame's cards are then ready-made, and say so) and folded
   once there is one. The v10.1 hero, guide, "How to read this page", the
   week line and the doors are gone: the frame carries the week, and Play and
   Stories are the shell's pills.

   Old addresses still land on the right screen: #/practice?f=games|offscreen
   opens Play, ?f=stories opens Stories (replacing the history entry, so Back
   skips the hop); #/practice?routine=<id> opens that routine's sheet.
   Nothing on this page starts a camera or microphone or writes an activity
   just because it is seen.
   ════════════════════════════════════════════════════════════════════════════ */

/** The route's declared move (surfaceContract "start-routine"): each routine card opens its start. */
const START_ROUTINE_MOVE = { "data-primary-move": "start-routine" } as const;

/** Where a former in-page filter now lives (null: it stays on Routines). */
export function togetherFilterRoute(filter: string | null): "daily-play" | "stories" | null {
  if (filter === "games" || filter === "offscreen") return "daily-play";
  if (filter === "stories") return "stories";
  return null;
}

export default function TogetherView() {
  const { childProfile } = useArbor();
  const { user, firebaseEnabled, loading } = useAuth();
  const filter = useHashQuery().get("f");
  const moved = togetherFilterRoute(filter);
  useEffect(() => {
    if (moved && typeof window !== "undefined") window.location.replace(`#${routeHash(moved)}`);
  }, [moved]);
  if (moved || !childProfile.id || (firebaseEnabled && (loading || !user))) return null;
  const ownerId = firebaseEnabled ? user!.uid : "local-sandbox";
  return <ScopedTogetherView key={JSON.stringify([ownerId, childProfile.id])} />;
}

function ScopedTogetherView() {
  const { childProfile, activeFamilyTopic, actionPlans = [] } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const composition = useComposition();
  const phone = composition === "phone";
  const ids = useId();
  const name = childProfile.name?.split(" ")[0] || t("companion.together-view.your-child");
  useEffect(() => { trackCompanionPlaceOpen("together"); }, [childProfile.id]);

  const now = new Date();
  const templates = routineTemplatesForAge(ageMonthsFromProfile(childProfile));

  // H19: the family's routines as Together cards (areas, what was ticked, one action).
  const frame = TOGETHER_FRAME_COPY[lang];
  const frameCopy = frame.card;
  const board = useRoutineBoard(lang);
  const todayKey = routineDayKey(now);
  const bandNow = BAND_OF[DAY_PART_SLOT[dayPart(now.getHours())]];
  const bandOfPlan = (p: ActionPlan) => BAND_OF[routineSlot(routineIdOfPlan(p)!)];
  const routinePlans = actionPlans
    .filter((p) => routineIdOfPlan(p) !== null)
    // The routine of this part of the day leads (by the clock alone, so a card never moves under a tick); the rest keep the day's order.
    .sort((a, b) => Number(bandOfPlan(b) === bandNow) - Number(bandOfPlan(a) === bandNow) || RHYTHM_SLOTS.indexOf(routineSlot(routineIdOfPlan(a)!)) - RHYTHM_SLOTS.indexOf(routineSlot(routineIdOfPlan(b)!)));
  const started = routinePlans.length > 0;
  // TOGETHER-09: the catalog is folded under the frame (the page reads band, cards, banner, rail);
  // "More routines", a ready-made card's "See the steps" or an address that asks for a routine opens it.
  const requestedRoutine = useHashQuery().get("routine");
  const [catalogOpen, setCatalogOpen] = useState(() => !!requestedRoutine);
  const ticker = useCardTicks();
  const catalogId = `${ids}-catalog`;
  useEffect(() => { if (requestedRoutine) setCatalogOpen(true); }, [requestedRoutine]);
  const frameCards: TogetherCard[] = started
    ? routinePlans.slice(0, 3).map((plan) => {
      const rid = routineIdOfPlan(plan);
      const template = templates.find((r) => r.id === rid);
      const view = ticker.view(plan);
      const total = routineStepCount(view);
      const ticked = new Set(routineRunToday(view, todayKey));
      const planSteps = (plan.phases ?? []).flatMap((ph) => ph.steps ?? []);
      const sched = plan.routineSchedule;
      const meta = sched?.time ?? (template ? localized(template.time, lang) : "");
      const complete = total > 0 && ticked.size >= total;
      // TOGETHER-04: the steps tick here (the same per-day run the sheet writes); offline the sheet takes the tap.
      const tick = (idx: number) => (ticker.online ? ticker.write(plan, toggleRoutineStep(view, todayKey, idx)) : board.open(plan.id));
      const allDone = () => {
        if (!ticker.online) { board.open(plan.id); return; }
        let next = view;
        for (let i = 0; i < total; i += 1) if (!ticked.has(i)) next = toggleRoutineStep(next, todayKey, i);
        ticker.write(plan, next);
      };
      return {
        key: plan.id,
        areas: routineAreas(rid === "answer" ? null : rid),
        form: routineForm(rid),
        meta,
        title: routinePlanTitle(plan, lang),
        desc: template ? localized(template.why, lang).replace(/\{name\}/g, name) : undefined,
        steps: Array.from({ length: total }, (_, i) => ({ label: template && template.steps.length === total ? localized(template.steps[i].label, lang) : planSteps[i]?.text ?? "", done: ticked.has(i) })),
        tick: {
          onTick: tick,
          line: frameCopy.stepLine(ticked.size, total),
          bar: frameCopy.stepsBar(ticked.size, total),
          failed: ticker.failed === plan.id ? frameCopy.tickFailed : null,
          open: { label: frameCopy.openSteps, onClick: () => board.open(plan.id) },
        },
        count: frameCopy.daysThisWeek(routineDaysThisWeek(view, now)),
        action: complete
          ? { label: frameCopy.doneToday, done: true, onClick: () => board.open(plan.id), testId: "together-card-routine" }
          : { label: frameCopy.allStepsDone, onClick: allDone, testId: "together-card-routine" },
      };
    })
    // Nothing started yet: three ready-made routines for this part of the day, said to be unstarted.
    : templates.filter((r) => BAND_OF[routineSlot(r.id)] === bandNow).concat(templates).filter((r, i, all) => all.indexOf(r) === i).slice(0, 3).map((r) => ({
      key: r.id,
      areas: routineAreas(r.id),
      form: routineForm(r.id),
      meta: localized(r.time, lang),
      title: localized(r.title, lang),
      desc: localized(r.why, lang).replace(/\{name\}/g, name),
      steps: r.steps.slice(0, 5).map((st) => ({ label: localized(st.label, lang), done: false })),
      count: frameCopy.notStartedYet,
      action: { label: frameCopy.seeRoutine, onClick: () => { setCatalogOpen(true); window.setTimeout(() => scrollToSection(`band-${BAND_OF[routineSlot(r.id)]}`), 0); }, testId: "together-card-routine" },
    }));


  return (
    <DsRoot composition={composition} className="ds-mychild together-v10" data-testid="together-routines-screen" dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="tg-stack" style={{ gap: phone ? 12 : 16 }}>
        {/* H19: the scene (the page's one h1), this tab's cards, Tonight, the seven days, who runs what and Kids Studio. */}
        <TogetherFrame tab="routines" cards={frameCards} lede={started ? undefined : frame.ledeRoutinesNone}
          more={templates.length > 0 ? { label: frame.more.routines, testId: "together-more-routines", onClick: () => { setCatalogOpen(true); window.setTimeout(() => scrollToSection("routines"), 0); } } : undefined}>
        {/* FEAT-05: the question line is the chip that opens the question sheet (no count, no dot). */}
        {activeFamilyTopic && <div className="companion-topic-context" data-testid="together-question-row">
          <button type="button" className="companion-topic-chip" data-testid="together-topic-chip" aria-haspopup="dialog" onClick={() => openFamilyTopicSheet()}>
            <span className="companion-topic-chip-pill"><Icon name="bookmark" size={18} className="companion-topic-chip-icon" /><span className="companion-topic-chip-text">{t("companion.together-view.your-question-stays-with-you")}<b dir="auto">{activeFamilyTopic.title}</b></span></span>
          </button>
          <span className="companion-caption">{t("companion.together-view.here-it-is-also-enough-just-to-enjoy")}</span>
        </div>}
        {/* H19: the one way to start a routine — the ready-made catalog, by time of day. */}
        {templates.length > 0 || routinePlans.some((p) => routineIdOfPlan(p) === "answer") ? (
          <details className="tg-catalog group" id="routines" data-module="together-routines" data-testid="together-catalog" open={catalogOpen} onToggle={(e) => setCatalogOpen(e.currentTarget.open)}>
            <summary className="tg-catalog-sum" aria-controls={catalogId}>
              <span className="tg-catalog-tx">
                <b id={`${catalogId}-h`}>{frame.catalog}</b>
                <span>{frame.catalogSub(templates.length)}</span>
              </span>
              <Icon name="expand_more" size={20} className="tg-catalog-chev transition group-open:rotate-180" />
            </summary>
            <div id={catalogId} className="tg-catalog-body">
              <TogetherRoutines composition={composition} headingId={`${catalogId}-h`} primaryMoveProps={START_ROUTINE_MOVE} />
            </div>
          </details>
        ) : null}
        </TogetherFrame>
        {board.node}
      </div>
    </DsRoot>
  );
}

/**
 * TOGETHER-04: a routine card's steps tick on the card. Each tap writes the
 * day's run through ArborContext.setRoutineRun (the same field and the same
 * write RoutineRunBoard makes); the card shows the tap at once and keeps it
 * only if the write lands. The write that finishes a day not yet celebrated
 * anywhere marks it and celebrates once. Offline, the caller opens the sheet,
 * whose single-step write keeps another phone's ticks safe.
 */
function useCardTicks() {
  const { setRoutineRun } = useArbor();
  const online = useOnline();
  const [pending, setPending] = useState<Record<string, ActionPlan>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const view = (plan: ActionPlan) => pending[plan.id] ?? plan;
  const write = (plan: ActionPlan, next: ActionPlan) => {
    const day = routineDayKey(new Date());
    const current = view(plan);
    if (next === current) return;
    const celebrates = !isRoutineRunComplete(current, day) && isRoutineRunComplete(next, day) && !routineCelebrated(current, day);
    const marked = celebrates ? markRoutineCelebrated(next, day) : next;
    setFailed(null);
    setPending((p) => ({ ...p, [plan.id]: marked }));
    const clear = () => setPending((p) => {
      if (p[plan.id] !== marked) return p;
      const { [plan.id]: _gone, ...rest } = p;
      return rest;
    });
    Promise.resolve(setRoutineRun?.(marked)).then(
      () => { clear(); if (celebrates) celebrate({ kind: "routine" }); },
      () => { clear(); setFailed(plan.id); },
    );
  };
  return { online, view, write, failed };
}
