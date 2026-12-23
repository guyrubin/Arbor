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
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const fs = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  transactions: 0,
  beforeCommit: null as null | (() => void),
  /** The server's clock (ms): what serverTimestamp() resolves to when a write commits. */
  serverNow: 0,
  /** A2-10: the next transaction fails as unreachable (Firestore code "unavailable"). */
  unreachable: false,
  /** A2-10: live document listeners (onSnapshot), told of every committed write to their path. */
  listeners: new Map<string, Set<(snap: unknown) => void>>(),
  /** Each onSnapshot call's path, in order. */
  subscribed: [] as string[],
}));
const docSnap = (v: Record<string, unknown> | undefined) => ({ exists: () => !!v, data: () => v });
const notify = (path: string) => { for (const l of fs.listeners.get(path) ?? []) l(docSnap(fs.docs.get(path))); };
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
  onSnapshot: (ref: { path: string }, next: (snap: unknown) => void) => {
    fs.subscribed.push(ref.path);
    const set = fs.listeners.get(ref.path) ?? new Set();
    fs.listeners.set(ref.path, set);
    set.add(next);
    queueMicrotask(() => { if (set.has(next)) next(docSnap(fs.docs.get(ref.path))); });
    return () => { set.delete(next); };
  },
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    if (fs.unreachable) { fs.unreachable = false; throw Object.assign(new Error("synthetic unreachable"), { code: "unavailable" }); }
    for (;;) {
      fs.transactions += 1;
      const read = new Map<string, Record<string, unknown> | undefined>();
      const writes: Array<() => void> = [];
      const tx = {
        get: async (ref: { path: string }) => { const v = fs.docs.get(ref.path); read.set(ref.path, v); return { exists: () => !!v, data: () => v }; },
        set: (ref: { path: string }, d: Record<string, unknown>) => { writes.push(() => { fs.docs.set(ref.path, resolveServerTimes(d, fs.serverNow) as Record<string, unknown>); notify(ref.path); }); },
        delete: (ref: { path: string }) => { writes.push(() => { fs.docs.delete(ref.path); notify(ref.path); }); },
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
  carryWrite, eraseChildFromHouseholdDate, householdAfterChildErase, homeFirst, readMarker, recordChildErase, resolveCarryWrite, stampChild, dropCarriedChild, writeMarker,
  adoptStoredMarker, oldRowHandled, addErased, parseErased, pruneErased, erasedRecordAt, withoutErased, migrationErasedKey, migrationMarkerKey, migrationSourcesKey,
  accountHomeKey, ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, PARENT_SAVED_LEARN_COLLECTION, PARENT_LEARN_READS_COLLECTION, SCOPE_MIGRATIONS_COLLECTION,
  readErased, isErased, sandboxCarryDecision, sandboxRowsWithoutErased, watchErased, knownErased, householdRowForWrite, laterRead,
  healHouseholdDate, healHouseholdRows, _resetHouseholdHeals, HEALS_PER_DATE,
  watchDeparted, knownDeparted, healDepartedRows, _resetDepartedHeals,
} = await import("./scopeMigration");
const { visitPlanWrites } = await import("./care/visitPlanSync");
const { createDate, editDate, mergeDateWrites, addDeparted, DEPARTED_ADULTS_DOC } = await import("./familyPlan/model");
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

/** Apply a read's carry writes as useScopedCollection does (each with its provenance, HomeFirst.from). */
async function carry(ops: ReturnType<typeof homeFirst<P>>["ops"], from?: Record<string, string[]>) {
  for (const op of ops) await carryWrite<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, op, merge, undefined, from?.[op.kind === "put" ? op.row.id : op.id]);
}

/** The erase's household part, as childData.ts runs it: the record first, then the dates householdAfterChildErase picks. */
async function eraseFromHousehold(childId: string, nowIso = T3) {
  await recordChildErase(OWNER, childId, nowIso);
  const rows = [...fs.docs].filter(([path]) => path.startsWith(`${HOME}/`)).map(([path, row]) => ({ ...row, id: path.slice(HOME.length + 1) }) as { id: string; childIds?: unknown });
  const { rewrite, remove } = householdAfterChildErase(rows, childId);
  for (const id of [...remove, ...rewrite.map((r) => r.id)]) await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, id, childId);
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
      const { decision, applied } = await carryWrite<P>(uid, HOUSEHOLD_PLAN_COLLECTION, op, merge, (id) => home().find((r) => r.id === id) ?? null, m.from?.[op.kind === "put" ? op.row.id : op.id]);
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

