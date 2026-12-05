import { describe, expect, it } from "vitest";
import { eveningStrip, minutesUntil, stopAt, storyTime } from "./eveningStrip";

/** NOW-02/03: the evening strip is positions along the family's own evening, never a measure. */
const at = (h: number, m: number) => new Date(2026, 11, 4, h, m);

describe("eveningStrip", () => {
  it("the story starts the plan's own minutes before the family's bedtime; no bedtime, no clock", () => {
    expect(storyTime("20:00", 5)).toBe("19:55");
    expect(storyTime("20:00", null)).toBe("19:50");
    expect(storyTime("00:05", 10)).toBe("23:55");
    expect(storyTime(null, 5)).toBeNull();
    expect(storyTime("8pm", 5)).toBeNull();
  });
  it("minutes until a time today, null when past or unknown", () => {
    expect(minutesUntil(at(19, 10), "19:55")).toBe(45);
    expect(minutesUntil(at(20, 10), "19:55")).toBeNull();
    expect(minutesUntil(at(19, 10), null)).toBeNull();
  });
  it("routine done, story current, lights out later — with the bedtime as lights out", () => {
    const s = eveningStrip({ now: at(19, 40), bedtimeFrom: "20:00", planMinutes: 5, routine: { label: "Wind down", complete: true }, story: { label: "The story", done: false }, lightsOutLabel: "Lights out" });
    expect(s.stops.map((x) => [x.kind, x.time, x.state])).toEqual([["routine", null, "done"], ["story", "19:55", "current"], ["lightsOut", "20:00", "later"]]);
    expect(s.lightsOut).toBe("20:00");
    expect(s.nowAt).toBeGreaterThan(stopAt(0, 3));
    expect(s.nowAt).toBeLessThan(stopAt(1, 3));
  });
  it("without a bedtime the strip is the story alone, with no time (nothing invented)", () => {
    const s = eveningStrip({ now: at(19, 40), bedtimeFrom: null, planMinutes: 5, routine: null, story: { label: "The story", done: false }, lightsOutLabel: "Lights out" });
    expect(s.stops).toEqual([{ kind: "story", time: null, label: "The story", state: "current" }]);
    expect(s.lightsOut).toBeNull();
  });
  it("everything done puts Now at the end", () => {
    const s = eveningStrip({ now: at(20, 30), bedtimeFrom: "20:00", planMinutes: 5, routine: null, story: { label: "The story", done: true }, lightsOutLabel: "Lights out" });
    expect(s.stops.every((x) => x.state === "done")).toBe(true);
    expect(s.nowAt).toBe(1);
  });
});
