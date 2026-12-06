/**
 * A2-03 erase race — a carry computed before a child's erase that lands after it must not put the
 * erased child back. The erase rewrites a shared date as {...row, childIds: rest} and keeps its
 * updatedAt, so a carry guarded by that version saw the row as unchanged, and its merge fallback
 * unions childIds; a first carry recreated the erased child's date from the old row the erase had
 * just deleted. The fix: the erase records the child (users/{uid}/scopeMigrations/erased) in one
 * transaction before it reads the household, and every carry write reads that record in its own
 * transaction and drops the erased child (resolveCarryWrite → withoutErased). Firestore is the
 * transactional fake the carryWrite tests use (a change between read and commit re-runs the
 * function). serverTimestamp() is resolved at commit to the fake server clock (fs.serverNow), which
 * is apart from the clock each erasing device passes (nowIso). Synthetic ids and data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  transactions: 0,
  beforeCommit: null as null | (() => void),
  /** The server's clock (ms): what serverTimestamp() resolves to when a write commits. */
  serverNow: 0,
}));
const SERVER_TS = Symbol("serverTimestamp");
/** A committed write: every serverTimestamp() sentinel becomes a Timestamp-like at the server's clock. */
function resolveServerTimes(v: unknown, ms: number): unknown {
  if (v === SERVER_TS) return { toMillis: () => ms };
  if (v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveServerTimes(x, ms)]));
  }
  return v;
}
vi.mock("./firebase", () => ({ db: {}, firebaseEnabled: true }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string, id: string) => ({ path: `${path}/${id}` }),
  collection: vi.fn(),
  getDocs: vi.fn(),
  getDoc: async (ref: { path: string }) => { const v = fs.docs.get(ref.path); return { exists: () => !!v, data: () => v }; },
  setDoc: vi.fn(),
  serverTimestamp: () => SERVER_TS,
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    for (;;) {
      fs.transactions += 1;
      const read = new Map<string, Record<string, unknown> | undefined>();
      const writes: Array<() => void> = [];
      const tx = {
        get: async (ref: { path: string }) => { const v = fs.docs.get(ref.path); read.set(ref.path, v); return { exists: () => !!v, data: () => v }; },
        set: (ref: { path: string }, d: Record<string, unknown>) => { writes.push(() => fs.docs.set(ref.path, resolveServerTimes(d, fs.serverNow) as Record<string, unknown>)); },
        delete: (ref: { path: string }) => { writes.push(() => fs.docs.delete(ref.path)); },
      };
      const out = await fn(tx);
      const hook = fs.beforeCommit; fs.beforeCommit = null; hook?.();
      if ([...read].some(([p, v]) => fs.docs.get(p) !== v)) continue;
      for (const w of writes) w();
      return out;
    }
  },
}));

const {
  carryWrite, eraseChildFromHouseholdDate, homeFirst, readMarker, recordChildErase, resolveCarryWrite, stampChild, dropCarriedChild, writeMarker,
  adoptStoredMarker, oldRowHandled, addErased, parseErased, pruneErased, erasedRecordAt, withoutErased, migrationErasedKey, migrationMarkerKey, migrationSourcesKey,
  accountHomeKey, ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, PARENT_SAVED_LEARN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION,
} = await import("./scopeMigration");
const { createDate, editDate, mergeDateWrites } = await import("./familyPlan/model");
type P = import("./familyPlan/model").FamilyPlanDate;

const OWNER = "owner-1";
const T0 = "2026-12-01T08:00:00.000Z";
const T1 = "2026-12-05T08:00:00.000Z";
const T2 = "2026-12-06T10:00:00.000Z";
const T3 = "2026-12-06T11:00:00.000Z";
const HOME = `users/${OWNER}/${HOUSEHOLD_PLAN_COLLECTION}`;
const MIG = `users/${OWNER}/${SCOPE_MIGRATIONS_COLLECTION}`;
const at = (r: P) => r.updatedAt;
const merge = (x: P, y: P) => mergeDateWrites(x, y);
const trip = (id = "fp-1") => createDate({ id, kind: "event", title: "Synthetic class trip", date: "2026-12-10", time: "09:00", origin: "manual" }, OWNER, T0);
const stored = (id: string) => fs.docs.get(`${HOME}/${id}`) as unknown as P | undefined;
const put = (row: P) => fs.docs.set(`${HOME}/${row.id}`, row as unknown as Record<string, unknown>);

