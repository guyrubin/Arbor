import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { routineToPlan, routineDayKey } from "../../lib/routineTemplates";
import { ROUTINES } from "../../lib/routines";
import { DOMAIN_IDS } from "../../lib/domains/registry";
import type { ActionPlan, HeroJourneyRun } from "../../types";
import {
  ROUTINE_AREAS, lastSevenDays, playsThisWeek, practiceDayKeys, routineAreas, routineDaysThisWeek, shelfArea, storyAreas,
  storyNights, storyReadToday, tonightRoutines, weekStrip, placeTonight, routineMinutes, routineOwner, BEDTIME_ANCHOR,
} from "./togetherFrameModel";
import { TOGETHER_FRAME_COPY } from "./togetherFrameCopy";

/* H19 (Arbor 2.0, AB-Together-D): Tonight first; every card names its areas,
   counts what the family did and offers one action; counts are adult taps. */

const NOW = new Date(2026, 10, 16, 19, 0); // Mon 16 Nov 2026, 19:00
const byId = (id: string) => ROUTINES.find((r) => r.id === id)!;
const plan = (id: string, runs: Record<string, number[]> = {}, extra: Partial<ActionPlan> = {}): ActionPlan =>
  ({ ...routineToPlan(byId(id), "en", "Noa", NOW.getTime() - 3 * 86_400_000), routineRuns: runs, ...extra });
const day = (back: number) => routineDayKey(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - back));
const run = (storyId: string, iso: string): HeroJourneyRun => ({ id: `${storyId}-${iso}`, storyId, title: "The door", language: "en", startedAt: iso, render: {} as HeroJourneyRun["render"] });

describe("H19 · areas come from the eight-area registry", () => {
  it("every library routine names at least one registry area; an answer routine sits under Family", () => {
    for (const r of ROUTINES) for (const a of routineAreas(r.id)) expect(DOMAIN_IDS).toContain(a);
    expect(Object.keys(ROUTINE_AREAS).sort()).toEqual(ROUTINES.map((r) => r.id).sort());
    expect(routineAreas("answer")).toEqual(["family"]);
    expect(routineAreas(null)).toEqual(["family"]);
    expect(storyAreas("courage")).toEqual(["feelings"]);
    expect(shelfArea("words")).toBe("talking");
    expect(shelfArea("sleep")).toBe("body");
  });
});

describe("H19 · Tonight: the evening's routines in order, never an invented time", () => {
  it("keeps evening and night routines, orders a set time first, and counts today's ticks", () => {
    const bedtime = plan("bedtime", { [day(0)]: [0, 1] });
    const morning = plan("morning");
    const timed = plan("gratitude", {}, { routineSchedule: { days: [], time: "19:30" } });
    const rows = tonightRoutines([bedtime, morning, timed], NOW, (p) => p.title);
    expect(rows.map((r) => r.routineId)).toEqual(["gratitude", "bedtime"]);
    expect(rows[0].time).toBe("19:30");
    expect(rows[1].time).toBeNull();
    expect(rows[1].ticked).toBe(2);
  });

  it("a routine set for other weekdays is not tonight's", () => {
    const notToday = plan("bedtime", {}, { routineSchedule: { days: [(NOW.getDay() + 1) % 7], time: "19:30" } });
    expect(tonightRoutines([notToday], NOW, (p) => p.title)).toEqual([]);
  });

  it("a story counts as read tonight only when one was opened today", () => {
    expect(storyReadToday([run("s1", new Date(NOW.getTime() - 86_400_000).toISOString())], NOW)).toBe(false);
    expect(storyReadToday([run("s1", new Date(NOW.getTime() - 3_600_000).toISOString())], NOW)).toBe(true);
  });
});

