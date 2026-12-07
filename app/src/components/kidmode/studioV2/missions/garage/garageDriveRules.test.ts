/** Chaos Garage → the big track: the parts genuinely change the REAL racer's runs, the racer
 *  without a build is untouched, every build still reaches the flower, the door is 5–8 only,
 *  and the words only claim what happened. Synthetic children only. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAPTERS, MAX_CLICKS, NEUTRAL_TUNE, TUNE_BOUNDS, boundedTune, buildCourse, rollOut, startRun, stepRun, steadyPilot, turnsLeft,
  type Course, type RoverTune, type RunEvent, type RunEventKind, type RunState,
} from "../../games/makers/windupRace/windupRaceRules";
import { GARAGE_ADDONS, GARAGE_WHEELS, type GarageBuild, type GarageWinds } from "../../studio3/garageRules";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { garageDriveCopy } from "./garageDriveCopy";
import {
  GARAGE_DRIVE_COURSES, GARAGE_DRIVE_NEXT, garageChangedPart, garageDriveCourse, garageDriveOffered, garageDriveOlder, garageDriveReduce,
  garageDriveStart, garageDriveSummary, garageImproveChoices, garageLiveLine, garageTune, type GarageDriveAction, type GarageDriveStage,
} from "./garageDriveRules";

const WINDS: readonly GarageWinds[] = [1, 2, 3];
const ALL_BUILDS: GarageBuild[] = GARAGE_WHEELS.flatMap((wheels) => WINDS.flatMap((winds) => GARAGE_ADDONS.map((addon) => ({ wheels, winds, addon }))));
const BASE: GarageBuild = { wheels: "small", winds: 2, addon: "flag" };
const straight = buildCourse(GARAGE_DRIVE_COURSES.gentle.chapter, GARAGE_DRIVE_COURSES.gentle.seed);
const alley = buildCourse(GARAGE_DRIVE_COURSES.windy.chapter, GARAGE_DRIVE_COURSES.windy.seed);
const drive = (course: Course, build: GarageBuild | null, clicks: number) => rollOut(course, course.start, clicks, steadyPilot, "low", build ? garageTune(build) : undefined);
const without = (run: RunState) => { const { tune: _tune, ...rest } = run; return rest; };

/** Wind `clicks` again and again from wherever Rover rests (the racer's own retry), like a child would. */
function runsToFlower(course: Course, tune: RoverTune | undefined, clicks: number, cap = 40): number | null {
  let x = course.start, balls: RunState["balls"] | undefined;
  for (let n = 1; n <= cap; n++) {
    const run = startRun(course, x, clicks, "low", balls, tune), events: RunEvent[] = [];
    let guard = 6000;
    while (!run.done && guard-- > 0) stepRun(course, run, { lean: !!steadyPilot(run).lean, line: "low" }, events);
    if (run.goal) return n;
    x = run.x; balls = run.balls;
  }
  return null;
}

describe("the racer without a build is the racer it always was", () => {
  it("the racer's own Rover written as a tune makes the very same runs, events and all", () => {
    for (const seed of [7, 31, 42]) for (const id of CHAPTERS) for (const clicks of [2, 5, MAX_CLICKS]) {
      const course = buildCourse(id, seed);
      const plain = rollOut(course, course.start, clicks, steadyPilot);
      const neutral = rollOut(course, course.start, clicks, steadyPilot, "low", NEUTRAL_TUNE);
      expect(plain.run.tune, `${id} ${seed} ${clicks}`).toBeUndefined();
      expect(without(neutral.run), `${id} ${seed} ${clicks}`).toEqual(plain.run);
      expect(neutral.events, `${id} ${seed} ${clicks}`).toEqual(plain.events);
    }
  });
  it("pinned runs of the racer's own Rover land where they always did (values from the pre-garage engine)", () => {
    // Computed with the engine at 45389aeb (before RoverTune); a change here is a change to the accepted racer.
    expect(drive(straight, null, 4).run.x).toBeCloseTo(23.78, 1);
    expect(drive(alley, null, 4).run.x).toBeCloseTo(19.1, 1);
    expect(drive(alley, null, 7).run.x).toBeCloseTo(47.8, 1);
    expect(drive(alley, null, MAX_CLICKS).run.goal).toBe(true);
  });
  it("tunes stay in their bounds; a broken field falls back to the racer's own value", () => {
    for (const build of ALL_BUILDS) {
      const tune = garageTune(build);
      for (const [key, [lo, hi]] of Object.entries(TUNE_BOUNDS) as [keyof RoverTune, readonly [number, number]][]) {
        expect(tune[key], `${JSON.stringify(build)} ${key}`).toBeGreaterThanOrEqual(lo);
        expect(tune[key], `${JSON.stringify(build)} ${key}`).toBeLessThanOrEqual(hi);
      }
    }
    expect(boundedTune({ rolling: Number.NaN, spring: 99, wind: -4 })).toEqual({ ...NEUTRAL_TUNE, spring: TUNE_BOUNDS.spring[1], wind: TUNE_BOUNDS.wind[0] });
  });
  it("a tight spring stores more per click, and the key still unwinds over the clicks wound", () => {
    const run = startRun(alley, alley.start, 4, "low", undefined, garageTune({ ...BASE, winds: 3 }));
    expect(run.energy).toBeCloseTo(startRun(alley, alley.start, 4).energy * 1.2);
    expect(turnsLeft(run)).toBeCloseTo(4);
  });
});

