import { describe, expect, it } from "vitest";
import { HOUR_FOCUS_ORDER, HOUR_ITEM_ORDER, LOOK_BACK_WEEKDAY, MAX_HOUR_ITEMS, nowHour, selectHourList, type HourAvailable, type HourItem, type NowHour } from "./nowHour";
import { selectNowLead } from "../../../lib/today/dayCard";

const SAFE = { urgent: false, chosen: false, chosenPending: false, recordPending: false, manualTonight: false };
// Mon 16 Nov 2026 (the board's week); Sun 22 Nov.
const at = (day: number, h: number, m = 0) => new Date(2026, 10, day, h, m);
const ALL: HourAvailable = {
  routine: true, visit: true, planNight: true, tonight: true, record: true, lookBack: true, notice: true, practice: true, program: true,
  sayAtDoor: true, familyDate: true, keepMoment: true, worthKnowing: true, tonightAsk: true, beforeTomorrow: true, nextNotice: true, schoolStart: true,
};

describe("H04 · which hour it is", () => {
  it("maps the board's four times and the edges", () => {
    expect(at(16, 7, 41).getDay()).toBe(1);
    expect(nowHour(at(16, 7, 41))).toBe("morning");
    expect(nowHour(at(16, 13, 10))).toBe("day");
    expect(nowHour(at(16, 17, 59))).toBe("day");
    expect(nowHour(at(16, 19, 40))).toBe("evening");
    expect(nowHour(at(17, 2, 0))).toBe("evening");
    expect(nowHour(at(16, 5, 0))).toBe("morning");
  });
  it("with the look-back available, Sunday from 16:00 is the look-back; Sunday morning is a morning; Saturday evening is an evening", () => {
    expect(LOOK_BACK_WEEKDAY).toBe(0);
    expect(at(22, 18).getDay()).toBe(0);
    const lb = { lookBack: true };
    expect(nowHour(at(22, 18), lb)).toBe("sunday");
    expect(nowHour(at(22, 16), lb)).toBe("sunday");
    expect(nowHour(at(22, 15, 59), lb)).toBe("day");
    expect(nowHour(at(22, 10), lb)).toBe("morning");
    expect(nowHour(at(21, 19, 30), lb)).toBe("evening");
    // The look-back weekday is one constant: another day moves it (the HE week question stays open).
    expect(nowHour(at(21, 18), { lookBack: true, lookBackDay: 6 })).toBe("sunday");
  });
  it("without a look-back to draw (an empty week), Sunday afternoon and evening are an ordinary day and evening", () => {
    expect(nowHour(at(22, 16))).toBe("day");
    expect(nowHour(at(22, 18))).toBe("day");
    expect(nowHour(at(22, 19, 40))).toBe("evening");
    expect(nowHour(at(22, 19, 40), { lookBack: false })).toBe("evening");
  });
});

