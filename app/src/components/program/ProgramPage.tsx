import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { useLanguage } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { useObservations } from "../../hooks/useObservations";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import { routeHash } from "../../lib/routes";
import { ShelfGlyph } from "../ui/ShelfGlyph";
import { ageMonthsOf } from "../../lib/age/forChild";
import { formatAgeMonths } from "../../lib/age/format";
import type { SleepLogEntry } from "../../types";
import { GUIDED_TIER_COACH, guidedTierOn } from "../../lib/entitlementsGuided";
import CoachSessions, { agreeToTry, type CoachSessionDoc } from "./CoachSessions";
import FamilyGoals from "./FamilyGoals";
import ProgramKidWorldDoor from "./ProgramKidWorldDoor";
import { programKidWorldDoor } from "./programKidWorld";
import ProgramRunNow, { EnrolmentWriteLine, trackEnrolmentWrite, type EnrolmentWrite, type EnrolmentWriteKind } from "./ProgramRunNow";
import { fmtDayV10 } from "../../lib/formatDate";
import { programRenderable } from "../../content/pilotRenderable";
import { programById, programMeta, programWeek } from "../../content/programs";
import type { FamilyGoal } from "../../lib/goals";
import {
  activeEnrolment,
  programWeekAt,
  captureBaseline,
  enrolInProgram,
  finishEnrolment,
  pauseEnrolment,
  resumeEnrolment,
  resumeEnrolmentSet,
  setEnrolmentNote,
  validEnrolments,
  type ProgramEnrolment,
} from "../../lib/programs/enrolment";
import { programWeekMeasures } from "../../lib/programs/measures";
import { PilotNote } from "../ui/PilotNote";
import { programPilotText } from "../../content/hardMomentPilotText";
import { programJourney, selectedStageN, type ProgramJourney } from "../../lib/programs/journey";
import type { ProgramMeasureInputs } from "../../lib/programs/measures";
import { JourneyAround, JourneyLegend, JourneyStages, StageAbout, StageRecord } from "./ProgramJourney";
import { JOURNEY_FROM_ROUTE, journeyCopy, journeyFrom, journeyReturnHash, type JourneyFrom } from "./journeyCopy";
import {
  programPacketLine,
  programPageModel,
  programPilotCount,
  startablePrograms,
  type ProgramCount,
  type ProgramPageModel,
  type StartableProgram,
} from "../../lib/programPage";

/** The page's ONE stamp literal (surfaceContract residue: route `program`, primaryMove do-this-week). */
const PROGRAM_STAMP = { "data-primary-move": "do-this-week" } as const;

const CARD: React.CSSProperties = {
  background: "var(--arbor-paper-elevated)",
  border: "1px solid var(--arbor-rule)",
  borderRadius: "var(--r-lg)",
  boxShadow: "var(--shadow-xs)",
};

const PRIMARY: React.CSSProperties = { background: "var(--gradient-cta)", color: "var(--arbor-on-accent)" };
const QUIET: React.CSSProperties = { background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)" };

export interface ProgramPageViewProps {
  childName: string;
  /** The enrolled program (active or paused), or null → the quiet "No program running" page. */
  model: ProgramPageModel | null;
  /** The programs the quiet page offers (enrolInProgram). */
  startable: StartableProgram[];
  /** The professional's packet line (lib/programPage programPacketLine), plain text. */
  packetLine: string;
  onBack: () => void;
  onDoToday: () => void;
  /** The existing enrolment writes (programs.upsert); a returned promise is
   *  reported by the run block: pending, then the receipt only after it resolved. */
  onResume: () => void | Promise<void>;
  onPause: () => void | Promise<void>;
  onFinish: () => void | Promise<void>;
  onEnrol: (programId: string) => void;
  /** B-PROG-07 seam: the family's goals, rendered inside the counts module. */
  goals?: React.ReactNode;
  /** B-PROG-10 seam: the guided tier's coach sessions, rendered inside the weeks module (absent when the flag is off). */
  coach?: React.ReactNode;
  /** B-PROG-13 seam: the week's ONE "Play {world} together" door, under the
   *  primary move in the week band (absent when the week names no world or
   *  Kid Mode cannot open it; never shown on a paused week). */
  kidDoor?: React.ReactNode;
  /** B-PROG-15: the pilot line, in the header module (lib/programPage
   *  programPilotCount: how many of the programs on this page are still a
   *  draft — "one" on a program's page, "many" on the chooser above two). */
  pilot?: "one" | "many" | null;
  /** V15 E06: the clock the run block reads (default: now). */
  now?: Date;
  /** V15 E06: the child's gender, for the Hebrew slash forms of this week's practices. */
  gender?: string | null;
  /** V15 E06: the newest finished enrolment when none is running (read-only line on the quiet page). */
  finished?: { program: string; finishedAt: string } | null;
  /** V15 B3: the counts' sources, so each journey stage shows what was recorded in its own week. */
  inputs?: ProgramMeasureInputs;
  /** V15 B3: the selected stage on open (the `week` query parameter), else this week. */
  initialWeek?: string | null;
  /** V15 B3: a stage was selected (the container mirrors it into the address). */
  onSelectWeek?: (n: number) => void;
  /** V15 B3: where the page was opened from (breadcrumb and back). */
  from?: JourneyFrom | null;
  /** V15 B3: every program the family can open, for the switcher (shown with two or more). */
  programs?: JourneyProgramChip[];
  onOpenProgram?: (programId: string) => void;
  /** V15 B3: a program the family has NOT started, shown as a preview journey (model null). */
  preview?: StartableProgram | null;
  /** V15 B3: the OTHER program that is active (one runs at a time), when this one is paused or previewed. */
  blockedBy?: { id: string; name: string } | null;
  /** V15 B3: the quiet page's "See the weeks" (opens a preview journey). */
  onPreview?: (programId: string) => void;
}