describe("each part measurably changes the run (fixed seeds, the steady pilot)", () => {
  const at = (course: Course, build: GarageBuild, clicks: number) => drive(course, build, clicks).run.x;
  it("wheels: big roll further than small, bouncy squish to less far (both courses)", () => {
    for (const [course, clicks] of [[straight, 4], [alley, 6]] as const) {
      const small = at(course, BASE, clicks), big = at(course, { ...BASE, wheels: "big" }, clicks), bouncy = at(course, { ...BASE, wheels: "bouncy" }, clicks);
      expect(big - small, course.id).toBeGreaterThan(1);
      expect(small - bouncy, course.id).toBeGreaterThan(0.5);
    }
  });
  it("bouncy wheels keep all their speed on landing (the racer keeps 0.96)", () => {
    const speedAfterLanding = (build: GarageBuild) => {
      const run = startRun(alley, alley.start, MAX_CLICKS, "low", undefined, garageTune(build)), events: RunEvent[] = [];
      let before = 0;
      while (!run.done) { const wasAir = run.air, v = run.v; stepRun(alley, run, { lean: run.gust < 0, line: "low" }, events); if (wasAir && !run.air) return { before: v, after: run.v }; before = v; }
      throw new Error(`no landing ${before}`);
    };
    const bouncy = speedAfterLanding({ ...BASE, wheels: "bouncy" }), small = speedAfterLanding(BASE);
    expect(bouncy.after / bouncy.before).toBeGreaterThan(0.99);
    expect(small.after / small.before).toBeLessThan(0.97);
  });
  it("spring: soft < middle < tight, on both courses", () => {
    for (const [course, clicks] of [[straight, 4], [alley, 6]] as const) {
      const [soft, middle, tight] = WINDS.map((winds) => at(course, { ...BASE, winds }, clicks));
      expect(middle - soft, course.id).toBeGreaterThan(1); expect(tight - middle, course.id).toBeGreaterThan(1);
    }
  });
  it("add-on: wing, bumper and flag each end the windy run somewhere else", () => {
    const ends = GARAGE_ADDONS.map((addon) => at(alley, { ...BASE, addon }, 6));
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) expect(Math.abs(ends[i] - ends[j]), `${GARAGE_ADDONS[i]}/${GARAGE_ADDONS[j]}`).toBeGreaterThan(0.1);
    // On the straight (no wind, no ramp) the light flag rolls further than the heavy bumper.
    expect(at(straight, BASE, 4)).toBeGreaterThan(at(straight, { ...BASE, addon: "bumper" }, 4) + 1);
  });
  it("the wing really flies further off the same ramp at the same speed", () => {
    const flight = (build: GarageBuild) => {
      const { events } = drive(alley, build, MAX_CLICKS);
      const up = events.find((e) => e.kind === "air")!, down = events.find((e) => e.kind === "land" && e.t > up.t)!;
      return { span: down.x - up.x, time: down.t - up.t, speed: up.value };
    };
    const wing = flight({ ...BASE, addon: "wing" }), flag = flight(BASE);
    expect(wing.time).toBeGreaterThan(flag.time * 1.1);
    expect(wing.span / wing.speed).toBeGreaterThan(flag.span / flag.speed);
  });
  it("the heavy bumper coasts further into a headwind than the wing (no lean, same speed in)", () => {
    const head = alley.gusts.find((g) => g.push < 0)!;
    const coast = (build: GarageBuild) => {
      const run = startRun(alley, head.from - 0.01, 0, "low", undefined, garageTune(build));
      run.v = 6; let guard = 4000;
      while (!run.done && guard-- > 0) stepRun(alley, run, { lean: false, line: "low" });
      return run.x;
    };
    const bumper = coast({ ...BASE, addon: "bumper" }), wing = coast({ ...BASE, addon: "wing" }), flag = coast(BASE);
    expect(bumper).toBeGreaterThan(wing + 0.2);
    expect(flag).toBeGreaterThan(wing);
  });
});

