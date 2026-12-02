import { describe, expect, it } from "vitest";
import { buildFamilyCalendar, calendarDates, calendarEventCount } from "./calendarFeed";
import type { FamilyPlanDate } from "./familyPlan/model";

const d = (over: Partial<FamilyPlanDate>): FamilyPlanDate => ({
  id: "d1", kind: "event", title: "Group visit", date: "2026-12-10", origin: "manual", version: 2,
  status: "open", history: [], createdBy: "u", createdAt: "", updatedAt: "", ...over,
} as FamilyPlanDate);
const choice = { kinds: { familyPlan: true, care: true, routines: false }, showChildName: false };

describe("H32 family calendar builder", () => {
  it("keeps open dates of the chosen kinds in the window, in order", () => {
    const rows = [d({ id: "a", date: "2026-12-20" }), d({ id: "b", date: "2026-12-05" }), d({ id: "c", status: "cancelled" }), d({ id: "old", date: "2026-10-01" }), d({ id: "v", origin: "visit" })];
    expect(calendarDates(rows, choice, "2026-12-02").map((r) => r.id)).toEqual(["b", "v", "a"]);
    expect(calendarDates(rows, { ...choice, kinds: { ...choice.kinds, care: false } }, "2026-12-02").map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("writes floating local times, a sequence per version, who takes it, and no notes", () => {
    const ics = buildFamilyCalendar([{ id: "c", name: "Dylan", dates: [d({ time: "11:30", sourceLine: "secret line" })] }], choice, { nowMs: 0, today: "2026-12-02", lang: "en", whoOf: () => "Yoav" });
    expect(ics).toContain("DTSTART:20261210T113000\r\n");
    expect(ics).toContain("SEQUENCE:1");
    expect(ics).toContain("DESCRIPTION:Yoav takes it");
    expect(ics).not.toContain("secret line");
    expect(ics).not.toContain("Dylan");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });

  it("Hebrew titles and the bedtime routine when chosen", () => {
    const ics = buildFamilyCalendar([{ id: "c", name: "דילן", bedtimeFrom: "19:30", dates: [] }], { kinds: { familyPlan: true, care: true, routines: true }, showChildName: true }, { nowMs: 0, today: "2026-12-02", lang: "he" });
    expect(ics.replace(/\r\n /g, "")).toContain("SUMMARY:דילן: שעת שינה");
    expect(ics).toContain("RRULE:FREQ=DAILY");
    expect(calendarEventCount([{ id: "c", name: "x", bedtimeFrom: "19:30", dates: [d({})] }], { kinds: { familyPlan: true, care: true, routines: true }, showChildName: false }, "2026-12-02")).toBe(2);
  });

  it("an empty choice is still a valid calendar", () => {
    const ics = buildFamilyCalendar([], choice, { nowMs: 0, today: "2026-12-02", lang: "en" });
    expect(ics).toMatch(/BEGIN:VCALENDAR[\s\S]*END:VCALENDAR\r\n$/);
  });
});
