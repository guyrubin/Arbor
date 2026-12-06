/**
 * A2-03 review 6 — the copy-forward never overwrites a household write that lands while the carry
 * runs. Each carry write (copy-forward, C rewrite, C removal) is applied in a transaction against
 * the household row as it stands then: unchanged since the carry's snapshot → as computed; changed
 * → merged (household dates) or skipped. Firestore is a fake at its boundary that runs
 * transactions optimistically (a change between read and commit re-runs the function). Synthetic
 * ids and data only.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  plainSets: 0,
  transactions: 0,
  beforeCommit: null as null | (() => void),
}));
vi.mock("./firebase", () => ({ db: {}, firebaseEnabled: true }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string, id: string) => ({ path: `${path}/${id}` }),
  collection: vi.fn(),
  getDocs: vi.fn(),
  getDoc: vi.fn(),
  setDoc: async (ref: { path: string }, data: Record<string, unknown>) => { fs.plainSets += 1; fs.docs.set(ref.path, data); },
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

const { carryWrite, homeFirst, resolveCarryWrite, stampChild, dropCarriedChild, HOUSEHOLD_PLAN_COLLECTION, PARENT_SAVED_LEARN_COLLECTION } = await import("./scopeMigration");
const { answerRequest, askAdult, cancelDate, createDate, editDate, mergeDateWrites } = await import("./familyPlan/model");
type P = import("./familyPlan/model").FamilyPlanDate;

const OWNER = "owner-1";
const CO = { uid: "co-1", role: "co_parent" as const };
const T0 = "2026-12-01T08:00:00.000Z";
const T1 = "2026-12-05T08:00:00.000Z";
const T2 = "2026-12-06T10:00:00.000Z";
const HOME = `users/${OWNER}/${HOUSEHOLD_PLAN_COLLECTION}`;
const at = (r: P) => r.updatedAt;
const merge = (x: P, y: P) => mergeDateWrites(x, y);
const trip = (id = "fp-1") => createDate({ id, kind: "event", title: "Synthetic class trip", date: "2026-12-10", time: "09:00", origin: "manual" }, OWNER, T0);
const stored = (id: string) => fs.docs.get(`${HOME}/${id}`) as unknown as P | undefined;

/** Apply a read's carry writes as useScopedCollection does. */
async function carry(ops: ReturnType<typeof homeFirst<P>>["ops"]) {
  for (const op of ops) await carryWrite<P>(OWNER, HOUSEHOLD_PLAN_COLLECTION, op, merge);
}

beforeEach(() => { fs.docs.clear(); fs.plainSets = 0; fs.transactions = 0; fs.beforeCommit = null; });

