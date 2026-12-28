/* ════════════════════════════════════════════════════════════════════════════
   H19 (Arbor 2.0, AB-Together-D) — the Together frame's model, pure.

   Together opens on Tonight, then Routines · Play · Stories · Programs. Every
   card names its areas (the eight-area registry), counts what the FAMILY did
   (ticks, reads, plays, practice days: never a measure of the child) and
   offers one action. The side rail reads the last seven days the same way and
   names who runs what from the family assistant (lib/familyPlan lanes).

   No React, no I/O. Counts are plain integers about adult taps; a day with
   nothing is simply not drawn (no streaks, no "missed").
   ════════════════════════════════════════════════════════════════════════════ */

import type { DomainId } from "../../lib/domains/registry";
import type { ShelfId } from "../../lib/shelves/registry";
import type { ActionPlan, DevelopmentMetricId, HeroJourneyRun } from "../../types";
import { routineDayKey, routineIdOfPlan, routineRunToday, routineStepCount } from "../../lib/routineTemplates";
import { routineSlot, type RhythmSlot } from "../companion/togetherRhythm";

export type TogetherTab = "routines" | "play" | "stories" | "programs";
export const TOGETHER_TABS: readonly TogetherTab[] = ["routines", "play", "stories", "programs"];

/** The route each tab lives on (the shell's pills, in this order). */
export const TOGETHER_TAB_ROUTE = { routines: "practice", play: "daily-play", stories: "stories", programs: "programs" } as const;

/* ── Areas: every card names the registry areas it touches ──────────────── */

/** The library routines and the areas they touch. A routine made from an
 *  answer has no template; it sits under Family (the registry's "routines"
 *  sub-area). */
export const ROUTINE_AREAS: Readonly<Record<string, readonly DomainId[]>> = {
  morning: ["feelings", "hands"],
  goodbye: ["feelings"],
  reconnect: ["family", "feelings"],
  meal: ["body", "hands"],
  tidy: ["hands", "thinking"],
  screens: ["family"],
  bedtime: ["body"],
  nap: ["body"],
  potty: ["body", "hands"],
  checkup: ["body"],
  calm: ["feelings"],
  gratitude: ["family", "talking"],
};
export function routineAreas(routineId: string | null): readonly DomainId[] {
  return (routineId && ROUTINE_AREAS[routineId]) || ["family"];
}

/** A story's virtue → the area it is read for (Stories names its areas too). */
const STORY_METRIC_AREAS: Readonly<Record<DevelopmentMetricId, readonly DomainId[]>> = {
  courage: ["feelings"],
  resilience: ["feelings"],
  empathy: ["playing", "feelings"],
  responsibility: ["family", "hands"],
  wisdom: ["thinking"],
  truth: ["family", "talking"],
};
export function storyAreas(metric: DevelopmentMetricId | undefined): readonly DomainId[] {
  return (metric && STORY_METRIC_AREAS[metric]) || ["talking"];
}

/** A program's shelf → its area. */
const SHELF_AREA: Readonly<Record<ShelfId, DomainId>> = {
  sleep: "body", food: "body", words: "talking", feelings: "feelings", play: "playing",
  moving: "moving", hands: "hands", school: "thinking", family: "family",
};
export function shelfArea(shelf: ShelfId): DomainId {
  return SHELF_AREA[shelf] ?? "family";
}

/* ── The last seven days ─────────────────────────────────────────────────── */

/** The last seven LOCAL days, oldest first, today last. */
export function lastSevenDays(now: Date): { key: string; date: Date }[] {
  const out: { key: string; date: Date }[] = [];
  for (let back = 6; back >= 0; back -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    out.push({ key: routineDayKey(date), date });
  }
  return out;
}

const localKey = (iso: string | undefined | null): string | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? routineDayKey(new Date(ms)) : null;
};

export interface WeekRow {
  key: string;
  label: string;
  kind: "routine" | "story" | "play" | "program";
  /** One flag per day of `lastSevenDays`: something happened that day. */
  days: boolean[];
}

export interface WeekTotals {
  routineSteps: number;
  storiesRead: number;
  gamesPlayed: number;
  programDays: number;
}

export interface WeekInput {
  now: Date;
  plans: readonly ActionPlan[];
  /** Title of a routine plan in the reader's language. */
  routineTitle: (plan: ActionPlan) => string;
  runs: readonly HeroJourneyRun[];
  playLogs: readonly { timestamp: string }[];
  /** TOGETHER-08: what was played in Kids Studio (the observations Weekly counts as
   *  Kids Studio, KID_ORIGINS), by time. Counted as games played, never how well. */
  kidPlays?: readonly { at: string }[];
  /** Practice day keys of the running programs (from the program page's own counts). */
  programs: readonly { key: string; label: string; days: readonly string[] }[];
  labels: { stories: string; play: string };
}

/**
 * The rows and the four totals the side rail draws. A routine row ticks a day
 * when any step was ticked that day; Stories when a story was opened; Play when
 * a game was marked played; a program on its practice days. Counts only.
 */