describe("H19 · the last seven days: adult taps only, a quiet day is not drawn", () => {
  it("seven local days, oldest first, today last", () => {
    const days = lastSevenDays(NOW);
    expect(days).toHaveLength(7);
    expect(days[6].key).toBe(day(0));
    expect(days[0].key).toBe(day(6));
  });

  it("rows per routine, stories, programs and play; totals are plain integers", () => {
    const bedtime = plan("bedtime", { [day(0)]: [0, 1, 2], [day(2)]: [0], [day(9)]: [0, 1] });
    const runs = [run("s1", new Date(NOW.getTime() - 3_600_000).toISOString()), run("s2", new Date(NOW.getTime() - 20 * 86_400_000).toISOString())];
    const plays = [{ activityId: "a", timestamp: new Date(NOW.getTime() - 2 * 86_400_000).toISOString() }];
    const strip = weekStrip({ now: NOW, plans: [bedtime], routineTitle: (p) => p.title, runs, playLogs: plays, programs: [{ key: "talk", label: "Talk Together", days: [day(1), day(10)] }], labels: { stories: "Stories", play: "Play" } });
    expect(strip.rows.map((r) => r.kind)).toEqual(["routine", "story", "program", "play"]);
    expect(strip.rows[0].days).toEqual([false, false, false, false, true, false, true]);
    expect(strip.totals).toEqual({ routineSteps: 4, storiesRead: 1, gamesPlayed: 1, programDays: 1 });
    expect(routineDaysThisWeek(bedtime, NOW)).toBe(2);
    expect(playsThisWeek([{ activityId: "a", timestamp: plays[0].timestamp }, { activityId: "b", timestamp: plays[0].timestamp }], "a", NOW)).toBe(1);
    expect(storyNights(runs, "s1", NOW)).toEqual({ nights: 1, thisWeek: 1 });
  });

  it("program practice days come from completed practice rows; Not today is left out", () => {
    const rows = [
      { id: `practice.kid.${day(0)}`, source: "practice", status: "completed", outcome: "worked" },
      { id: `practice.kid.${day(1)}`, source: "practice", status: "completed", outcome: "not_today" },
      { id: `practice.other.${day(2)}`, source: "practice", status: "completed" },
      { id: `plan.kid.${day(3)}`, source: "plan", status: "completed" },
    ];
    expect(practiceDayKeys(rows, "kid")).toEqual([day(0)]);
  });
});

