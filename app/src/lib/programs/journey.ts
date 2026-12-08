/**
 * V15 visual completion, lane B3 — the program JOURNEY view model (pure: no
 * React, no Firebase, no model call).
 *
 * One object per program: its weeks as stages, each stage's state DERIVED
 * from the family's real enrolment (lib/programs/enrolment — the same clock
 * `programWeekAt` reads), and what was actually recorded in that stage's seven
 * days (lib/programs/measures — the same accessors the program page counts
 * with). Nothing here invents completion: a week before the current one is
 * "past" (the calendar moved on), never "done" or "passed"; a paused week is
 * "paused"; a week the family has not reached is "ahead" and carries no
 * record at all; a program the family has not started is a PREVIEW whose
 * stages are content only.
 *
 * Counts, never verdicts: a stage's record is the three program counts for
 * that week (practice days, the parent proxy, the child proxy) or `null` when
 * their source is not loaded. "Nothing recorded" means every loaded count is
 * zero — it is said, never hidden and never coloured.
 */
import type { LocalizedText } from "../../content/governance";
import type { Program, ProgramWeek } from "../../content/programs/types";
import { PRACTICES } from "../../content/practices";
import { practiceRenderable } from "../../content/pilotRenderable";
import { resolveHebrewSlash } from "../hebrewSlashGender";
import { programWeekAt, type ProgramEnrolment } from "./enrolment";
import { programWeekDays, programWeekMeasures, type ProgramMeasureInputs, type WeekRange } from "./measures";
import { weekTitle } from "../programPage";

export type JourneyMode = "enrolled" | "preview";
export type JourneyStageState = "past" | "current" | "paused" | "ahead" | "preview";

export interface JourneyCount {
  id: "dose" | "parent" | "child";
  /** The program's own measure id (practice-days, turns-waited, new-words, …). */
  measureId: string;
  /** The week's count, or null when its source is not loaded / the diary is empty. */
  value: number | null;
  /** Practice days / diary nights the count came from, when the measure has one. */
  from: number | null;
}

export interface JourneyStage {
  n: number;
  /** The week's short title (the skill up to its colon). */
  title: string;
  /** The authored skill sentence. */
  skill: string;
  state: JourneyStageState;
  /** The stage's seven local days (enrolled only; a paused program's later weeks have no dates). */
  range: WeekRange | null;
  /** What was recorded in those days; null for ahead and preview stages (nothing can have been). */
  recorded: JourneyCount[] | null;
  /** The week's practices that are renderable now (ids, authored order). */
  practiceIds: string[];
  /** The week's first authored coach line, in the page language. */
  coachLine: string | null;
  /** The week's Learn read id (resolved and gated by the caller through learnCardById). */
  lesson: string | null;
}

export interface ProgramJourney {
  programId: string;
  mode: JourneyMode;
  /** The enrolment's status; "not-started" in preview mode. */
  status: "active" | "paused" | "not-started";
  /** The enrolment's week (programWeekAt); null in preview mode. */
  week: number | null;
  weeks: number;
  stages: JourneyStage[];
}

const loc = (text: LocalizedText, lang: "en" | "he", gender?: string | null): string =>
  lang === "he" ? resolveHebrewSlash(text.he, gender ?? null) : text.en;

/** A stage's state from the enrolment alone (exported for the proving tests). */
export function journeyStageState(n: number, enrolment: Pick<ProgramEnrolment, "status"> | null, week: number | null): JourneyStageState {
  if (!enrolment || week === null || enrolment.status === "done") return "preview";
  if (n < week) return "past";
  if (n > week) return "ahead";
  return enrolment.status === "paused" ? "paused" : "current";
}

/**
 * The journey of one program. `enrolment` is the family's active or paused
 * enrolment of THIS program (a done one, another program's, or none → preview).
 */
export function programJourney(
  program: Program,
  enrolment: ProgramEnrolment | null,
  inputs: ProgramMeasureInputs,
  now: Date,
  lang: "en" | "he",
  gender?: string | null,
  /** The week the page already read for this enrolment (its model), so the two never disagree. */
  atWeek?: number,
): ProgramJourney {
  const own = enrolment && enrolment.programId === program.id && (enrolment.status === "active" || enrolment.status === "paused") ? enrolment : null;
  const week = own ? (typeof atWeek === "number" && atWeek >= 1 ? Math.min(program.weeks.length, Math.floor(atWeek)) : programWeekAt(own, program, now)) : null;
  const weeks: ProgramWeek[] = [...program.weeks].sort((a, b) => a.n - b.n);
  const stages = weeks.map((w): JourneyStage => {
    const state = journeyStageState(w.n, own, week);
    const reached = state === "past" || state === "current" || state === "paused";
    // A paused program's later weeks have no calendar yet (resume moves them).
    const dated = own && (reached || own.status === "active");
    let recorded: JourneyCount[] | null = null;
    if (own && reached) {
      const m = programWeekMeasures(own, w.n, inputs);
      recorded = m
        ? [
          { id: "dose", measureId: "practice-days", value: m.dose, from: null },
          { id: "parent", measureId: program.measures.parentProxy.id, value: m.parentProxy?.value ?? null, from: typeof m.parentProxy?.from === "number" ? m.parentProxy.from : null },
          { id: "child", measureId: program.measures.childProxy.id, value: m.childProxy?.value ?? null, from: typeof m.childProxy?.from === "number" ? m.childProxy.from : null },
        ]
        : null;
    }
    const skill = loc(w.skill, lang, gender);
    return {
      n: w.n,
      title: weekTitle(skill),
      skill,
      state,
      range: dated ? programWeekDays(own, w.n) : null,
      recorded,
      practiceIds: w.practices.filter((id) => {
        const p = PRACTICES.find((x) => x.id === id);
        return !!p && practiceRenderable(p, now);
      }),
      coachLine: w.coachScripts[0] ? loc(w.coachScripts[0].text, lang, gender) : null,
      lesson: w.lesson ?? null,
    };
  });
  return {
    programId: program.id,
    mode: own ? "enrolled" : "preview",
    status: own ? own.status as "active" | "paused" : "not-started",
    week,
    weeks: weeks.length,
    stages,
  };
}

/** True when every LOADED count of a stage is zero (and at least one is loaded). */
export function nothingRecorded(stage: Pick<JourneyStage, "recorded">): boolean {
  const loaded = (stage.recorded ?? []).filter((c) => c.value !== null);
  return loaded.length > 0 && loaded.every((c) => c.value === 0);
}

/** The practice days recorded in a stage (the tile's one number), or null when none can exist / not loaded. */
export function stagePracticeDays(stage: Pick<JourneyStage, "recorded">): number | null {
  return stage.recorded?.find((c) => c.id === "dose")?.value ?? null;
}

/**
 * The selected stage from the `week` query parameter: a whole number inside
 * the program, else the enrolment's week, else week 1 (preview).
 */
export function selectedStageN(param: string | null | undefined, journey: Pick<ProgramJourney, "week" | "weeks">): number {
  const n = param && /^\d{1,2}$/.test(param) ? Number(param) : NaN;
  if (Number.isInteger(n) && n >= 1 && n <= journey.weeks) return n;
  return journey.week ?? 1;
}
