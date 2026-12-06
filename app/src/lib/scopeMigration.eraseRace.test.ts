/**
 * A2-03 erase race — a carry computed before a child's erase that lands after it must not put the
 * erased child back. The erase rewrites a shared date as {...row, childIds: rest} and keeps its
 * updatedAt, so a carry guarded by that version saw the row as unchanged, and its merge fallback
 * unions childIds; a first carry recreated the erased child's date from the old row the erase had
 * just deleted. The fix: the erase records the child (users/{uid}/scopeMigrations/erased) in one
 * transaction before it reads the household, and every carry write reads that record in its own
 * transaction and drops the erased child (resolveCarryWrite → withoutErased). Firestore is the
 * transactional fake the carryWrite tests use (a change between read and commit re-runs the
 * function). Synthetic ids and data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  transactions: 0,
  beforeCommit: null as null | (() => void),
}));
vi.mock("./firebase", () => ({ db: {}, firebaseEnabled: true }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string, id: string) => ({ path: `${path}/${id}` }),
  collection: vi.fn(),
  getDocs: vi.fn(),
  getDoc: async (ref: { path: string }) => { const v = fs.docs.get(ref.path); return { exists: () => !!v, data: () => v }; },
  setDoc: vi.fn(),
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    for (;;) {
      fs.transactions += 1;
      const read = new Map<string, Record<string, unknown> | undefined>();
      const writes: Array<() => void> = [];
      const tx = {
        get: async (ref: { path: string }) => { const v = fs.docs.get(ref.path); read.set(ref.path, v); return { exists: () => !!v, data: () => v }; },
        set: (ref: { path: string }, d: Record<string, unknown>) => { writes.push(() => fs.docs.set(ref.path, d)); },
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
  addErased, parseErased, withoutErased, migrationErasedKey, migrationMarkerKey, migrationSourcesKey,
  ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, PARENT_SAVED_LEARN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION,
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

beforeEach(() => { fs.docs.clear(); fs.transactions = 0; fs.beforeCommit = null; });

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
  it("the erase takes the child off every account home's marker, and a stale reader's marker write does not put it back", async () => {
    fs.docs.set(`${MIG}/${HOUSEHOLD_PLAN_COLLECTION}`, { children: ["a", "b"], carriedAt: { a: T1, b: T1 }, sources: { a: { "fp-1": T1 }, b: { "fp-2": T1 } }, at: T1 });
    fs.docs.set(`${MIG}/${PARENT_SAVED_LEARN_COLLECTION}`, { children: ["b"], carriedAt: { b: T0 }, sources: {}, at: T0 });
    const stale = await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION);
    await recordChildErase(OWNER, "b", T3);
    expect(fs.docs.get(`${MIG}/${ERASED_CHILDREN_DOC}`)).toEqual({ children: { b: T3 }, at: T3 });
    expect(await readMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION)).toEqual({ children: ["a"], carriedAt: { a: T1 }, sources: { a: { "fp-1": T1 } } });
    expect(await readMarker(OWNER, PARENT_SAVED_LEARN_COLLECTION)).toEqual({ children: [], carriedAt: {} });
    const after = await writeMarker(OWNER, HOUSEHOLD_PLAN_COLLECTION, stale);
    expect(after.children).toEqual(["a"]);
    expect(JSON.stringify(fs.docs.get(`${MIG}/${HOUSEHOLD_PLAN_COLLECTION}`))).not.toContain('"b"');
  });

  it("the record keeps ids and times only, and drops an entry older than 30 days on the next erase", () => {
    expect(parseErased({ children: { b: T0, "": T0, c: 3 }, at: T0 })).toEqual({ b: T0 });
    expect(parseErased({ b: T0 })).toEqual({ b: T0 });
    expect(parseErased(null)).toEqual({});
    expect(addErased({ old: "2026-10-01T00:00:00.000Z", b: T0 }, "c", T3)).toEqual({ b: T0, c: T3 });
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

  it("the record is on the device; the carry decision drops the child; the marker forgets it", async () => {
    map.set(migrationMarkerKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify(["a", "b"]));
    map.set(migrationSourcesKey(HOUSEHOLD_PLAN_COLLECTION), JSON.stringify({ b: { "fp-1": T1 } }));
    await recordChildErase(null, "b", T3);
    expect(JSON.parse(map.get(migrationErasedKey)!)).toEqual({ b: T3 });
    expect(JSON.parse(map.get(migrationMarkerKey(HOUSEHOLD_PLAN_COLLECTION))!)).toEqual(["a"]);
    expect(map.has(migrationSourcesKey(HOUSEHOLD_PLAN_COLLECTION))).toBe(false);
    const op = { kind: "put" as const, row: { ...trip(), childIds: ["b"] }, expected: null };
    expect(await carryWrite<P>(null, HOUSEHOLD_PLAN_COLLECTION, op, merge, () => null)).toEqual({ decision: { action: "skip" }, applied: false });
    const shared = { kind: "put" as const, row: { ...trip(), childIds: ["a", "b"] }, expected: T0 };
    const out = await carryWrite<P>(null, HOUSEHOLD_PLAN_COLLECTION, shared, merge, () => ({ ...trip(), childIds: ["a"] }));
    expect(out.decision).toEqual({ action: "set", row: { ...trip(), childIds: ["a"] } });
  });
});
