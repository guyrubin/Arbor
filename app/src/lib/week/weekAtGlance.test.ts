import { describe, expect, it } from "vitest";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { practiceTimes, barWeekStarts, familyWeek, mergeDates, rangeSum, type WeekChildInput } from "./weekAtGlance";
import { createDate, holdChange, takeIt, askAdult, markDone, type FamilyPlanAdult, type FamilyPlanDate } from "../familyPlan/model";
import type { Appointment } from "../careTrack";

/* H14 — Now › Week: the family's week at a glance. Invented, synthetic family only. */

const NOW = new Date(2026, 10, 18, 10, 30); // Wed 18 Nov 2026, 10:30
const WEEK_START = new Date(2026, 10, 16).getTime(); // Mon 16 Nov
const ME: FamilyPlanAdult = { uid: "me", role: "owner", email: "parent@example.test" };
const CO: FamilyPlanAdult = { uid: "co", role: "co_parent", email: "coparent@example.test" };
const ISO = "2026-11-10T09:00:00.000Z";

let n = 0;
const date = (title: string, day: string, time?: string, kind: FamilyPlanDate["kind"] = "event"): FamilyPlanDate =>
  createDate({ id: `fp-${++n}`, kind, title, date: day, time, origin: "manual" }, "me", ISO);

const child = (over: Partial<WeekChildInput> & { id: string; name: string }): WeekChildInput => ({
  active: false, plan: [], appointments: [], logs: [], practiceAts: [], routines: [], readAts: [], notesToCheck: 0, ...over,
});

