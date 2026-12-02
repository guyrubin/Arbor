import { describe, expect, it } from "vitest";
import { NOW_BY_HOUR_FLAG, nowByHourOn } from "./flag";

const store = (v: string | null) => ({ getItem: (k: string) => (k === NOW_BY_HOUR_FLAG ? v : null) });

describe("H04 flag: off in production until G-HE, on in dev and the sweep", () => {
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
  it("vitest runs as dev, so the hour suites exercise the new path", () => {
    expect(nowByHourOn(store(null))).toBe(true);
  });
});