beforeEach(() => { fs.docs.clear(); fs.transactions = 0; fs.beforeCommit = null; fs.serverNow = Date.parse(T3); fs.unreachable = false; fs.listeners.clear(); fs.subscribed.length = 0; _resetHouseholdHeals(); _resetDepartedHeals(); });

describe("A2-03 erase race · a carry computed before a child's erase never puts the child back", () => {
  it("P1: a first carry of the erased child's date (expected null) does not recreate it", async () => {
    // Child b's old row, not yet carried: the first carry would create the household date.
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    expect(first.ops).toEqual([{ kind: "put", row: { ...trip(), childIds: ["b"] }, expected: null }]);
    // b's erase runs (the old row goes with CHILD_SUBCOLLECTIONS; the household has no such date).
    await eraseFromHousehold("b");
    await carry(first.ops, first.from);
    expect(stored("fp-1")).toBeUndefined();
  });

  it("P1 (inside the transaction): an erase that commits between the carry's read and its commit re-runs the carry, which then skips", async () => {
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    fs.beforeCommit = () => { fs.docs.set(`${MIG}/${ERASED_CHILDREN_DOC}`, { children: { b: T3 }, at: T3 }); };
    await carry(first.ops, first.from);
    expect(fs.transactions).toBe(2);
    expect(stored("fp-1")).toBeUndefined();
  });

  it("P1 (shared first carry): a sibling's own copy of the same date is still carried, naming only the sibling", async () => {
    const first = homeFirst<P>([], [{ childId: "a", rows: [trip()] }, { childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["a", "b"] });
    await eraseFromHousehold("b");
    await carry(first.ops, first.from);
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
    await carry(read.ops, read.from);
    expect(stored("fp-1")?.childIds).toEqual(["a"]);
    // The late edit itself still lands for the family.
    expect(stored("fp-1")?.title).toBe("Synthetic class trip (coats)");
    // A2-10 review round 4: it came only through b's old row, yet it is the parent's edit to a
    // date that still names living a, so it lands (naming a only), as before A2-10.
    expect(read.from).toEqual({ "fp-1": ["b"] });
  });

  it("P3: the household row was edited (newer) before the erase; the merge path's union of children does not restore b", async () => {
    const home = { ...trip(), childIds: ["a", "b"] };
    put(home);
    const late = editDate(trip(), { title: "Synthetic class trip (coats)" }, OWNER, T1, "");
    const read = homeFirst<P>([home], [{ childId: "b", rows: [late] }], ["b"], { stamp: stampChild, merge, changedAt: at, carriedAt: { b: T0 } });
    put(editDate(home, { time: "10:00" }, OWNER, T2, ""));
    await eraseFromHousehold("b");
    await carry(read.ops, read.from);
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
    await carry(r.ops, r.from);
    // Not the erased child restored and the living child removed.
    expect(stored("fp-2")?.childIds).toEqual(["a"]);
    // a's old client deleted the date at its source; the household copy is still the ledger's, so
    // the next complete read takes a off, and the date (naming no one else) goes.
    const next = homeFirst<P>([stored("fp-2")!], [{ childId: "a", rows: [] }], ["a"], opts);
    expect(next.ops).toEqual([{ kind: "remove", id: "fp-2", expected: T1 }]);
    await carry(next.ops, next.from);
    expect(stored("fp-2")).toBeUndefined();
  });

  it("a carry that commits before the erase record is in the household the erase reads, and the child comes off", async () => {
    const first = homeFirst<P>([], [{ childId: "b", rows: [trip()] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["b"] });
    await carry(first.ops, first.from);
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
    await carry(first.ops, first.from);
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

  it("does not replace sibling history when the first storage read throws", async () => {
    const initial = JSON.stringify({ a: T2 });
    map.set(migrationErasedKey, initial);
    const setItem = vi.fn();
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("read blocked"); }, setItem });
    await expect(recordChildErase(null, "b", T3)).rejects.toThrow("read blocked");
    expect(setItem).not.toHaveBeenCalled();
    expect(map.get(migrationErasedKey)).toBe(initial);
  });

  it("rejects a silently refused erase record write and preserves other markers on retry", async () => {
    map.set(migrationErasedKey, JSON.stringify({ a: T2 }));
    const previous = map.get(migrationErasedKey);
    let refuse = true;
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (k !== migrationErasedKey || !refuse) map.set(k, String(v));
      },
      removeItem: (k: string) => { map.delete(k); },
    });
    await expect(recordChildErase(null, "b", T3)).rejects.toThrow("sandbox child erase record write not verified");
    expect(map.get(migrationErasedKey)).toBe(previous);
    refuse = false;
    await recordChildErase(null, "b", T3);
    expect(await readErased(null)).toEqual({ a: T2, b: T3 });
    const op = { kind: "put" as const, row: { ...trip(), childIds: ["b"] }, expected: null };
    expect(await carryWrite<P>(null, HOUSEHOLD_PLAN_COLLECTION, op, merge, () => null))
      .toEqual({ decision: { action: "skip" }, applied: false });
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

/* ── A2-10: follow-ups from the adversarial review of the erase-race fix ─────────────────── */

type Saved = { id: string; savedAt?: string; readAt?: string };
const savedAt = (r: Saved) => r.savedAt;
const SAVED = `users/${OWNER}/${PARENT_SAVED_LEARN_COLLECTION}`;
const READS = `users/${OWNER}/${PARENT_LEARN_READS_COLLECTION}`;

describe("A2-10 #0 · an erased child's deleted old rows never delete the parent's own rows", () => {
  it("the reviewer's probe: a stale reader listing [a, b], b's ledger {card-1: T1}, b's old rows gone: card-1 stays", async () => {
    fs.docs.set(`${SAVED}/card-1`, { savedAt: T1 });
    const marker = { children: ["a", "b"], carriedAt: { a: T1, b: T1 }, sources: { a: {}, b: { "card-1": T1 } } };
    // b's erase: the record, and its old savedLearn rows deleted (CHILD_SUBCOLLECTIONS).
    await recordChildErase(OWNER, "b", T3);
    const m = homeFirst<Saved>([{ id: "card-1", savedAt: T1 }], [{ childId: "a", rows: [] }, { childId: "b", rows: [] }], marker.children, { changedAt: savedAt, carriedAt: marker.carriedAt, sources: marker.sources, complete: ["a", "b"], dropChild: dropCarriedChild });
    // The read alone still proposes the removal (the reader did not skip b), with b as its only source.
    expect(m.ops).toEqual([{ kind: "remove", id: "card-1", expected: T1 }]);
    expect(m.from).toEqual({ "card-1": ["b"] });
    for (const op of m.ops) await carryWrite<Saved>(OWNER, PARENT_SAVED_LEARN_COLLECTION, op, undefined, undefined, m.from?.["card-1"]);
    expect(fs.docs.get(`${SAVED}/card-1`)).toEqual({ savedAt: T1 });
  });

  it("read marks too; and a removal that a living child's deleted old row also asks for still goes", async () => {
    fs.docs.set(`${READS}/card-2`, { readAt: T1 });
    fs.docs.set(`${READS}/card-3`, { readAt: T1 });
    await recordChildErase(OWNER, "b", T3);
    const opts = { changedAt: (r: Saved) => r.readAt, prefer: laterRead, carriedAt: { a: T1, b: T1 }, sources: { a: { "card-3": T1 }, b: { "card-2": T1, "card-3": T1 } }, complete: ["a", "b"], dropChild: dropCarriedChild };
    const m = homeFirst<Saved>([{ id: "card-2", readAt: T1 }, { id: "card-3", readAt: T1 }], [{ childId: "a", rows: [] }, { childId: "b", rows: [] }], ["a", "b"], opts);
    expect(m.from).toEqual({ "card-2": ["b"], "card-3": ["a", "b"] });
    for (const op of m.ops) await carryWrite<Saved>(OWNER, PARENT_LEARN_READS_COLLECTION, op, undefined, undefined, m.from?.[op.kind === "put" ? op.row.id : op.id]);
    expect(fs.docs.get(`${READS}/card-2`)).toEqual({ readAt: T1 });
    // a's own old client deleted card-3 at its source (C): that is not the erased child's doing.
    expect(fs.docs.has(`${READS}/card-3`)).toBe(false);
  });

  it("the reader skips a child in the erase record (useScopedCollection reads it first): nothing is proposed, so it settles at once", async () => {
    fs.docs.set(`${SAVED}/card-1`, { savedAt: T1 });
    await recordChildErase(OWNER, "b", T3);
    const erased = await readErased(OWNER);
    const kids = ["a", "b"].filter((c) => !isErased(erased, c));
    expect(kids).toEqual(["a"]);
    const m = homeFirst<Saved>([{ id: "card-1", savedAt: T1 }], kids.map((childId) => ({ childId, rows: [] })), ["a", "b"], { changedAt: savedAt, carriedAt: { a: T1, b: T1 }, sources: { a: {}, b: { "card-1": T1 } }, complete: kids, dropChild: dropCarriedChild });
    expect(m.ops).toEqual([]);
    const hook = readFileSync(fileURLToPath(new URL("../hooks/useScopedCollection.ts", import.meta.url)), "utf8");
    expect(hook).toMatch(/erased = await readErased\(uid\);[\s\S]*for \(const childId of kids\) \{\s*if \(isErased\(erased, childId\)\) continue;/);
  });
});

describe("A2-10 #1/#6 · the sandbox carry decision and its write are one step", () => {
  const map = new Map<string, string>();
  beforeEach(() => {
    map.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, String(v)); }, removeItem: (k: string) => { map.delete(k); } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("the reviewer's probe: recordChildErase between carryWrite's decision and the write; the write (through the household's sandbox filter) drops b", async () => {
    const key = accountHomeKey(HOUSEHOLD_PLAN_COLLECTION);
    const pending = carryWrite<P>(null, HOUSEHOLD_PLAN_COLLECTION, { kind: "put", row: { ...trip(), childIds: ["b"] }, expected: null }, merge, () => null);
    await recordChildErase(null, "b", T3);
    const { decision } = await pending;
    // The decision is stale (made before the erase)...
    expect(decision).toMatchObject({ action: "set" });
    // ...but every sandbox household write re-reads the record as it persists (useChildCollection sandboxRows).
    if (decision.action === "set") map.set(key, JSON.stringify(sandboxRowsWithoutErased([decision.row])));
    expect(JSON.parse(map.get(key)!)).toEqual([]);
    // A shared date keeps its living child.
    expect(sandboxRowsWithoutErased([{ ...trip(), childIds: ["a", "b"] }])).toEqual([{ ...trip(), childIds: ["a"] }]);
  });

  it("sandboxCarryDecision reads the record at the moment it decides; the hook writes it with no await in between", () => {
    const op = { kind: "put" as const, row: { ...trip(), childIds: ["b"] }, expected: null };
    expect(sandboxCarryDecision<P>(HOUSEHOLD_PLAN_COLLECTION, op, merge, () => null)).toMatchObject({ action: "set" });
    map.set(migrationErasedKey, JSON.stringify({ b: T3 }));
    expect(sandboxCarryDecision<P>(HOUSEHOLD_PLAN_COLLECTION, op, merge, () => null)).toEqual({ action: "skip" });
    const hook = readFileSync(fileURLToPath(new URL("../hooks/useScopedCollection.ts", import.meta.url)), "utf8");
    const branch = hook.slice(hook.indexOf("if (!uid) {"), hook.indexOf("const { decision, applied } = await carryWrite"));
    expect(branch).toMatch(/const decision = sandboxCarryDecision<T>\(name, op, merge, localRow, from\?\.\[id\]\);\s*if \(decision\.action === "set"\) await upsert\(decision\.row/);
    const code = branch.replace(/\/\/.*$/gm, "");
    expect(code.slice(0, code.indexOf("await upsert"))).not.toContain("await ");
    expect(hook).toContain("sandboxRows: sandboxRowsWithoutErased");
  });
});

describe("A2-10 #2 · household writers other than the carry drop an erased child from the live record", () => {
  const visit = (childId: string) => visitPlanWrites({
    appts: [{ id: "appt-1", who: "Synthetic therapist", role: "speech", when: "Tue 10:00", mode: "in person", whenIso: "2026-12-08T10:00:00" }],
    dates: [], titleOf: () => "Synthetic speech visit", byUid: OWNER, nowMs: Date.parse("2026-12-06T09:00:00.000Z"), childId,
  });
  const tick = () => new Promise<void>((r) => setTimeout(r, 0));
  const ERASED = `${MIG}/${ERASED_CHILDREN_DOC}`;

  it("one live listener per owner, shared by every reader; the last to leave stops it", async () => {
    const leaveA = watchErased(OWNER);
    const leaveB = watchErased(OWNER);
    expect(fs.subscribed).toEqual([ERASED]);
    leaveA();
    leaveA(); // leaving twice counts once
    expect(fs.listeners.get(ERASED)?.size).toBe(1);
    leaveB();
    expect(fs.listeners.get(ERASED)?.size).toBe(0);
    // A later reader starts a fresh one.
    const leaveC = watchErased(OWNER);
    expect(fs.subscribed).toEqual([ERASED, ERASED]);
    leaveC();
  });

  it("Care's visit sync: once the record reaches this device, a visit date naming only the erased child is not written; a shared date edit keeps the living child", async () => {
    const leave = watchErased(OWNER);
    try {
      await tick();
      const rows = visit("b");
      expect(rows).toHaveLength(1);
      expect(rows[0].childIds).toEqual(["b"]);
      // Before the erase, the row goes as it is.
      expect(householdRowForWrite<P>(OWNER, rows[0])).toBe(rows[0]);
      await recordChildErase(OWNER, "b", T3);
      // The live record (no read of its own, no transaction) now names b.
      expect(Object.keys(knownErased(OWNER))).toEqual(["b"]);
      expect(householdRowForWrite<P>(OWNER, rows[0])).toBeNull();
      // The owner edits a date from a list read before the erase (it still names b).
      const edited = editDate({ ...trip(), childIds: ["a", "b"] }, { time: "10:00" }, OWNER, T2, "");
      expect(householdRowForWrite<P>(OWNER, edited)).toMatchObject({ childIds: ["a"], time: "10:00" });
      // A family date naming no child goes as it is.
      expect(householdRowForWrite<P>(OWNER, trip())).toEqual(trip());
      expect(fs.transactions).toBe(1); // the erase record's own transaction only
    } finally { leave(); }
  });

  it("an erase recorded on another device reaches this one through the listener alone", async () => {
    const leave = watchErased(OWNER);
    try {
      await tick();
      expect(knownErased(OWNER)).toEqual({});
      fs.docs.set(ERASED, { children: { b: { toMillis: () => Date.parse(T3) } }, at: { toMillis: () => Date.parse(T3) } });
      notify(ERASED);
      expect(householdRowForWrite<P>(OWNER, { ...trip(), childIds: ["a", "b"] })).toEqual({ ...trip(), childIds: ["a"] });
    } finally { leave(); }
    // With no listener left, nothing is held (the self-heal of the next reader covers that window).
    expect(knownErased(OWNER)).toEqual({});
  });
});

describe("A2-10 #3 · content read only from an erased child's old row never lands", () => {
  it("a late edit read from a living child's old row still lands after a sibling's erase (naming the living child)", async () => {
    put({ ...trip(), childIds: ["a", "b"] });
    const late = editDate(trip(), { title: "Synthetic class trip (coats)" }, OWNER, T1, "");
    const read = homeFirst<P>([{ ...trip(), childIds: ["a", "b"] }], [{ childId: "a", rows: [late] }], ["a"], { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T0 } });
    expect(read.from).toEqual({ "fp-1": ["a"] });
    await eraseFromHousehold("b");
    await carry(read.ops, read.from);
    expect(stored("fp-1")).toMatchObject({ childIds: ["a"], title: "Synthetic class trip (coats)" });
  });

  it("review round 4: a household put from only an erased child's row is decided by the children it names, not skipped by provenance", () => {
    const shared = { kind: "put" as const, row: { ...trip(), title: "Synthetic class trip (coats)", childIds: ["a", "b"] }, expected: T0 };
    const current = { ...trip(), childIds: ["a"] };
    expect(resolveCarryWrite(shared, current, at, merge, { b: T3 }, ["b"])).toEqual({ action: "set", row: { ...shared.row, childIds: ["a"] } });
    const own = { kind: "put" as const, row: { ...trip(), childIds: ["b"] }, expected: null };
    expect(resolveCarryWrite(own, null, at, merge, { b: T3 }, ["b"])).toEqual({ action: "skip" });
    // A removal read only from an erased child's deleted rows is still skipped.
    expect(resolveCarryWrite({ kind: "remove" as const, id: "fp-1", expected: T0 }, current, at, merge, { b: T3 }, ["b"])).toEqual({ action: "skip" });
  });

  it("a first carry of a date only the erased child's old row held is skipped by provenance alone (even with childIds stripped)", () => {
    const op = { kind: "put" as const, row: { ...trip() }, expected: null };
    expect(resolveCarryWrite(op, null, at, merge, { b: T3 }, ["b"])).toEqual({ action: "skip" });
    expect(resolveCarryWrite(op, null, at, merge, { b: T3 }, ["a", "b"])).toEqual({ action: "set", row: op.row });
  });
});

describe("A2-10 #4 · the erase record never drops a child still in the profile list", () => {
  it("signed in: an entry past 30 days stays while its child is listed; an unreadable list prunes nothing", async () => {
    fs.serverNow = Date.parse("2026-10-01T00:00:00.000Z");
    await recordChildErase(OWNER, "listed", T3);
    await recordChildErase(OWNER, "gone", T3);
    fs.serverNow = Date.parse("2026-11-15T00:00:00.000Z");
    await recordChildErase(OWNER, "b", T3, ["listed", "a"]);
    fs.serverNow = Date.parse("2026-11-15T00:00:05.000Z");
    await recordChildErase(OWNER, "c", T3, null);
    expect(Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`))).sort()).toEqual(["b", "c", "gone", "listed"]);
    fs.serverNow = Date.parse("2026-11-15T00:00:10.000Z");
    await recordChildErase(OWNER, "d", T3, ["listed"]);
    expect(Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`))).sort()).toEqual(["b", "c", "d", "listed"]);
  });

  it("pruneErased / addErased keep a listed child; null keeps everything", () => {
    const rec = { old: "2026-10-01T00:00:00.000Z", b: T0 };
    expect(pruneErased(rec, T3, ["old"])).toEqual(rec);
    expect(pruneErased(rec, T3, null)).toEqual(rec);
    expect(pruneErased(rec, T3, [])).toEqual({ b: T0 });
    expect(addErased(rec, "c", T3, ["old"])).toEqual({ ...rec, c: T3 });
  });

  it("childData passes the profile list it reads to recordChildErase (signed in and on the device)", () => {
    const src = readFileSync(fileURLToPath(new URL("./childData.ts", import.meta.url)), "utf8");
    expect(src).toMatch(/listed = \(await getDocs\(collection\(db, `users\/\$\{uid\}\/children`\)\)\)\.docs\.map\(\(d\) => d\.id\);/);
    expect(src).toContain("await recordChildErase(uid, childId, undefined, listed);");
    expect(src).toContain("await recordChildErase(undefined, childId, undefined, sandboxProfileIds());");
  });
});

