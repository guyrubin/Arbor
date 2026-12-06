/** H04 Phase B (Release 2): the Sunday look-back's pure model. Counts from the
 * family's own record, one row per week, never a score. */
import { describe, expect, it } from "vitest";
import { LOOK_BACK_COPY, isLookBackHour, lookBackAvailable, lookBackCounts, lookBackRow, lookBackWeekId, previousLookBack } from "./lookBackModel";
import { CHILD_SUBCOLLECTIONS } from "../../../lib/childData";

const SUN = new Date(2026, 10, 22, 18, 0);

describe("H04 Phase B · Sunday look-back", () => {
  it("the hour is Sunday from 16:00 only", () => {
    expect(isLookBackHour(SUN)).toBe(true);
    expect(isLookBackHour(new Date(2026, 10, 22, 15, 59))).toBe(false);
    expect(isLookBackHour(new Date(2026, 10, 21, 18))).toBe(false);
  });
  it("the week id is this week's Sunday (local)", () => {
    expect(lookBackWeekId(SUN)).toBe("2026-11-22");
    expect(lookBackWeekId(new Date(2026, 10, 25, 9))).toBe("2026-11-22");
  });
  it("counts: moments kept, routine ticks and finished steps, things seen — last seven days only", () => {
    const counts = lookBackCounts({
      logs: [{ timestamp: new Date(2026, 10, 20).toISOString() }, { timestamp: new Date(2026, 10, 10).toISOString() }],
      milestones: [{ observationStatus: "yes", observedAt: new Date(2026, 10, 19).toISOString() }, { observationStatus: "not_yet", observedAt: new Date(2026, 10, 19).toISOString() }],
      plans: [{ routineRuns: { "2026-11-21": [0, 1, 2], "2026-11-01": [0] } }],
      loop: [{ status: "completed", outcomeAt: new Date(2026, 10, 18).toISOString() }, { status: "accepted", outcomeAt: new Date(2026, 10, 18).toISOString() }],
    }, SUN);
    expect(counts).toEqual({ kept: 1, steps: 4, leaves: 1 });
  });
  it("offered only when the week has something in it, or an answer is kept (nothing invented)", () => {
    const none = { kept: 0, steps: 0, leaves: 0 };
    expect(lookBackAvailable(SUN, none, false)).toBe(false);
    expect(lookBackAvailable(SUN, { ...none, kept: 1 }, false)).toBe(true);
    expect(lookBackAvailable(SUN, none, true)).toBe(true);
    expect(lookBackAvailable(new Date(2026, 10, 23, 18), { ...none, kept: 1 }, false)).toBe(false);
  });
  it("one row per week; last week's answer is found; the collection is registered for export and erase", () => {
    const row = lookBackRow(SUN, "easier", "Out the door");
    expect(row).toMatchObject({ id: "2026-11-22", feel: "easier", subject: "Out the door" });
    expect(previousLookBack([lookBackRow(new Date(2026, 10, 15, 18), "same", "x")], SUN)?.feel).toBe("same");
    expect(CHILD_SUBCOLLECTIONS).toContain("lookBacks");
  });
  it("EN and HE copy have the same keys, no score words, and Hebrew has no Latin", () => {
    expect(Object.keys(LOOK_BACK_COPY.he).sort()).toEqual(Object.keys(LOOK_BACK_COPY.en).sort());
    const flat = (o: object): string[] => Object.values(o).flatMap((v) => typeof v === "string" ? [v] : typeof v === "function" ? [String(v("x", "y"))] : flat(v));
    for (const line of flat(LOOK_BACK_COPY.en)) expect(line).not.toMatch(/\b(score|behind|percent|ahead)\b|%/i);
    for (const line of flat(LOOK_BACK_COPY.he)) expect(line.replace(/x|y/g, "")).not.toMatch(/[A-Za-z]/);
  });
});

describe("NOW-04 · the weekday one-tap writes the coming Sunday's look-back row", () => {
  // Imported lazily so the Sunday suite above keeps its own import list.
  it("dates the answer for the coming Sunday, is not offered on Sunday itself, and quotes the last kept answer", async () => {
    const { upcomingLookBackWeekId, weekdayAskDay, weekdayAskRow, lastKeptLookBack, lookBackWeekId, LOOK_BACK_COPY: copy } = await import("./lookBackModel");
    const wed = new Date(2026, 10, 25, 19);
    expect(upcomingLookBackWeekId(wed)).toBe("2026-11-29");
    // The row the weekday writes is the row Sunday's look-back reads.
    expect(upcomingLookBackWeekId(wed)).toBe(lookBackWeekId(new Date(2026, 10, 29, 18)));
    expect(weekdayAskDay(wed)).toBe(true);
    expect(weekdayAskDay(new Date(2026, 10, 29, 18))).toBe(false);
    expect(weekdayAskRow(wed, "harder", "Out the door")).toMatchObject({ id: "2026-11-29", feel: "harder", subject: "Out the door" });
    const rows = [weekdayAskRow(new Date(2026, 10, 12, 19), "same", "x"), weekdayAskRow(new Date(2026, 10, 19, 19), "easier", "x"), weekdayAskRow(wed, "harder", "x")];
    expect(lastKeptLookBack(rows, wed)?.id).toBe("2026-11-22");
    // Words only: no score, percent or question mark in either language's note.
    for (const lang of ["en", "he"] as const) expect(copy[lang].ask.note).not.toMatch(/%|\d+\s*\/\s*\d+/);
    expect(copy.he.ask.eyebrow).not.toMatch(/[A-Za-z]/);
  });
});
