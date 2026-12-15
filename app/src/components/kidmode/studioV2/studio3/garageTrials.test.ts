import { describe, expect, it } from "vitest";
import { GARAGE_WHEELS, GARAGE_ADDONS, GARAGE_START, garageOutcome } from "./garageRules";
import { trajectory, trialMet, trialRepair, trialWords } from "./garageTrials";

const builds = GARAGE_WHEELS.flatMap(wheels =>
  GARAGE_ADDONS.flatMap(addon => ([1,2,3] as const).map(winds => ({ wheels, winds, addon }))));

describe("Older garage challenges", () => {
  it("gives each build a distinct bounded course trace", () => {
    const routes = builds.map(build => {
      const route = trajectory(build);
      expect(route[0]).toMatchObject({x:9.5, y:77, t:0});
      expect(route.every(p => p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100)).toBe(true);
      const end = route.at(-1)!;
      expect(end.x > 66).toBe(["jump","loop"].includes(garageOutcome(build)));
      return JSON.stringify(route);
    });
    expect(new Set(routes).size).toBe(27);
  });
  it("keeps free build free and requires more than a wheel swap", () => {
    for (const wheels of GARAGE_WHEELS) expect(trialMet("flag", { ...GARAGE_START, wheels })).toBe(false);
    for (const goal of ["flag", "bounce", "loop"] as const) {
      const valid = builds.filter(build => trialMet(goal,build));
      expect(valid.length).toBeGreaterThan(0);
      expect(valid.length).toBeLessThan(8);
    }
    expect(builds.some(build => trialMet("free",build))).toBe(false);
  });
});

it("only requests missing parts and the remaining turns on all builds", () => {
  for(const lang of ["en","he"] as const) {
    const w = trialWords[lang];
    for (const build of builds) for (const goal of ["flag","bounce","loop","free"] as const) {
      const repair = trialRepair(goal, build, lang);
      if (goal === "free" || trialMet(goal,build)) { expect(repair).toBeNull(); continue; }
      expect(repair?.hint).toBeTruthy();
      const extra = goal === "loop" ? 0 : Number(build.wheels === "big");
      const turns = (goal === "bounce" ? 2 : 3) - extra - build.winds;
      expect(repair!.hint.includes(w.wind)).toBe(turns === 1);
      expect(repair!.hint.includes(w.twice)).toBe(turns === 2);
      expect(repair!.hint.includes(w.flagFit)).toBe(goal === "flag" && build.addon !== "flag");
      expect(repair!.hint.includes(w.bumper)).toBe(goal === "bounce" && build.addon !== "bumper");
      expect(repair!.hint.includes(w.wing)).toBe(goal === "loop" && build.addon !== "wing");
      expect(repair!.hint.includes(w.soft)).toBe(goal === "loop" && build.wheels !== "bouncy");
    }
  }
});
