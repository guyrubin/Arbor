/** D5 (Arbor 2.0 Release 2): the usual-week record — typed by a parent, never
 * inferred, held on the existing per-child plan collection, never read as a date. */
import { describe, expect, it } from "vitest";
import { USUAL_WEEK_ID, createDate, isPlanDate, isUsualWeek, setUsualWeek } from "./model";
import { coParentDateView } from "./coParentView";

const AT = "2026-11-16T08:00:00.000Z";

describe("D5 · usual week", () => {
  it("sets, trims, caps and clears one adult's line; the others are untouched", () => {
    const one = setUsualWeek(null, "co-1", "  free   Thursday mornings ", "owner-1", AT);
    expect(one).toEqual({ id: USUAL_WEEK_ID, kind: "usual", usual: { "co-1": "free Thursday mornings" }, updatedAt: AT, updatedBy: "owner-1" });
    const two = setUsualWeek(one, "owner-1", "x".repeat(300), "owner-1", AT);
    expect(two.usual["owner-1"]).toHaveLength(120);
    expect(two.usual["co-1"]).toBe("free Thursday mornings");
    expect(setUsualWeek(two, "co-1", "   ", "owner-1", AT).usual).toEqual({ "owner-1": "x".repeat(120) });
  });
  it("is never a plan date (every date reader filters it out), and a date is never the usual week", () => {
    const usual = setUsualWeek(null, "co-1", "Sundays", "owner-1", AT);
    const date = createDate({ id: "fp-1", kind: "event", title: "Group visit", date: "2026-11-19", origin: "manual" }, "owner-1", AT);
    expect(isPlanDate(usual)).toBe(false); expect(isUsualWeek(usual)).toBe(true);
    expect(isPlanDate(date)).toBe(true); expect(isUsualWeek(date)).toBe(false);
    expect([usual, date].filter(isPlanDate).map((r) => r.id)).toEqual(["fp-1"]);
    expect(Object.keys(coParentDateView(date, "co-1"))).not.toContain("usual");
  });
});