/** Apply a read's carry writes as useScopedCollection does. */
async function carry(ops: ReturnType<typeof homeFirst<P>>["ops"]) {
  for (const op of ops) await carryWrite<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, op, merge);
}

/** The erase's household part, as childData.ts runs it: the record first, then each date naming the child. */
async function eraseFromHousehold(childId: string, nowIso = T3) {
  await recordChildErase(OWNER, childId, nowIso);
  for (const [path, row] of [...fs.docs]) {
    if (!path.startsWith(`${HOME}/`)) continue;
    if (Array.isArray(row.childIds) && row.childIds.includes(childId)) await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, path.slice(HOME.length + 1), childId);
  }
}

/**
 * useScopedCollection's read → carry → marker cycle, run until the copy-forward effect no longer
 * fires (capped). Returns how many marker writes it took. `oldRows` is each listed child's old
 * rows, read whole.
 */
async function settle(kids: string[], oldRows: Record<string, P[]>, uid: string | null = OWNER, cap = 10): Promise<number> {
  const home = () => (uid ? [...fs.docs].filter(([p]) => p.startsWith(`${HOME}/`)).map(([, r]) => r as unknown as P) : (JSON.parse(localStorage.getItem(accountHomeKey(HOUSEHOLD_PLAN_COLLECTION)) || "[]") as P[]));
  let snap = { marker: await readMarker(uid, HOUSEHOLD_PLAN_COLLECTION), complete: kids };
  let writes = 0;
  for (let i = 0; i < cap; i += 1) {
    const rows = kids.map((childId) => ({ childId, rows: oldRows[childId] ?? [] }));
    const m = homeFirst<P>(home(), rows, snap.marker.children, { stamp: stampChild, merge, changedAt: at, carriedAt: snap.marker.carriedAt, sources: snap.marker.sources, complete: snap.complete, dropChild: dropCarriedChild });
    if (m.children.length === 0 && m.copyForward.length === 0 && m.remove.length === 0 && Object.keys(m.watermarks).length === 0 && Object.keys(m.ledger).length === 0) return writes;
    for (const op of m.ops) {
      const { decision, applied } = await carryWrite<P>(uid, HOUSEHOLD_PLAN_COLLECTION, op, merge, (id) => home().find((r) => r.id === id) ?? null);
      if (applied) continue;
      const key = accountHomeKey(HOUSEHOLD_PLAN_COLLECTION);
      const list = home().filter((r) => r.id !== (op.kind === "put" ? op.row.id : op.id));
      if (decision.action === "set") list.push(decision.row);
      if (decision.action !== "skip") localStorage.setItem(key, JSON.stringify(list));
    }
    const sources: NonNullable<typeof snap.marker.sources> = {};
    for (const [c, e] of Object.entries(snap.marker.sources ?? {})) sources[c] = { ...e };
    for (const [c, e] of Object.entries(m.ledger)) sources[c] = { ...(sources[c] ?? {}), ...e };
    const storedMarker = await writeMarker(uid, HOUSEHOLD_PLAN_COLLECTION, {
      children: [...new Set([...snap.marker.children, ...m.children])],
      carriedAt: { ...snap.marker.carriedAt, ...m.watermarks },
      ...(Object.keys(sources).length ? { sources } : {}),
    });
    writes += 1;
    // adoptStoredMarker, then the re-read (setReread): the next read is whole again.
    snap = { ...adoptStoredMarker(snap, storedMarker), complete: kids };
  }
  return writes;
}

beforeEach(() => { fs.docs.clear(); fs.transactions = 0; fs.beforeCommit = null; fs.serverNow = Date.parse(T3); });

