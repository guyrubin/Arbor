import { describe, expect, it } from "vitest";
import { NOW_BY_HOUR_FLAG, nowByHourOn } from "./flag";

const store = (v: string | null) => ({ getItem: (k: string) => (k === NOW_BY_HOUR_FLAG ? v : null) });

describe("H04 flag: on by default in every build (Release 1), a device can opt out", () => {
  it("defaults to the environment: on in dev, off in a production build", () => {
    expect(nowByHourOn(store(null), true)).toBe(true);
    expect(nowByHourOn(store(null), false)).toBe(false);
    expect(nowByHourOn(null, false)).toBe(false);
  });
  it("a device opts in with 1 and out with 0, whatever the build", () => {
    expect(nowByHourOn(store("1"), false)).toBe(true);
    expect(nowByHourOn(store("0"), true)).toBe(false);
  });
  it("a storage that throws falls back to the environment default", () => {
    const bad = { getItem: () => { throw new Error("denied"); } };
    expect(nowByHourOn(bad, false)).toBe(false);
    expect(nowByHourOn(bad, true)).toBe(true);
  });
  it("Release 1: the default is ON in every build, production included", () => {
    expect(nowByHourOn(store(null))).toBe(true);
    expect(nowByHourOn(null)).toBe(true);
    // the opt-out still works
    expect(nowByHourOn(store("0"))).toBe(false);
  });
});