describe("H19 · the words: EN and HE, counts never a verdict", () => {
  const VERDICT = /\b(score|grade|percent|behind|ahead|on track|delayed?|streak|missed)\b|%/i;
  const flat = (o: unknown): string[] => typeof o === "string" ? [o] : typeof o === "function" ? [3, "Noa"].flatMap((a) => { try { return [String((o as (...x: unknown[]) => unknown)(a, a))]; } catch { return []; } }) : o && typeof o === "object" ? Object.values(o).flatMap(flat) : [];
  it("every key exists in both languages; Hebrew lines are Hebrew; no verdict word", () => {
    const en = TOGETHER_FRAME_COPY.en; const he = TOGETHER_FRAME_COPY.he;
    expect(Object.keys(he).sort()).toEqual(Object.keys(en).sort());
    for (const line of flat(en)) expect(line, line).not.toMatch(VERDICT);
    for (const line of flat(he).filter((l) => l.replace(/Noa|Arbor|[\d\s·:+–-]/g, "").length > 0)) expect(line, line).toMatch(/[֐-׿]/);
  });

  it("the frame says who runs what comes from the family assistant and that nothing measures the child", () => {
    expect(TOGETHER_FRAME_COPY.en.whoNote).toMatch(/family assistant/);
    expect(TOGETHER_FRAME_COPY.en.weekNote("Noa")).toMatch(/Nothing here measures/);
    const src = readFileSync(new URL("./TogetherFrame.tsx", import.meta.url), "utf8");
    // One stamp for the whole frame; it never declares the page's move itself.
    expect(src.match(/data-module=/g)).toHaveLength(1);
    expect(src).not.toMatch(/data-primary-move="/);
    // Who runs what reads the family plan's own lanes.
    expect(src).toContain("lanes(plan.dates, family.adults)");
    // The Kids Studio door asks for the one sheet (the second door, source "together").
    expect(src).toContain('requestKidsStudio({ source: "together" })');
  });
});

describe("S7 Together: rail, track and owner (AB-Together-D)", () => {
  it("TOGETHER-08: games played counts Kids Studio plays beside marked games, as counts", () => {
    const at = (back: number, h = 10) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - back, h).toISOString();
    const base = { now: NOW, plans: [], routineTitle: (p: ActionPlan) => p.title, runs: [], programs: [], labels: { stories: "Stories", play: "Play" } };
    expect(weekStrip({ ...base, playLogs: [] }).rows.some((r) => r.kind === "play")).toBe(false);
    const strip = weekStrip({ ...base, playLogs: [{ timestamp: at(0) }], kidPlays: [{ at: at(1) }, { at: at(1, 16) }, { at: at(12) }] });
    expect(strip.totals.gamesPlayed).toBe(3);
    const row = strip.rows.find((r) => r.kind === "play")!;
    expect(row.days.filter(Boolean)).toHaveLength(2);
    // Kids Studio alone still draws the play row.
    expect(weekStrip({ ...base, playLogs: [], kidPlays: [{ at: at(2) }] }).totals.gamesPlayed).toBe(1);
  });

  it("TOGETHER-02: tonight's segments sit by minutes on an evening window with 20-minute ticks", () => {
    const { segs, ticks } = placeTonight([{ time: "19:00", minutes: 15 }, { time: null, minutes: 10 }, { time: "20:00", minutes: 20 }]);
    expect(segs.map((s) => [s.start, s.end])).toEqual([[1140, 1155], [1155, 1165], [1200, 1220]]);
    expect(segs[0].left).toBeGreaterThan(0);
    for (let i = 1; i < segs.length; i++) expect(segs[i].left).toBeGreaterThanOrEqual(segs[i - 1].left + segs[i - 1].width - 0.01);
    expect(segs[2].left + segs[2].width).toBeLessThanOrEqual(100);
    expect(ticks.map((t) => t.label)).toEqual(["19:00", "19:20", "19:40", "20:00", "20:20"]);
    expect(ticks.filter((t) => t.last)).toHaveLength(1);
    expect(ticks.at(-1)!.last).toBe(true);
  });

  it("TOGETHER-02: with no times Arbor anchors at 19:30 and never invents an order", () => {
    const { segs, ticks } = placeTonight([{ time: null, minutes: 14 }, { time: null, minutes: 12 }]);
    expect(segs[0].start).toBe(BEDTIME_ANCHOR);
    expect(segs[1].start).toBe(segs[0].end);
    expect(ticks[0].label).toBe("19:30");
    expect(placeTonight([])).toEqual({ segs: [], ticks: [] });
  });

  it("routine minutes are about seven a step, between 10 and 25", () => {
    expect(routineMinutes(1)).toBe(10);
    expect(routineMinutes(3)).toBe(21);
    expect(routineMinutes(9)).toBe(25);
  });

  it("TOGETHER-11: the owner is today's holder of a date with the routine's title, else null", () => {
    const today = day(0);
    const dates = [
      { title: "Bedtime", date: day(1), holder: { uid: "a" } },
      { title: " bedtime ", date: today, holder: { uid: "b" } },
      { title: "Bath", date: today, holder: null },
    ];
    expect(routineOwner("Bedtime", dates, today)).toEqual({ uid: "b" });
    expect(routineOwner("Bath", dates, today)).toBeNull();
    expect(routineOwner("Morning", dates, today)).toBeNull();
    expect(routineOwner("", dates, today)).toBeNull();
  });

  it("HEBREW-03: the Hebrew frame copy names Arbor in Hebrew and carries every new key", () => {
    const flat = (o: unknown): string[] => typeof o === "string" ? [o] : typeof o === "function" ? [String((o as (...a: unknown[]) => unknown)("x", "y", "z"))] : o && typeof o === "object" ? Object.values(o).flatMap(flat) : [];
    expect(flat(TOGETHER_FRAME_COPY.he).join(" ")).not.toMatch(/Arbor/);
    for (const key of ["aiLookBack", "more", "playNowT", "storyOwnT"] as const) {
      expect(TOGETHER_FRAME_COPY.en[key]).toBeTruthy();
      expect(TOGETHER_FRAME_COPY.he[key]).toBeTruthy();
    }
    expect(TOGETHER_FRAME_COPY.en.card.allStepsDone).toBe("All steps done today");
    expect(TOGETHER_FRAME_COPY.en.card.stepLine(2, 5)).toMatch(/2 of 5 steps · tap a step as you go/);
    expect(TOGETHER_FRAME_COPY.he.startSub("19:30", 4, "דנה")).toContain("דנה");
  });
});
