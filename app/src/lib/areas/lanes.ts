/**
 * H17 (Arbor 2.0, board CAP-Areas) — every area, six ways to help. The pure
 * model of one area page: the same six lanes in the same order for all eight
 * areas of the registry (lib/domains/registry.ts):
 *   1 notice · 2 doToday · 3 play · 4 program · 5 ai · 6 others
 * A lane with nothing to offer returns its `empty` reason, and the page says
 * so in one line instead of dropping it, so a parent learns the page once.
 *
 * Notice items come from the milestone catalogue for the child's age (the
 * shared selector: current band first, never ahead of band); past the
 * catalogue (over 66 months) the lane lists things to listen for, kept in the
 * parent's own words, with no age line. Do today is the area's practice for
 * the child's age (never ahead of it), else a Daily Play activity of the
 * band, else the area's authored school-age activity.
 *
 * FIREWALL: counts choose nothing here and compare nothing; no lane ranks an
 * area against another or carries a verdict. Pure, clock-injected.
 */
import type { Milestone } from "../../types";
import { PRACTICES, type Practice } from "../../content/practices";
import { AREA_AI, AREA_LISTEN_FOR, AREA_OTHERS, type AreaAiLine, type AreaOthers, type OlderBand } from "../../content/areaContent";
import { PLAY_ACTIVITIES, bandForAge, type PlayActivity, type PlayBand } from "../../playbank/content";
import { PROGRAMS, programMeta } from "../../content/programs";
import type { LocalizedText } from "../../content/governance";
import { shelfDef, shelvesOfDomain, type ShelfId } from "../shelves/registry";
import type { DomainId } from "../domains/registry";
import { selectNextMilestones } from "../milestoneData";
import { shelfOfMilestone, emptyCoverage } from "../milestones/selectByShelf";
import { shelfTryPractice } from "../journal/shelfView";
import { programPageModel } from "../programPage";
import { validEnrolments } from "../programs/enrolment";
import { activePlans } from "../plans/planWeek";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { recentPracticeIds } from "../practice/choosePractice";
import { olderActivity, olderFor, playActivity, playDomain, practiceActivity, type ActivityLang, type AreaActivity } from "./activity";
import type { ChildGenderish } from "../hebrewSlashGender";
import { practiceRenderable, programRenderable } from "../../content/pilotRenderable";

/** The catalogue runs to 66 months; past it the lanes run on the parent's words. */
export const CATALOGUE_END_MONTHS = 66;

export function olderBand(ageMonths: number | null): OlderBand | null {
  if (ageMonths === null || !Number.isFinite(ageMonths) || ageMonths <= CATALOGUE_END_MONTHS) return null;
  return ageMonths < 108 ? "6-8" : "9-12";
}

/** The shelves an area files on (Body: Sleep and Food; every other area one). */
export const areaShelves = (domain: DomainId): ShelfId[] => shelvesOfDomain(domain);

export type NoticeLane =
  | { kind: "catalogue"; items: Milestone[] }
  | { kind: "listen"; band: OlderBand; items: LocalizedText[] }
  | { kind: "empty"; reason: "no-age" | "none-for-age" };

export type PlayLane =
  | { kind: "activity"; activity: AreaActivity }
  | { kind: "stories" }
  | { kind: "empty" };

export type ProgramLane =
  | { kind: "running"; programId: string; name: string; week: number; weeks: number; skill: string; paused: boolean }
  | { kind: "plan"; patternId: string; title: string; day: number; days: number }
  | { kind: "start"; programId: string; name: string; describedAs: string; weeks: number; finishedAt?: string }
  | { kind: "older"; band: OlderBand }
  | { kind: "none"; practices: number };

export interface AreaLanes {
  domain: DomainId;
  notice: NoticeLane;
  doToday: AreaActivity | null;
  play: PlayLane;
  program: ProgramLane;
  ai: readonly AreaAiLine[];
  others: AreaOthers;
}