describe("A2-03 erase race · a carry computed before a child's erase never puts the child back", () => {
  it("P1: a first carry of the erased child's date (expected null) does not recreate it", async () => {
    // Child b's old row, not yet carried: the first carry would create the household date.
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    expect(first.ops).toEqual([{ kind: "put", row: { ...trip(), childIds: ["b"] }, expected: null }]);
    // b's erase runs (the old row goes with CHILD_SUBCOLLECTIONS; the household has no such date).
    await eraseFromHousehold("b");
    await carry(first.ops);
    expect(stored("fp-1")).toBeUndefined();
  });

  it("P1 (inside the transaction): an erase that commits between the carry's read and its commit re-runs the carry, which then skips", async () => {
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    fs.beforeCommit = () => { fs.docs.set(`${MIG}/${ERASED_CHILDREN_DOC}`, { children: { b: T3 }, at: T3 }); };
    await carry(first.ops);
    expect(fs.transactions).toBe(2);
    expect(stored("fp-1")).toBeUndefined();
  });

  it("P1 (shared first carry): a sibling's own copy of the same date is still carried, naming only the sibling", async () => {
    const first = homeFirst<P>([], [{ childId: "a", rows: [trip()] }, { childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["a", "b"] });
    await eraseFromHousehold("b");
    await carry(first.ops);
    expect(stored("fp-1")?.childIds).toEqual(["a"]);
  });

  it("P2: a late put on a date naming a and b (expected T0) lands after b's erase: the date keeps a only", async () => {
    const home = { ...trip(), childIds: ["a", "b"] };
    put(home);
    const late = editDate(trip(), { title: "Synthetic class trip (coats)" }, OWNER, T1, "");
    const read = homeFirst<P>([home], [{ childId: "b", rows: [late] }], ["b"], { stamp: stampChild, merge, changedAt: at, carriedAt: { b: T0 } });
    expect(read.ops).toHaveLength(1);
    expect(read.ops[0]).toMatchObject({ kind: "put", expected: T0 });
    await eraseFromHousehold("b");
    // The erase kept the date's write time, so the guard reads it as unchanged.
    expect(stored("fp-1")).toMatchObject({ childIds: ["a"], updatedAt: T0 });
    await carry(read.ops);
    expect(stored("fp-1")?.childIds).toEqual(["a"]);
    // The late edit itself still lands for the family.
    expect(stored("fp-1")?.title).toBe("Synthetic class trip (coats)");
  });

  it("P3: the household row was edited (newer) before the erase; the merge path's union of children does not restore b", async () => {
    const home = { ...trip(), childIds: ["a", "b"] };
    put(home);
    const late = editDate(trip(), { title: "Synthetic class trip (coats)" }, OWNER, T1, "");
    const read = homeFirst<P>([home], [{ childId: "b", rows: [late] }], ["b"], { stamp: stampChild, merge, changedAt: at, carriedAt: { b: T0 } });
    put(editDate(home, { time: "10:00" }, OWNER, T2, ""));
    await eraseFromHousehold("b");
    await carry(read.ops);
    expect(stored("fp-1")?.childIds).toEqual(["a"]);
    expect(stored("fp-1")?.childIds).not.toContain("b");
    expect(stored("fp-1")?.time).toBe("10:00");
  });

  it("P4: a C rewrite (drop a from [a, b], expected T1) racing b's erase never ends as ['b']; the next read finishes a's deletion", async () => {
    const two = { ...trip("fp-2"), childIds: ["a", "b"], updatedAt: T1 };
    put(two);
    const sources = { a: { "fp-2": T1 } };
    const opts = { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T1 }, sources, complete: ["a"], dropChild: dropCarriedChild };
    const r = homeFirst<P>([two], [{ childId: "a", rows: [] }], ["a"], opts);
    expect(r.ops).toEqual([{ kind: "put", row: { ...two, childIds: ["b"] }, expected: T1, onlyIfUnchanged: true }]);
    await eraseFromHousehold("b");
    expect(stored("fp-2")).toMatchObject({ childIds: ["a"], updatedAt: T1 });
    await carry(r.ops);
    // Not the erased child restored and the living child removed.
    expect(stored("fp-2")?.childIds).toEqual(["a"]);
    // a's old client deleted the date at its source; the household copy is still the ledger's, so
    // the next complete read takes a off, and the date (naming no one else) goes.
    const next = homeFirst<P>([stored("fp-2")!], [{ childId: "a", rows: [] }], ["a"], opts);
    expect(next.ops).toEqual([{ kind: "remove", id: "fp-2", expected: T1 }]);
    await carry(next.ops);
    expect(stored("fp-2")).toBeUndefined();
  });

  it("a carry that commits before the erase record is in the household the erase reads, and the child comes off", async () => {
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    await carry(first.ops);
    expect(stored("fp-1")?.childIds).toEqual(["b"]);
    await eraseFromHousehold("b");
    expect(stored("fp-1")).toBeUndefined();
  });
});

