/**
 * H24 (KS-Studio §1–§4) — the Kids Studio session: the worlds a parent may open
 * (age, language, never the microphone world), the plan's life from the sheet's
 * hand-over to the exit recap, a sun instead of a countdown, and counts only.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  KIDS_STUDIO_MINUTES, defaultOpenWorlds, endStudioSession, kidsStudioWorldsFor, markStudioGreeted, noteStudioFinish, noteStudioSitting,
  parseStudioSession, playedWorlds, readStudioSession, resetStudioSessionForTests, sessionOver, setStudioCurrent,
  startStudioSession, studioSessionAllows, sunFraction, takeEndedStudioSession, tomorrowWorld, validPlan,
} from "./kidsStudioSession";

const ISO = new Date().toISOString().slice(0, 10);
const child = (months: number) => ({ id: "synthetic", name: "Aster", age: Math.floor(months / 12), ageMonths: months, ageMonthsAsOf: ISO });

beforeEach(() => resetStudioSessionForTests());

describe("H24 · the worlds a parent may open", () => {
  it("a three-year-old: Story Quest, Hero Pose, Beat Keeper first; never Sound Lab (microphone, D7)", () => {
    const worlds = kidsStudioWorldsFor(child(40), "en").map((w) => w.id);
    expect(worlds.slice(0, 3)).toEqual(["adventures", "pose", "beat"]);
    expect(worlds).not.toContain("speech");
    expect(worlds).not.toContain("reading"); // Spell Forge is made for five and up
    // Polish 2 Dec (KS-Studio §1): two worlds open by default, the third drawn off.
    expect(defaultOpenWorlds(kidsStudioWorldsFor(child(40), "en"))).toEqual(["adventures", "pose"]);
  });
  it("a six-year-old in Hebrew gets Spell Forge too; a toddler gets none", () => {
    expect(kidsStudioWorldsFor(child(74), "he").map((w) => w.id)).toContain("reading");
    expect(kidsStudioWorldsFor(child(22), "en")).toEqual([]);
  });
  it("each world carries the unit the recap counts in", () => {
    const units = Object.fromEntries(kidsStudioWorldsFor(child(74), "en").map((w) => [w.id, w.unit]));
    expect(units.adventures).toBe("stories");
    expect(units.pose).toBe("rounds");
  });
});

describe("H24 · the plan's life", () => {
  it("only 10, 15 or 20 minutes and at least one known world make a plan", () => {
    expect(KIDS_STUDIO_MINUTES).toEqual([10, 15, 20]);
    expect(validPlan({ worlds: ["pose"], minutes: 15 })).toBe(true);
    expect(validPlan({ worlds: [], minutes: 15 })).toBe(false);
    expect(validPlan({ worlds: ["speech"], minutes: 15 })).toBe(false);
    expect(validPlan({ worlds: ["pose"], minutes: 60 })).toBe(false);
    expect(parseStudioSession("{bad")).toBeNull();
  });
  it("start → hello → a world → finished sittings → end → the recap reads it once", () => {
    startStudioSession({ worlds: ["adventures", "pose"], minutes: 10 }, 1_000);
    let s = readStudioSession()!;
    expect(s.greeted).toBe(false);
    markStudioGreeted();
    setStudioCurrent("beat"); // not opened: never current
    expect(readStudioSession()!.current).toBeNull();
    noteStudioSitting();
    setStudioCurrent("adventures", "arcade");
    noteStudioSitting(); noteStudioSitting();
    setStudioCurrent("pose", "arcade");
    noteStudioSitting();
    s = readStudioSession()!;
    expect(s.greeted).toBe(true);
    expect(playedWorlds(s)).toEqual([{ id: "adventures", n: 2 }, { id: "pose", n: 1 }]);
    expect(studioSessionAllows(s, "pose")).toBe(true);
    expect(studioSessionAllows(s, "memory")).toBe(false);
    expect(studioSessionAllows(null, "memory")).toBe(true);
    endStudioSession();
    expect(readStudioSession()).toBeNull();
    expect(takeEndedStudioSession()?.played).toEqual({ adventures: 2, pose: 1 });
    expect(takeEndedStudioSession()).toBeNull();
  });
  it("a Studio-hosted world counts its result, never its inner sittings as well", () => {
    startStudioSession({ worlds: ["beat"], minutes: 10 }, 1);
    setStudioCurrent("beat", "studio");
    noteStudioSitting(); // Beat Keeper's own count inside the Studio card
    noteStudioFinish("beat");
    noteStudioFinish("memory"); // not in view
    expect(readStudioSession()!.played).toEqual({ beat: 1 });
  });
  it("the stored shape holds world ids, minutes, times and counts — no child id, name or content", () => {
    startStudioSession({ worlds: ["pose"], minutes: 15 }, 5);
    expect(Object.keys(readStudioSession()!).sort()).toEqual(["current", "greeted", "minutes", "played", "startedAt", "worlds"]);
  });
});

describe("H24 · a sun, never a countdown", () => {
  const s = { startedAt: 0, minutes: 10 as const };
  it("shrinks from 1 to 0 over the minutes, then the session is over", () => {
    expect(sunFraction(s, 0)).toBe(1);
    expect(sunFraction(s, 5 * 60_000)).toBeCloseTo(0.5);
    expect(sunFraction(s, 11 * 60_000)).toBe(0);
    expect(sessionOver(s, 9 * 60_000)).toBe(false);
    expect(sessionOver(s, 10 * 60_000)).toBe(true);
  });
});

describe("H24 · tomorrow's item", () => {
  it("an opened world not reached today, else the one played least", () => {
    expect(tomorrowWorld({ worlds: ["adventures", "pose", "beat"], played: { adventures: 2 } })).toBe("pose");
    expect(tomorrowWorld({ worlds: ["adventures", "pose"], played: { adventures: 2, pose: 1 } })).toBe("pose");
  });
});
