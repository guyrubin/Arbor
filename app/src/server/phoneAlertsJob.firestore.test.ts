/**
 * A2-03 (critic) — the phone alerts' Firestore read of the family plan: the household's
 * collection-group query has its COLLECTION_GROUP index, and a refused household read never
 * stops the old per-child rows' alerts. In-memory firebase-admin fake; synthetic only.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { createTestConfig } from "../testConfig.js";
import { createDate } from "../lib/familyPlan/model.js";

const db = vi.hoisted(() => ({ rows: new Map<string, Record<string, unknown>>(), refuse: new Set<string>(), reads: { markers: 0, batches: 0 } }));
vi.mock("firebase-admin/app", () => ({ getApps: () => [{}], initializeApp: vi.fn(), applicationDefault: vi.fn() }));
vi.mock("firebase-admin/firestore", () => {
  const snap = (path: string) => ({ id: path.split("/").at(-1), ref: { path }, exists: db.rows.has(path), data: () => db.rows.get(path) });
  // The range query as Firestore runs it: date >= from and date <= to, ordered by date then path, paged.
  type Q = { from: string; to: string; max: number; after?: { date: string; path: string } };
  const group = (name: string, q: Q = { from: "", to: "\uffff", max: Infinity }): any => ({
    where: (_f: string, op: string, v: string) => group(name, op === ">=" ? { ...q, from: v } : { ...q, to: v }),
    orderBy: () => group(name, q),
    limit: (n: number) => group(name, { ...q, max: n }),
    startAfter: (s: { ref: { path: string }; data: () => Record<string, unknown> }) => group(name, { ...q, after: { date: String(s.data()?.date ?? ""), path: s.ref.path } }),
    get: async () => {
      if (db.refuse.has(name)) throw Object.assign(new Error("FAILED_PRECONDITION: The query requires an index."), { code: 9 });
      const all = [...db.rows.keys()].filter((k) => k.split("/").at(-2) === name).map(snap)
        .filter((s) => { const d = String(s.data()?.date ?? ""); return d >= q.from && d <= q.to; })
        .sort((a, b) => { const da = String(a.data()?.date ?? ""), dbb = String(b.data()?.date ?? ""); return da < dbb ? -1 : da > dbb ? 1 : a.ref.path < b.ref.path ? -1 : 1; })
        .filter((s) => !q.after || (() => { const d = String(s.data()?.date ?? ""); return d > q.after!.date || (d === q.after!.date && s.ref.path > q.after!.path); })());
      return { docs: all.slice(0, q.max) };
    },
  });
  const ref = (path: string): any => ({ path, get: async () => { if (path.includes("/scopeMigrations/")) db.reads.markers += 1; return snap(path); }, collection: (n: string) => ({ doc: (id: string) => ref(`${path}/${n}/${id}`) }) });
  const getAll = async (...refs: { path: string }[]) => {
    db.reads.batches += 1;
    if (db.refuse.has("getAll")) throw new Error("synthetic unavailable");
    for (const r of refs) if (r.path.includes("/scopeMigrations/")) db.reads.markers += 1;
    return refs.map((r) => snap(r.path));
  };
  return { getFirestore: () => ({ collectionGroup: group, doc: ref, getAll }) };
});
const { FirestorePlanDateSource } = await import("./phoneAlertsJob.js");

const ISO = "2026-11-16T08:00:00.000Z";
const row = (id: string, extra: Record<string, unknown> = {}) => ({ ...createDate({ id, kind: "event", title: "Synthetic date", date: "2026-11-19", time: "10:00", origin: "manual" }, "owner-1", ISO), ...extra }) as unknown as Record<string, unknown>;

beforeEach(() => {
  db.rows.clear(); db.refuse.clear(); db.reads.markers = 0; db.reads.batches = 0;
  db.rows.set("users/owner-1/householdPlanDates/h1", row("h1", { childIds: [] }));
  db.rows.set("users/owner-1/children/c1/familyPlanDates/o1", row("o1"));
});

describe("FirestorePlanDateSource (A2-03)", () => {
  it("reads the household's dates and the old rows of children not yet carried", async () => {
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => [r.item.id, r.childId])).toEqual([["h1", ""], ["o1", "c1"]]);
  });

  it("a refused household read (index missing or building) still sends the old rows' alerts", async () => {
    db.refuse.add("householdPlanDates");
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => [r.item.id, r.childId])).toEqual([["o1", "c1"]]);
  });

  it("A2-03 (production): with the household read refused, the old rows face the same carried / cancelled / moved filter", async () => {
    db.refuse.add("householdPlanDates");
    const LATER = "2026-11-17T08:00:00.000Z";
    db.rows.set("users/owner-1/scopeMigrations/householdPlanDates", { children: ["c1"], carriedAt: { c1: ISO } });
    // o1 was carried and since cancelled in the household; moved was carried and moved out of the window.
    db.rows.set("users/owner-1/householdPlanDates/o1", row("o1", { status: "cancelled", updatedAt: LATER, childIds: ["c1"] }));
    db.rows.set("users/owner-1/children/c1/familyPlanDates/moved", row("moved"));
    db.rows.set("users/owner-1/householdPlanDates/moved", row("moved", { date: "2026-12-20", updatedAt: LATER, childIds: ["c1"] }));
    // kept was carried and is still open in the household: it alerts once, as the household's date.
    db.rows.set("users/owner-1/children/c1/familyPlanDates/kept", row("kept"));
    db.rows.set("users/owner-1/householdPlanDates/kept", row("kept", { childIds: ["c1"] }));
    // late was written to the old path by an older client after the carry: it alerts.
    db.rows.set("users/owner-1/children/c1/familyPlanDates/late", row("late", { updatedAt: LATER }));
    // A child not yet carried keeps its old rows' alerts.
    db.rows.set("users/owner-1/children/c2/familyPlanDates/c2-date", row("c2-date"));
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => [r.item.id, r.childId]).sort()).toEqual([["c2-date", "c2"], ["kept", ""], ["late", "c1"]]);
  });

  it("A2-03 (production): with the household read working, a cancelled or moved household date never alerts from a stale old row", async () => {
    const LATER = "2026-11-17T08:00:00.000Z";
    db.rows.set("users/owner-1/householdPlanDates/o1", row("o1", { status: "cancelled", updatedAt: LATER, childIds: ["c1"] }));
    db.rows.set("users/owner-1/children/c1/familyPlanDates/moved", row("moved"));
    db.rows.set("users/owner-1/householdPlanDates/moved", row("moved", { date: "2026-12-20", updatedAt: LATER, childIds: ["c1"] }));
    // c1 not carried yet (no marker): the household copies still win by id and by time.
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => r.item.id)).toEqual(["h1"]);
  });

  it("a refused old-row read still sends the household's alerts; both refused is an error", async () => {
    db.refuse.add("familyPlanDates");
    expect((await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50)).map((r) => r.item.id)).toEqual(["h1"]);
    db.refuse.add("householdPlanDates");
    await expect(new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50)).rejects.toThrow(/FAILED_PRECONDITION/);
  });

  it("A2-03 review (D): a large backlog of carried old rows cannot starve the alerts, and each owner's marker is read once", async () => {
    // owner-1's child c1 was carried long ago; its old rows (all handled by the carry) sit on the
    // earliest days of the window, ahead of everything else in the scan order.
    db.rows.set("users/owner-1/scopeMigrations/householdPlanDates", { children: ["c1"], carriedAt: { c1: ISO } });
    for (let i = 0; i < 1600; i += 1) db.rows.set(`users/owner-1/children/c1/familyPlanDates/backlog-${String(i).padStart(4, "0")}`, row(`backlog-${i}`, { date: "2026-11-16" }));
    // o1 (carried, handled) is one of them. A late old row of owner-1 and another family's not-yet-carried row, later in the window.
    db.rows.set("users/owner-1/children/c1/familyPlanDates/late", row("late", { date: "2026-11-25", updatedAt: "2026-11-17T08:00:00.000Z" }));
    db.rows.set("users/owner-2/children/k1/familyPlanDates/other", row("other", { date: "2026-11-26" }));
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => r.item.id).sort()).toEqual(["h1", "late", "other"]);
    // One marker read per owner for the whole run, in batches: never one per old row
    // (H05 S2: each owner's erase record is read in the same batch, so two docs per owner).
    expect(db.reads.markers).toBe(4);
  });

  it("H05 S2: a child in the erase record raises no alert from the household or the old rows; its sibling still does", async () => {
    db.rows.set("users/owner-1/scopeMigrations/erased", { children: { c1: ISO }, at: ISO });
    db.rows.set("users/owner-1/householdPlanDates/only-c1", row("only-c1", { childIds: ["c1"] }));
    db.rows.set("users/owner-1/householdPlanDates/shared", row("shared", { childIds: ["c1", "c2"] }));
    db.rows.set("users/owner-1/children/c2/familyPlanDates/c2-old", row("c2-old"));
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => r.item.id).sort()).toEqual(["c2-old", "h1", "shared"]);
    // The shared date no longer names the erased child (o1 is c1's old row: gone).
    expect(refs.find((r) => r.item.id === "shared")?.item.childIds).toEqual(["c2"]);
  });

  it("H05 S2: an unreadable erase record means no alert for that owner (like an unreadable marker)", async () => {
    db.refuse.add("getAll");
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs).toEqual([]);
  });

  it("A2-03 review (C): a carried date its older client deleted at the source stops alerting; one edited in the household since keeps alerting", async () => {
    db.rows.delete("users/owner-1/children/c1/familyPlanDates/o1");
    db.rows.set("users/owner-1/scopeMigrations/householdPlanDates", { children: ["c1"], carriedAt: { c1: ISO }, sources: { c1: { gone: ISO, edited: ISO, shared: ISO } } });
    db.rows.set("users/owner-1/householdPlanDates/gone", row("gone", { childIds: ["c1"] }));
    db.rows.set("users/owner-1/householdPlanDates/edited", row("edited", { childIds: ["c1"], updatedAt: "2026-11-17T08:00:00.000Z" }));
    db.rows.set("users/owner-1/householdPlanDates/shared", row("shared", { childIds: ["c1", "c2"] }));
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => r.item.id).sort()).toEqual(["edited", "h1", "shared"]);
    expect(refs.find((r) => r.item.id === "shared")?.item.childIds).toEqual(["c2"]);
    // An incomplete scan (the old-row read refused) never reads a missing row as deleted.
    db.refuse.add("familyPlanDates");
    const partial = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(partial.map((r) => r.item.id).sort()).toEqual(["edited", "gone", "h1", "shared"]);
  });

  it("A2-03 review (C): a date the household moved into the window, then merged with a late old-path edit, still alerts", async () => {
    const T3 = "2026-11-18T08:00:00.000Z";
    // The household moved D to 2026-11-19; an older client then edited its title on the old path
    // (t3). The merge keeps the household's day with the old write's time; the ledger records t3;
    // the old row stays on its OLD day, outside the window.
    db.rows.set("users/owner-1/householdPlanDates/D", row("D", { date: "2026-11-19", updatedAt: T3, childIds: ["c1"] }));
    db.rows.set("users/owner-1/children/c1/familyPlanDates/D", row("D", { date: "2026-12-20", updatedAt: T3 }));
    db.rows.set("users/owner-1/householdPlanDates/gone", row("gone", { childIds: ["c1"] }));
    db.rows.set("users/owner-1/scopeMigrations/householdPlanDates", { children: ["c1"], carriedAt: { c1: T3 }, sources: { c1: { D: T3, gone: ISO } } });
    const refs = await new FirestorePlanDateSource(createTestConfig()).listPlanDates("2026-11-16", "2026-11-30", 50);
    expect(refs.map((r) => r.item.id).sort()).toEqual(["D", "h1", "o1"]);
    expect(refs.find((r) => r.item.id === "D")?.item.childIds).toEqual(["c1"]);
  });

  it("every plan collection the job queries as a collection group has its COLLECTION_GROUP date index", () => {
    const indexes = JSON.parse(readFileSync(new URL("../../../firestore.indexes.json", import.meta.url), "utf8")) as { fieldOverrides: { collectionGroup: string; fieldPath: string; indexes: { queryScope: string; order?: string }[] }[] };
    for (const name of ["householdPlanDates", "familyPlanDates"]) {
      const o = indexes.fieldOverrides.find((f) => f.collectionGroup === name && f.fieldPath === "date");
      expect(o?.indexes.some((i) => i.queryScope === "COLLECTION_GROUP" && i.order === "ASCENDING"), name).toBe(true);
      // An override replaces the defaults, so it must keep the collection-scope indexes too.
      expect(o?.indexes.filter((i) => i.queryScope === "COLLECTION").length, name).toBe(3);
    }
  });
});