describe("no build is unwinnable", () => {
  it("every one of the 27 builds reaches the flower on both courses with a full wind (two runs at most)", () => {
    for (const build of ALL_BUILDS) for (const course of [straight, alley]) {
      const n = runsToFlower(course, garageTune(build), MAX_CLICKS);
      expect(n, `${course.id} ${JSON.stringify(build)}`).not.toBeNull();
      expect(n!, `${course.id} ${JSON.stringify(build)}`).toBeLessThanOrEqual(2);
    }
  });
  it("winding a little each time gets there too: any wind on the straight, three clicks or more past the ramp", () => {
    for (const build of ALL_BUILDS) {
      for (let clicks = 1; clicks <= MAX_CLICKS; clicks += 3) expect(runsToFlower(straight, garageTune(build), clicks), `straight ${clicks} ${JSON.stringify(build)}`).not.toBeNull();
      for (const clicks of [3, 5, 8]) expect(runsToFlower(alley, garageTune(build), clicks), `alley ${clicks} ${JSON.stringify(build)}`).not.toBeNull();
    }
  });
});

describe("the door, the course and the words by age (5–8 only)", () => {
  const NOW = new Date(Date.UTC(2026, 11, 7));
  const child = (months: number | null) => (months === null ? { id: "synthetic-unknown" } : { id: `synthetic-${months}`, ageMonths: months, ageMonthsAsOf: "2026-12-07" }) as never;
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear(); resetMissionsFlagForTests();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); });
  it.each([[48, false], [59, false], [60, true], [71, true], [84, true], [107, true], [108, false], [120, false], [null, false]] as const)("%s months: door %s (EN and HE)", (months, open) => {
    expect(garageDriveOffered(child(months), "en", NOW)).toBe(open);
    expect(garageDriveOffered(child(months), "he", NOW)).toBe(open);
  });
  it("the missions switch off closes the door", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    expect(garageDriveOffered(child(84), "en", NOW)).toBe(false);
  });
  it("5–6 drive the gentle straight, 7–8 gust alley (the Lantern Run's candidate roads); never the held long course", () => {
    expect(garageDriveOlder(child(71), NOW)).toBe(false); expect(garageDriveOlder(child(84), NOW)).toBe(true); expect(garageDriveOlder(child(null), NOW)).toBe(false);
    expect(garageDriveCourse(false)).toEqual({ chapter: "theStraight", seed: 7 });
    expect(garageDriveCourse(true)).toEqual({ chapter: "gustAlley", seed: 42 });
    expect(Object.values(GARAGE_DRIVE_COURSES).map((c) => c.chapter)).not.toContain("longCourse");
  });
});

