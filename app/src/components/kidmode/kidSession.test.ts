/**
 * KS-Studio §1–4 (H24): the Kids Studio sitting — places by age, the plan → hand-over → clock
 * sequence, the shrinking sun (never a digit) and what the hand-back counts. Synthetic ids only.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  activeMs, beginKidSession, currentKidSession, endKidSession, finishHandover, noteKidPlace, openRooms,
  pauseKidClock, planKidSession, resetKidSessionForTest, resumeKidClock, roomsForAge, sunStep, sunWords, timeLeft,
} from "./kidSession";
import { kidSessionCopy } from "./kidSessionCopy";
import type { ChildAgeProfile } from "../../lib/childAge";
import { lastKidsStudioMinutes, rememberKidsStudioMinutes } from "../../lib/kidsStudioMinutes";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import { vi } from "vitest";

const MIN = 60_000;
const young = { ageMonths: 48 } as ChildAgeProfile;
const older = { ageMonths: 96 } as ChildAgeProfile;

afterEach(() => resetKidSessionForTest());

describe("places by age (KIDS-05)", () => {
  it("ages 3–5 get three places; older children every place; unknown age is never guessed young", () => {
    expect(roomsForAge(young)).toEqual(["toybox", "story", "cozy"]);
    expect(roomsForAge(older).length).toBe(5);
    expect(roomsForAge({} as ChildAgeProfile).length).toBe(5);
  });
  it("the parent's choice narrows the age's places and never widens them", () => {
    expect(openRooms(young, ["sound", "story"])).toEqual(["story"]);
    expect(openRooms(older, ["trail"])).toEqual(["trail"]);
    expect(openRooms(young, ["sound"])).toEqual([]);
    expect(openRooms(older, [])).toEqual([]);
    expect(openRooms(young, null)).toEqual(["toybox", "story", "cozy"]);
  });
});

describe("the sitting (KIDS-01, KIDS-02, KIDS-03)", () => {
  it("a planned sitting starts with the hand-over and its clock starts at Let's go", () => {
    planKidSession({ childId: "c-test", minutes: 10, rooms: ["toybox"] });
    const s = beginKidSession("c-test", 0);
    expect(s.handover).toBe(true);
    expect(s.runningSince).toBeNull();
    expect(timeLeft(s, 5 * MIN)).toBe(1);
    finishHandover(1 * MIN);
    const live = currentKidSession()!;
    expect(live.handover).toBe(false);
    expect(timeLeft(live, 6 * MIN)).toBeCloseTo(0.5);
    expect(timeLeft(live, 20 * MIN)).toBe(0);
  });
  it("a plan for another child, or no plan, begins an open-ended sitting with no hand-over", () => {
    planKidSession({ childId: "c-other", minutes: 15, rooms: [] });
    const s = beginKidSession("c-test", 0);
    expect(s.handover).toBe(false);
    expect(s.minutes).toBeNull();
    expect(timeLeft(s, 99 * MIN)).toBeNull();
  });
  it("a hidden page pauses the clock and the hand-over is never resumed past", () => {
    planKidSession({ childId: "c-test", minutes: 10, rooms: [] });
    beginKidSession("c-test", 0);
    resumeKidClock(0);
    expect(currentKidSession()!.runningSince).toBeNull();
    finishHandover(0);
    pauseKidClock(2 * MIN);
    expect(activeMs(currentKidSession()!, 9 * MIN)).toBe(2 * MIN);
    resumeKidClock(9 * MIN);
    expect(activeMs(currentKidSession()!, 10 * MIN)).toBe(3 * MIN);
  });
  it("the summary counts minutes and distinct places only, and a timed sitting counts no more than its plan", () => {
    planKidSession({ childId: "c-test", minutes: 15, rooms: [] });
    beginKidSession("c-test", 0);
    finishHandover(0);
    noteKidPlace("room:toybox");
    noteKidPlace("room:toybox");
    noteKidPlace("home");
    noteKidPlace("game:garage");
    const sum = endKidSession(40 * MIN)!;
    expect(sum).toEqual({ childId: "c-test", minutes: 15, places: 2, startedAt: 0, timed: true });
    expect(Object.keys(sum).sort()).toEqual(["childId", "minutes", "places", "startedAt", "timed"]);
    expect(currentKidSession()).toBeNull();
  });
  it("an open-ended sitting rounds to at least one minute", () => {
    beginKidSession("c-test", 0);
    expect(endKidSession(10_000)!.minutes).toBe(1);
  });
});

describe("the sun (KIDS-03)", () => {
  it("steps in twelfths, or quarters with reduced motion, and never below zero", () => {
    expect(sunStep(1, false)).toBe(1);
    expect(sunStep(0.5, true)).toBe(0.5);
    expect(sunStep(0.3, true)).toBe(0.5);
    expect(sunStep(-1, false)).toBe(0);
  });
  it("speaks in words, never a digit, in English and Hebrew", () => {
    for (const lang of ["en", "he"] as const) {
      for (const left of [1, 0.7, 0.5, 0.3, 0.05]) {
        const words = kidSessionCopy(lang).sun[sunWords(left)];
        expect(words).toBeTruthy();
        expect(words).not.toMatch(/\d/);
      }
    }
  });
});

describe("the chosen length is remembered for the next sheet and Together's button (TOGETHER-05)", () => {
  const mem = new Map<string, string>();
  const ls = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)); }, removeItem: (k: string) => { mem.delete(k); } };
  it("15 until the parent chooses; planning a sitting remembers its length; only 10, 15 or 20 count", () => {
    vi.stubGlobal("localStorage", ls);
    try {
      mem.clear();
      expect(lastKidsStudioMinutes()).toBe(15);
      planKidSession({ childId: "kid-a", minutes: 20, rooms: ["story"] });
      expect(lastKidsStudioMinutes()).toBe(20);
      rememberKidsStudioMinutes(45);
      expect(lastKidsStudioMinutes()).toBe(20);
      mem.set("arbor.kidsStudio.minutes", "nonsense");
      expect(lastKidsStudioMinutes()).toBe(15);
    } finally { vi.unstubAllGlobals(); }
  });
  it("Together's Kids Studio button names the chosen length, EN and HE", () => {
    for (const m of [10, 15, 20]) {
      expect(TOGETHER_FRAME_COPY.en.kidsStart(m)).toBe(`Start Kids Studio · ${m} min`);
      expect(TOGETHER_FRAME_COPY.he.kidsStart(m)).toContain(`${m} דק׳`);
    }
  });
});