describe("A2-10 review 3 · two erased children on one shared date: the erase drops both", () => {
  /** What is stored: no household date names a recorded child. */
  const namesNoErased = () => {
    const recorded = Object.keys(parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`)));
    for (const [path, row] of fs.docs) {
      if (!path.startsWith(`${HOME}/`)) continue;
      const ids = ((row as { childIds?: unknown }).childIds as string[] | undefined) ?? [];
      expect(ids.filter((c) => recorded.includes(c)), path).toEqual([]);
    }
  };

  it("the reviewer's scenario: x's household write failed after its record, then y is erased; y's rewrite and x's retry both drop every recorded child", async () => {
    put({ ...trip("d"), childIds: ["x", "y", "z"] });
    await recordChildErase(OWNER, "x", T3); // x's household transaction never ran
    await recordChildErase(OWNER, "y", T3);
    expect(await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "d", "y")).toBe("rewritten");
    expect(stored("d")?.childIds).toEqual(["z"]);
    namesNoErased();
    // x's retry ("Finish deleting"): the date no longer names x.
    expect(await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "d", "x")).toBe("none");
    expect(stored("d")?.childIds).toEqual(["z"]);
  });

  it("two devices erasing two siblings at once: both finish, the date keeps the living child, and a date naming only the two goes", async () => {
    put({ ...trip("d"), childIds: ["x", "y", "z"] });
    put({ ...trip("only"), childIds: ["x", "y"] });
    await Promise.all([eraseFromHousehold("x"), eraseFromHousehold("y")]);
    expect(stored("d")?.childIds).toEqual(["z"]);
    expect(stored("only")).toBeUndefined();
    namesNoErased();
  });

  it("review round 2: another recorded child the erasing device still lists (its profile delete failed) is living and stays on the date", async () => {
    put({ ...trip("d"), childIds: ["x", "y", "z"] });
    put({ ...trip("xy"), childIds: ["x", "y"] });
    await recordChildErase(OWNER, "x", T3, ["x", "y", "z"]); // x's profile delete failed: x is still listed
    await recordChildErase(OWNER, "y", T3, ["x", "y", "z"]);
    expect(await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "d", "y", ["x", "y", "z"])).toBe("rewritten");
    expect(await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "xy", "y", ["x", "y", "z"])).toBe("rewritten");
    expect(stored("d")?.childIds).toEqual(["x", "z"]);
    expect(stored("xy")?.childIds).toEqual(["x"]);
    // childData passes the profile list it read to every household rewrite.
    const src = readFileSync(fileURLToPath(new URL("./childData.ts", import.meta.url)), "utf8");
    expect(src).toContain("eraseChildFromHouseholdDate(uid!, HOUSEHOLD_PLAN_COLLECTION, id, childId, listed)");
  });

  it("with no record yet, the erased child still comes off (as before)", async () => {
    put({ ...trip("d"), childIds: ["x", "z"] });
    expect(await eraseChildFromHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "d", "x")).toBe("rewritten");
    expect(stored("d")?.childIds).toEqual(["z"]);
  });
});

describe("A2-10 self-heal · a date a stale writer put an erased child back on is healed in a transaction", () => {
  const rec = () => parseErased(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`));
  const home = () => [...fs.docs].filter(([p]) => p.startsWith(`${HOME}/`)).map(([p, r]) => ({ ...r, id: p.slice(HOME.length + 1) }) as unknown as P);

  it("stale write restores b: healed to [a] with updatedAt kept; b's own date goes; a family date and a clean date are never touched", async () => {
    await eraseFromHousehold("b");
    put({ ...trip("shared"), childIds: ["a", "b"], updatedAt: T1 });
    put({ ...trip("only-b"), childIds: ["b"], updatedAt: T1 });
    put({ ...trip("clean"), childIds: ["a"], updatedAt: T1 });
    put(trip("family"));
    const before = fs.transactions;
    expect((await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).sort()).toEqual(["only-b", "shared"]);
    expect(fs.transactions - before).toBe(2); // one per row naming b, none for the others
    expect(stored("shared")).toEqual({ ...trip("shared"), childIds: ["a"], updatedAt: T1 });
    expect(stored("only-b")).toBeUndefined();
    expect(stored("clean")?.childIds).toEqual(["a"]);
    expect(stored("family")).toEqual(trip("family"));
  });

  it("two devices heal the same date at once: one writes, the other re-reads and finds nothing to do", async () => {
    await recordChildErase(OWNER, "b", T3);
    put({ ...trip("shared"), childIds: ["a", "b"], updatedAt: T1 });
    const results = await Promise.all([healHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "shared"), healHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "shared")]);
    expect(results.sort()).toEqual(["none", "rewritten"]);
    expect(stored("shared")?.childIds).toEqual(["a"]);
    expect(await healHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "shared")).toBe("none");
  });

  it("a parent's concurrent edit is kept: the transaction re-runs against it", async () => {
    await recordChildErase(OWNER, "b", T3);
    put({ ...trip("shared"), childIds: ["a", "b"], updatedAt: T1 });
    fs.beforeCommit = () => put(editDate({ ...trip("shared"), childIds: ["a", "b"] }, { time: "10:00" }, OWNER, T2, ""));
    expect(await healHouseholdDate(OWNER, HOUSEHOLD_PLAN_COLLECTION, "shared")).toBe("rewritten");
    expect(stored("shared")).toMatchObject({ childIds: ["a"], time: "10:00", updatedAt: T2 });
  });

  it("a record that no longer names the child (re-read in the transaction) leaves the date as it is", async () => {
    put({ ...trip("shared"), childIds: ["a", "b"], updatedAt: T1 });
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), { b: T3 })).toEqual([]);
    expect(stored("shared")?.childIds).toEqual(["a", "b"]);
  });

  it("idempotent: one (id, updatedAt) is healed once per session; a heal that failed is tried again", async () => {
    await recordChildErase(OWNER, "b", T3);
    put({ ...trip("shared"), childIds: ["a", "b"], updatedAt: T1 });
    fs.unreachable = true;
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).toEqual([]);
    expect(stored("shared")?.childIds).toEqual(["a", "b"]);
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).toEqual(["shared"]);
    put({ ...trip("shared"), childIds: ["a", "b"], updatedAt: T1 });
    const before = fs.transactions;
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).toEqual([]);
    expect(fs.transactions).toBe(before);
  });

  it("review round 1: a heal that finds nothing on the server (the reader holds a write still in flight) is not remembered; the committed write is healed", async () => {
    await recordChildErase(OWNER, "b", T3);
    put({ ...trip("shared"), childIds: ["a"], updatedAt: T1 });
    const own = { ...trip("shared"), childIds: ["a", "b"], updatedAt: T2 }; // this device's pending write
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, [own], rec())).toEqual([]);
    expect(stored("shared")).toMatchObject({ childIds: ["a"], updatedAt: T1 });
    put(own); // it commits
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, [own], rec())).toEqual(["shared"]);
    expect(stored("shared")).toMatchObject({ childIds: ["a"], updatedAt: T2 });
    // A "none" does not count against the per-date cap either.
    for (let n = 0; n < HEALS_PER_DATE + 1; n += 1) expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, [{ ...own, updatedAt: `2026-12-06T13:0${n}:00.000Z` }], rec())).toEqual([]);
    const late = { ...own, updatedAt: "2026-12-06T14:00:00.000Z" };
    put(late);
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, [late], rec())).toEqual(["shared"]);
  });

  it("no loop with the carry: after the heal, a carry computed from b's old row (before the erase) does not put b back, and the heal has nothing left", async () => {
    put({ ...trip(), childIds: ["a", "b"] });
    const late = editDate(trip(), { title: "Synthetic class trip (coats)" }, OWNER, T1, "");
    const read = homeFirst<P>([{ ...trip(), childIds: ["a", "b"] }], [{ childId: "a", rows: [late] }], ["a"], { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T0 } });
    await eraseFromHousehold("b");
    put({ ...trip(), childIds: ["a", "b"] }); // a stale device writes b back
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).toEqual(["fp-1"]);
    await carry(read.ops, read.from);
    expect(stored("fp-1")).toMatchObject({ childIds: ["a"], title: "Synthetic class trip (coats)" });
    const before = fs.transactions;
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).toEqual([]);
    expect(fs.transactions).toBe(before);
  });

  it("P4 with the self-heal: a stale write puts b back on [a] (same updatedAt); the heal keeps T1, so the ledger still matches and a's deletion still finishes", async () => {
    const two = { ...trip("fp-2"), childIds: ["a", "b"], updatedAt: T1 };
    put(two);
    const opts = { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T1 }, sources: { a: { "fp-2": T1 } }, complete: ["a"], dropChild: dropCarriedChild };
    const r = homeFirst<P>([two], [{ childId: "a", rows: [] }], ["a"], opts);
    await eraseFromHousehold("b");
    put(two); // a device that had not seen the record writes [a, b] at T1 back
    expect(await healHouseholdRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, home(), rec())).toEqual(["fp-2"]);
    expect(stored("fp-2")).toMatchObject({ childIds: ["a"], updatedAt: T1 });
    await carry(r.ops, r.from);
    expect(stored("fp-2")?.childIds).toEqual(["a"]);
    const next = homeFirst<P>([stored("fp-2")!], [{ childId: "a", rows: [] }], ["a"], opts);
    expect(next.ops).toEqual([{ kind: "remove", id: "fp-2", expected: T1 }]);
    await carry(next.ops, next.from);
    expect(stored("fp-2")).toBeUndefined();
  });
});