export interface AreaLaneInput {
  domain: DomainId;
  lang: ActivityLang;
  childId: string;
  childName: string;
  gender?: ChildGenderish;
  /** Corrected age for the catalogue (comparisonMonthsOf); null = no birthday. */
  comparisonMonths: number | null;
  /** Chronological age (ageMonthsFromProfile); null = no birthday. */
  ageMonths: number | null;
  milestones: Milestone[];
  actionLoops?: readonly ActionLoopEntry[];
  /** `programs` rows (enrolments). */
  programRows?: readonly unknown[];
  /** `books` rows (Everyday Plans). */
  planRows?: readonly unknown[];
  now: Date;
  practices?: readonly Practice[];
  activities?: readonly PlayActivity[];
}

/** 1 · Notice: up to three open catalogue items in the area for the child's age. */
export function noticeLane(input: Pick<AreaLaneInput, "domain" | "comparisonMonths" | "ageMonths" | "milestones">, limit = 3): NoticeLane {
  const band = olderBand(input.ageMonths);
  if (band) return { kind: "listen", band, items: [...AREA_LISTEN_FOR[input.domain][band]] };
  if (input.comparisonMonths === null) return { kind: "empty", reason: "no-age" };
  const shelves = new Set(areaShelves(input.domain));
  const items = selectNextMilestones(input.milestones, input.comparisonMonths, Number.MAX_SAFE_INTEGER)
    .filter((m) => { const s = shelfOfMilestone(m); return !!s && shelves.has(s); })
    .slice(0, limit);
  return items.length ? { kind: "catalogue", items } : { kind: "empty", reason: "none-for-age" };
}

/** A stable pick for the day (no shuffle on re-render). */
const daySeed = (now: Date, salt: string): number => {
  const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}:${salt}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
};

/** Daily Play activities of the area for the child's band, the fully-fielded first. */
export function areaPlayActivities(domain: DomainId, band: PlayBand, activities: readonly PlayActivity[] = PLAY_ACTIVITIES): PlayActivity[] {
  const pool = activities.filter((a) => playDomain(a) === domain && a.bands.includes(band));
  const full = (a: PlayActivity) => (a.source ? 2 : 0) + (a.easierVariation && a.harderVariation ? 1 : 0);
  return [...pool].sort((a, b) => full(b) - full(a));
}

function pickPlay(domain: DomainId, band: PlayBand, now: Date, exclude: string | null, activities?: readonly PlayActivity[]): PlayActivity | null {
  const pool = areaPlayActivities(domain, band, activities).filter((a) => a.id !== exclude);
  if (!pool.length) return null;
  // Among the best-fielded activities, a different one each day.
  const top = pool.filter((a) => (a.source ? 1 : 0) === (pool[0].source ? 1 : 0));
  return top[daySeed(now, domain) % top.length] ?? pool[0];
}

const playBandOf = (ageMonths: number | null): PlayBand => bandForAge(ageMonths === null ? 3 : ageMonths / 12);

/** 2 · Do today: the area's practice for the age, else Daily Play, else the school-age activity. */
export function doTodayLane(input: AreaLaneInput): AreaActivity | null {
  const { domain, lang, childName, gender, comparisonMonths, ageMonths, now } = input;
  const band = olderBand(ageMonths);
  if (!band) {
    // V15 KB-01: only practices their owning gate lets reach a parent now.
    const practices = (input.practices ?? PRACTICES).filter((p) => practiceRenderable(p, now));
    const recent = recentPracticeIds(input.actionLoops ?? [], input.childId, now);
    for (const shelf of areaShelves(domain)) {
      const p = shelfTryPractice({ childId: input.childId, milestones: input.milestones, comparisonMonths, practices, coverage: emptyCoverage(), today: now, recentPracticeIds: recent }, shelf);
      // Never ahead of the child's age.
      if (p && (comparisonMonths === null || p.ageMonths <= comparisonMonths)) return practiceActivity(p, lang, childName, gender, practices);
    }
  }
  const play = pickPlay(domain, playBandOf(ageMonths), now, null, input.activities);
  if (play) return playActivity(play, lang, gender);
  const older = band ? olderFor(domain, band) : null;
  return older ? olderActivity(older, domain, lang, gender) : null;
}

