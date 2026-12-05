/**
 * A2-03 (critic) — the phone alerts' Firestore read of the family plan: the household's
 * collection-group query has its COLLECTION_GROUP index, and a refused household read never
 * stops the old per-child rows' alerts. In-memory firebase-admin fake; synthetic only.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { createTestConfig } from "../testConfig.js";
import { createDate } from "../lib/familyPlan/model.js";

const db = vi.hoisted(() => ({ rows: new Map<string, Record<string, unknown>>(), refuse: new Set<string>() }));
vi.mock("firebase-admin/app", () => ({ getApps: () => [{}], initializeApp: vi.fn(), applicationDefault: vi.fn() }));
vi.mock("firebase-admin/firestore", () => {
  const snap = (path: string) => ({ id: path.split("/").at(-1), ref: { path }, exists: db.rows.has(path), data: () => db.rows.get(path) });
  // The range query as Firestore runs it: date >= from and date <= to.
  const group = (name: string, from = "", to = "\uffff"): any => ({
    where: (_f: string, op: string, v: string) => (op === ">=" ? group(name, v, to) : group(name, from, v)),
    limit: () => group(name, from, to),
    get: async () => {
      if (db.refuse.has(name)) throw Object.assign(new Error("FAILED_PRECONDITION: The query requires an index."), { code: 9 });
      return { docs: [...db.rows.keys()].filter((k) => k.split("/").at(-2) === name).map(snap).filter((s) => { const d = String(s.data()?.date ?? ""); return d >= from && d <= to; }) };
    },
  });
  const ref = (path: string): any => ({ path, get: async () => snap(path), collection: (n: string) => ({ doc: (id: string) => ref(`${path}/${n}/${id}`) }) });
  return { getFirestore: () => ({ collectionGroup: group, doc: ref }) };
});
const { FirestorePlanDateSource } = await import("./phoneAlertsJob.js");

const ISO = "2026-11-16T08:00:00.000Z";
const row = (id: string, extra: Record<string, unknown> = {}) => ({ ...createDate({ id, kind: "event", title: "Synthetic date", date: "2026-11-19", time: "10:00", origin: "manual" }, "owner-1", ISO), ...extra }) as unknown as Record<string, unknown>;

beforeEach(() => {
  db.rows.clear(); db.refuse.clear();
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