describe("A2-03 erase race · the erase record and the markers", () => {
  it("the erase leaves every carry marker as it was (the erased child stays carried, its ledger kept), and a stale reader's marker write keeps it", async () => {
    const household = { children: ["a", "b"], carriedAt: { a: T1, b: T1 }, sources: { a: { "fp-1": T1 }, b: { "fp-2": T1 } } };
    fs.docs.set(`${MIG}/${HOUSEHOLD_PLAN_COLLECTION}`, { ...household, at: T1 });
    fs.docs.set(`${MIG}/${PARENT_SAVED_LEARN_COLLECTION}`, { children: ["b"], carriedAt: { b: T0 }, sources: {}, at: T0 });
    const stale = await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION);
    await recordChildErase(OWNER, "b", T3);
    const rec = fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`);
    expect(Object.keys(rec ?? {}).sort()).toEqual(["at", "children"]);
    expect(parseErased(rec)).toEqual({ b: T3 });
    expect(erasedRecordAt(rec)).toBe(T3);
    expect(await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION)).toEqual(household);
    expect(await readMarker(OWNER, PARENT_SAVED_LEARN_COLLECTION)).toEqual({ children: ["b"], carriedAt: { b: T0 } });
    const after = await writeMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION, stale);
    expect(after).toEqual(household);
  });

  it("an erased child's surviving old row stays handled by the carry (phone alerts and server reads use the household copy, never the old row)", async () => {
    fs.docs.set(`${MIG}/${HOUSEHOLD_PLAN_COLLECTION}`, { children: ["a", "b"], carriedAt: { a: T1, b: T1 }, sources: { b: { "fp-1": T1 } }, at: T1 });
    expect(oldRowHandled(await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION), "b", "fp-1", T1)).toBe(true);
    await recordChildErase(OWNER, "b", T3);
    expect(oldRowHandled(await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION), "b", "fp-1", T1)).toBe(true);
  });

  it("a reader that still lists the erased child settles: its carry writes the marker at most once, then stops", async () => {
    // Another tab or device opened before the erase (or after a profile delete that failed) still
    // lists b. The cycle is useScopedCollection's: read the marker and every child's old rows,
    // homeFirst, the copy-forward effect's fire condition, writeMarker, adopt it, read again.
    fs.docs.set(`${MIG}/${HOUSEHOLD_PLAN_COLLECTION}`, { children: ["a", "b"], carriedAt: { a: T1, b: T1 }, sources: { a: {}, b: { "fp-2": T1 } }, at: T1 });
    put({ ...trip(), childIds: ["a", "b"], updatedAt: T1 });
    put({ ...trip("fp-2"), childIds: ["b"], updatedAt: T1 });
    await eraseFromHousehold("b");
    const writes = await settle(["a", "b"], { a: [], b: [] });
    expect(writes).toBeLessThanOrEqual(1);
    expect(stored("fp-1")?.childIds).toEqual(["a"]);
    expect(stored("fp-2")).toBeUndefined();
  });

  it("a reader that lists an erased child never carried (its old row survived the erase) carries nothing and settles", async () => {
    fs.docs.set(`${MIG}/${HOUSEHOLD_PLAN_COLLECTION}`, { children: ["a"], carriedAt: { a: T1 }, sources: { a: {} }, at: T1 });
    await eraseFromHousehold("b");
    const writes = await settle(["a", "b"], { a: [], b: [trip()] });
    expect(writes).toBeLessThanOrEqual(1);
    expect(stored("fp-1")).toBeUndefined();
    // Carried now: its surviving old row is handled, so no reader shows it and no alert uses it.
    expect(oldRowHandled(await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION), "b", "fp-1", T0)).toBe(true);
  });

  it("the record keeps ids and times only, and drops an entry older than 30 days on the next erase", () => {
    expect(parseErased({ children: { b: T0, "": T0, c: 3 }, at: T0 })).toEqual({ b: T0 });
    expect(parseErased({ b: T0 })).toEqual({ b: T0 });
    expect(parseErased(null)).toEqual({});
    expect(addErased({ old: "2026-10-01T00:00:00.000Z", b: T0 }, "c", T3)).toEqual({ b: T0, c: T3 });
  });

  it("signed in, every time in the record is the server's: a device clock weeks off stamps nothing", async () => {
    await recordChildErase(OWNER, "b", "2026-10-27T10:00:00.000Z");
    fs.serverNow = Date.parse(T3) + 5_000;
    await recordChildErase(OWNER, "c", "2027-02-01T10:00:00.000Z");
    const rec = fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`);
    expect(parseErased(rec)).toEqual({ b: T3, c: "2026-12-06T11:00:05.000Z" });
    expect(erasedRecordAt(rec)).toBe("2026-12-06T11:00:05.000Z");
  });

  it("clock skew: an erase by a device whose clock is far off never drops another erase's entry, so a carry in flight cannot recreate the erased child", async () => {
    // A carry of b's date computed before b's erase (first carry, expected null).
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    // Device A, its clock more than 30 days slow, erases b; seconds later a correct device erases c.
    await eraseFromHousehold("b", "2026-10-27T10:00:00.000Z");
    fs.serverNow += 5_000;
    await eraseFromHousehold("c", T3);
    expect(Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`))).sort()).toEqual(["b", "c"]);
    await carry(first.ops);
    expect(stored("fp-1")).toBeUndefined();
  });

  it("clock skew the other way: a device whose clock runs months fast cannot expire a fresh entry either", async () => {
    await recordChildErase(OWNER, "b", T3);
    fs.serverNow += 5_000;
    await recordChildErase(OWNER, "c", "2027-03-01T00:00:00.000Z");
    expect(Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`))).sort()).toEqual(["b", "c"]);
  });

  it("an entry still expires after 30 days of SERVER time, measured against the record's own stored time", async () => {
    fs.serverNow = Date.parse("2026-10-01T00:00:00.000Z");
    await recordChildErase(OWNER, "old", T3);
    fs.serverNow = Date.parse("2026-11-15T00:00:00.000Z");
    await recordChildErase(OWNER, "b", T3);
    // The prune reads the record's stored time (1 Oct) from before this write: "old" is not yet 30 days older than it.
    expect(Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`))).sort()).toEqual(["b", "old"]);
    fs.serverNow = Date.parse("2026-11-15T00:00:05.000Z");
    await recordChildErase(OWNER, "c", "2026-01-01T00:00:00.000Z");
    expect(Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`))).sort()).toEqual(["b", "c"]);
  });

  it("pruneErased: no reference time drops nothing; a reference drops only entries more than 30 days before it", () => {
    const rec = { old: "2026-10-01T00:00:00.000Z", b: T0 };
    expect(pruneErased(rec, undefined)).toEqual(rec);
    expect(pruneErased(rec, "not a time")).toEqual(rec);
    expect(pruneErased(rec, T3)).toEqual({ b: T0 });
    expect(parseErased({ children: { b: { toMillis: () => Date.parse(T0) } }, at: { toMillis: () => Date.parse(T3) } })).toEqual({ b: T0 });
    expect(erasedRecordAt({ children: {}, at: { toMillis: () => Date.parse(T3) } })).toBe(T3);
    expect(erasedRecordAt({ b: T0 })).toBeUndefined();
  });

  it("withoutErased: an erased child leaves childIds; a row naming only erased children is not written; a row with no childIds is untouched", () => {
    expect(withoutErased({ id: "x", childIds: ["a", "b"] }, { b: T3 })).toEqual({ id: "x", childIds: ["a"] });
    expect(withoutErased({ id: "x", childIds: ["b"] }, { b: T3 })).toBeNull();
    const family = { id: "x", childIds: [] as string[] };
    expect(withoutErased(family, { b: T3 })).toBe(family);
    const saved = { id: "card-1", savedAt: T1 };
    expect(withoutErased(saved, { b: T3 })).toBe(saved);
    expect(resolveCarryWrite({ kind: "put", row: { id: "x", childIds: ["b"] }, expected: null }, null, undefined, undefined, { b: T3 })).toEqual({ action: "skip" });
    expect(resolveCarryWrite({ kind: "put", row: { id: "x", childIds: ["b"] }, expected: null }, null)).toEqual({ action: "set", row: { id: "x", childIds: ["b"] } });
  });
});