describe("the read-back claims only what happened", () => {
  const seen = (...kinds: RunEventKind[]) => new Set(kinds);
  it("air, landings and gusts are named only when they occurred", () => {
    expect(garageDriveSummary({ ...BASE, addon: "wing" }, seen(), true).effects).not.toContain("wingFly");
    expect(garageDriveSummary({ ...BASE, addon: "wing" }, seen("air"), true).effects).toContain("wingFly");
    expect(garageDriveSummary({ ...BASE, wheels: "bouncy" }, seen(), false).effects).toContain("bouncySquish");
    expect(garageDriveSummary({ ...BASE, wheels: "bouncy" }, seen(), false).effects).not.toContain("bouncyLand");
    expect(garageDriveSummary({ ...BASE, wheels: "bouncy" }, seen("land"), true).effects).toContain("bouncyLand");
    expect(garageDriveSummary({ ...BASE, addon: "bumper" }, seen(), true).effects).not.toContain("bumperWind");
  });
  it("5–6 hear two lines at most and no trade-off; 7–8 three and one trade-off", () => {
    const busy: GarageBuild = { wheels: "big", winds: 3, addon: "wing" };
    const young = garageDriveSummary(busy, seen("air", "gust"), false), older = garageDriveSummary(busy, seen("air", "gust"), true);
    expect(young.effects.length).toBeLessThanOrEqual(2); expect(young.tradeOff).toBeNull();
    expect(older.effects.length).toBeLessThanOrEqual(3); expect(older.tradeOff).toBe("wingWind");
    expect(garageDriveSummary({ ...BASE, addon: "bumper" }, seen("gust"), true).tradeOff).toBe("bumperHeavy");
  });
  it("live lines follow the part that acted; a slide back down the ramp says why", () => {
    expect(garageLiveLine({ ...BASE, addon: "wing" }, "air")).toBe("wingUp");
    expect(garageLiveLine(BASE, "air")).toBeNull();
    expect(garageLiveLine({ ...BASE, wheels: "bouncy" }, "land")).toBe("bouncyBoing");
    expect(garageLiveLine({ ...BASE, addon: "bumper" }, "gust")).toBe("bumperCalm");
    expect(garageLiveLine(BASE, "rollback")).toBe("steep");
  });
});

describe("improve: change one part; free exit everywhere", () => {
  it("each choice changes exactly one part: two for 5–6 (wheels, spring), three for 7–8", () => {
    for (const build of ALL_BUILDS) {
      const young = garageImproveChoices(build, false), older = garageImproveChoices(build, true);
      expect(young.map((c) => c.part)).toEqual(["wheels", "spring"]);
      expect(older.map((c) => c.part)).toEqual(["wheels", "spring", "addon"]);
      for (const c of [...young, ...older]) expect(garageChangedPart(build, c.build)).toBe(c.part);
      expect(young[0].build.wheels).not.toBe("bouncy");
    }
  });
  it("every stage reaches leave in one step; improve needs exactly one changed part", () => {
    for (const [stage, next] of Object.entries(GARAGE_DRIVE_NEXT)) if (stage !== "leave") expect(next, stage).toContain("leave");
    const all: GarageDriveAction[] = [{ type: "stop" }, { type: "wind" }, { type: "goal" }, { type: "again" }, { type: "improve", build: { ...BASE, wheels: "big" } }, { type: "leave" }];
    for (const stage of Object.keys(GARAGE_DRIVE_NEXT) as GarageDriveStage[]) for (const action of all) {
      const after = garageDriveReduce({ ...garageDriveStart(BASE), stage }, action);
      if (after.stage !== stage) expect(GARAGE_DRIVE_NEXT[stage], `${stage} → ${action.type}`).toContain(after.stage);
    }
    const arrival = { ...garageDriveStart(BASE), stage: "arrival" as const };
    expect(garageDriveReduce(arrival, { type: "improve", build: { wheels: "big", winds: 3, addon: "flag" } })).toBe(arrival);
    const improved = garageDriveReduce(arrival, { type: "improve", build: { ...BASE, wheels: "big" } });
    expect(improved).toMatchObject({ stage: "drive", round: 2, changed: "wheels", build: { wheels: "big" } });
    expect(garageDriveReduce({ ...improved, stage: "rest" }, { type: "wind" })).toMatchObject({ stage: "drive", round: 2 });
  });
});

describe("words: EN + HE, no score, no numerals", () => {
  const SCORE = /\b(score|points?|stars?|level|rank|streak|best|fail|wrong|lose|lost|timer?|seconds?|fastest|winner)\b/i;
  const leaves = (node: unknown): string[] => typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(leaves) : [];
  it("no line grades, times or counts", () => {
    for (const lang of ["en", "he"] as const) for (const line of leaves(garageDriveCopy(lang))) {
      expect(line, line).not.toMatch(SCORE);
      expect(line.replace(/\{\d\}/g, ""), line).not.toMatch(/\d/);
    }
  });
});