export interface JourneyProgramChip {
  id: string;
  name: string;
  status: "active" | "paused" | "not-started";
  week: number | null;
}

function CountRow({ c, week }: { c: ProgramCount; week: number }) {
  const { t } = useLanguage();
  const sub = [
    c.id === "dose" ? t("elev.program.counts.thisWeek") : "",
    c.from !== null ? t(`elev.program.counts.from.${c.measureId}`, { n: c.from }) : "",
    c.lastWeek !== null && week > 1 ? t("elev.program.counts.lastWeek", { n: c.lastWeek }) : "",
  ].filter(Boolean).join(" · ");
  return (
    <div data-testid="program-count" data-count={c.id} className="flex items-baseline gap-3 border-t py-3 first:border-t-0" style={{ borderColor: "var(--arbor-rule)" }}>
      <dt className="min-w-0 flex-1 t-base font-semibold leading-snug" style={{ color: "var(--arbor-ink)" }}>
        {c.label}
        {sub && <span className="block t-sm font-normal" style={{ color: "var(--arbor-muted)" }}>{sub}</span>}
      </dt>
      <dd className="flex flex-none flex-col items-end text-end">
        {c.value === null ? (
          <span data-testid="program-count-none" className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.program.counts.none")}</span>
        ) : (
          <span data-testid="program-count-value" className="t-xl font-semibold leading-none tabular-nums" style={{ color: "var(--arbor-ink)" }}>
            <bdi>{c.value}</bdi>
          </span>
        )}
        {c.baseline !== null && (
          <span data-testid="program-count-baseline" className="mt-1 t-sm tabular-nums" style={{ color: "var(--arbor-muted)" }}>
            {t("elev.program.counts.firstWeek", { n: c.baseline })}
          </span>
        )}
      </dd>
    </div>
  );
}

/**
 * B-PROG-05 — the program page (`#/development?view=program`: a mode of the
 * Growth leaf until lib/routes.ts gains the `program` id — REJECTIONS
 * P6-PRACTICE session A). Shelf-page register (art/mockups/journal-shelves.html
 * phone 2): back link · 44 px glyph + "{Program} · week {n} of {N}" · ONE
 * band holding the week's skill (display face, the sentence that matters) on
 * a flat caption, and the ONE primary move — the page's only gradient · three labelled counts,
 * each beside the family's OWN first week in muted ink (no bar, no arrow, no
 * colour, no %) · the week list (done = plain rows, current open, future =
 * titles only) · Pause · Finish behind a confirm sheet · "What the
 * professional sees" → the packet line as plain text.
 *
 * Three modules: program-week · program-counts · program-weeks.
 * Not enrolled → the quiet page: one sentence and the two programs' Start.
 */
