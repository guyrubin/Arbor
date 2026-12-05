import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BehaviorLog, Milestone, PracticeEvent, SpeechAttempt } from "../types";
import { domainBands, domainConfidence, memoryGridSize } from "./signals";
import { watchSignals, type WatchInput } from "./watch";
import { composeWeek, suggestObjectives } from "./journey";
import { computeAchievements } from "./achievements";
import { recommend } from "./signals";

const ev = (kind: PracticeEvent["kind"], domain: PracticeEvent["domain"], correct?: boolean, score?: number, meta?: string): PracticeEvent => ({
  id: `e-${Math.random()}`, kind, domain, correct, score, meta, timestamp: new Date().toISOString(),
});

const ms = (domain: Milestone["domain"], checked: boolean): Milestone => ({
  id: `m-${Math.random()}`, domain, ageGroup: "4-5", title: "t", description: "d", checked,
});

describe("bands with practice events + hero metrics", () => {
  // B-KID-90 re-pin (RULINGS R6 / G-C1: stop): the Feelings quiz is a kid
  // game — its right answers no longer lift the emotional band.
  it("Feelings Lab quiz accuracy no longer moves the emotional band", () => {
    const withEvents = domainBands([ms("attachment_regulation", false)], [], [], [],
      [ev("emotion-id", "emotional", true), ev("emotion-id", "emotional", true), ev("emotion-id", "emotional", true)]);
    const without = domainBands([ms("attachment_regulation", false)], [], [], []);
    const e1 = withEvents.find((b) => b.domain === "emotional")!;
    const e0 = without.find((b) => b.domain === "emotional")!;
    expect(e1.signal).toBe(e0.signal);
    expect(e1.basis).not.toContain("Feelings Lab");
  });

  // B-BOOK-60 (supersedes the capped empathy nudge): a story choice is never
  // evidence about the child.
  it("story-choice metrics move no band", () => {
    const bands = domainBands([], [], [], [], [], { empathy: 10, courage: 10, resilience: 10, responsibility: 0, wisdom: 0 });
    expect(bands).toEqual(domainBands([], [], [], []));
    for (const b of bands) expect(b.basis).not.toContain("story choices");
  });

  // B-KID-90 re-pin: Mind Vault scores are play, not a cognition input.
  it("memory scores no longer blend into cognition", () => {
    const bands = domainBands([], [], [], [], [ev("memory", "cognition", undefined, 90), ev("memory", "cognition", undefined, 80)]);
    const cog = bands.find((b) => b.domain === "cognition")!;
    expect(cog.basis).not.toContain("Memory Match");
    expect(cog).toEqual(domainBands([], [], [], []).find((b) => b.domain === "cognition"));
  });
});

describe("confidence", () => {
  // B-GAME-17: only observation (milestones, missions, speech, the parent's
  // Words & Express practice) builds confidence; kid-game volume does not.
  it("confidence grows with observed data", () => {
    expect(domainConfidence("language", [], [], [], [], [])).toBe("low");
    const events = Array.from({ length: 25 }, () => ev("vocab-naming", "language", true));
    expect(domainConfidence("language", [], [], [], events, [])).toBe("high");
    const quiz = Array.from({ length: 25 }, () => ev("emotion-id", "emotional", true));
    expect(domainConfidence("emotional", [], [], [], quiz, [])).toBe("low");
  });

  // B-GROWTH-22a: the "one snapshot per ISO week" and "trend vs previous
  // snapshot" cases went with pendingSnapshot/bandTrend (no stored grades).
});

describe("watch signals (non-diagnostic guardrails)", () => {
  const log = (daysBack: number, intensity: number, durationMinutes = 20): BehaviorLog => ({
    id: `l-${Math.random()}`, timestamp: new Date(Date.now() - daysBack * 86400000).toISOString(),
    behaviorType: "Meltdown", intensity, durationMinutes, trigger: "t", response: "r", context: "Home", resolved: false,
  });
  const base: WatchInput = {
    age: 5, screeningWatchLabels: [], logs: [], stats: [], bands: domainBands([], [], [], []),
    missions: [], adventureScenes: 0,
  };

  it("stays silent without real data volume", () => {
    expect(watchSignals(base)).toHaveLength(0);
  });

  // CARE-03 / A2-06 (Guy, 5 Dec 2026) re-pin: the age-norm speech rule
  // ("lagging past typical age") is removed — speech practice is a count and
  // raises no watch signal, at any age, however the legacy rated tries went.
  it("raises no speech-sounds signal from practice stats at any age (no age-norm comparison)", () => {
    const stats = [{ sound: "p", attempts: 10, rated: 10, accuracy: 30, recentAccuracy: 30, trend: "flat" as const, levelReached: "word" as const }];
    for (const age of [2, 5, 9]) {
      expect(watchSignals({ ...base, age, stats }).find((s) => s.id === "speech-sounds"), `age ${age}`).toBeUndefined();
    }
    const src = readFileSync(join(__dirname, "watch.ts"), "utf8");
    expect(src).not.toMatch(/BAND_TYPICAL_MAX|typicalAge|typically settled/);
  });

  it("escalates frequent intense moments to discuss with volume + duration", () => {
    const logs = Array.from({ length: 11 }, (_, i) => log(i, 5, 20));
    const signals = watchSignals({ ...base, logs });
    expect(signals[0].level).toBe("discuss");
    expect(signals[0].evidence.length).toBeGreaterThan(0);
    expect(signals[0].plan.join(" ")).toMatch(/professional/i);
  });

  it("carries screening flags with observable language only", () => {
    const signals = watchSignals({ ...base, screeningWatchLabels: [{ domain: "social_development", label: "Social development" }] });
    expect(signals).toHaveLength(1);
    expect(signals[0].domain).toBe("social");
    expect(signals[0].level).toBe("monitor");
  });
});

