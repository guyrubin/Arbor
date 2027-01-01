import { expect, it } from "vitest";
import { createDate, startMs, takeIt } from "./model";
import { busyDates, checklist, nextDecision, readBusy, seriesDays } from "./familyBrief";

const today = "2027-01-02";
const make = (id: string, date = today) => createDate({ id, date, title: "Lunch", kind: "event", origin: "manual", time: "12:00", prep: ["Carrots"] }, "me", "");
const mine = takeIt(make("a"), { uid: "me", role: "owner" }, "");

it("keeps the original day across short months and leap days", () => {
  expect(seriesDays("2028-01-31", "monthly")).toEqual(["2028-01-31", "2028-02-29", "2028-03-31", "2028-04-30"]);
  expect(seriesDays("2028-02-29", "yearly")).toEqual(["2028-02-29", "2029-02-28"]);
  expect(seriesDays("2027-01-32", "weekly")).toEqual([]);
});
it("uses local weeks, including across a clock change", () => {
  expect(seriesDays("2027-03-21", "weekly")).toEqual(["2027-03-21", "2027-03-28", "2027-04-04", "2027-04-11"]);
});
it("keeps each ingredient once in the entered order", () => {
  expect(checklist(" מים \n\r\nBread\nמים")).toEqual(["מים", "Bread"]);
});
it("puts today's conflicts ahead of delegation, preparation and later dates", () => {
  const items = [make("b"), mine, make("c", "2027-01-04")];
  expect(nextDecision(items, today, new Map([["a", {}]]))).toEqual({ item: mine, action: "clash" });
  expect(nextDecision(items, today, new Map())?.action).toBe("assign");
  expect(nextDecision([mine], today, new Map())?.action).toBe("prep");
  expect(nextDecision([{ ...mine, status: "done" }, items[2]], today, new Map())).toBeNull();
});
it("never treats an API error as a free calendar", () => {
  expect(() => readBusy({ calendars: { primary: { busy: [], errors: [{}] } } })).toThrow();
  expect(() => readBusy({ calendars: { primary: { busy: [{ start: "", end: "" }] } } })).toThrow();
  expect(readBusy({ calendars: { primary: { busy: [] } } })).toEqual([]);
});
it("only compares the reader's own timed starts, excluding an interval's end", () => {
  const at = startMs(mine);
  const busy = readBusy({ calendars: { primary: { busy: [{ start: new Date(at).toISOString(), end: new Date(at + 1000).toISOString() }] } } });
  expect(busyDates([mine, make("b"), { ...mine, time: undefined }], "me", busy)).toEqual([mine]);
  expect(busyDates([mine], "them", busy)).toEqual([]);
  expect(busyDates([mine], "me", [{ start: at - 1000, end: at }])).toEqual([]);
});