export function weekStrip(input: WeekInput): { days: { key: string; date: Date }[]; rows: WeekRow[]; totals: WeekTotals } {
  const days = lastSevenDays(input.now);
  const keys = days.map((d) => d.key);
  const rows: WeekRow[] = [];
  let routineSteps = 0;
  for (const plan of input.plans) {
    if (routineIdOfPlan(plan) === null) continue;
    const total = routineStepCount(plan);
    const flags = keys.map((key) => {
      const ticked = new Set(routineRunToday(plan, key).filter((i) => i >= 0 && i < total)).size;
      routineSteps += ticked;
      return ticked > 0;
    });
    rows.push({ key: plan.id, label: input.routineTitle(plan), kind: "routine", days: flags });
  }
  const runDays = input.runs.map((r) => localKey(r.completedAt || r.startedAt)).filter((k): k is string => !!k);
  const storiesRead = runDays.filter((k) => keys.includes(k)).length;
  if (input.runs.length > 0) rows.push({ key: "stories", label: input.labels.stories, kind: "story", days: keys.map((k) => runDays.includes(k)) });
  for (const p of input.programs) rows.push({ key: `program-${p.key}`, label: p.label, kind: "program", days: keys.map((k) => p.days.includes(k)) });
  const playDays = [...input.playLogs.map((p) => localKey(p.timestamp)), ...(input.kidPlays ?? []).map((p) => localKey(p.at))]
    .filter((k): k is string => !!k);
  const gamesPlayed = playDays.filter((k) => keys.includes(k)).length;
  if (playDays.length > 0) rows.push({ key: "play", label: input.labels.play, kind: "play", days: keys.map((k) => playDays.includes(k)) });
  const programDays = input.programs.reduce((n, p) => n + p.days.filter((d) => keys.includes(d)).length, 0);
  return { days, rows, totals: { routineSteps, storiesRead, gamesPlayed, programDays } };
}

/* ── Tonight ─────────────────────────────────────────────────────────────── */

export interface TonightRoutine {
  plan: ActionPlan;
  routineId: string | null;
  title: string;
  /** "19:30" when the family set a time, else null (Arbor never invents one). */
  time: string | null;
  steps: number;
  ticked: number;
  slot: RhythmSlot;
}

const EVENING: ReadonlySet<RhythmSlot> = new Set<RhythmSlot>(["evening", "night"]);

/** The routines that belong to tonight: an evening or night template, or a routine set for 16:00 or later. */
export function tonightRoutines(plans: readonly ActionPlan[], now: Date, title: (plan: ActionPlan) => string): TonightRoutine[] {
  const key = routineDayKey(now);
  const out: TonightRoutine[] = [];
  for (const plan of plans) {
    const routineId = routineIdOfPlan(plan);
    if (routineId === null) continue;
    const time = plan.routineSchedule?.time && /^\d{2}:\d{2}$/.test(plan.routineSchedule.time) ? plan.routineSchedule.time : null;
    const days = plan.routineSchedule?.days;
    if (Array.isArray(days) && days.length > 0 && !days.includes(now.getDay())) continue;
    const slot = routineSlot(routineId);
    const evening = time ? time >= "16:00" : EVENING.has(slot);
    if (!evening) continue;
    const steps = routineStepCount(plan);
    out.push({ plan, routineId, title: title(plan), time, steps, ticked: new Set(routineRunToday(plan, key)).size, slot });
  }
  // Timed first by the clock, then the evening before the night, then the library's order.
  return out.sort((a, b) => (a.time ?? "99") .localeCompare(b.time ?? "99") || Number(a.slot === "night") - Number(b.slot === "night"));
}

/** Story runs opened today (local day). */
export function storyReadToday(runs: readonly HeroJourneyRun[], now: Date): boolean {
  const key = routineDayKey(now);
  return runs.some((r) => localKey(r.startedAt) === key);
}

/** How many distinct days a story was opened, and how many of those in the last seven. */
export function storyNights(runs: readonly HeroJourneyRun[], storyId: string, now: Date): { nights: number; thisWeek: number } {
  const keys = new Set(lastSevenDays(now).map((d) => d.key));
  const days = new Set(runs.filter((r) => r.storyId === storyId).map((r) => localKey(r.startedAt)).filter((k): k is string => !!k));
  return { nights: days.size, thisWeek: [...days].filter((k) => keys.has(k)).length };
}

/** Days in the last seven on which any step of this routine was ticked. */
export function routineDaysThisWeek(plan: ActionPlan, now: Date): number {
  const total = routineStepCount(plan);
  return lastSevenDays(now).filter(({ key }) => routineRunToday(plan, key).some((i) => i >= 0 && i < total)).length;
}

/** Times an activity was marked played in the last seven days. */
export function playsThisWeek(logs: readonly { activityId: string; timestamp: string }[], activityId: string, now: Date): number {
  const keys = new Set(lastSevenDays(now).map((d) => d.key));
  return logs.filter((l) => l.activityId === activityId && keys.has(localKey(l.timestamp) ?? "")).length;
}

/** The local days with a completed program practice (actionLoops `practice.<childId>.<day>`, "Not today" left out). */
export function practiceDayKeys(rows: readonly { id: string; source?: string; status?: string; outcome?: string | null }[], childId: string): string[] {
  const prefix = `practice.${childId}.`;
  const out = new Set<string>();
  for (const r of rows) {
    if (r.source !== "practice" || r.status !== "completed" || r.outcome === "not_today" || !r.id.startsWith(prefix)) continue;
    out.add(r.id.slice(prefix.length));
  }
  return [...out];
}

/** TOGETHER-11: who runs a routine tonight, from the family assistant's dates (null when no one is set). */
export function routineOwner<T extends { title: string; date: string; holder?: { uid: string } | null }>(
  routineTitle: string, dates: readonly T[], todayKey: string,
): T["holder"] | null {
  const want = routineTitle.trim().toLocaleLowerCase();
  if (!want) return null;
  const hit = dates.find((d) => d.date === todayKey && !!d.holder && d.title.trim().toLocaleLowerCase() === want);
  return hit?.holder ?? null;
}
