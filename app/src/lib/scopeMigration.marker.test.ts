/**
 * A2-03 review (B) — the carry marker is written monotonically. Two tabs or devices that each read
 * the marker, carried, and then wrote it from that stale read must not drop each other's carried
 * child or move a watermark back: the Firestore write is a transaction merged with what is stored
 * at commit, the sandbox write a read-modify-write of what is stored now. Synthetic ids only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({ doc: null as Record<string, unknown> | null, transactions: 0, plainSets: 0, beforeCommit: null as null | (() => void) }));
vi.mock("./firebase", () => ({ db: {}, firebaseEnabled: true }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string, id: string) => ({ path: `${path}/${id}` }),
  collection: vi.fn(),
  getDocs: vi.fn(),
  getDoc: async () => ({ exists: () => !!fs.doc, data: () => fs.doc }),
  setDoc: async (_ref: unknown, data: Record<string, unknown>) => { fs.plainSets += 1; fs.doc = data; },
  // An optimistic transaction as Firestore runs it: if the document changed between the read and
  // the commit, the function runs again on the new state.
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    for (;;) {
      fs.transactions += 1;
      const seen = fs.doc;
      let pending: Record<string, unknown> | null = null;
      const tx = { get: async () => ({ exists: () => !!seen, data: () => seen }), set: (_r: unknown, d: Record<string, unknown>) => { pending = d; } };
      const out = await fn(tx);
      const hook = fs.beforeCommit; fs.beforeCommit = null; hook?.();
      if (fs.doc !== seen) continue;
      fs.doc = pending;
      return out;
    }
  },
}));

const { readMarker, writeMarker, migrationMarkerKey, migrationWatermarkKey } = await import("./scopeMigration");

const T1 = "2026-11-20T08:00:00.000Z";
const T2 = "2026-11-21T08:00:00.000Z";
const NAME = "householdPlanDates";

function memStorage() {
  const map = new Map<string, string>();
  return { map, store: { get length() { return map.size; }, key: (i: number) => [...map.keys()][i] ?? null, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, String(v)); }, removeItem: (k: string) => { map.delete(k); }, clear: () => map.clear() } as Storage };
}

beforeEach(() => { fs.doc = null; fs.transactions = 0; fs.plainSets = 0; fs.beforeCommit = null; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("A2-03 review (B) · the marker write is monotonic", () => {
  it("Firestore: a writer whose read is stale never drops another writer's child or moves its watermark back", async () => {
    // Both devices read the empty marker. Device A carries Dylan up to T2 and commits first.
    const aRead = await readMarker("owner-1", NAME);
    const bRead = await readMarker("owner-1", NAME);
    expect(aRead.children).toEqual([]);
    await writeMarker("owner-1", NAME, { children: [...aRead.children, "dylan"], carriedAt: { dylan: T2 }, sources: { dylan: { x: T2 } } });
    // Device B, from its stale read, carried Leni and an older view of Dylan.
    const stored = await writeMarker("owner-1", NAME, { children: [...bRead.children, "leni", "dylan"], carriedAt: { leni: T1, dylan: T1 } });
    expect(stored.children).toEqual(["dylan", "leni"]);
    expect(stored.carriedAt).toEqual({ dylan: T2, leni: T1 });
    const after = await readMarker("owner-1", NAME);
    expect(after).toEqual({ children: ["dylan", "leni"], carriedAt: { dylan: T2, leni: T1 }, sources: { dylan: { x: T2 } } });
    expect(fs.plainSets).toBe(0);
  });

  it("Firestore: two writers racing inside the transaction both land (the loser retries on the winner's marker)", async () => {
    // A's transaction reads the empty marker; before it commits, B's write lands.
    fs.beforeCommit = () => { fs.doc = { children: ["leni"], carriedAt: { leni: T2 }, at: T2 }; };
    await writeMarker("owner-1", NAME, { children: ["dylan"], carriedAt: { dylan: T1 } });
    expect(fs.transactions).toBe(2);
    expect(await readMarker("owner-1", NAME)).toEqual({ children: ["dylan", "leni"], carriedAt: { dylan: T1, leni: T2 } });
  });

  it("sandbox: two tabs writing from stale reads keep every child and the later watermark", async () => {
    const { map, store } = memStorage();
    vi.stubGlobal("localStorage", store);
    const tabA = await readMarker(null, NAME);
    const tabB = await readMarker(null, NAME);
    await writeMarker(null, NAME, { children: [...tabA.children, "dylan"], carriedAt: { dylan: T2 } });
    await writeMarker(null, NAME, { children: [...tabB.children, "leni", "dylan"], carriedAt: { leni: T1, dylan: T1 } });
    expect(JSON.parse(map.get(migrationMarkerKey(NAME))!)).toEqual(["dylan", "leni"]);
    expect(JSON.parse(map.get(migrationWatermarkKey(NAME))!)).toEqual({ dylan: T2, leni: T1 });
  });
});
