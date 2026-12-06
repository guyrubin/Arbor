/**
 * A2-03 (household scope) — the lazy copy-forward: read the new home first, fall back to the
 * old per-child rows of each child not yet carried, never delete. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACCOUNT_SCOPED_COLLECTIONS, HOUSEHOLD_PLAN_COLLECTION, PARENT_LEARN_READS_COLLECTION, PARENT_SAVED_LEARN_COLLECTION,
  changedAtOf, homeFirst, householdAfterChildErase, laterRead, stampChild,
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
    expect(done).toEqual({ rows: [d("b")], copyForward: [], children: [], watermarks: {}, ledger: {}, remove: [], ops: [] });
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

describe("A2-03 review · a late old write meets the household copy (A), deletions at the source (C), clock skew (E)", async () => {
  const { mergeMarkers, oldRowHandled, dropCarriedChild, parseMarker } = await import("./scopeHomes");
  const { answerRequest, applyChange, askAdult, cancelDate, createDate, editDate, mergeDateWrites } = await import("./familyPlan/model");
  type P = import("./familyPlan/model").FamilyPlanDate;
  const at = (r: P) => r.updatedAt;
  const OWNER = "owner-1";
  const CO = { uid: "co-1", role: "co_parent" as const };
  const T0 = "2026-11-20T08:00:00.000Z";
  const T1 = "2026-11-21T08:00:00.000Z";
  const T2 = "2026-11-22T08:00:00.000Z";
  const T3 = "2026-11-23T08:00:00.000Z";
  const base = (childIds?: string[]) => createDate({ id: "a", kind: "event", title: "Synthetic class trip", date: "2026-12-01", time: "09:00", origin: "manual", ...(childIds ? { childIds } : {}) }, OWNER, T0);
  const merge = (x: P, y: P) => mergeDateWrites(x, y);
  const opts = (carried: Record<string, string>, extra: Record<string, unknown> = {}) => ({ stamp: stampChild, merge, changedAt: at, carriedAt: carried, ...extra });

  it("A: an old client's later edit keeps the household's children and its cancel; erasing one child keeps the date for the other", () => {
    const home = cancelDate(base(["dylan", "leni"]), OWNER, T1);
    const old = editDate(base(), { title: "Synthetic class trip (coats)" }, OWNER, T2, "");
    const r = homeFirst<P>([home], [{ childId: "dylan", rows: [old] }], ["dylan"], opts({ dylan: T0 }));
    expect(r.rows).toHaveLength(1);
    const merged = r.rows[0];
    expect(merged.title).toBe("Synthetic class trip (coats)");
    expect(merged.status).toBe("cancelled");
    expect(merged.childIds?.sort()).toEqual(["dylan", "leni"]);
    expect(merged.history.map((l) => l.kind)).toEqual(["added", "cancelled", "edited"]);
    expect(r.copyForward).toEqual([merged]);
    // Erasing Dylan no longer deletes the date Leni still has.
    expect(householdAfterChildErase([merged], "dylan")).toEqual({ rewrite: [{ ...merged, childIds: ["leni"] }], remove: [] });
  });

  it("A: a move and an answered request the household recorded after the old copy's own change of those fields are not undone", () => {
    const asked = askAdult(base(["dylan"]), OWNER, CO, "Can you?", T0);
    const answered = answerRequest(asked, CO, "yes", asked.version, T1);
    if (!answered.ok) throw new Error("synthetic answer failed");
    const moved = applyChange(answered.item, { date: "2026-12-02", time: "10:00" }, OWNER, T1, "");
    // The old client still had the asked copy and only edited the title, later.
    const old = editDate(askAdult(base(), OWNER, CO, "Can you?", T0), { title: "Synthetic trip, new title" }, OWNER, T2, "");
    const out = mergeDateWrites(moved, old);
    expect(out.title).toBe("Synthetic trip, new title");
    expect([out.date, out.time, out.version]).toEqual([moved.date, moved.time, moved.version]);
    expect(out.request).toEqual(moved.request);
    expect(out.holder).toEqual(moved.holder);
    // Order does not matter.
    expect(mergeDateWrites(old, moved)).toEqual(out);
    // The old copy's own later cancel still wins its field.
    expect(mergeDateWrites(moved, cancelDate(old, OWNER, T3)).status).toBe("cancelled");
  });

  it("C: a carried row the old client deleted at its source, untouched in the household since, is deleted", () => {
    const carried = { ...base(["dylan"]), updatedAt: T1 };
    const sources = { dylan: { a: T1 } };
    const r = homeFirst<P>([carried], [{ childId: "dylan", rows: [] }], ["dylan"], opts({ dylan: T1 }, { sources, complete: ["dylan"], dropChild: dropCarriedChild }));
    expect(r.rows).toEqual([]);
    expect(r.remove).toEqual(["a"]);
    // A date naming two children loses only that child.
    const two = { ...carried, childIds: ["dylan", "leni"] };
    const r2 = homeFirst<P>([two], [{ childId: "dylan", rows: [] }], ["dylan"], opts({ dylan: T1 }, { sources, complete: ["dylan"], dropChild: dropCarriedChild }));
    expect(r2.rows).toEqual([{ ...two, childIds: ["leni"] }]);
    expect(r2.copyForward).toEqual([{ ...two, childIds: ["leni"] }]);
    expect(r2.remove).toEqual([]);
    // A parent's saved read (no children) goes.
    const saved = homeFirst<{ id: string; savedAt: string }>([{ id: "card-1", savedAt: T1 }], [{ childId: "dylan", rows: [] }], ["dylan"], { changedAt: (x) => x.savedAt, carriedAt: { dylan: T1 }, sources: { dylan: { "card-1": T1 } }, complete: ["dylan"], dropChild: dropCarriedChild });
    expect(saved.rows).toEqual([]);
    expect(saved.remove).toEqual(["card-1"]);
  });

  it("C: a household copy edited after the carry survives its source's deletion; an incomplete read deletes nothing", () => {
    const edited = { ...base(["dylan"]), title: "Edited in the household", updatedAt: T2 };
    const sources = { dylan: { a: T1 } };
    const r = homeFirst<P>([edited], [{ childId: "dylan", rows: [] }], ["dylan"], opts({ dylan: T1 }, { sources, complete: ["dylan"], dropChild: dropCarriedChild }));
    expect(r.rows).toEqual([edited]);
    expect(r.remove).toEqual([]);
    const carried = { ...base(["dylan"]), updatedAt: T1 };
    const cached = homeFirst<P>([carried], [{ childId: "dylan", rows: [] }], ["dylan"], opts({ dylan: T1 }, { sources, complete: [], dropChild: dropCarriedChild }));
    expect(cached.rows).toEqual([carried]);
    expect(cached.remove).toEqual([]);
  });

  it("C/E: a first carry from a complete read records a ledger of every old row; a watermark-only child gains one", () => {
    const one = { ...base(), id: "x", updatedAt: T1 };
    const two = { ...base(), id: "y", updatedAt: T2 };
    const first = homeFirst<P>([], [{ childId: "dylan", rows: [one, two] }], [], opts({}, { complete: ["dylan"] }));
    expect(first.ledger).toEqual({ dylan: { x: T1, y: T2 } });
    const upgrade = homeFirst<P>([], [{ childId: "dylan", rows: [one, two] }], ["dylan"], opts({ dylan: T2 }, { complete: ["dylan"] }));
    expect(upgrade.rows).toEqual([]);
    expect(upgrade.ledger).toEqual({ dylan: { x: T1, y: T2 } });
    // Not from an incomplete read.
    expect(homeFirst<P>([], [{ childId: "dylan", rows: [one] }], ["dylan"], opts({ dylan: T2 })).ledger).toEqual({});
  });

  it("E: with a ledger, an old client's write is late by what changed, not by its clock (a slow clock still carries)", () => {
    const sources = { dylan: { x: T1 } };
    // Written after the carry by a client whose clock runs a day behind: its time is BELOW the watermark.
    const skewedNew = { ...base(), id: "new-from-slow-clock", updatedAt: T0 };
    const skewedEdit = { ...base(), id: "x", title: "Slow clock edit", updatedAt: T0 };
    const r = homeFirst<P>([], [{ childId: "dylan", rows: [skewedNew, skewedEdit] }], ["dylan"], opts({ dylan: T2 }, { sources, complete: ["dylan"] }));
    expect(r.copyForward.map((x) => x.id).sort()).toEqual(["new-from-slow-clock", "x"]);
    expect(r.ledger).toEqual({ dylan: { "new-from-slow-clock": T0, x: T0 } });
    // Once recorded, neither comes back again.
    const marker = mergeMarkers({ children: ["dylan"], carriedAt: { dylan: T2 }, sources }, { children: ["dylan"], carriedAt: { dylan: T2 }, sources: r.ledger });
    expect(oldRowHandled(marker, "dylan", "x", T0)).toBe(true);
    expect(oldRowHandled(marker, "dylan", "new-from-slow-clock", T0)).toBe(true);
    // Without a ledger the watermark still decides (the documented skew window).
    expect(oldRowHandled({ children: ["dylan"], carriedAt: { dylan: T2 } }, "dylan", "new-from-slow-clock", T0)).toBe(true);
  });

  it("B: two writers' markers merge monotonically, whatever order they land in", () => {
    const a = { children: ["dylan"], carriedAt: { dylan: T2 }, sources: { dylan: { x: T2 } } };
    const stale = { children: ["leni"], carriedAt: { leni: T1 } };
    const older = { children: ["dylan"], carriedAt: { dylan: T1 } };
    for (const [first, second] of [[a, stale], [stale, a]] as const) {
      const m = mergeMarkers(mergeMarkers(mergeMarkers({ children: [], carriedAt: {} }, first), second), older);
      expect(m.children).toEqual(["dylan", "leni"]);
      expect(m.carriedAt).toEqual({ dylan: T2, leni: T1 });
      expect(m.sources).toEqual({ dylan: { x: T2 } });
    }
    expect(parseMarker({ children: ["dylan"], carriedAt: { dylan: T1 }, sources: { dylan: { x: T1 }, stranger: { y: T1 } } })).toEqual({ children: ["dylan"], carriedAt: { dylan: T1 }, sources: { dylan: { x: T1 } } });
  });
});

describe("A2-03 (review 4, 5) · Hebrew names with a prefix; an erase never reads the title", async () => {
  const { childrenNamedIn } = await import("./familyPlan/model");
  const kids = [{ id: "d", name: "דילן" }, { id: "l", name: "לני" }];
  it("a Hebrew title ties the date to the child its prefixed name names (ו/ל/ש/כ/מ, up to four)", () => {
    expect(childrenNamedIn("יום הולדת ללני", kids)).toEqual(["l"]);
    expect(childrenNamedIn("רופא שיניים לדילן", kids)).toEqual(["d"]);
    expect(childrenNamedIn("חוג של דילן ולני", kids)).toEqual(["d", "l"]);
    expect(childrenNamedIn("איסוף לדילן מהגן", kids)).toEqual(["d"]);
    expect(childrenNamedIn("וכשלדילן יש חוג", kids)).toEqual(["d"]);
    expect(childrenNamedIn("תור לרופא של דילן", kids)).toEqual(["d"]);
    // A family date stays the family's; a longer word that merely ends in the name is not the name.
    expect(childrenNamedIn("אסיפת הורים", kids)).toEqual([]);
    expect(childrenNamedIn("קלני", kids)).toEqual([]);
    expect(childrenNamedIn("ולללללני", kids)).toEqual([]);
    // The article and "in" never come before a name.
    expect(childrenNamedIn("הדילן", kids)).toEqual([]);
    expect(childrenNamedIn("בדילן", kids)).toEqual([]);
    // English: a capitalised word, never a prefix.
    expect(childrenNamedIn("Leni's party", [{ id: "d", name: "Dylan" }, { id: "l", name: "Leni" }])).toEqual(["l"]);
    expect(childrenNamedIn("Bleni fair", [{ id: "d", name: "Dylan" }, { id: "l", name: "Leni" }])).toEqual([]);
  });

  it("review 5: an everyday word never names a child (the over-match leaked a sibling's date and erased family dates)", () => {
    const he = (name: string) => [{ id: "d", name: "דילן" }, { id: "x", name }];
    // Short Hebrew names behind a prefix: שלי / בלי (לי), מים / הים (ים), בטל (טל).
    expect(childrenNamedIn("דילן רופא שיניים, בלי אוכל לפני", he("לי"))).toEqual(["d"]);
    expect(childrenNamedIn("להביא את התיק שלי", he("לי"))).toEqual([]);
    expect(childrenNamedIn("תזכיר לי", he("לי"))).toEqual([]);
    expect(childrenNamedIn("בקבוק מים", he("ים"))).toEqual([]);
    expect(childrenNamedIn("יום כיף בים", he("ים"))).toEqual([]);
    expect(childrenNamedIn("החוג בטל", he("טל"))).toEqual([]);
    // Names that are words: באביב / אביב (spring), בגיל / לגיל (age).
    expect(childrenNamedIn("טיול באביב", he("אביב"))).toEqual([]);
    expect(childrenNamedIn("טיול אביב", he("אביב"))).toEqual([]);
    expect(childrenNamedIn("חיסון בגיל 4", he("גיל"))).toEqual([]);
    expect(childrenNamedIn("חיסון לגיל 4", he("גיל"))).toEqual([]);
    // English: a lower-case word is not a name, and a name that is a month or a verb is never read.
    const en = (name: string) => [{ id: "d", name: "Dylan" }, { id: "x", name }];
    expect(childrenNamedIn("Who will bring snacks", en("Will"))).toEqual([]);
    expect(childrenNamedIn("Will you bring snacks", en("Will"))).toEqual([]);
    expect(childrenNamedIn("Payment may be due", en("May"))).toEqual([]);
    expect(childrenNamedIn("May 3 dentist", en("May"))).toEqual([]);
    expect(childrenNamedIn("bring the leni form", [{ id: "d", name: "Dylan" }, { id: "l", name: "Leni" }])).toEqual([]);
  });

  it("review 5: the co-parent of the over-matched child does not see the sibling's date", async () => {
    const { coParentSeesDate } = await import("./familyPlan/coParentView");
    const { createDate } = await import("./familyPlan/model");
    const household = [{ id: "dylan", name: "דילן" }, { id: "li", name: "לי" }];
    const title = "דילן רופא שיניים, בלי אוכל לפני";
    const date = createDate({ id: "x", kind: "event", title, date: "2099-12-01", origin: "manual", childIds: childrenNamedIn(title, household) }, "owner-1", "2026-12-01T08:00:00.000Z");
    expect(date.childIds).toEqual(["dylan"]);
    expect(coParentSeesDate(date, "co-li", ["li"], ["dylan", "li"])).toBe(false);
  });

  it("the erase takes only dates naming the child by id; a family date stays whatever its title says", () => {
    const rows = [d("he", "איסוף לדילן מהגן"), d("he2", "ודילן לחוג"), d("fam", "אסיפת הורים"), d("mine", "להביא את התיק שלי"), d("spring", "טיול באביב"), d("only", "חוג", ["d"]), d("shared", "חוג של דילן ולני", ["d", "l"])];
    expect(householdAfterChildErase(rows, "d")).toEqual({ rewrite: [{ ...rows[6], childIds: ["l"] }], remove: ["only"] });
    expect(householdAfterChildErase(rows, "li")).toEqual({ rewrite: [], remove: [] });
    expect(householdAfterChildErase(rows, "aviv")).toEqual({ rewrite: [], remove: [] });
  });
});

describe("A2-03 (review 4) · each child's usual-week record survives the first carry", async () => {
  const { mergePlanWrites } = await import("./familyPlan/model");
  type Row_ = { id: string; kind: string; usual: Record<string, string>; updatedAt: string; updatedBy: string };
  const usual = (lines: Record<string, string>, at: string): Row_ => ({ id: "usual-week", kind: "usual", usual: lines, updatedAt: at, updatedBy: "me" });
  const t = changedAtOf(HOUSEHOLD_PLAN_COLLECTION);
  const merge = mergePlanWrites as unknown as (a: Row_, b: Row_) => Row_;

  it("two children's records become one: every adult's line, the newer line per adult, whichever child is active", () => {
    const dylan = usual({ co: "Mon", me: "Thu" }, "2026-11-01T08:00:00.000Z");
    const leni = usual({ co: "Tue", gran: "Fri" }, "2026-11-20T08:00:00.000Z");
    for (const order of [[["dylan", dylan], ["leni", leni]], [["leni", leni], ["dylan", dylan]]] as const) {
      const r = homeFirst<Row_>([], order.map(([childId, row]) => ({ childId, rows: [row] })), [], { merge, changedAt: t, complete: ["dylan", "leni"] });
      expect(r.rows).toHaveLength(1);
      expect(r.rows[0].usual).toEqual({ co: "Tue", me: "Thu", gran: "Fri" });
      expect(r.rows[0].updatedAt).toBe("2026-11-20T08:00:00.000Z");
      expect(r.copyForward.map((x) => x.usual)).toEqual([{ co: "Tue", me: "Thu", gran: "Fri" }]);
      // The ledger records both records as handled; the merged copy holds both, so nothing is lost by it.
      expect(r.ledger).toEqual({ dylan: { "usual-week": dylan.updatedAt }, leni: { "usual-week": leni.updatedAt } });
      // The next read (the carry written): nothing hidden, nothing to copy again.
      const next = homeFirst<Row_>(r.copyForward, order.map(([childId, row]) => ({ childId, rows: [row] })), ["dylan", "leni"], {
        merge, changedAt: t, carriedAt: r.watermarks, sources: r.ledger, complete: ["dylan", "leni"],
      });
      expect(next.rows.map((x) => x.usual)).toEqual([{ co: "Tue", me: "Thu", gran: "Fri" }]);
      expect(next.copyForward).toEqual([]);
    }
  });

  it("without a merge, the newer write of a shared id wins over the earlier child's (changedAt)", () => {
    const a = { id: "x", title: "old", updatedAt: "2026-11-01T08:00:00.000Z" };
    const b = { id: "x", title: "new", updatedAt: "2026-11-20T08:00:00.000Z" };
    expect(homeFirst<typeof a>([], [{ childId: "dylan", rows: [a] }, { childId: "leni", rows: [b] }], [], { changedAt: t }).rows.map((x) => x.title)).toEqual(["new"]);
    expect(homeFirst<typeof a>([], [{ childId: "dylan", rows: [b] }, { childId: "leni", rows: [a] }], [], { changedAt: t }).rows.map((x) => x.title)).toEqual(["new"]);
  });
});

describe("A2-03 review 5 · a carry's stored marker never pairs with an older snapshot of the old rows", async () => {
  const { adoptStoredMarker, dropCarriedChild, mergeMarkers } = await import("./scopeHomes");
  const { createDate } = await import("./familyPlan/model");
  type P = import("./familyPlan/model").FamilyPlanDate;
  const at = (r: P) => r.updatedAt;
  const T0 = "2026-11-20T08:00:00.000Z";
  const T1 = "2026-11-21T08:00:00.000Z";
  const T2 = "2026-11-22T08:00:00.000Z";
  const row = (id: string, t: string): P => ({ ...createDate({ id, kind: "event", title: `Synthetic ${id}`, date: "2099-12-01", origin: "manual" }, "owner-1", t), updatedAt: t });
  const opts = (marker: { carriedAt: Record<string, string>; sources?: Record<string, Record<string, string>> }, complete: string[]) =>
    ({ stamp: stampChild, changedAt: at, carriedAt: marker.carriedAt, sources: marker.sources, complete, dropChild: dropCarriedChild });

  it("device 1's snapshot predates an old client's write that device 2 carried: X is never deleted, and stays", () => {
    // A was carried with Z. Device 1 reads A's old rows [Z, L] against M0.
    const M0 = { children: ["a"], carriedAt: { a: T0 }, sources: { a: { z: T0 } } };
    const Z = row("z", T0), L = row("l", T1), X = row("x", T2);
    const snapshot = { key: "k", marker: M0, rows: [{ childId: "a", rows: [Z, L] }], complete: ["a"] };
    // An old client writes X; device 2 reads [Z, L, X] and carries L and X.
    const dev2 = homeFirst<P>([stampChild(Z, "a")], [{ childId: "a", rows: [Z, L, X] }], M0.children, opts(M0, ["a"]));
    expect(dev2.copyForward.map((r) => r.id).sort()).toEqual(["l", "x"]);
    let stored = mergeMarkers(M0, { children: ["a"], carriedAt: { ...M0.carriedAt, ...dev2.watermarks }, sources: { a: { ...M0.sources.a, ...dev2.ledger.a } } });
    const household = [stampChild(Z, "a"), ...dev2.copyForward];
    // Device 1 carries L from its snapshot and writes its marker; writeMarker returns the merged one.
    const dev1 = homeFirst<P>([stampChild(Z, "a")], snapshot.rows, M0.children, opts(M0, ["a"]));
    stored = mergeMarkers(stored, { children: ["a"], carriedAt: { ...M0.carriedAt, ...dev1.watermarks }, sources: { a: { ...M0.sources.a, ...dev1.ledger.a } } });
    expect(stored.sources?.a).toEqual({ z: T0, l: T1, x: T2 });
    // The hazard: the stale snapshot read whole under the stored marker reads X as deleted at its source.
    const hazard = homeFirst<P>(household, snapshot.rows, stored.children, opts(stored, snapshot.complete));
    expect(hazard.remove).toEqual(["x"]);
    // The fix: the stored marker is adopted with no child read whole, so nothing is deleted from it.
    const adopted = adoptStoredMarker(snapshot, stored);
    expect(adopted.marker).toBe(stored);
    expect(adopted.complete).toEqual([]);
    expect(adopted.rows).toBe(snapshot.rows);
    const safe = homeFirst<P>(household, adopted.rows, adopted.marker.children, opts(adopted.marker, adopted.complete));
    expect(safe.remove).toEqual([]);
    expect(safe.rows.map((r) => r.id).sort()).toEqual(["l", "x", "z"]);
    // The re-read that follows sees X at its source: nothing deleted, nothing carried twice.
    const fresh = homeFirst<P>(household, [{ childId: "a", rows: [Z, L, X] }], stored.children, opts(stored, ["a"]));
    expect(fresh.remove).toEqual([]);
    expect(fresh.copyForward).toEqual([]);
    expect(fresh.rows.map((r) => r.id).sort()).toEqual(["l", "x", "z"]);
  });

  it("the hook adopts the stored marker that way and reads the old rows again after every carry", () => {
    const src = readFileSync(join(__dirname, "../hooks/useScopedCollection.ts"), "utf8");
    expect(src).toMatch(/const stored = await writeMarker\([^)]*\);\s*(\/\/[^\n]*\n\s*)*setLegacy\(\(l\) => \(l && l\.key === lock \? adoptStoredMarker\(l, stored\) : l\)\);\s*setReread\(\(n\) => n \+ 1\);/);
    expect(src).toMatch(/\}, \[key, enabled, reread\]\);/);
    expect(src).not.toMatch(/\{ \.\.\.l, marker: stored \}/);
  });
});