describe("A2-03 review 6 · a carry write never replaces a household write made while it ran", () => {
  it("the co-parent's yes that lands after the snapshot survives the copy-forward, and the next read still shows it", async () => {
    // Household empty; child A's old row asks the co-parent.
    const asked = askAdult(trip(), OWNER, CO, "Can you take this one?", T1);
    const first = homeFirst<P>([], [{ childId: "a", rows: [asked] }], [], { stamp: stampChild, merge, changedAt: at, complete: ["a"] });
    expect(first.copyForward).toHaveLength(1);
    expect(first.ops).toEqual([{ kind: "put", row: first.copyForward[0], expected: null }]);
    // The co-parent answers yes on the household copy (the server reads the old home too).
    const answered = answerRequest(stampChild(asked, "a"), CO, "yes", asked.version, T2);
    if (!answered.ok) throw new Error("synthetic answer failed");
    fs.docs.set(`${HOME}/fp-1`, answered.item as unknown as Record<string, unknown>);
    await carry(first.ops);
    expect(stored("fp-1")?.request?.status).toBe("accepted");
    expect(stored("fp-1")?.holder).toEqual(answered.item.holder);
    expect(stored("fp-1")?.childIds).toEqual(["a"]);
    expect(fs.plainSets).toBe(0);
    // Under the marker this carry records, the next read keeps the yes and carries nothing.
    const next = homeFirst<P>([stored("fp-1")!], [{ childId: "a", rows: [asked] }], ["a"], {
      stamp: stampChild, merge, changedAt: at, carriedAt: first.watermarks, sources: first.ledger, complete: ["a"], dropChild: dropCarriedChild,
    });
    expect(next.rows[0].request?.status).toBe("accepted");
    expect(next.copyForward).toEqual([]);
    expect(next.ops).toEqual([]);
  });

  it("a late old row meets the owner's cancel that landed after the snapshot: the cancel is kept, the old edit merged", async () => {
    const home = { ...stampChild(trip(), "a") };
    fs.docs.set(`${HOME}/fp-1`, home as unknown as Record<string, unknown>);
    const late = editDate(trip(), { title: "Synthetic class trip (coats)" }, OWNER, T1, "");
    const read = homeFirst<P>([home], [{ childId: "a", rows: [late] }], ["a"], { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T0 } });
    expect(read.ops).toHaveLength(1);
    expect(read.ops[0]).toMatchObject({ kind: "put", expected: T0 });
    // The owner cancels the date while the carry runs.
    fs.docs.set(`${HOME}/fp-1`, cancelDate(home, OWNER, T2) as unknown as Record<string, unknown>);
    await carry(read.ops);
    expect(stored("fp-1")?.status).toBe("cancelled");
    expect(stored("fp-1")?.title).toBe("Synthetic class trip (coats)");
  });

  it("a write that lands between the transaction's read and its commit is still kept (the transaction re-runs)", async () => {
    const asked = askAdult(trip(), OWNER, CO, "Can you?", T1);
    const first = homeFirst<P>([], [{ childId: "a", rows: [asked] }], [], { stamp: stampChild, merge, changedAt: at });
    const answered = answerRequest(stampChild(asked, "a"), CO, "yes", asked.version, T2);
    if (!answered.ok) throw new Error("synthetic answer failed");
    fs.beforeCommit = () => { fs.docs.set(`${HOME}/fp-1`, answered.item as unknown as Record<string, unknown>); };
    await carry(first.ops);
    expect(fs.transactions).toBe(2);
    expect(stored("fp-1")?.request?.status).toBe("accepted");
  });

  it("an unchanged household row takes the carry as computed; a row deleted since the snapshot is not resurrected", async () => {
    const old = { ...stampChild(trip("fp-2"), "a") };
    const read = homeFirst<P>([], [{ childId: "a", rows: [trip("fp-2")] }], [], { stamp: stampChild, merge, changedAt: at });
    await carry(read.ops);
    expect(stored("fp-2")).toEqual(old);
    // Next carry computed from a snapshot holding fp-3, which the owner deletes before it lands.
    const home = stampChild(trip("fp-3"), "a");
    const late = editDate(trip("fp-3"), { title: "Synthetic edit" }, OWNER, T1, "");
    const r = homeFirst<P>([home], [{ childId: "a", rows: [late] }], ["a"], { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T0 } });
    await carry(r.ops);
    expect(stored("fp-3")).toBeUndefined();
  });

  it("C: a removal or rewrite computed from the snapshot is skipped when the household copy changed since", async () => {
    const carried = { ...stampChild(trip(), "a"), updatedAt: T1 };
    const two = { ...carried, id: "fp-2", childIds: ["a", "b"] };
    const sources = { a: { "fp-1": T1, "fp-2": T1 } };
    const r = homeFirst<P>([carried, two], [{ childId: "a", rows: [] }], ["a"], { stamp: stampChild, merge, changedAt: at, carriedAt: { a: T1 }, sources, complete: ["a"], dropChild: dropCarriedChild });
    expect(r.ops).toEqual([
      { kind: "put", row: { ...two, childIds: ["b"] }, expected: T1, onlyIfUnchanged: true },
      { kind: "remove", id: "fp-1", expected: T1 },
    ]);
    // Both dates are answered/edited in the household before the carry's writes land.
    const editedOne = editDate(carried, { title: "Edited in the household" }, OWNER, T2, "");
    const editedTwo = editDate(two, { title: "Edited too" }, OWNER, T2, "");
    fs.docs.set(`${HOME}/fp-1`, editedOne as unknown as Record<string, unknown>);
    fs.docs.set(`${HOME}/fp-2`, editedTwo as unknown as Record<string, unknown>);
    await carry(r.ops);
    expect(stored("fp-1")).toEqual(editedOne);
    expect(stored("fp-2")).toEqual(editedTwo);
    // Unchanged, they go through.
    fs.docs.set(`${HOME}/fp-1`, carried as unknown as Record<string, unknown>);
    fs.docs.set(`${HOME}/fp-2`, two as unknown as Record<string, unknown>);
    await carry(r.ops);
    expect(stored("fp-1")).toBeUndefined();
    expect(stored("fp-2")?.childIds).toEqual(["b"]);
  });

  it("without a merge (the parent's saved reads), a changed row is replaced only by a newer write", () => {
    type S = { id: string; savedAt: string; note?: string };
    const t = (r: S) => r.savedAt;
    const op = { kind: "put" as const, row: { id: "card-1", savedAt: T1 }, expected: null };
    expect(resolveCarryWrite<S>(op, null, t)).toEqual({ action: "set", row: op.row });
    expect(resolveCarryWrite<S>(op, { id: "card-1", savedAt: T2 }, t)).toEqual({ action: "skip" });
    expect(resolveCarryWrite<S>(op, { id: "card-1", savedAt: T0 }, t)).toEqual({ action: "set", row: op.row });
    expect(resolveCarryWrite<S>({ kind: "remove", id: "card-1", expected: T1 }, { id: "card-1", savedAt: T2 }, t)).toEqual({ action: "skip" });
    expect(resolveCarryWrite<S>({ kind: "remove", id: "card-1", expected: T1 }, null, t)).toEqual({ action: "skip" });
    expect(resolveCarryWrite<S>({ kind: "remove", id: "card-1", expected: T1 }, { id: "card-1", savedAt: T1 }, t)).toEqual({ action: "delete" });
  });

  it("the sandbox decides against this device's stored row and leaves the write to the caller", async () => {
    const map = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); } });
    try {
      map.set(`arbor.${PARENT_SAVED_LEARN_COLLECTION}.@parent`, JSON.stringify([{ id: "card-1", savedAt: T2 }]));
      const out = await carryWrite(null, PARENT_SAVED_LEARN_COLLECTION, { kind: "put", row: { id: "card-1", savedAt: T1 }, expected: null });
      expect(out).toEqual({ decision: { action: "skip" }, applied: false });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
