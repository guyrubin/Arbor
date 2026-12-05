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
    expect(done).toEqual({ rows: [d("b")], copyForward: [], children: [] });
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
