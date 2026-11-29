/**
 * B-DESIGN-05 R10 — the rendered sweep pins its page clock (scripts/capture/sweep-clock.mjs),
 * so Now's and This week's weights read the same at any hour the sweep runs.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseDevNow } from "../src/lib/devClock";
import { PAGE_TZ, SWEEP_CLOCK, sweepClock } from "./capture/sweep-clock.mjs";

describe("the sweep's pinned clock", () => {
  it("defaults to a daytime moment on the seed's own (UTC) day, whatever the real time", () => {
    expect(SWEEP_CLOCK).toBe("10:30");
    // Seeded just after midnight UTC, and late in the UTC day: the record counts daysAgo from that day.
    expect(sweepClock(SWEEP_CLOCK, "2026-11-29T01:43:00.000Z", Date.parse("2026-11-29T20:00:00Z"))).toBe("2026-11-29T10:30:00");
    expect(sweepClock(SWEEP_CLOCK, "2026-11-28T23:30:00.000Z", Date.parse("2026-11-30T09:00:00Z"))).toBe("2026-11-28T10:30:00");
    // Two sweeps half an hour (or a day) apart load the same instant.
    const seed = "2026-11-29T01:43:00.000Z";
    expect(sweepClock(SWEEP_CLOCK, seed, Date.parse("2026-11-29T02:00:00Z"))).toBe(sweepClock(SWEEP_CLOCK, seed, Date.parse("2026-11-30T02:30:00Z")));
  });

  it("without a seed day (day0) pins the time of day on today's date in the page's zone", () => {
    expect(PAGE_TZ).toBe("Asia/Jerusalem");
    expect(sweepClock("10:30", null, Date.parse("2026-11-28T23:30:00Z"))).toBe("2026-11-29T10:30:00");
  });

  it("takes an exact ISO instant, turns off with 'real', and refuses anything else", () => {
    expect(sweepClock("2026-10-07T10:30:00+02:00", "2026-11-29T01:43:00Z")).toBe("2026-10-07T10:30:00+02:00");
    expect(sweepClock("real", "2026-11-29T01:43:00Z")).toBeNull();
    for (const bad of ["25:00", "10:61", "9:30", "noon", ""]) expect(sweepClock(bad, null)).toBeUndefined();
  });

  it("the pinned value is one lib/devClock honours, at the pinned local time", () => {
    const at = parseDevNow(`?now=${encodeURIComponent(sweepClock(SWEEP_CLOCK, "2026-11-29T01:43:00Z")!)}`, Date.now());
    expect(at).not.toBeNull();
    const d = new Date(at!);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 10, 29, 10, 30]);
  });

  it("the sweep loads every cell without a state clock at the pin, and records it", () => {
    const src = readFileSync(path.join(__dirname, "rendered-sweep.mjs"), "utf8");
    expect(src).toContain("const clock = run?.state.now ?? BASE_CLOCK;");
    expect(src).toContain("BASE_CLOCK = sweepClock(opts.clock, SEED.info?.seededAt);");
    expect(src).toContain('clock: BASE_CLOCK ?? "real",');
    expect(src).toContain("timezoneId: PAGE_TZ,");
  });
});