export function ProgramPageView({
  childName,
  model,
  startable,
  packetLine,
  onBack,
  onDoToday,
  onResume,
  onPause,
  onFinish,
  onEnrol,
  goals,
  coach,
  kidDoor,
  pilot = null,
  now,
  gender = null,
  finished = null,
  inputs,
  initialWeek = null,
  onSelectWeek,
  from = null,
  programs = [],
  onOpenProgram,
  preview = null,
  blockedBy = null,
  onPreview,
}: ProgramPageViewProps) {
  const { t, uiLang } = useLanguage();
  const pilotCopy = programPilotText(uiLang === "he" ? "he" : "en", pilot ?? "one");
  const pilotNote = pilot ? <div className="mt-3"><PilotNote status={pilotCopy.status} explanation={pilotCopy.explanation} testId="program-pilot" /></div> : null;
  const compact = useCompactSurface();
  const [confirm, setConfirm] = useState<"toPause" | "toFinish" | null>(null);
  const ageT = (k: string, v?: Record<string, number>) => t(k, v);
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const jc = journeyCopy(lang);
  const clock = now ?? new Date();
  // V15 E06: the last existing enrolment write (pause · resume · finish) and how it settled.
  const [write, setWrite] = useState<EnrolmentWrite | null>(null);
  const writeSeq = useRef(0);
  const run = (kind: EnrolmentWriteKind, fn: () => void | Promise<void>) => {
    void trackEnrolmentWrite(++writeSeq.current, kind, model?.week ?? 1, fn, setWrite);
  };

  // V15 B3: the journey of the program on this page (enrolled), or of the previewed one.
  const shownId = model?.programId ?? preview?.id ?? null;
  const journey: ProgramJourney | null = useMemo(() => {
    const program = shownId ? programById(shownId) : undefined;
    if (!program) return null;
    return programJourney(program, model?.enrolment ?? null, inputs ?? { childId: "" }, clock, lang, gender, model?.week);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownId, model?.enrolment, model?.week, inputs, clock.getTime(), lang, gender]);
  const [selected, setSelected] = useState<number>(() => (journey ? selectedStageN(initialWeek, journey) : 1));
  // A different program (or a week opened from outside) re-seats the selection.
  const seat = `${shownId}|${journey?.mode ?? ""}|${journey?.week ?? ""}|${initialWeek ?? ""}`;
  const seatRef = useRef(seat);
  useEffect(() => {
    if (seatRef.current === seat || !journey) return;
    seatRef.current = seat;
    setSelected(selectedStageN(initialWeek, journey));
  }, [seat, journey, initialWeek]);
  const select = (n: number) => { setSelected(n); onSelectWeek?.(n); };
  const stage = journey?.stages.find((s) => s.n === selected) ?? journey?.stages[0] ?? null;

  const place = jc.places[from ?? "development"];
  const back = (
    <nav className="pj-crumbs" aria-label={jc.kind}>
      <button
        type="button"
        data-testid="program-back"
        onClick={onBack}
        className="-ms-1 inline-flex min-h-11 items-center gap-1 px-1 t-sm font-bold focus:outline-none focus-visible:ring-2"
        style={{ color: "var(--arbor-muted)" }}
        aria-label={from ? jc.backTo(place) : undefined}
      >
        <Icon name="arrow_back" size={18} aria-hidden className="rtl:-scale-x-100" />
        {from ? place : t("elev.program.back")}
      </button>
      {journey && (
        <span className="pj-crumb-trail" aria-hidden="true">
          <span>/</span><span>{jc.programsCrumb}</span><span>/</span><b>{model?.name ?? preview?.name}</b>
        </span>
      )}
      {journey && <span className="pj-kind"><Icon name="route" size={16} aria-hidden />{jc.kind}</span>}
    </nav>
  );

  const switcher = programs.length > 1 && onOpenProgram ? (
    <nav className="pj-switch" aria-label={jc.yourPrograms} data-testid="journey-switch">
      {programs.map((p) => {
        const on = p.id === shownId;
        const sub = p.status === "active" ? jc.status.active(p.week ?? 1, programById(p.id)?.weeks.length ?? 0) : p.status === "paused" ? jc.status.paused(p.week ?? 1) : jc.status.notStarted;
        return (
          <button key={p.id} type="button" className={`pj-sw${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined} data-program-id={p.id} onClick={() => { if (!on) onOpenProgram(p.id); }}>
            <b>{p.name}</b><small>{sub}</small>
          </button>
        );
      })}
    </nav>
  ) : null;

  const metaLine = (id: string, weeks: number, statusText: string, statusKind: string) => {
    const meta = programMeta(id);
    return (
      <p className="pj-meta" data-testid="journey-meta">
        <span>{jc.weeks(weeks)}</span>
        {meta && <span>{jc.builtFor(formatAgeMonths(meta.builtFor.fromMonths, ageT), formatAgeMonths(meta.builtFor.toMonths, ageT))}</span>}
        {programById(id)?.reviewStatus === "draft" && <span>{jc.pilot}</span>}
        <span className={`pj-status is-${statusKind}`} data-testid="journey-status">{statusText}</span>
      </p>
    );
  };

  const mapHead = (hint: string) => (
    <div className="pj-map-head">
      <h2 className="pj-h2" id="pj-weeks-h">{jc.stagesTitle}</h2>
      <p className="pj-quiet">{hint}</p>
    </div>
  );

  // ── Preview: a program the family has not started ──
  if (!model && preview && journey && stage) {
    const canStart = preview.canEnrol && !blockedBy;
    return (
      <div data-testid="program-page" data-state="preview" data-program-id={preview.id} className="pj-page mx-auto flex w-full min-w-0 flex-col gap-5">
        <section data-module="program-week" className="flex min-w-0 flex-col gap-4">
          <header className="pj-head min-w-0">
            {back}
            <div className="mt-1 flex items-center gap-3">
              <ShelfGlyph shelf={preview.shelf} size={44} />
              <div className="min-w-0">
                <h1 data-testid="program-header" className="t-2xl leading-tight tracking-[-0.02em]" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>{preview.name}</h1>
                <p className="t-sm" style={{ color: "var(--arbor-muted)" }}>{preview.describedAs}</p>
              </div>
            </div>
            {metaLine(preview.id, preview.weeks, jc.status.notStarted, "preview")}
            {pilotNote}
            {switcher}
          </header>
          <div className="pj-journey" data-testid="program-journey" data-mode="preview" aria-labelledby="pj-weeks-h">
            <div className="pj-map">
              {mapHead(jc.stagesHintPreview)}
              <JourneyStages journey={journey} selected={stage.n} onSelect={select} c={jc} lang={lang} now={clock} label={jc.stagesTitle} />
              <JourneyLegend journey={journey} c={jc} />
            </div>
            <article key={stage.n} data-testid="program-week-band" className="pj-inspector" aria-live="polite">
              <p className="pj-kicker">{jc.inspectorKicker(stage.n, jc.state.preview)}</p>
              <h2 data-testid="program-skill" className="pj-insp-title"><bdi dir="auto">{stage.title}</bdi></h2>
              <p data-testid="program-week-open" className="pj-skill"><bdi dir="auto">{stage.skill}</bdi></p>
              <StageAbout stage={stage} c={jc} lang={lang} gender={gender} />
              <StageRecord journey={journey} stage={stage} c={jc} lang={lang} now={clock} gender={gender} />
              <div className="pj-next">
                <p className="pj-quiet">{blockedBy ? jc.blockedStart(blockedBy.name) : !preview.canEnrol ? jc.tooYoung(formatAgeMonths(preview.enrolFromMonths, ageT)) : jc.previewNote}</p>
                {canStart && (
                  <button type="button" data-testid="program-start" onClick={() => onEnrol(preview.id)} {...PROGRAM_STAMP}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 t-sm font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1" style={PRIMARY}>
                    <Icon name="play_arrow" size={18} aria-hidden />
                    {t("elev.program.none.start", { program: preview.name })}
                  </button>
                )}
                {blockedBy && onOpenProgram && (
                  <button type="button" data-testid="journey-open-other" onClick={() => onOpenProgram(blockedBy.id)} {...PROGRAM_STAMP}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 t-sm font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1" style={PRIMARY}>
                    {jc.openOther(blockedBy.name)}
                  </button>
                )}
              </div>
            </article>
            <JourneyAround journey={journey} programName={preview.name} selected={stage.n} c={jc} lang={lang} now={clock} part="knowledge" />
          </div>
        </section>
        <section data-module="program-weeks" aria-labelledby="program-weeks-title" className="min-w-0">
          <h2 id="program-weeks-title" className="t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>{jc.around}</h2>
          <JourneyAround journey={journey} programName={preview.name} selected={stage.n} c={jc} lang={lang} now={clock} part="continuity" />
        </section>
      </div>
    );
  }

  if (!model) {
    const stampAt = startable.findIndex((p) => p.canEnrol);
    return (
      <div data-testid="program-page" data-state="none" className="mx-auto flex w-full min-w-0 max-w-[720px] flex-col gap-4">
        <header data-module="program-week" className="min-w-0">
          {back}
          <h1 className="mt-1 t-2xl leading-tight tracking-[-0.02em]" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>
            {t("elev.program.none.title")}
          </h1>
          <p data-testid="program-none-lede" className="mt-2 t-base leading-relaxed" style={{ color: "var(--arbor-muted)" }}>{t("elev.program.none.lede")}</p>
          {pilotNote}
          {finished && (
            <p data-testid="program-finished" className="mt-2 t-sm" style={{ color: "var(--arbor-muted)" }}>
              {t("elev.program.finished", { program: finished.program, date: fmtDayV10(finished.finishedAt, lang, clock) })}
            </p>
          )}
          {write?.kind === "finish" && <div className="mt-2"><EnrolmentWriteLine write={write} programName={finished?.program ?? ""} /></div>}
        </header>
        <section data-module="program-choices" className="flex min-w-0 flex-col gap-3">
          {startable.map((p, i) => (
            <article key={p.id} data-testid="program-choice" data-program-id={p.id} className="p-4" style={CARD}>
              <div className="flex items-center gap-3">
                <ShelfGlyph shelf={p.shelf} size={44} />
                <div className="min-w-0">
                  <h2 className="t-lg font-semibold leading-snug" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>{p.name}</h2>
                  <p className="t-sm" style={{ color: "var(--arbor-muted)" }}>
                    {t("elev.program.none.weeks", { n: p.weeks })}
                    {" · "}
                    {t("elev.program.none.builtFor", { from: formatAgeMonths(p.builtFor.fromMonths, ageT), to: formatAgeMonths(p.builtFor.toMonths, ageT) })}
                  </p>
                </div>
              </div>
              <p className="mt-2 t-sm leading-relaxed" style={{ color: "var(--arbor-ink-soft)" }}>{p.describedAs}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {p.canEnrol ? (
                  <button
                    type="button"
                    data-testid="program-start"
                    onClick={() => onEnrol(p.id)}
                    {...(i === stampAt ? PROGRAM_STAMP : {})}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 t-sm font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
                    style={i === stampAt ? PRIMARY : QUIET}
                  >
                    <Icon name="play_arrow" size={18} aria-hidden />
                    {t("elev.program.none.start", { program: p.name })}
                  </button>
                ) : (
                  <p data-testid="program-from-age" className="t-sm" style={{ color: "var(--arbor-muted)" }}>
                    {t("elev.program.none.fromAge", { age: formatAgeMonths(p.enrolFromMonths, ageT) })}
                  </p>
                )}
                {onPreview && (
                  <button type="button" data-testid="program-preview" onClick={() => onPreview(p.id)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 t-sm font-bold" style={{ color: "var(--arbor-ink)" }}>
                    <Icon name="route" size={18} aria-hidden />
                    {jc.previewWeeks}
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
    );
  }

  const paused = model.status === "paused";
  const confirmTitle = confirm ? t(`elev.program.confirm.${confirm}.title`, { program: model.name }) : "";
  const confirmBody = confirm === "toPause"
    ? t("elev.program.confirm.toPause.body")
    : t("elev.program.confirm.toFinish.body", { name: childName });
  const confirmBox = confirm && (
    <div data-testid="program-confirm" data-confirm={confirm} className="flex flex-col gap-3">
      <p className="t-base leading-relaxed" style={{ color: "var(--arbor-ink-soft)" }}>{confirmBody}</p>
      <button
        type="button"
        data-testid="program-confirm-yes"
        onClick={() => { const which = confirm; setConfirm(null); if (which === "toPause") run("pause", onPause); else run("finish", onFinish); }}
        className="inline-flex min-h-11 items-center justify-center rounded-full px-5 t-sm font-bold"
        style={{ background: "var(--arbor-ink)", color: "var(--arbor-on-accent)" }}
      >
        {t(`elev.program.confirm.${confirm}.yes`)}
      </button>
      <button
        type="button"
        data-testid="program-confirm-cancel"
        onClick={() => setConfirm(null)}
        className="inline-flex min-h-11 items-center justify-center rounded-full px-5 t-sm font-bold"
        style={QUIET}
      >
        {t("elev.program.confirm.cancel")}
      </button>
    </div>
  );

  const isNow = !!stage && stage.n === model.week;
  // The family's own first-week counts (the model's baseline column), beside any later week's record.
  const firstWeek = Object.fromEntries(model.counts.map((c) => [c.id, c.baseline]));
  const stateText = paused ? jc.statusShort.paused : jc.statusShort.active;
  const primary = paused && blockedBy && onOpenProgram ? (
    <button type="button" data-testid="journey-open-other" onClick={() => onOpenProgram(blockedBy.id)} {...PROGRAM_STAMP}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 t-sm font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1" style={PRIMARY}>
      {jc.openOther(blockedBy.name)}
    </button>
  ) : (
    <button
      type="button"
      data-testid={paused ? "program-resume" : "program-do-today"}
      onClick={paused ? () => run("resume", onResume) : onDoToday}
      {...PROGRAM_STAMP}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 t-sm font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
      style={PRIMARY}
    >
      <Icon name={paused ? "play_arrow" : "today"} size={18} aria-hidden />
      {paused ? t("elev.program.resume", { n: model.week }) : t("elev.program.week.do")}
    </button>
  );

  return (
    <div data-testid="program-page" data-state={model.status} data-program-id={model.programId} className="pj-page mx-auto flex w-full min-w-0 flex-col gap-5">
      <section data-module="program-week" className="flex min-w-0 flex-col gap-4">
        <header className="pj-head min-w-0">
          {back}
          <div className="mt-1 flex items-center gap-3">
            <ShelfGlyph shelf={model.shelf} size={44} />
            <div className="min-w-0">
              <h1 data-testid="program-header" className="t-2xl leading-tight tracking-[-0.02em]" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>
                {t("elev.program.header", { program: model.name, n: model.week, total: model.weeks })}
              </h1>
              <p className="t-sm" style={{ color: "var(--arbor-muted)" }}>
                {paused ? t("elev.program.paused", { n: model.week }) : model.describedAs}
              </p>
            </div>
          </div>
          {metaLine(model.programId, model.weeks, stateText, model.status)}
          {pilotNote}
          {switcher}
        </header>
        {journey && stage ? (
          <div className="pj-journey" data-testid="program-journey" data-mode="enrolled" aria-labelledby="pj-weeks-h">
            <div className="pj-map">
              {mapHead(jc.stagesHint)}
              <JourneyStages journey={journey} selected={stage.n} onSelect={select} c={jc} lang={lang} now={clock} label={jc.stagesTitle} />
              <JourneyLegend journey={journey} c={jc} />
            </div>
            <article key={stage.n} data-testid="program-week-band" data-week={stage.n} data-state={stage.state} className="pj-inspector" aria-live="polite">
              <p className="pj-kicker">{jc.inspectorKicker(stage.n, jc.state[stage.state])}</p>
              <h2 data-testid="program-skill" className="pj-insp-title"><bdi dir="auto">{stage.title}</bdi></h2>
              <p data-testid="program-week-open" className="pj-skill"><bdi dir="auto">{stage.skill}</bdi></p>
              {isNow ? (
                <>
                  <div className="pj-next pj-next-top">
                    {paused && blockedBy && <p className="pj-quiet" data-testid="journey-blocked">{jc.blockedResume(blockedBy.name)}</p>}
                    {primary}
                    {!paused && <p className="pj-quiet">{t("elev.program.week.doSub")}</p>}
                    {!paused && kidDoor && <div data-testid="program-kid-door" className="flex flex-col items-start">{kidDoor}</div>}
                  </div>
                  <ProgramRunNow model={model} now={clock} gender={gender} write={write} />
                  {stage.coachLine && <StageAbout stage={stage} c={jc} lang={lang} gender={gender} listPractices={false} />}
                  {/* This week's counts live HERE, once: each beside the family's own first week. */}
                  <StageRecord journey={journey} stage={stage} c={jc} lang={lang} now={clock} gender={gender}>
                    <p data-testid="program-counts-note" className="pj-quiet">
                      {model.week > 1 ? t("elev.program.counts.note") : t("elev.program.counts.firstWeekNote")}
                    </p>
                    <dl data-testid="program-counts" className="pj-countlist">
                      {model.counts.map((c) => <CountRow key={c.id} c={c} week={model.week} />)}
                    </dl>
                  </StageRecord>
                </>
              ) : (
                <>
                  <StageAbout stage={stage} c={jc} lang={lang} gender={gender} />
                  <StageRecord journey={journey} stage={stage} c={jc} lang={lang} now={clock} gender={gender} baselines={firstWeek} />
                  <div className="pj-next">
                    <p className="pj-quiet">{stage.state === "past" ? jc.pastNote(model.week) : jc.aheadNote(model.week)}</p>
                    <button type="button" data-testid="journey-to-current" onClick={() => select(model.week)}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 t-sm font-bold focus:outline-none focus-visible:ring-2" style={QUIET}>
                      {jc.backToCurrent(model.week)}
                    </button>
                  </div>
                </>
              )}
            </article>
            <JourneyAround journey={journey} programName={model.name} selected={stage.n} c={jc} lang={lang} now={clock} part="knowledge" />
          </div>
        ) : (
          <ProgramRunNow model={model} now={clock} gender={gender} write={write} />
        )}
      </section>

      <div className="pj-lower">
        <section data-module="program-counts" aria-labelledby="program-counts-title" className="min-w-0">
          {/* With the journey, this week's counts sit in its inspector (one place); this
              module keeps what is only here: the professional's line and the family's hopes. */}
          <h2 id="program-counts-title" className="t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>{journey && stage ? jc.keepTitle : t("elev.program.counts.title")}</h2>
          {!(journey && stage) && (
            <>
              <p data-testid="program-counts-note" className="mt-1 t-sm" style={{ color: "var(--arbor-muted)" }}>
                {model.week > 1 ? t("elev.program.counts.note") : t("elev.program.counts.firstWeekNote")}
              </p>
              <dl data-testid="program-counts" className="mt-2 px-4" style={CARD}>
                {model.counts.map((c) => <CountRow key={c.id} c={c} week={model.week} />)}
              </dl>
            </>
          )}
          <details data-testid="program-pro" className="mt-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 t-sm font-bold" style={{ color: "var(--arbor-ink)" }}>
              <Icon name="visibility" size={18} aria-hidden />
              {t("elev.program.pro.door")}
              <Icon name="expand_more" size={18} aria-hidden className="ms-auto" style={{ color: "var(--arbor-muted)" }} />
            </summary>
            <p className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.program.pro.note")}</p>
            <p data-testid="program-packet-line" className="mt-2 border-s-2 ps-3 t-sm leading-relaxed" style={{ borderColor: "var(--arbor-rule-strong)", color: "var(--arbor-ink-soft)" }}>
              <bdi dir="auto">{packetLine}</bdi>
            </p>
          </details>
          {goals}
        </section>

        <section data-module="program-weeks" aria-labelledby="program-weeks-title" className="min-w-0">
          <h2 id="program-weeks-title" className="t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>{jc.around}</h2>
          {journey && stage && <JourneyAround journey={journey} programName={model.name} selected={stage.n} c={jc} lang={lang} now={clock} part="continuity" />}
          {coach}
          <div className="mt-3 flex gap-2">
            {!paused && (
              <button type="button" data-testid="program-pause" onClick={() => setConfirm("toPause")} className="inline-flex min-h-11 items-center rounded-full px-4 t-sm font-bold" style={QUIET}>
                {t("elev.program.pause")}
              </button>
            )}
            <button type="button" data-testid="program-finish" onClick={() => setConfirm("toFinish")} className="inline-flex min-h-11 items-center rounded-full px-4 t-sm font-bold" style={QUIET}>
              {t("elev.program.finish")}
            </button>
          </div>
        </section>
      </div>

      {confirm && (compact
        ? <Sheet open onClose={() => setConfirm(null)} title={confirmTitle}>{confirmBox}</Sheet>
        : <Modal open onClose={() => setConfirm(null)} title={confirmTitle}>{confirmBox}</Modal>)}
    </div>
  );
}

/**
 * The container: reads the child's `programs` enrolments, the practice dose
 * rows (actionLoop), the sleep diary and the observations, and writes ONLY the
 * enrolment documents the B-PROG-01 engine returns (enrol · pause · resume ·
 * finish · the once-only first-week baseline). Zero model calls.
 */
export default function ProgramPage() {
  const { uiLang, t } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const { childProfile, actionLoop } = useArbor();
  const childId = childProfile.id;
  const programs = useChildCollection<ProgramEnrolment>(childId, "programs");
  const sleepLogs = useChildCollection<SleepLogEntry & { id: string }>(childId, "sleepLogs");
  const observations = useObservations();
  // B-PROG-10: the guided tier (flag off → no coach surface at all).
  const coachSessions = useChildCollection<CoachSessionDoc>(childId, "coachSessions");
  const [guided] = useState(() => guidedTierOn());
  // B-PROG-07: the family's three hopes, in their words (lib/goals; words only on this page).
  const familyGoals = useChildCollection<FamilyGoal>(childId, "familyGoals");
  const [goalPrefill, setGoalPrefill] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const inputs = useMemo(
    () => ({ childId, actionLoops: actionLoop, sleepLogs: sleepLogs.items, observations }),
    [childId, actionLoop, sleepLogs.items, observations],
  );
  // V15 B3: the journey opens on one program (`program`), one week (`week`), and
  // remembers where it came from (`from`). Without `program`: the current enrolment.
  const query = useHashQuery();
  const programParam = query.get("program");
  const weekParam = query.get("week");
  const from = journeyFrom(query.get("from"));
  const running = useMemo(() => validEnrolments(programs.items).filter((e) => e.status === "active" || e.status === "paused"), [programs.items]);
  const asked = programParam && running.some((e) => e.programId === programParam) ? programParam : null;
  const model = useMemo(
    () => programPageModel(asked ? programs.items.filter((r) => (r as Partial<ProgramEnrolment>)?.programId === asked) : programs.items, inputs, now, lang, childProfile.gender ?? null),
    [programs.items, asked, inputs, now, lang, childProfile.gender],
  );
  const months = ageMonthsOf(childProfile);
  const startable = useMemo(() => startablePrograms(Number.isFinite(months) ? months : null, lang), [months, lang]);
  const preview = !model && programParam && programs.loaded ? startable.find((p) => p.id === programParam) ?? null : null;
  const active = activeEnrolment(programs.items);
  const shownId = model?.programId ?? preview?.id ?? null;
  const blockedBy = active && shownId && active.programId !== shownId
    ? { id: active.programId, name: (lang === "he" ? programMeta(active.programId)?.name.he : programMeta(active.programId)?.name.en) ?? active.programId }
    : null;
  // The switcher: the running programs first (active, then paused), then the ones not started.
  const chips = useMemo<JourneyProgramChip[]>(() => {
    const sorted = [...running].sort((a, b) => (a.status === b.status ? 0 : a.status === "active" ? -1 : 1));
    const seen = new Set<string>();
    const out: JourneyProgramChip[] = [];
    for (const e of sorted) {
      if (seen.has(e.programId)) continue;
      const program = programById(e.programId);
      const meta = programMeta(e.programId);
      if (!program || !meta || !programRenderable(program, now)) continue;
      seen.add(e.programId);
      out.push({ id: e.programId, name: lang === "he" ? meta.name.he : meta.name.en, status: e.status as "active" | "paused", week: programWeekAt(e, program, now) });
    }
    for (const p of startable) if (!seen.has(p.id)) out.push({ id: p.id, name: p.name, status: "not-started", week: null });
    return out;
  }, [running, startable, lang, now]);
  const ret = query.get("ret");
  const openProgram = (id: string) => goToRoute("development", { view: "program", program: id, from, ret });
  const selectWeek = (n: number) => {
    // Mirror the selected stage into the address WITHOUT a history entry: a Learn
    // read opened from here comes back (Back) to this exact program and week.
    try {
      const hash = `#${routeHash("development", { view: "program", program: shownId, week: String(n), from, ret })}`;
      window.history.replaceState(window.history.state, "", hash);
    } catch { /* SSR / tests */ }
  };
  const packetLine = model ? programPacketLine(model, t) : "";
  // B-PROG-15: the enrolled program, or (on the quiet page) any program offered, still a draft.
  const pilot = programPilotCount(model ? [model.programId] : preview ? [preview.id] : startable.map((p) => p.id));

  // The family's own first-week child count, captured once when week 1 has closed.
  useEffect(() => {
    if (!model || model.week < 2 || model.enrolment.baseline?.childProxy !== null) return;
    const first = programWeekMeasures(model.enrolment, 1, inputs)?.childProxy?.value;
    if (typeof first !== "number") return;
    const next = captureBaseline(model.enrolment, first, new Date());
    if (next !== model.enrolment) void programs.upsert(next);
  }, [model, inputs, programs]);

  const firstName = (childProfile.name || "").split(" ")[0];
  // V15 E06: with nothing running, the newest finished enrolment, read-only.
  const finished = useMemo(() => {
    if (model) return null;
    const done = validEnrolments(programs.items)
      .filter((e) => e.status === "done" && typeof e.finishedAt === "string")
      .sort((a, b) => (b.finishedAt ?? "").localeCompare(a.finishedAt ?? ""))[0];
    const meta = done ? programMeta(done.programId) : undefined;
    return done && meta ? { program: lang === "he" ? meta.name.he : meta.name.en, finishedAt: done.finishedAt as string } : null;
  }, [model, programs.items, lang]);
  // B-PROG-13: the week's kid world, when it names one and Kid Mode can open it
  // for this child (programKidWorld: the parent doors' own rules, no new gate).
  const activeProgram = model && model.status === "active" ? programById(model.programId) : undefined;
  const kidWorld = model && activeProgram ? programWeek(activeProgram, model.week)?.kidWorld : undefined;
  const door = programKidWorldDoor(kidWorld, childProfile, lang, now);
  return (
    <ProgramPageView
      kidDoor={door ? <ProgramKidWorldDoor worldId={door.worldId} label={t("elev.program.kidWorld.door", { world: t(door.nameKey) })} /> : undefined}
      childName={firstName}
      model={model}
      startable={startable}
      packetLine={packetLine}
      pilot={pilot}
      onBack={() => {
        const ret = journeyReturnHash(query.get("ret"));
        if (ret) { try { window.location.hash = ret; return; } catch { /* SSR */ } }
        goToRoute(from ? JOURNEY_FROM_ROUTE[from] : "development");
      }}
      inputs={inputs}
      initialWeek={weekParam}
      onSelectWeek={selectWeek}
      from={from}
      programs={chips}
      onOpenProgram={openProgram}
      onPreview={openProgram}
      preview={preview}
      blockedBy={blockedBy}
      onDoToday={() => goToRoute("overview")}
      now={now}
      gender={childProfile.gender ?? null}
      finished={finished}
      onResume={() => {
        if (!model) return;
        // V15 CC-03: against the enrolment AS STORED (programs.transact): already
        // active (resumed on another device or tab) is a no-op, so startedAt is
        // never moved forward twice. Refused (another program is active): nothing written.
        const now = new Date();
        return programs.transact(model.enrolment.id, (stored) => {
          const r = resumeEnrolmentSet(programs.items, stored, now);
          if ("reason" in r) throw new Error(r.reason);
          return r.write ? { write: r.write, result: undefined } : { result: undefined };
        });
      }}
      // V15 CC-03: already paused elsewhere is a no-op (pausedAt is never moved later).
      onPause={() => (model ? programs.transact(model.enrolment.id, (stored) => {
        const next = stored ? pauseEnrolment(stored, new Date()) : stored;
        return next && next !== stored ? { write: next, result: undefined } : { result: undefined };
      }) : undefined)}
      onFinish={() => (model ? programs.upsert(finishEnrolment(model.enrolment, new Date())) : undefined)}
      onEnrol={(programId) => {
        const r = enrolInProgram(programs.items, programId, new Date());
        if ("enrolment" in r) void programs.upsert(r.enrolment);
      }}
      goals={model ? (
        <FamilyGoals
          goals={familyGoals.items}
          programId={model.programId}
          prefill={goalPrefill}
          onSave={(goal) => { setGoalPrefill(null); void familyGoals.upsert(goal); }}
        />
      ) : undefined}
      coach={model && guided ? (
        <CoachSessions
          coach={GUIDED_TIER_COACH}
          enrolment={model.enrolment}
          sessions={coachSessions.items}
          now={now}
          onBook={(url) => {
            try {
              window.open(url, "_blank", "noopener,noreferrer");
            } catch {
              /* SSR / tests */
            }
          }}
          onSave={(doc) => void coachSessions.upsert(doc)}
          onMakeGoal={(text) => setGoalPrefill(text)}
          onAgree={(doc, text) => {
            const kept = agreeToTry(doc, text, new Date());
            if (kept === doc) return;
            void coachSessions.upsert(kept);
            // the family's line is also a practice note on the enrolment
            void programs.upsert(setEnrolmentNote(model.enrolment, `coach-${doc.slot}`, kept.agreed ?? "", new Date()));
          }}
        />
      ) : undefined}
    />
  );
}