/** 3 · Play it: a Daily Play game of the area (Body: a story at bedtime). */
export function playLane(input: AreaLaneInput, doToday: AreaActivity | null): PlayLane {
  const play = pickPlay(input.domain, playBandOf(input.ageMonths), new Date(input.now.getTime() + 86_400_000), doToday?.id ?? null, input.activities);
  if (play) return { kind: "activity", activity: playActivity(play, input.lang, input.gender) };
  if (input.domain === "body") return { kind: "stories" };
  return { kind: "empty" };
}

const planDomain = (shelf: string): DomainId | null => (shelf === "body" ? "body" : (() => { try { return shelfDef(shelf as ShelfId).domain; } catch { return null; } })());

/** 4 · Program: running here, a plan book here, one to start, or the line that says none. */
export function programLane(input: AreaLaneInput): ProgramLane {
  const { domain, lang, now } = input;
  const shelves = new Set<string>(areaShelves(domain));
  const rows = input.programRows ?? [];
  const valid = validEnrolments(rows);
  const live = valid.filter((e) => e.status !== "done");
  for (const e of live) {
    const program = PROGRAMS.find((p) => p.id === e.programId);
    if (!program || !shelves.has(program.shelf)) continue;
    const model = programPageModel(rows.filter((r) => (r as { programId?: string })?.programId === e.programId), { childId: input.childId }, now, lang, input.gender ?? null);
    if (model) return { kind: "running", programId: model.programId, name: model.name, week: model.week, weeks: model.weeks, skill: model.skill, paused: model.status === "paused" };
  }
  for (const plan of activePlans(input.planRows ?? [], now)) {
    if (planDomain(plan.def.shelf) !== domain) continue;
    return { kind: "plan", patternId: plan.def.id, title: plan.def.title[lang], day: Math.min(plan.day, plan.doc.durationDays), days: plan.doc.durationDays };
  }
  const band = olderBand(input.ageMonths);
  if (band) return { kind: "older", band };
  for (const program of PROGRAMS) {
    if (!shelves.has(program.shelf) || !programRenderable(program, now)) continue;
    const meta = programMeta(program.id);
    if (!meta) continue;
    const from = (meta as { enrolFromMonths?: number }).enrolFromMonths ?? meta.builtFor.fromMonths;
    const months = input.ageMonths;
    // The same rule as For you's Start (lib/programPage startablePrograms canEnrol): from the enrol age on.
    if (months !== null && months < from) continue;
    // V15 (no static week as progress): a program this child already finished says so, with its real date.
    const finishedAt = valid
      .filter((e) => e.status === "done" && e.programId === program.id && typeof e.finishedAt === "string")
      .map((e) => e.finishedAt as string).sort().pop();
    return { kind: "start", programId: program.id, name: meta.name[lang], describedAs: meta.describedAs[lang], weeks: program.weeks.length, ...(finishedAt ? { finishedAt } : {}) };
  }
  const practices = (input.practices ?? PRACTICES).filter((p) => shelves.has(p.shelf) && practiceRenderable(p, now)).length;
  return { kind: "none", practices };
}

/**
 * V15 slice A — "if no approved match, state that": true when the area has no
 * authored activity, game, story, plan or program to offer now (Do today,
 * Play it and Program all empty). The page then says so once and offers only
 * the existing safe doors (ask about the area, Care). Never a judgement of the child.
 */
export function noReadyIdea(lanes: Pick<AreaLanes, "doToday" | "play" | "program">): boolean {
  return !lanes.doToday && lanes.play.kind === "empty" && (lanes.program.kind === "none" || lanes.program.kind === "older");
}

export function areaLanes(input: AreaLaneInput): AreaLanes {
  const doToday = doTodayLane(input);
  return {
    domain: input.domain,
    notice: noticeLane(input),
    doToday,
    play: playLane(input, doToday),
    program: programLane(input),
    ai: AREA_AI[input.domain],
    others: AREA_OTHERS[input.domain],
  };
}