describe("A2-03 erase race · sandbox", () => {
  const map = new Map<string, string>();
  beforeEach(() => {
    map.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, String(v)); }, removeItem: (k: string) => { map.delete(k); } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("the record is on the device; the carry decision drops the child; the marker keeps it carried", async () => {
    map.set(migrationMarkerKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify(["a", "b"]));
    map.set(migrationSourcesKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify({ b: { "fp-1": T1 } }));
    await recordChildErase(null, "b", T3);
    expect(JSON.parse(map.get(migrationErasedKey)!)).toEqual({ b: T3 });
    expect(JSON.parse(map.get(migrationMarkerKey(HOUSEHOLD_PLAN_COLLECTION))!)).toEqual(["a", "b"]);
    expect(JSON.parse(map.get(migrationSourcesKey(HOUSEHOLD_PLAN_COLLECTION))!)).toEqual({ b: { "fp-1": T1 } });
    expect(oldRowHandled(await readMarker(null, HOUSEHOLD_PLAN_COLLECTION), "b", "fp-1", T1)).toBe(true);
    const op = { kind: "put" as const, row: { ...trip(), childIds: ["b"] }, expected: null };
    expect(await carryWrite<P>(null, HOUSEHOLD_PLAN_COLLECTION, op, merge, () => null)).toEqual({ decision: { action: "skip" }, applied: false });
    const shared = { kind: "put" as const, row: { ...trip(), childIds: ["a", "b"] }, expected: T0 };
    const out = await carryWrite<P>(null, HOUSEHOLD_PLAN_COLLECTION, shared, merge, () => ({ ...trip(), childIds: ["a"] }));
    expect(out.decision).toEqual({ action: "set", row: { ...trip(), childIds: ["a"] } });
  });

  it("a device reader that still lists the erased child settles after at most one marker write", async () => {
    map.set(migrationMarkerKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify(["a", "b"]));
    map.set(migrationSourcesKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify({ a: {}, b: {} }));
    await recordChildErase(null, "b", T3);
    expect(await settle(["a", "b"], { a: [], b: [] }, null)).toBeLessThanOrEqual(1);
    // and one that was never carried, its old row surviving the erase
    map.set(migrationMarkerKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify(["a"]));
    map.set(migrationSourcesKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify({ a: {} }));
    expect(await settle(["a", "b"], { a: [], b: [trip()] }, null)).toBeLessThanOrEqual(1);
    expect(map.get(accountHomeKey(HOUSEHOLD_PLAN_COLLECTION)) ?? "[]").not.toContain('"b"');
  });
});