describe("journey composer", () => {
  const bands = domainBands([ms("attachment_regulation", false), ms("language_communication", true)], [], [], []);
  const rec = recommend(bands, []);

  it("builds a 7-day plan with the focus domain on 3 days", () => {
    const week = composeWeek(bands, rec, "2026-06-12");
    expect(week).toHaveLength(7);
    expect(week.filter((d) => d.isToday)).toHaveLength(1);
    const focusDays = week.filter((d) => {
      const tabByDomain: Record<string, string[]> = {
        speech: ["speech", "mimic"], language: ["speech"], emotional: ["feelings"], cognition: ["adventures"], social: ["stories", "adventures"],
      };
      return tabByDomain[rec.domain].includes(d.extra.tab);
    });
    expect(focusDays.length).toBeGreaterThanOrEqual(3);
  });

  it("is deterministic for the same week", () => {
    const a = composeWeek(bands, rec, "2026-06-12");
    const b = composeWeek(bands, rec, "2026-06-12");
    expect(a.map((d) => d.extra.title)).toEqual(b.map((d) => d.extra.title));
  });

  it("suggests 3 monthly objectives aimed at weak domains", () => {
    const objs = suggestObjectives(bands, "2026-06");
    expect(objs).toHaveLength(3);
    expect(new Set(objs.map((o) => o.id)).size).toBe(3);
    expect(objs.every((o) => o.month === "2026-06" && !o.done)).toBe(true);
  });
});

describe("achievements + adaptive difficulty", () => {
  it("badges are effort-based and start unearned", () => {
    const none = computeAchievements({ speech: [], mimic: [], missions: [], adventures: [], events: [], stats: [], daysPracticed: 0, heroRuns: 0 });
    expect(none.every((a) => !a.earned)).toBe(true);
    const some = computeAchievements({
      speech: [{ id: "s", sound: "s", level: "word", target: "sun", result: "got", method: "parent", timestamp: new Date().toISOString() } as SpeechAttempt],
      mimic: [], missions: [], adventures: [], events: [], stats: [], daysPracticed: 3, heroRuns: 1,
    });
    expect(some.find((a) => a.id === "first-step")!.earned).toBe(true);
    expect(some.find((a) => a.id === "days-3")!.earned).toBe(true);
    expect(some.find((a) => a.id === "story-hero")!.earned).toBe(true);
  });

  // KID-6: the no-pressure doctrine, locked in tests. Day-count badges key off
  // MONOTONIC daysPracticed (distinct practice days — only ever grows), never a
  // resettable consecutive-day streak, and no badge copy is loss-framed.
  it("day-count badges are monotonic — 3 spread-out days earn them, and copy has no streak language", () => {
    const base = { speech: [], mimic: [], missions: [], adventures: [], events: [], stats: [], heroRuns: 0 };
    // 3 distinct NON-consecutive practice days would reset any streak to 1;
    // daysPracticed still counts 3, so the badge is earned.
    const spread = computeAchievements({ ...base, daysPracticed: 3 });
    expect(spread.find((a) => a.id === "days-3")!.earned).toBe(true);
    expect(spread.find((a) => a.id === "days-7")!.earned).toBe(false);
    const seven = computeAchievements({ ...base, daysPracticed: 7 });
    expect(seven.find((a) => a.id === "days-7")!.earned).toBe(true);
    // No badge may carry loss-framed streak copy ("streak", "in a row",
    // "straight days") — the old streak-3/streak-7 badges must never return.
    for (const a of seven) {
      expect(`${a.id} ${a.title} ${a.detail}`).not.toMatch(/streak|in a row|straight day/i);
    }
    expect(seven.some((a) => a.id === "streak-3" || a.id === "streak-7")).toBe(false);
  });

  it("memory grid grows with sustained success and eases back", () => {
    expect(memoryGridSize([])).toBe(6);
    expect(memoryGridSize([90, 90, 90])).toBe(8);
    expect(memoryGridSize([90, 90, 90, 90, 90, 90])).toBe(12);
    expect(memoryGridSize([90, 90, 30, 30, 30])).toBe(6);
  });
});