describe("H14 · the needs-you queue", () => {
  it("a date nobody has, an ask with no answer, my deadline this week, a visit to prepare and notes to check, soonest first", () => {
    const nobody = date("Early pickup", "2026-11-24", "13:00");
    const asked = askAdult(date("Group visit", "2026-11-19", "11:30"), "me", CO, "", ISO);
    const form = takeIt(date("Trip form", "2026-11-20", "08:00", "deadline"), ME, ISO);
    const covered = takeIt(date("The park", "2026-11-21", "09:30"), CO, ISO);
    const visit: Appointment = { id: "a1", who: "Invented clinic", role: "Speech therapist", when: "", mode: "in_person", whenIso: "2026-11-25T10:00:00" };
    const m = familyWeek({
      children: [child({ id: "c1", name: "Dylan", active: true, plan: [nobody, asked, form, covered], appointments: [visit], notesToCheck: 2 })],
      now: NOW, weekStartMs: WEEK_START, meUid: "me",
    });
    expect(m.needs.map((x) => x.kind)).toEqual(["asked", "deadline", "nobody", "visit", "notes"]);
    expect(m.needs.find((x) => x.kind === "nobody")!.action).toBe("take");
    expect(m.needs.find((x) => x.kind === "deadline")!.action).toBe("done");
    expect(m.needs.find((x) => x.kind === "notes")!.count).toBe(2);
    // A covered date that is not my deadline is not a decision.
    expect(m.needs.some((x) => x.title === "The park")).toBe(false);
  });

  it("a deadline held by another adult, a done date and a cancelled date never queue", () => {
    const theirs = takeIt(date("Their form", "2026-11-19", undefined, "deadline"), CO, ISO);
    const done = markDone(date("Done thing", "2026-11-19"), "me", ISO);
    const cancelled = { ...date("Cancelled", "2026-11-19"), status: "cancelled" as const };
    const m = familyWeek({ children: [child({ id: "c1", name: "Dylan", plan: [theirs, done, cancelled] })], now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    expect(m.needs).toEqual([]);
  });

  it("a date kept for two children reads once, naming both, and acts on both rows", () => {
    const a = date("The park", "2026-11-21", "09:30");
    const b = { ...date("The park", "2026-11-21", "09:30"), id: "fp-twin" };
    const children = [child({ id: "c1", name: "Dylan", plan: [a] }), child({ id: "c2", name: "Leni", plan: [b] })];
    expect(mergeDates(children)).toHaveLength(1);
    const m = familyWeek({ children, now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    expect(m.needs).toHaveLength(1);
    expect(m.needs[0].childIds).toEqual(["c1", "c2"]);
    expect(m.needs[0].rows).toEqual([{ childId: "c1", dateId: a.id }, { childId: "c2", dateId: "fp-twin" }]);
    expect(m.lines.map((l) => l.needs)).toEqual([1, 1]);
  });

  it("critic (2 Dec): a twin another adult already holds is not folded into a 'nobody yet' row", () => {
    const a = date("School trip", "2026-11-19", "09:00");
    const b = takeIt({ ...date("School trip", "2026-11-19", "09:00"), id: "fp-twin" }, CO, ISO);
    const children = [child({ id: "c1", name: "Dylan", plan: [a] }), child({ id: "c2", name: "Leni", plan: [b] })];
    expect(mergeDates(children)).toHaveLength(2);
    const m = familyWeek({ children, now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    const nobody = m.needs.filter((x) => x.title === "School trip");
    expect(nobody).toHaveLength(1);
    expect(nobody[0].rows).toEqual([{ childId: "c1", dateId: a.id }]);
    // negative control: the same twin with nobody on either row still merges into one
    const c = { ...date("School trip", "2026-11-19", "09:00"), id: "fp-twin2" };
    expect(mergeDates([child({ id: "c1", name: "Dylan", plan: [a] }), child({ id: "c2", name: "Leni", plan: [c] })])).toHaveLength(1);
  });
});

describe("H14 · coming up and coverage", () => {
  it("the next seven days with who takes each; later dates wait for the fortnight", () => {
    const mine = takeIt(date("Group visit", "2026-11-19", "11:30"), ME, ISO);
    const open = date("Call", "2026-11-20", "16:00");
    const later = date("Far away", "2026-11-28");
    const m = familyWeek({ children: [child({ id: "c1", name: "Dylan", plan: [mine, open, later] })], now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    expect(m.coming.map((c) => c.title)).toEqual(["Group visit", "Call"]);
    expect(m.coming[0].who).toMatchObject({ kind: "adult", uid: "me" });
    expect(m.coming[1].who).toEqual({ kind: "nobody" });
    expect(m.fortnight).toMatchObject({ dates: 3, covered: 1, nobody: 2 });
  });

  it("25 Dec: the seven-day picture holds every date, past the list's five and today's started one, so no planned day reads as empty", () => {
    const days = ["19", "20", "21", "22", "23", "24"].map((d) => date(`On ${d}`, `2026-11-${d}`, "09:00"));
    const started = date("This morning", "2026-11-18", "08:00");
    const beyond = date("Eighth day", "2026-11-25", "09:00");
    const m = familyWeek({ children: [child({ id: "c1", name: "Dylan", plan: [...days, started, beyond] })], now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    expect(m.seven.map((x) => x.title)).toEqual(["This morning", "On 19", "On 20", "On 21", "On 22", "On 23", "On 24"]);
    // The list below stays forward-looking and short.
    expect(m.coming.map((x) => x.title)).toEqual(["On 19", "On 20", "On 21", "On 22", "On 23"]);
  });

  it("missed counts this week's started dates nobody had and nobody ticked; a covered or ticked one is not missed", () => {
    const missed = date("Missed", "2026-11-16", "08:00");
    const covered = takeIt(date("Covered", "2026-11-17", "08:00"), CO, ISO);
    const ticked = markDone(date("Ticked", "2026-11-17", "09:00"), "me", ISO);
    const lastWeek = date("Last week", "2026-11-12");
    const m = familyWeek({ children: [child({ id: "c1", name: "Dylan", plan: [missed, covered, ticked, lastWeek] })], now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    expect(m.coverage).toEqual({ dates: 3, missed: 1 });
  });
});

describe("H14 · one line per child and the place tiles (counts, never a grade)", () => {
  it("moments this week and the newest in the parent's own words", () => {
    const logs = [
      { id: "l1", timestamp: new Date(2026, 10, 17, 9).toISOString(), words: "sang the bath song" },
      { id: "l2", timestamp: new Date(2026, 10, 18, 8).toISOString(), words: "" },
      { id: "l3", timestamp: new Date(2026, 10, 9, 8).toISOString(), words: "older" },
    ];
    const m = familyWeek({ children: [child({ id: "c1", name: "Dylan", logs })], now: NOW, weekStartMs: WEEK_START, meUid: "me" });
    expect(m.lines[0]).toMatchObject({ moments: 2, newest: { words: "sang the bath song" } });
    const tile = m.places.find((p) => p.id === "child")!;
    expect(tile.bars).toEqual([0, 0, 0, 0, 1, 2]);
    expect(tile.n).toBe(2);
    expect(familyWeek({ children: [child({ id: "c1", name: "Dylan", logs })], now: NOW, weekStartMs: WEEK_START, meUid: "me", range: "month" }).places[0].n).toBe(3);
  });

  it("routine steps, practice days (distinct days) and reads land in their week", () => {
    const m = familyWeek({
      children: [child({
        id: "c1", name: "Dylan",
        routines: [{ steps: 4, runs: { "2026-11-16": [0, 1, 1, 9], "2026-11-10": [0] } }],
        practiceAts: [new Date(2026, 10, 17, 9).toISOString(), new Date(2026, 10, 17, 19).toISOString(), new Date(2026, 10, 18, 7).toISOString()],
        readAts: [new Date(2026, 10, 17, 21).toISOString()],
      })],
      now: NOW, weekStartMs: WEEK_START, meUid: "me",
    });
    const by = Object.fromEntries(m.places.map((p) => [p.id, p]));
    expect(by.together.bars.slice(-2)).toEqual([1, 2]);
    expect(by.care.n).toBe(2);
    expect(by.foryou.n).toBe(1);
  });

  it("six bar weeks end with this week; the month range sums four", () => {
    const starts = barWeekStarts(WEEK_START);
    expect(starts).toHaveLength(6);
    expect(starts[5]).toBe(WEEK_START);
    expect(new Date(starts[0]).getDate()).toBe(12); // Mon 12 Oct
    expect(rangeSum([1, 2, 3, 4, 5, 6], "week")).toBe(6);
    expect(rangeSum([1, 2, 3, 4, 5, 6], "month")).toBe(18);
  });
});

describe("A2-03 · a family date (it names no child) is not put on a child's name", () => {
  it("marks household dates with an empty childIds as the family's; a named date keeps its child", () => {
    const fam = createDate({ id: "fam", kind: "event", title: "Bins out", date: "2026-11-19", time: "18:00", origin: "manual", childIds: [] }, "me", ISO);
    const dyl = createDate({ id: "dyl", kind: "event", title: "Dylan's form", date: "2026-11-19", time: "19:00", origin: "manual", childIds: ["c1"] }, "me", ISO);
    const m = familyWeek({
      children: [child({ id: "c1", name: "Dylan", active: true, plan: [fam, dyl] }), child({ id: "c2", name: "Leni", plan: [fam] })],
      now: NOW, weekStartMs: WEEK_START, meUid: "me",
    });
    const need = (t: string) => m.needs.find((x) => x.title === t)!;
    expect(need("Bins out").family).toBe(true);
    expect(need("Dylan's form").family).toBeUndefined();
    expect(need("Dylan's form").childIds).toEqual(["c1"]);
    expect(m.coming.find((x) => x.title === "Bins out")!.family).toBe(true);
  });
});

describe("V16 · Week decision and practice counts", () => {
  const view = (children: WeekChildInput[]) => familyWeek({ children, now: NOW, weekStartMs: WEEK_START, meUid: ME.uid });
  it("counts one notes group for the active child, behind the dated change, and updates 2 → 1 → 0", () => {
    const current = date("Pickup", "2026-11-19", "15:00");
    const proposal = holdChange(current, { date: current.date, time: "16:30" }, ISO);
    const queue = (plan: FamilyPlanDate[], notes: number) => view([
      child({ id: "c1", name: "Noa", active: true, plan, notesToCheck: notes }),
      child({ id: "c2", name: "Ray", notesToCheck: 5 }),
    ]).needs;
    expect(queue([proposal], 3).map(n => n.kind)).toEqual(["change", "notes"]);
    expect(queue([], 3)).toMatchObject([{ kind: "notes", childIds: ["c1"], count: 3 }]);
    expect(queue([], 0)).toEqual([]);
  });

  it("does not collapse a held change into a similarly titled date", () => {
    const old = date("Pickup", "2026-11-19", "15:00");
    const changed = holdChange({ ...old, id: "other" }, { date: old.date, time: "16:30" }, ISO);
    const m = view([child({ id: "c1", name: "Noa", plan: [old, changed] })]);
    expect(m.needs.find(n => n.kind === "change")?.rows).toEqual([{ childId: "c1", dateId: "other" }]);
    expect(m.needs.find(n => n.action === "take")?.rows).toEqual([{ childId: "c1", dateId: old.id }]);
  });

  it("counts one confirmed practice per child per local day and removes that contribution after Undo", () => {
    const did: ActionLoopEntry = {
      id: "practice.c1.2026-11-17", source: "practice", status: "completed", recommendation: "Take turns",
      shelf: "words", practiceId: "roll", capacity: "tiny", acceptedAt: new Date(2026, 10, 17, 0, 5).toISOString(),
    };
    const excluded: ActionLoopEntry[] = [
      { ...did, outcome: "not_today", acceptedAt: new Date(2026, 10, 18, 8).toISOString() },
      { ...did, source: "learn-read", status: "accepted" },
      { ...did, source: "learn-read", status: "completed" },
      { ...did, status: "accepted" },
      { ...did, status: "superseded" },
      { ...did, practiceId: undefined, activityId: "play" },
    ];
    const count = (rows: ActionLoopEntry[], sibling: ActionLoopEntry[] = []) => view([
      child({ id: "c1", name: "Noa", active: true, practiceAts: practiceTimes(rows) }),
      child({ id: "c2", name: "Ray", practiceAts: practiceTimes(sibling) }),
    ]).places.find(p => p.id === "care")?.n;
    expect(count([did, ...excluded])).toBe(1);
    expect(count([did, { ...did, acceptedAt: new Date(2026, 10, 17, 23, 55).toISOString() }], [did])).toBe(2);
    expect(count(excluded)).toBe(0);
  });
});