describe("H04 · one focus, at most two items, by the hour", () => {
  const designFocus: Record<NowHour, string> = { morning: "routine", day: "notice", evening: "planNight", sunday: "lookBack" };
  // The plan book leading the evening holds tonight's questions itself, so tonightAsk is not drawn beside it.
  const designItems: Record<NowHour, HourItem[]> = { morning: ["sayAtDoor", "familyDate"], day: ["keepMoment", "worthKnowing"], evening: ["beforeTomorrow"], sunday: ["visit", "nextNotice"] };
  for (const hour of ["morning", "day", "evening", "sunday"] as const) {
    it(`${hour}: with everything available the design's object leads and two items follow, never the focus's own object`, () => {
      // The board's presets have no routine running beside the focus (except the morning, where it is the focus).
      const { focus, items } = selectHourList({ hour, available: hour === "morning" ? ALL : { ...ALL, routine: false }, safety: SAFE });
      expect(focus).toBe(designFocus[hour]);
      expect(items.length).toBeLessThanOrEqual(MAX_HOUR_ITEMS);
      expect(items).toEqual(designItems[hour]);
      expect(items as string[]).not.toContain(focus);
      expect(items).not.toContain("schoolStart");
    });
  }
  it("NEGATIVE CONTROL: three items available still draws two", () => {
    const available: HourAvailable = { sayAtDoor: true, familyDate: true, visit: true };
    expect(HOUR_ITEM_ORDER.morning.filter((k) => available[k]).length).toBe(3);
    expect(selectHourList({ hour: "morning", available, safety: SAFE }).items).toEqual(["sayAtDoor", "familyDate"]);
  });
  it("an item that is the focus's own object is not drawn twice", () => {
    const visitLeads = selectHourList({ hour: "sunday", available: { visit: true, nextNotice: true }, safety: SAFE });
    expect(visitLeads.focus).toBe("visit");
    expect(visitLeads.items).toEqual(["nextNotice"]);
    const tonight = selectHourList({ hour: "evening", available: { tonight: true, tonightAsk: true, beforeTomorrow: true }, safety: SAFE });
    expect(tonight.focus).toBe("tonight");
    expect(tonight.items).toEqual(["beforeTomorrow"]);
    const book = selectHourList({ hour: "evening", available: { planNight: true, tonightAsk: true }, safety: SAFE });
    expect(book.items).toEqual([]);
    const practice = selectHourList({ hour: "morning", available: { practice: true, sayAtDoor: true }, safety: SAFE });
    expect(practice).toEqual({ focus: "practice", items: [] });
  });
  it("the reserved school-start line is never offered (B-TODAY-27 held)", () => {
    for (const hour of ["morning", "day", "evening", "sunday"] as const) {
      expect(selectHourList({ hour, available: { schoolStart: true }, safety: SAFE }).items).toEqual([]);
    }
  });
  it("urgent: the help lines stand alone, no items", () => {
    expect(selectHourList({ hour: "day", available: ALL, safety: { ...SAFE, urgent: true } })).toEqual({ focus: "urgent", items: [] });
  });
  it("the safety precedence beats the hour's order", () => {
    expect(selectHourList({ hour: "evening", available: ALL, safety: { ...SAFE, chosen: true } }).focus).toBe("step");
    expect(selectHourList({ hour: "morning", available: ALL, safety: { ...SAFE, manualTonight: true } }).focus).toBe("tonight");
    expect(selectHourList({ hour: "morning", available: ALL, safety: { ...SAFE, manualTonight: true, chosen: true, chosenPending: true } }).focus).toBe("step");
    expect(selectHourList({ hour: "morning", available: ALL, safety: { ...SAFE, recordPending: true } }).focus).toBe("record");
  });
  it("a started routine of the part of the day keeps a place at midday and at bedtime, after the hour's own leads", () => {
    expect(selectHourList({ hour: "day", available: { routine: true, visit: true }, safety: SAFE }).focus).toBe("routine");
    expect(selectHourList({ hour: "day", available: { routine: true, notice: true }, safety: SAFE }).focus).toBe("notice");
    expect(selectHourList({ hour: "evening", available: { routine: true, tonight: true }, safety: SAFE }).focus).toBe("routine");
    expect(selectHourList({ hour: "evening", available: { routine: true, planNight: true }, safety: SAFE }).focus).toBe("planNight");
  });
  it("a started routine that does not lead is the first item, never lost from Now (not twice when it leads)", () => {
    expect(selectHourList({ hour: "day", available: ALL, safety: SAFE })).toEqual({ focus: "notice", items: ["routine", "keepMoment"] });
    expect(selectHourList({ hour: "evening", available: ALL, safety: SAFE })).toEqual({ focus: "planNight", items: ["routine", "beforeTomorrow"] });
    expect(selectHourList({ hour: "morning", available: ALL, safety: { ...SAFE, chosen: true } }).items[0]).toBe("routine");
    expect(selectHourList({ hour: "morning", available: ALL, safety: SAFE }).items).not.toContain("routine");
  });
  it("with nothing available the existing recommendation leads, with the hour's always-on item only", () => {
    expect(selectHourList({ hour: "day", available: {}, safety: SAFE })).toEqual({ focus: "recommendation", items: [] });
    expect(selectHourList({ hour: "day", available: { keepMoment: true }, safety: SAFE })).toEqual({ focus: "recommendation", items: ["keepMoment"] });
  });
  it("every hour's order ends on the recommendation, so a focus is always found", () => {
    for (const order of Object.values(HOUR_FOCUS_ORDER)) expect(order[order.length - 1]).toBe("recommendation");
  });
});

describe("H04 · selectNowLead delegates only when given an hour", () => {
  const base = { chosen: false, record: true, recordPending: false, tonight: true, visit: null, fallback: "practice" as const };
  it("absent hour: the v10.1 table, unchanged", () => {
    expect(selectNowLead(base)).toBe("tonight");
    expect(selectNowLead({ ...base, tonight: false })).toBe("record");
  });
  it("with an hour: the hour's order after the same precedence", () => {
    expect(selectNowLead({ ...base, hour: "morning", routine: true, practice: true })).toBe("routine");
    expect(selectNowLead({ ...base, hour: "morning", practice: true })).toBe("practice");
    expect(selectNowLead({ ...base, hour: "evening", planNight: true })).toBe("planNight");
    expect(selectNowLead({ ...base, hour: "evening", chosen: true, planNight: true })).toBe("step");
    expect(selectNowLead({ ...base, hour: "evening", urgent: true, chosen: true })).toBe("urgent");
    expect(selectNowLead({ ...base, hour: "day", tonight: false, practice: false, notice: false })).toBe("record");
    expect(selectNowLead({ ...base, hour: "sunday", lookBack: false, tonight: false, record: false })).toBe("recommendation");
  });
  it("items never name a hidden item kind", () => {
    const kinds = new Set<HourItem>(Object.values(HOUR_ITEM_ORDER).flat());
    expect(kinds.has("schoolStart")).toBe(false);
  });
});
