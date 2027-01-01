/** The Lantern Run's improve step (lanternImprove.ts): after an arrival the child may change ONE
 *  real thing and carry the lantern again. Every offered change is a different course the racer
 *  itself builds (another chapter, or the other pinned pack seed that really adds/removes the wool
 *  ball or reorders the winds), finishable, on a route this age may drive; the held longCourse
 *  never appears; the line says what changed; nothing times or records. Synthetic children only. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", visits: [] as { chapter: string; seed: number }[] }));
vi.mock("../../games/makers/windupRace/WindupRace", () => ({
  WindupRound: (props: { mission?: { chapter: string; seed: number } }) => { if (props.mission) h.visits.push({ chapter: props.mission.chapter, seed: props.mission.seed }); return <div data-stub-racer={props.mission?.chapter ?? "full"} />; },
}));
vi.mock("../../../game/useGameVoice", () => ({ useGameVoice: () => ({ speaking: false }) }));

import { MAX_CLICKS, buildCourse, minimumClicks } from "../../games/makers/windupRace/windupRaceRules";
import LanternRun from "./LanternRun";
import { lanternReduce, lanternRoutesFor, lanternStart, LANTERN_ROUTES, type LanternState } from "./lanternRules";
import { LANTERN_PACK_SEEDS, lanternApplyImprove, lanternChangeBetween, lanternCourse, lanternImproveChoices, lanternImproveCopy, lanternImproveWords, lanternRunReduce, lanternSeedOf } from "./lanternImprove";

const child = (years: number) => ({ id: "c", name: "Synthetic", birthDate: new Date(Date.UTC(2026 - years, 0, 1)).toISOString().slice(0, 10) }) as never;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const arrival = (route: LanternState["route"], seed?: number): LanternState & { seed?: number } => ({ stage: "arrival", route, stops: [], round: 1, ...(seed === undefined ? {} : { seed }) });

// These synthetic birthdays are relative to 2026. Keep the age bands stable across New Year.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => { vi.useRealTimers(); });

beforeEach(() => { h.lang = "en"; h.visits = []; });

describe("Lantern improve: only real, eligible, finishable changes", () => {
  it("the pack seeds really differ: the straight gains/loses the wool ball, gust alley reorders its winds", () => {
    expect(buildCourse("theStraight", 7).balls).toHaveLength(0);
    expect(buildCourse("theStraight", 42).balls).toHaveLength(1);
    expect(buildCourse("gustAlley", 7).gusts.map((g) => Math.sign(g.push))).not.toEqual(buildCourse("gustAlley", 42).gusts.map((g) => Math.sign(g.push)));
  });
  it("five–six: the straight only; the change is the wool ball (and back)", () => {
    for (const years of [5, 6]) {
      const routes = lanternRoutesFor(child(years));
      expect(lanternImproveChoices({ route: "gentle", seed: 7 }, routes)).toEqual([{ route: "gentle", seed: 42, change: "woolBall" }]);
      expect(lanternImproveChoices({ route: "gentle", seed: 42 }, routes)).toEqual([{ route: "gentle", seed: 7, change: "clearRoad" }]);
    }
  });
  it("seven–eight: the other road (its own pinned seed) and a same-road change", () => {
    const routes = lanternRoutesFor(child(7));
    expect(lanternImproveChoices({ route: "gentle", seed: 7 }, routes)).toEqual([
      { route: "gentle", seed: 42, change: "woolBall" }, { route: "wind-explorer", seed: 42, change: "otherRoad" },
    ]);
    expect(lanternImproveChoices({ route: "wind-explorer", seed: 42 }, routes)).toEqual([
      { route: "wind-explorer", seed: 7, change: "newWinds" }, { route: "gentle", seed: 7, change: "otherRoad" },
    ]);
  });
  it("never the held route or longCourse, never a non-pack seed, for any age or start", () => {
    for (const years of [3, 5, 6, 7, 8, 9, 10, 12]) {
      const routes = lanternRoutesFor(child(years));
      for (const r of routes) for (const seed of LANTERN_PACK_SEEDS) for (const c of lanternImproveChoices({ route: r.id, seed }, routes)) {
        expect(c.route).not.toBe("route-designer");
        expect(lanternCourse(c).id).not.toBe("longCourse");
        expect(LANTERN_PACK_SEEDS).toContain(c.seed);
        expect(routes.map((x) => x.id)).toContain(c.route);
      }
    }
    // Even handed every route (as if an age gate failed), the held one is skipped.
    for (const c of lanternImproveChoices({ route: "gentle", seed: 7 }, LANTERN_ROUTES)) expect(c.route).not.toBe("route-designer");
  });
  it("each choice changes a real course parameter, says so, and stays finishable", () => {
    const routes = lanternRoutesFor(child(8));
    for (const r of routes) for (const seed of LANTERN_PACK_SEEDS) {
      const from = lanternCourse({ route: r.id, seed });
      for (const c of lanternImproveChoices({ route: r.id, seed }, routes)) {
        const to = lanternCourse(c);
        expect(lanternChangeBetween(from, to)).toBe(c.change);
        if (c.change === "otherRoad") expect(to.id).not.toBe(from.id);
        if (c.change === "woolBall") expect(to.balls.length).toBeGreaterThan(from.balls.length);
        if (c.change === "clearRoad") expect(to.balls.length).toBeLessThan(from.balls.length);
        if (c.change === "newWinds") expect(to.gusts.map((g) => g.push)).not.toEqual(from.gusts.map((g) => g.push));
        const min = minimumClicks(to);
        expect(min).not.toBeNull(); expect(min!).toBeLessThanOrEqual(MAX_CLICKS);
      }
    }
    expect(lanternChangeBetween(buildCourse("theStraight", 7), buildCourse("theStraight", 7))).toBeNull();
  });
});

describe("Lantern improve: the mission's steps", () => {
  const routes = lanternRoutesFor(child(7));
  it("arrival → drive on the chosen road and seed, a fresh round, stops cleared", () => {
    const s = lanternApplyImprove({ ...arrival("gentle"), stops: ["lightPool"] }, { route: "wind-explorer", seed: 42 }, routes);
    expect(s).toMatchObject({ stage: "drive", route: "wind-explorer", seed: 42, round: 2, stops: [] });
    const w = lanternApplyImprove(arrival("gentle"), { route: "gentle", seed: 42 }, routes);
    expect(lanternSeedOf(w)).toBe(42);
  });
  it("a choice not on offer, or from another stage, changes nothing", () => {
    const six = lanternRoutesFor(child(6));
    const a = arrival("gentle");
    expect(lanternApplyImprove(a, { route: "wind-explorer", seed: 42 }, six)).toBe(a);
    expect(lanternApplyImprove(a, { route: "gentle", seed: 99 }, six)).toBe(a);
    expect(lanternApplyImprove(a, { route: "route-designer", seed: 42 }, LANTERN_ROUTES)).toBe(a);
    const bench = { ...a, stage: "bench" as const };
    expect(lanternApplyImprove(bench, { route: "gentle", seed: 42 }, six)).toBe(bench);
  });
  it("the improve seed lasts through Carry it again, and a road picked on the bench lets it go", () => {
    let s = lanternRunReduce(arrival("gentle"), { type: "improve", choice: { route: "gentle", seed: 42 } }, routes);
    s = lanternRunReduce(s, { type: "goal" }, routes);
    s = lanternRunReduce(s, { type: "again" }, routes);
    expect(lanternSeedOf(s)).toBe(42);
    s = lanternReduce(s, { type: "route", route: "gentle" }, routes);
    expect(lanternSeedOf(s)).toBe(7);
    expect(Object.keys(s).sort()).toEqual(["round", "route", "stage", "stops"]);
    expect(Object.keys(lanternStart(routes)).sort()).toEqual(["round", "route", "stage", "stops"]);
  });
});

describe.each(["en", "he"] as const)("Lantern improve on screen (%s)", (lang) => {
  const c = lanternImproveCopy(lang);
  beforeEach(() => { h.lang = lang; });
  it("arrival offers the changes with their lines; the arrival's own buttons stay", () => {
    const html = renderToStaticMarkup(<LanternRun child={child(7)} lang={lang} onLeave={() => {}} initial={{ stage: "arrival", route: "wind-explorer", round: 1 }} />);
    expect(html).toContain("data-lantern-improve"); expect(html).toContain(esc(c.heading));
    expect(html).toContain('data-lantern-improve-choice="newWinds"'); expect(html).toContain('data-lantern-improve-choice="otherRoad"');
    expect(html).toContain(esc(c.line.newWinds)); expect(html).toContain(esc(c.line.otherRoad.gentle));
    expect(html).toContain("data-lantern-again"); expect(html).toContain("data-lantern-leave");
    expect(html.replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ")).not.toMatch(/\d/);
  });
  it("a six-year-old is offered the wool ball only", () => {
    const html = renderToStaticMarkup(<LanternRun child={child(6)} lang={lang} onLeave={() => {}} initial={{ stage: "arrival", route: "gentle", round: 1 }} />);
    expect(html).toContain('data-lantern-improve-choice="woolBall"'); expect(html).not.toContain('data-lantern-improve-choice="otherRoad"');
  });
  it("the next drive runs the racer on the chosen seed", () => {
    renderToStaticMarkup(<LanternRun child={child(6)} lang={lang} onLeave={() => {}} initial={{ stage: "drive", route: "gentle", round: 2, seed: 42 }} />);
    expect(h.visits.at(-1)).toEqual({ chapter: "theStraight", seed: 42 });
  });
  it("every choice has words in both languages, no digits or time/score words", () => {
    for (const choice of [{ route: "gentle", seed: 42, change: "woolBall" }, { route: "gentle", seed: 7, change: "clearRoad" }, { route: "wind-explorer", seed: 7, change: "newWinds" }, { route: "wind-explorer", seed: 42, change: "otherRoad" }, { route: "gentle", seed: 7, change: "otherRoad" }] as const) {
      const w = lanternImproveWords(lang, choice);
      for (const s of [w.button, w.line]) { expect(s.length).toBeGreaterThan(0); expect(s).not.toMatch(/\d|\b(best|timer|fastest|score|level)\b/i); }
    }
  });
});
