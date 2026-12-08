import { describe, expect, it } from "vitest";
import { routineById } from "../../lib/routines";
import { routineDayKey, routineToPlan } from "../../lib/routineTemplates";
import { compactIndices, historyDays, parseSelection, planStartDay, selectionParams, sequenceStates, shiftDay } from "./routineSequenceModel";

/* V15 lane B2 — the routine SEQUENCE's states come from the record, never invented. */

const NOW = new Date(2026, 11, 8, 19, 30).getTime();
const TODAY = routineDayKey(NOW);
const plan = (startedDaysAgo: number, runs: Record<number, number[]> = {}) => {
  const p = routineToPlan(routineById("bedtime"), "en", "Noa", NOW - startedDaysAgo * 86_400_000);
  const routineRuns = Object.fromEntries(Object.entries(runs).map(([ago, marks]) => [shiftDay(TODAY, -Number(ago)), marks]));
  return { ...p, routineRuns };
};

describe("sequence states", () => {
  it("today: done, the first open step is current, the rest upcoming", () => {
    expect(sequenceStates(4, [0], true)).toEqual(["done", "current", "later", "later"]);
    expect(sequenceStates(4, [0, 2], true)).toEqual(["done", "current", "done", "later"]);
    expect(sequenceStates(4, [], true)).toEqual(["current", "later", "later", "later"]);
  });
  it("all done today: no current step", () => {
    expect(sequenceStates(3, [0, 1, 2], true)).toEqual(["done", "done", "done"]);
  });
  it("an earlier day has no current step: marked or not marked that day", () => {
    expect(sequenceStates(4, [1], false)).toEqual(["unmarked", "done", "unmarked", "unmarked"]);
  });
  it("the compact view shows the step now and the next open one", () => {
    expect(compactIndices(sequenceStates(4, [0], true))).toEqual([1, 2]);
    expect(compactIndices(sequenceStates(4, [0, 2], true))).toEqual([1, 3]);
    expect(compactIndices(sequenceStates(4, [0, 1, 2], true))).toEqual([3]);
    expect(compactIndices(sequenceStates(4, [0, 1, 2, 3], true))).toEqual([2, 3]);
  });
});

describe("the day strip reads the stored record only", () => {
  it("a plan started today has no strip (no earlier day to show)", () => {
    expect(historyDays(plan(0), TODAY)).toEqual([]);
  });
  it("a plan not started from a routine has no strip", () => {
    expect(historyDays({ ...plan(5), id: "plan-1759000000000" }, TODAY)).toEqual([]);
  });
  it("seven days ending today; before the start is no record (null), a day without marks is an empty run", () => {
    const p = plan(3, { 2: [0, 1, 2, 3], 1: [0, 2], 0: [0] });
    expect(planStartDay(p)).toBe(shiftDay(TODAY, -3));
    const days = historyDays(p, TODAY);
    expect(days.map((d) => d.day)).toEqual([6, 5, 4, 3, 2, 1, 0].map((n) => shiftDay(TODAY, -n)));
    expect(days.map((d) => d.marks)).toEqual([null, null, null, [], [0, 1, 2, 3], [0, 2], [0]]);
    expect(days.filter((d) => d.isToday).map((d) => d.day)).toEqual([TODAY]);
  });
});

describe("selection from an address", () => {
  const days = historyDays(plan(3, { 1: [0] }), TODAY);
  it("keeps a step on the board and a day the record reaches", () => {
    expect(parseSelection({ step: "2", day: shiftDay(TODAY, -1) }, 4, days, TODAY)).toEqual({ step: 2, day: shiftDay(TODAY, -1) });
  });
  it("drops a step off the board, a malformed step, a day before the start and a day outside the strip", () => {
    expect(parseSelection({ step: "4" }, 4, days, TODAY)).toEqual({ step: null, day: null });
    expect(parseSelection({ step: "x" }, 4, days, TODAY)).toEqual({ step: null, day: null });
    expect(parseSelection({ step: "" }, 4, days, TODAY)).toEqual({ step: null, day: null });
    expect(parseSelection({ day: shiftDay(TODAY, -5) }, 4, days, TODAY).day).toBeNull();
    expect(parseSelection({ day: shiftDay(TODAY, -30) }, 4, days, TODAY).day).toBeNull();
  });
  it("today is the default day; the round trip through the address is stable", () => {
    expect(parseSelection({ step: "1", day: TODAY }, 4, days, TODAY)).toEqual({ step: 1, day: null });
    const sel = { step: 3, day: shiftDay(TODAY, -1) };
    expect(parseSelection(selectionParams(sel), 4, days, TODAY)).toEqual(sel);
    expect(selectionParams({ step: null, day: null })).toEqual({ step: null, day: null });
  });
});
