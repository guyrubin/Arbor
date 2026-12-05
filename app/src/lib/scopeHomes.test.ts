/**
 * A2-03 (household scope) — the lazy copy-forward: read the new home first, fall back to the
 * old per-child rows of each child not yet carried, never delete. Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import {
  ACCOUNT_SCOPED_COLLECTIONS, HOUSEHOLD_PLAN_COLLECTION, PARENT_LEARN_READS_COLLECTION, PARENT_SAVED_LEARN_COLLECTION,
  homeFirst, householdAfterChildErase, laterRead, stampChild,
} from "./scopeHomes";
import { CHILD_SUBCOLLECTIONS } from "./childData";

type Date_ = { id: string; title: string; childIds?: string[] };
const d = (id: string, title = `Synthetic ${id}`, childIds?: string[]): Date_ => ({ id, title, ...(childIds ? { childIds } : {}) });

describe("A2-03 · the account homes", () => {
  it("each replaces a per-child collection that stays registered for export and erase", () => {
    expect(ACCOUNT_SCOPED_COLLECTIONS).toEqual({
      [HOUSEHOLD_PLAN_COLLECTION]: { home: "household", legacy: "familyPlanDates" },
      [PARENT_SAVED_LEARN_COLLECTION]: { home: "parent", legacy: "savedLearn" },
      [PARENT_LEARN_READS_COLLECTION]: { home: "parent", legacy: "learnReads" },
    });
    for (const { legacy } of Object.values(ACCOUNT_SCOPED_COLLECTIONS)) expect(CHILD_SUBCOLLECTIONS).toContain(legacy);
    // The new homes are not child stores.
    for (const name of Object.keys(ACCOUNT_SCOPED_COLLECTIONS)) expect(CHILD_SUBCOLLECTIONS).not.toContain(name);
  });
});

describe("A2-03 · read the new home first, fall back to the old rows", () => {
  it("an empty household falls back to every child's old rows and carries them forward, each naming its child", () => {
    const r = homeFirst<Date_>([], [{ childId: "dylan", rows: [d("a")] }, { childId: "leni", rows: [d("b")] }], [], { stamp: stampChild });
    expect(r.rows.map((x) => [x.id, x.childIds])).toEqual([["a", ["dylan"]], ["b", ["leni"]]]);
    expect(r.copyForward.map((x) => x.id)).toEqual(["a", "b"]);
    expect(r.children).toEqual(["dylan", "leni"]);
  });

  it("a row already in the new home wins by id; the old copy is neither shown twice nor written again", () => {
    const home = [d("a", "Moved in the household")];
    const r = homeFirst<Date_>(home, [{ childId: "dylan", rows: [d("a", "Old title"), d("c")] }], []);
    expect(r.rows.map((x) => x.title)).toEqual(["Moved in the household", "Synthetic c"]);
    expect(r.copyForward.map((x) => x.id)).toEqual(["c"]);
  });

  it("a child already carried is never read again, so a date cancelled or unsaved in the new home does not come back", () => {
    const r = homeFirst<Date_>([], [{ childId: "dylan", rows: [d("gone")] }, { childId: "leni", rows: [d("b")] }], ["dylan"]);
    expect(r.rows.map((x) => x.id)).toEqual(["b"]);
    expect(r.children).toEqual(["leni"]);
    const done = homeFirst<Date_>([d("b")], [], ["dylan", "leni"]);
    expect(done).toEqual({ rows: [d("b")], copyForward: [], children: [], watermarks: {} });
  });

  it("the earlier child (the active child, listed first) wins a shared id; read marks keep the later open", () => {
    const first = homeFirst<Date_>([], [{ childId: "dylan", rows: [d("usual-week", "Dylan's")] }, { childId: "leni", rows: [d("usual-week", "Leni's")] }], []);
    expect(first.rows.map((x) => x.title)).toEqual(["Dylan's"]);
    type Read = { id: string; cardId: string; readAt: string };
    const read = (at: string): Read => ({ id: "serve-and-return", cardId: "serve-and-return", readAt: at });
    const reads = homeFirst<Read>([], [{ childId: "dylan", rows: [read("2026-11-01T08:00:00.000Z")] }, { childId: "leni", rows: [read("2026-11-20T08:00:00.000Z")] }], [], { prefer: laterRead });
    expect(reads.rows).toEqual([read("2026-11-20T08:00:00.000Z")]);
  });

  it("stamping never duplicates a child already named", () => {
    expect(stampChild(d("a", "x", ["dylan"]), "dylan").childIds).toEqual(["dylan"]);
    expect(stampChild(d("a", "x", ["leni"]), "dylan").childIds).toEqual(["leni", "dylan"]);
  });
});

describe("A2-03 · a child's erase and the household's plan", () => {
  it("removes the child from each date naming it, deletes a date that named only that child, keeps the family's dates", () => {
    const rows = [d("only-dylan", "x", ["dylan"]), d("both", "y", ["dylan", "leni"]), d("family", "z"), d("only-leni", "w", ["leni"])];
    expect(householdAfterChildErase(rows, "dylan")).toEqual({ rewrite: [{ ...rows[1], childIds: ["leni"] }], remove: ["only-dylan"] });
    expect(householdAfterChildErase([d("family")], "dylan")).toEqual({ rewrite: [], remove: [] });
  });
});

describe("A2-03 (critic) · dates created after the move are erased with their child", async () => {
  const { visitPlanWrites } = await import("./care/visitPlanSync");
  const { childrenNamedIn, createDate } = await import("./familyPlan/model");
  it("a Care visit and a date naming the child leave with the child's erase; a family date stays", () => {
    const now = new Date(2026, 10, 16, 10, 30).getTime();
    const appt = { id: "a1", who: "", role: "Speech therapist", when: "", mode: "In person", status: "confirmed", whenIso: new Date(2026, 10, 20, 10, 0).toISOString() };
    const [visit] = visitPlanWrites({ appts: [appt as never], dates: [], titleOf: () => "Speech therapist", byUid: "me", nowMs: now, childId: "c-dylan" });
    const kids = [{ id: "c-dylan", name: "Dylan Example" }, { id: "c-leni", name: "Leni Example" }];
    const form = createDate({ id: "f", kind: "deadline", title: "Return Dylan's visit form", date: "2026-11-19", origin: "manual", childIds: childrenNamedIn("Return Dylan's visit form", kids) }, "me", "t");
    const bins = createDate({ id: "b", kind: "event", title: "Bins out", date: "2026-11-19", origin: "manual", childIds: childrenNamedIn("Bins out", kids) }, "me", "t");
    expect(householdAfterChildErase([visit, form, bins], "c-dylan")).toEqual({ rewrite: [], remove: [visit.id, "f"] });
  });
});

describe("A2-03 (production) · an old-path write after the carry is never lost, never duplicated", async () => {
  const { NO_LATE_ROWS, ROW_CHANGED_AT, changedAtOf, parseMarker } = await import("./scopeHomes");
  type Plan = { id: string; title: string; updatedAt: string; childIds?: string[] };
  const p = (id: string, updatedAt: string, title = `Synthetic ${id}`): Plan => ({ id, title, updatedAt });
  const at = changedAtOf(HOUSEHOLD_PLAN_COLLECTION) as (r: Plan) => string | undefined;
  const T1 = "2026-11-20T08:00:00.000Z";
  const T2 = "2026-11-21T08:00:00.000Z";
  const T3 = "2026-11-22T08:00:00.000Z";

  it("every account home names the field its rows keep their write time in", () => {
    expect(Object.keys(ROW_CHANGED_AT).sort()).toEqual(Object.keys(ACCOUNT_SCOPED_COLLECTIONS).sort());
    expect(at(p("a", T1))).toBe(T1);
    expect(at({ id: "x" } as Plan)).toBeUndefined();
  });

  it("a first carry records each child's watermark: the latest old write it read", () => {
    const r = homeFirst<Plan>([], [{ childId: "dylan", rows: [p("a", T1), p("b", T2)] }, { childId: "leni", rows: [] }], [], { stamp: stampChild, changedAt: at });
    expect(r.children).toEqual(["dylan", "leni"]);
    expect(r.watermarks).toEqual({ dylan: T2, leni: "" });
  });

  it("a late old row (past the watermark) absent from the household is shown and carried, and the watermark moves past it", () => {
    const old = [p("a", T1), p("late", T3)];
    const r = homeFirst<Plan>([p("a", T1)], [{ childId: "dylan", rows: old }], ["dylan"], { stamp: stampChild, changedAt: at, carriedAt: { dylan: T2 } });
    expect(r.rows.map((x) => x.id)).toEqual(["a", "late"]);
    expect(r.copyForward).toEqual([{ ...p("late", T3), childIds: ["dylan"] }]);
    expect(r.children).toEqual([]);
    expect(r.watermarks).toEqual({ dylan: T3 });
    // The next read (the row now in the household, the watermark stored): nothing to carry, one row each.
    const again = homeFirst<Plan>([p("a", T1), { ...p("late", T3), childIds: ["dylan"] }], [{ childId: "dylan", rows: old }], ["dylan"], { stamp: stampChild, changedAt: at, carriedAt: { dylan: T3 } });
    expect(again.copyForward).toEqual([]);
    expect(again.watermarks).toEqual({});
    expect(again.rows.map((x) => x.id)).toEqual(["a", "late"]);
    // Even before the watermark is stored, a late row already in the household is not carried twice.
    const unstored = homeFirst<Plan>([{ ...p("late", T3), childIds: ["dylan"] }], [{ childId: "dylan", rows: old }], ["dylan"], { stamp: stampChild, changedAt: at, carriedAt: { dylan: T2 } });
    expect(unstored.copyForward).toEqual([]);
    expect(unstored.rows).toHaveLength(1);
  });

  it("a late old row newer than the household's copy replaces it; an older one does not", () => {
    const home = [p("a", T2, "Household title")];
    const newer = homeFirst<Plan>(home, [{ childId: "dylan", rows: [p("a", T3, "Old client's edit")] }], ["dylan"], { changedAt: at, carriedAt: { dylan: T1 } });
    expect(newer.rows).toEqual([p("a", T3, "Old client's edit")]);
    expect(newer.copyForward).toEqual([p("a", T3, "Old client's edit")]);
    const older = homeFirst<Plan>([p("a", T3, "Household title")], [{ childId: "dylan", rows: [p("a", T2, "Old")] }], ["dylan"], { changedAt: at, carriedAt: { dylan: T1 } });
    expect(older.rows).toEqual([p("a", T3, "Household title")]);
    expect(older.copyForward).toEqual([]);
  });

  it("before the first carry, an old row newer than the household's copy of the same date wins, is carried, and is not lost under the watermark", () => {
    // Rollout: a co-parent's answer landed in the household at T1; the owner's older client then
    // edited the old row at T2. The first carry must show and carry the owner's edit.
    const home = [p("a", T1, "Co-parent's answer")];
    const r = homeFirst<Plan>(home, [{ childId: "dylan", rows: [p("a", T2, "Owner's later edit")] }], [], { stamp: stampChild, changedAt: at });
    expect(r.rows).toEqual([{ ...p("a", T2, "Owner's later edit"), childIds: ["dylan"] }]);
    expect(r.copyForward).toEqual([{ ...p("a", T2, "Owner's later edit"), childIds: ["dylan"] }]);
    expect(r.children).toEqual(["dylan"]);
    expect(r.watermarks).toEqual({ dylan: T2 });
    // After the copy lands (household at T2, the watermark stored): one row, nothing to carry.
    const after = homeFirst<Plan>(r.copyForward, [{ childId: "dylan", rows: [p("a", T2, "Owner's later edit")] }], ["dylan"], { stamp: stampChild, changedAt: at, carriedAt: r.watermarks });
    expect(after.rows).toHaveLength(1);
    expect(after.copyForward).toEqual([]);
    // An old row older than (or as old as) the household's copy still loses by id.
    const older = homeFirst<Plan>([p("a", T2, "Household")], [{ childId: "dylan", rows: [p("a", T1, "Old")] }], [], { changedAt: at });
    expect(older.rows).toEqual([p("a", T2, "Household")]);
    expect(older.copyForward).toEqual([]);
    const same = homeFirst<Plan>([p("a", T2, "Household")], [{ childId: "dylan", rows: [p("a", T2, "Old")] }], [], { changedAt: at });
    expect(same.rows).toEqual([p("a", T2, "Household")]);
    // Two children's newer old rows of one id: the newest wins.
    const two = homeFirst<Plan>([p("a", T1)], [{ childId: "dylan", rows: [p("a", T2, "Dylan's")] }, { childId: "leni", rows: [p("a", T3, "Leni's")] }], [], { changedAt: at });
    expect(two.rows.map((x) => x.title)).toEqual(["Leni's"]);
  });

  it("an old row at or below the watermark never comes back (a date removed from the household stays removed)", () => {
    const r = homeFirst<Plan>([], [{ childId: "dylan", rows: [p("gone", T1), p("edge", T2)] }], ["dylan"], { changedAt: at, carriedAt: { dylan: T2 } });
    expect(r.rows).toEqual([]);
    expect(r.watermarks).toEqual({});
  });

  it("the marker: per-child watermarks; an older marker's one time stands for every child; a bare array reads no late rows", () => {
    expect(parseMarker({ children: ["dylan", "leni"], carriedAt: { dylan: T1, leni: "" }, at: T3 })).toEqual({ children: ["dylan", "leni"], carriedAt: { dylan: T1, leni: "" } });
    expect(parseMarker({ children: ["dylan"], at: T2 })).toEqual({ children: ["dylan"], carriedAt: { dylan: T2 } });
    expect(parseMarker(["dylan"])).toEqual({ children: ["dylan"], carriedAt: { dylan: NO_LATE_ROWS } });
    expect(parseMarker(["dylan"], { dylan: T1 })).toEqual({ children: ["dylan"], carriedAt: { dylan: T1 } });
    expect(parseMarker(null)).toEqual({ children: [], carriedAt: {} });
  });
});
