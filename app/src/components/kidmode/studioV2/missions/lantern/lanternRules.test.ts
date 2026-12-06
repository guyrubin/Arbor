/** The Valley Lantern Run rules: the stage graph is the pack's, every stage can leave, the roads
 *  follow the pack's age profiles (9-10 held), each offered road has a real success path on the
 *  existing engine with its pinned seed, the entry obeys the missions switch and the racer's own
 *  age fit, and the words are EN + HE with no score or numerals. Synthetic children only. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CLICKS, buildCourse, minimumClicks, rollOut, steadyPilot } from "../../games/makers/windupRace/windupRaceRules";
import { WINDUP_RACE_COPY } from "../../games/makers/windupRace/windupRaceCopy";
import { studioActivityFits } from "../../studioCatalog";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { lanternCopy, lanternReadBack } from "./lanternCopy";
import {
  LANTERN_ACTIVITY, LANTERN_MISSION_ID, LANTERN_NEXT, LANTERN_ROUTES, lanternEntryOffered, lanternReduce, lanternRoutesFor, lanternStart,
  type LanternAction, type LanternStage, type LanternState,
} from "./lanternRules";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACK = JSON.parse(readFileSync(path.join(HERE, "..", "valley-missions.research.json"), "utf8")) as {
  missions: { id: string; title: { en: string; he: string }; existingActivities: string[]; stages: { id: string; next: string[]; copy?: { en: string; he: string } }[]; profiles: { id: string; ages: number[]; review: string; chapter: string; seed: number }[] }[];
};
const MISSION = PACK.missions.find((m) => m.id === LANTERN_MISSION_ID)!;
const NOW = new Date(Date.UTC(2026, 11, 6));
const child = (years: number) => ({ id: "c", name: "Synthetic", birthDate: new Date(Date.UTC(2026 - years, 5, 1)).toISOString().slice(0, 10) }) as never;
const HEBREW = /[֐-׿]/;
const SCORE = /\b(score|points?|stars?|level|rank|streak|best|fail|wrong|lose|lost|timer?|seconds?)\b/i;

describe("Lantern Run: the pack's graph, transcribed", () => {
  it("stages and next-links equal the pack's lantern-relay mission", () => {
    expect(MISSION).toBeTruthy();
    expect(Object.fromEntries(MISSION.stages.map((s) => [s.id, s.next]))).toEqual(LANTERN_NEXT);
    expect(MISSION.existingActivities).toEqual([LANTERN_ACTIVITY]);
  });
  it("every non-terminal stage can leave in one step, and leave is reachable from the start", () => {
    for (const [stage, next] of Object.entries(LANTERN_NEXT)) if (stage !== "leave") expect(next, stage).toContain("leave");
    expect(LANTERN_NEXT.leave).toEqual([]);
  });
  it("routes are the pack's profiles: chapters, pinned seeds, ages and review state", () => {
    expect(LANTERN_ROUTES.map((r) => ({ id: r.id, ages: [...r.ages], review: r.review, chapter: r.chapter, seed: r.seed })))
      .toEqual(MISSION.profiles.map((p) => ({ id: p.id, ages: p.ages, review: p.review, chapter: p.chapter, seed: p.seed })));
  });
  it("the pack's own stage lines are the copy, EN and HE", () => {
    const line = (id: string) => MISSION.stages.find((s) => s.id === id)!.copy!;
    for (const lang of ["en", "he"] as const) {
      const c = lanternCopy(lang);
      expect(c.title).toBe(MISSION.title[lang]);
      expect(c.invite).toBe(line("invite")[lang]); expect(c.bench).toBe(line("bench")[lang]);
      expect(c.drive["wind-explorer"]).toBe(line("drive")[lang]); expect(c.retry).toBe(line("retry")[lang]); expect(c.arrival).toBe(line("arrival")[lang]);
    }
  });
});

describe("Lantern Run: roads by age (9-10 held)", () => {
  it.each([[5, ["gentle"]], [6, ["gentle"]], [7, ["gentle", "wind-explorer"]], [8, ["gentle", "wind-explorer"]], [9, ["gentle", "wind-explorer"]], [10, ["gentle", "wind-explorer"]]] as const)("age %i: %j", (years, ids) => {
    expect(lanternRoutesFor(child(years), NOW).map((r) => r.id)).toEqual(ids);
  });
  it("an unknown age gets the gentle road only; the held long course is never offered", () => {
    expect(lanternRoutesFor(null, NOW).map((r) => r.id)).toEqual(["gentle"]);
    expect(lanternRoutesFor({ id: "x", name: "Synthetic" } as never, NOW).map((r) => r.id)).toEqual(["gentle"]);
    for (let y = 3; y <= 12; y++) expect(lanternRoutesFor(child(y), NOW).some((r) => r.chapter === "longCourse" || r.review !== "candidate")).toBe(false);
  });
});

describe("Lantern Run: every offered road can be finished on the real engine", () => {
  it.each(LANTERN_ROUTES.filter((r) => r.review === "candidate").map((r) => [r.id, r.chapter, r.seed] as const))("%s (%s, seed %i): one full wind reaches the flower; and from rest, wind after wind", (_id, chapter, seed) => {
    const course = buildCourse(chapter, seed);
    const least = minimumClicks(course);
    expect(least).not.toBeNull(); expect(least!).toBeLessThanOrEqual(MAX_CLICKS);
    // Continuation from rest: half winds, each from where Rover stopped, never sent back.
    let x = course.start, goes = 0;
    for (;;) {
      const { run } = rollOut(course, x, Math.ceil(MAX_CLICKS / 2), steadyPilot);
      expect(run.x).toBeGreaterThanOrEqual(x - 3); goes++;
      if (run.goal) break;
      x = run.x; expect(goes).toBeLessThan(12);
    }
  });
});

describe("Lantern Run: the mission steps", () => {
  const routes = lanternRoutesFor(child(7), NOW);
  const run = (actions: LanternAction[], from: LanternState = lanternStart(routes)) => actions.reduce((s, a) => lanternReduce(s, a, routes), from);
  const stageAfter = (actions: LanternAction[]) => run(actions).stage;
  it("invite -> bench -> drive -> retry -> drive -> arrival -> bench -> leave, with the read-back's stops", () => {
    let s = lanternStart(routes);
    expect(s).toMatchObject({ stage: "invite", route: "gentle", stops: [], round: 0 });
    s = run([{ type: "go" }, { type: "route", route: "wind-explorer" }, { type: "drive" }], s);
    expect(s).toMatchObject({ stage: "drive", route: "wind-explorer", round: 1 });
    s = run([{ type: "stop", place: "ramp" }], s); expect(s).toMatchObject({ stage: "retry", stops: ["ramp"] });
    s = run([{ type: "drive" }], s); expect(s).toMatchObject({ stage: "drive", round: 1 }); // the same racer, from rest
    s = run([{ type: "goal" }], s); expect(s.stage).toBe("arrival");
    s = run([{ type: "again" }], s); expect(s.stage).toBe("bench");
    s = run([{ type: "drive" }], s); expect(s).toMatchObject({ stage: "drive", stops: [], round: 2 });
  });
  it.each(["invite", "bench", "drive", "retry", "arrival"] as LanternStage[])("leave from %s is one tap", (stage) => {
    expect(run([{ type: "leave" }], { ...lanternStart(routes), stage }).stage).toBe("leave");
  });
  it("a winding child on the retry strip is driving: the flower or another stop still lands", () => {
    expect(stageAfter([{ type: "go" }, { type: "drive" }, { type: "stop", place: "firstArch" }, { type: "goal" }])).toBe("arrival");
    expect(run([{ type: "go" }, { type: "drive" }, { type: "stop", place: "firstArch" }, { type: "stop", place: "lightPool" }]).stops).toEqual(["firstArch", "lightPool"]);
  });
  it("actions the graph does not allow change nothing (no skipping to the arrival, no road change mid-drive)", () => {
    const start = lanternStart(routes);
    expect(run([{ type: "goal" }])).toEqual(start);
    expect(run([{ type: "drive" }])).toEqual(start);
    expect(run([{ type: "again" }])).toEqual(start);
    const driving = run([{ type: "go" }, { type: "drive" }]);
    expect(run([{ type: "route", route: "wind-explorer" }], driving)).toEqual(driving);
    const left = run([{ type: "leave" }]);
    expect(run([{ type: "go" }, { type: "leave" }], left)).toEqual(left);
  });
  it("a road this child is not offered cannot be picked", () => {
    const young = lanternRoutesFor(child(5), NOW);
    const s = lanternReduce(lanternReduce(lanternStart(young), { type: "go" }, young), { type: "route", route: "wind-explorer" }, young);
    expect(s.route).toBe("gentle");
    expect(lanternReduce(s, { type: "route", route: "route-designer" }, routes).route).toBe("gentle");
  });
});

describe("Lantern Run: the Toybox entry", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear(); resetMissionsFlagForTests();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); });
  it("on by default, exactly where the catalogue offers the Wind-up Racer", () => {
    for (let y = 2; y <= 10; y++) for (const lang of ["en", "he"] as const) expect(lanternEntryOffered(child(y), lang, NOW), `${y} ${lang}`).toBe(studioActivityFits("windup-race", child(y), lang, NOW));
    expect(lanternEntryOffered(child(6), "en", NOW)).toBe(true);
  });
  it("off with the missions switch off: no lantern for anyone", () => {
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    for (let y = 2; y <= 10; y++) expect(lanternEntryOffered(child(y), "en", NOW)).toBe(false);
  });
});

describe("Lantern Run: words", () => {
  const strings = (value: unknown): string[] => typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
  it("EN and HE have the same shape; Hebrew is Hebrew; no numerals or score words", () => {
    const en = strings(lanternCopy("en")), he = strings(lanternCopy("he"));
    expect(he.length).toBe(en.length);
    for (const line of he) expect(line, line).toMatch(HEBREW);
    for (const line of [...en, ...he]) { expect(line.replace("{0}", ""), line).not.toMatch(/\d/); expect(line, line).not.toMatch(SCORE); }
  });
  it("the read-back tells the road, the first rest by its place name, and the light", () => {
    expect(lanternReadBack("en", "gentle", [])).toEqual([lanternCopy("en").carried.gentle, lanternCopy("en").lit]);
    const story = lanternReadBack("he", "wind-explorer", ["ramp", "flagRow"]);
    expect(story).toHaveLength(3);
    expect(story[1]).toContain(WINDUP_RACE_COPY.he.places.ramp); expect(story[1]).not.toContain(WINDUP_RACE_COPY.he.places.flagRow);
    expect(story.join(" ")).not.toMatch(/\d/);
  });
});