describe("H05 S3 · an adult who left the household is never written back", () => {
  const tick = () => new Promise<void>((r) => setTimeout(r, 0));
  const DEPARTED = `${MIG}/${DEPARTED_ADULTS_DOC}`;
  const CO = "synthetic-co";
  // A date well ahead: the holder who left makes it open again (nobody yet).
  const held = (id = "fp-co") => ({
    ...createDate({ id, kind: "join", title: "Synthetic pickup", date: "2099-01-10", origin: "manual" }, OWNER, T0),
    holder: { uid: CO, role: "co_parent" as const, email: "co@example.test", grantId: "g-co" },
  }) as P;
  const recordLeft = () => { fs.docs.set(DEPARTED, { adults: addDeparted({}, { uids: [CO], grantIds: ["g-co"] }, T3), at: T3 }); notify(DEPARTED); };

  it("a write from a stale copy (offline edit, Undo, an Ask sheet with an old roster) drops the adult once the record is here", async () => {
    const leave = watchDeparted(OWNER);
    try {
      await tick();
      expect(householdRowForWrite<P>(OWNER, held())).toEqual(held());
      recordLeft();
      expect(Object.keys(knownDeparted(OWNER))).toHaveLength(2);
      const kept = householdRowForWrite<P>(OWNER, held())!;
      expect(kept.holder).toBeNull();
      expect(JSON.stringify(kept)).not.toMatch(/synthetic-co|co@example|g-co/);
      // An Ask that re-adds them as the adult asked.
      const ask = { ...held(), holder: null, request: { toUid: CO, toEmail: "co@example.test", grantId: "g-co", fromUid: OWNER, note: "", askedAt: T2, forVersion: 1, status: "asked" as const } };
      expect(householdRowForWrite<P>(OWNER, ask)!.request).toMatchObject({ toUid: "", status: "closed" });
    } finally { leave(); }
  });

  it("a reader holding the record heals a row a stale device wrote back, once; a carry of an older copy never brings them back", async () => {
    recordLeft();
    put(held("fp-a"));
    const rows = [stored("fp-a")!].map((r) => ({ ...r, id: "fp-a" }));
    const record = addDeparted({}, { uids: [CO], grantIds: ["g-co"] }, T3);
    expect(await healDepartedRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, rows, record)).toEqual(["fp-a"]);
    expect(stored("fp-a")!.holder).toBeNull();
    expect(await healDepartedRows<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, rows, record)).toEqual([]);
    // A carry put of an old copy that still names them.
    await carryWrite<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, { kind: "put", row: held("fp-b"), expected: null }, merge);
    expect(stored("fp-b")).toBeTruthy();
    expect(JSON.stringify(stored("fp-b"))).not.toMatch(/synthetic-co|co@example|g-co/);
  });
});
