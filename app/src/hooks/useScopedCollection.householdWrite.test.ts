/**
 * A2-10 (review 2) — a signed-in household write goes the ordinary local-first way: the ACTUAL
 * useScopedCollection and useChildCollection, with only React replaced (no renderer in this test
 * stack) and Firestore faked at its boundary. The household's upsert drops a child the live erase
 * record names (lib/scopeMigration.ts watchErased / householdRowForWrite) and then calls the
 * collection's own upsert: setDoc (shown at once by the SDK's latency compensation), the
 * "saved on this phone" count (trackPendingWrite), the B-DATA-14 offline answer and the
 * active-scope check — never a transaction. A row left naming no child is not written.
 * Synthetic ids and data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import type { ChildCollection } from "./useChildCollection";
import type { ScopedCollection } from "./useScopedCollection";
import { sameLocalHistoryRows } from "../lib/historyWindow";
import * as syncStore from "../lib/syncStore";

const fx = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  listeners: new Map<string, Set<(snap: unknown) => void>>(),
  subscribed: [] as string[],
  setDoc: [] as Array<{ path: string; data: Record<string, unknown> }>,
  /** A2-10 review 4: every set and delete in the order the device issued them. */
  writes: [] as string[],
  transactions: 0,
  pending: 0,
  /** The next setDoc is refused by the rules (code permission-denied). */
  refuse: false,
  /** A2-10 review 3: the next setDoc stays unanswered until the test settles it (a write queued offline). */
  holdNext: false,
  held: [] as Array<{ resolve: () => void; reject: (err: unknown) => void }>,
}));
const docSnap = (v: Record<string, unknown> | undefined) => ({ exists: () => !!v, data: () => v });
vi.mock("../lib/firebase", () => ({ db: {}, firebaseEnabled: true }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string | { path: string }, id?: string) => {
    const base = typeof path === "string" ? path : path.path;
    return { path: id ? `${base}/${id}` : base };
  },
  collection: (_db: unknown, path: string) => ({ path }),
  query: (ref: unknown) => ref,
  orderBy: () => ({}),
  limit: () => ({}),
  writeBatch: () => ({ set: () => {}, commit: async () => {} }),
  deleteDoc: async (ref: { path: string }) => { fx.writes.push(`delete ${ref.path}`); },
  getDoc: async (ref: { path: string }) => docSnap(fx.docs.get(ref.path)),
  getDocs: async () => ({ docs: [], empty: true, metadata: { fromCache: false } }),
  serverTimestamp: () => "server-time",
  runTransaction: async () => { fx.transactions += 1; throw new Error("no transaction on an ordinary household write"); },
  setDoc: (ref: { path: string }, data: Record<string, unknown>) => {
    fx.setDoc.push({ path: ref.path, data });
    fx.writes.push(`set ${ref.path} ${JSON.stringify(data.childIds ?? null)}`);
    if (fx.refuse) { fx.refuse = false; return Promise.reject(Object.assign(new Error("synthetic refusal"), { code: "permission-denied" })); }
    if (fx.holdNext) { fx.holdNext = false; return new Promise<void>((resolve, reject) => { fx.held.push({ resolve, reject }); }); }
    return Promise.resolve();
  },
  onSnapshot: (ref: { path: string }, ...args: unknown[]) => {
    fx.subscribed.push(ref.path);
    const next = args.find((a) => typeof a === "function") as (snap: unknown) => void;
    const set = fx.listeners.get(ref.path) ?? new Set();
    fx.listeners.set(ref.path, set);
    set.add(next);
    if (ref.path.endsWith("/erased")) queueMicrotask(() => { if (set.has(next)) next(docSnap(fx.docs.get(ref.path))); });
    return () => { set.delete(next); };
  },
}));

const firestore = await import("firebase/firestore");
const firebase = await import("../lib/firebase");
const scopeMigration = await import("../lib/scopeMigration");
const { settleOrQueue } = await import("../lib/firestoreWrite");
const { HOUSEHOLD_PLAN_COLLECTION, ERASED_CHILDREN_DOC, SCOPE_MIGRATIONS_COLLECTION } = scopeMigration;

const OWNER = "owner-hw";
const ERASED = `users/${OWNER}/${SCOPE_MIGRATIONS_COLLECTION}/${ERASED_CHILDREN_DOC}`;
const HOME = `users/${OWNER}/${HOUSEHOLD_PLAN_COLLECTION}`;
type Row = { id: string; title?: string; childIds?: string[] };
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

const trackPendingWrite = vi.fn((write: Promise<unknown>) => { fx.pending += 1; void write.catch(() => {}).finally(() => { fx.pending -= 1; }); });
const freshness = { trackPendingWrite, markSynced: vi.fn() };

/** Load a hook module from source with its imports given here (React is a minimal stand-in). */
function load<M>(file: string, imports: Record<string, unknown>): M {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as M };
  new Function("require", "module", "exports", code)((n: string) => { if (!(n in imports)) throw Error("Unmocked boundary: " + n); return imports[n]; }, module, module.exports);
  return module.exports;
}

/** One mounted reader: renders once, runs its effects, and can unmount (effect cleanups). */
function mount(childIds: string[] = []) {
  const cleanups: Array<() => void> = [];
  const react = {
    useState: (init: unknown) => [typeof init === "function" ? (init as () => unknown)() : init, () => {}],
    useRef: (value: unknown) => ({ current: value }),
    useMemo: (fn: () => unknown) => fn(),
    useCallback: (fn: unknown) => fn,
    useEffect: (fn: () => unknown) => { const c = fn(); if (typeof c === "function") cleanups.push(c as () => void); },
    useSyncExternalStore: () => 0,
  };
  const childCollection = load<{ useChildCollection: unknown }>("./useChildCollection.ts", {
    react, "firebase/firestore": firestore, "../lib/firebase": firebase,
    "../context/AuthContext": { useAuth: () => ({ user: { uid: OWNER } }) },
    "../lib/syncStore": syncStore, "../lib/offline/freshnessStore": freshness, "../lib/firestoreWrite": { settleOrQueue }, "../lib/historyWindow": { sameLocalHistoryRows },
  });
  const scoped = load<{ useScopedCollection: <T extends Row>(name: string, ids: readonly string[]) => ScopedCollection<T> }>("./useScopedCollection.ts", {
    react, "./useChildCollection": childCollection, "../lib/scopeMigration": scopeMigration, "../lib/syncStore": syncStore,
  });
  const col = scoped.useScopedCollection<Row>(HOUSEHOLD_PLAN_COLLECTION, childIds);
  return { col: col as ChildCollection<Row>, unmount: () => { for (const c of cleanups.splice(0).reverse()) c(); } };
}

beforeEach(() => {
  fx.docs.clear(); fx.listeners.clear(); fx.subscribed.length = 0; fx.setDoc.length = 0; fx.writes.length = 0; fx.transactions = 0; fx.pending = 0; fx.refuse = false;
  fx.holdNext = false; fx.held.length = 0;
  for (const e of syncStore.getSyncSnapshot().errors) syncStore.clearSyncError(e.name, e.childId);
  trackPendingWrite.mockClear();
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("A2-10 · a signed-in household write is the ordinary local-first write", () => {
  it("calls the collection's own upsert: setDoc on the household row and the saved-on-this-phone count, no transaction", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      const row: Row = { id: "fp-1", title: "Synthetic class trip", childIds: ["a"] };
      await col.upsert(row);
      expect(fx.setDoc).toEqual([{ path: `${HOME}/fp-1`, data: row }]);
      expect(trackPendingWrite).toHaveBeenCalledTimes(1);
      expect(fx.transactions).toBe(0);
    } finally { unmount(); }
  });

  it("drops a child the live erase record names before the write, and skips a row left naming no child", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      // The erase (on any device) reaches this one through the shared listener.
      fx.docs.set(ERASED, { children: { b: { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") } }, at: { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") } });
      for (const l of fx.listeners.get(ERASED) ?? []) l(docSnap(fx.docs.get(ERASED)));
      await col.upsert({ id: "fp-1", title: "Synthetic class trip", childIds: ["a", "b"] });
      expect(fx.setDoc).toEqual([{ path: `${HOME}/fp-1`, data: { id: "fp-1", title: "Synthetic class trip", childIds: ["a"] } }]);
      // A visit date naming only the erased child: no write, no pending count, no error.
      await expect(col.upsert({ id: "visit-appt-1", title: "Synthetic speech visit", childIds: ["b"] })).resolves.toBeUndefined();
      expect(fx.setDoc).toHaveLength(1);
      expect(trackPendingWrite).toHaveBeenCalledTimes(1);
      // A family date naming no child goes as it is.
      await col.upsert({ id: "fp-bins", title: "Synthetic bins" });
      expect(fx.setDoc[1]).toEqual({ path: `${HOME}/fp-bins`, data: { id: "fp-bins", title: "Synthetic bins" } });
      expect(fx.transactions).toBe(0);
    } finally { unmount(); }
  });

  it("the B-DATA-14 offline answer still runs: offline the write is kept on this phone and onQueued answers at once", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      const onQueued = vi.fn();
      await col.upsert({ id: "fp-2", title: "Synthetic pickup", childIds: ["a"] }, { awaitServer: true, offline: { onQueued } });
      expect(onQueued).toHaveBeenCalledTimes(1);
      expect(fx.setDoc.map((w) => w.path)).toEqual([`${HOME}/fp-2`]);
      expect(trackPendingWrite).toHaveBeenCalledTimes(1);
    } finally { unmount(); }
  });

  it("a rules refusal (an erased child the device had not heard of yet) rejects once and is not resent", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      fx.refuse = true;
      await expect(col.upsert({ id: "visit-appt-1", childIds: ["b"] })).rejects.toMatchObject({ code: "permission-denied" });
      expect(fx.setDoc).toHaveLength(1);
      // The record reaches the device; the same write computed again is now a no-op.
      fx.docs.set(ERASED, { children: { b: { toMillis: () => 1 } }, at: { toMillis: () => 1 } });
      for (const l of fx.listeners.get(ERASED) ?? []) l(docSnap(fx.docs.get(ERASED)));
      await col.upsert({ id: "visit-appt-1", childIds: ["b"] });
      expect(fx.setDoc).toHaveLength(1);
    } finally { unmount(); }
  });

  it("every mounted household reader shares one live listener on the erase record", async () => {
    const a = mount();
    const b = mount();
    await tick();
    expect(fx.subscribed.filter((p) => p === ERASED)).toHaveLength(1);
    a.unmount();
    expect(fx.listeners.get(ERASED)?.size).toBe(1);
    b.unmount();
    expect(fx.listeners.get(ERASED)?.size).toBe(0);
  });
});

describe("A2-10 review 3 · a refused household edit keeps the parent's change for the living children", () => {
  const refusal = () => Object.assign(new Error("synthetic refusal"), { code: "permission-denied" });
  /** The erase of b, committed on another device: on the server, not yet heard by this one. */
  const eraseElsewhere = () => fx.docs.set(ERASED, { children: { b: { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") } }, at: { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") } });
  const errors = () => syncStore.getSyncSnapshot().errors.map((e) => `${e.name}:${e.childId}`);
  const BANNER = `${HOUSEHOLD_PLAN_COLLECTION}:write:@household`;

  it("the reviewers' scenario: an edit queued offline on [a, b], b erased elsewhere, refused on reconnect: the edit is sent again naming a only", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      const edit: Row = { id: "fp-1", title: "Synthetic class trip (coats ticked)", childIds: ["a", "b"] };
      await expect(col.upsert(edit)).resolves.toBeUndefined(); // kept on this phone
      expect(fx.setDoc).toEqual([{ path: `${HOME}/fp-1`, data: edit }]);
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal()); // the rules refuse it on reconnect; the SDK rolls it back
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.setDoc[1]).toEqual({ path: `${HOME}/fp-1`, data: { id: "fp-1", title: "Synthetic class trip (coats ticked)", childIds: ["a"] } });
      expect(fx.setDoc).toHaveLength(2);
      expect(fx.transactions).toBe(0);
      expect(errors()).toEqual([]);
    } finally { unmount(); }
  });

  it("a refusal in time (online, the record not yet heard by the listener) also resends without the erased child", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      eraseElsewhere();
      fx.refuse = true;
      await expect(col.upsert({ id: "fp-2", title: "Synthetic pickup (moved)", childIds: ["a", "b"] })).resolves.toBeUndefined();
      expect(fx.setDoc.map((w) => w.data.childIds)).toEqual([["a", "b"], ["a"]]);
      // A row naming only the erased child has nothing of a living child's to keep.
      fx.refuse = true;
      await expect(col.upsert({ id: "visit-appt-1", childIds: ["b"] })).resolves.toBeUndefined();
      expect(fx.setDoc).toHaveLength(3);
      expect(fx.transactions).toBe(0);
    } finally { unmount(); }
  });

  it("a late refusal with no erased child to drop is never silent: the sync banner reports it, and nothing is resent", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await col.upsert({ id: "fp-3", title: "Synthetic bins", childIds: ["a"] });
      fx.held[0].reject(refusal());
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.setDoc).toHaveLength(1);
      expect(errors()).toEqual([BANNER]);
    } finally { unmount(); }
  });

  it("review 4: an edit queued offline, then Undo (a delete) of the same date, then the edit refused: it is not resent, so the date stays undone", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await col.upsert({ id: "fp-9", title: "Synthetic swim lesson", childIds: ["a", "b"] }); // W1, kept on this phone
      await col.remove("fp-9"); // W2: the parent's Undo
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal()); // W1 refused on reconnect, after W2 was issued
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.writes).toEqual([`set ${HOME}/fp-9 ["a","b"]`, `delete ${HOME}/fp-9`]);
      expect(fx.transactions).toBe(0);
      expect(errors()).toEqual([]);
    } finally { unmount(); }
  });

  it("review 4: a later edit of the same date supersedes a refused earlier one: only the later edit's own resend is made", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await col.upsert({ id: "fp-8", title: "Synthetic recital", childIds: ["a", "b"] }); // W1, held
      fx.holdNext = true;
      await col.upsert({ id: "fp-8", title: "Synthetic recital (moved)", childIds: ["a", "b"] }); // W3, held
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal());
      fx.held[1].reject(refusal());
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.setDoc.slice(2)).toEqual([{ path: `${HOME}/fp-8`, data: { id: "fp-8", title: "Synthetic recital (moved)", childIds: ["a"] } }]);
      expect(errors()).toEqual([]);
    } finally { unmount(); }
  });

  it("review 4: a write to another date does not supersede: the refused edit is still resent without the erased child", async () => {
    const { col, unmount } = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await col.upsert({ id: "fp-7", title: "Synthetic dentist", childIds: ["a", "b"] });
      await col.remove("fp-other");
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal());
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.writes).toEqual([`set ${HOME}/fp-7 ["a","b"]`, `delete ${HOME}/fp-other`, `set ${HOME}/fp-7 ["a"]`]);
      expect(errors()).toEqual([]);
    } finally { unmount(); }
  });
});

describe("A2-10 review 5 · the latest write to a date is the device's, across every tab", () => {
  const refusal = () => Object.assign(new Error("synthetic refusal"), { code: "permission-denied" });
  const eraseElsewhere = () => fx.docs.set(ERASED, { children: { b: { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") } }, at: { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") } });
  const errors = () => syncStore.getSyncSnapshot().errors.map((e) => `${e.name}:${e.childId}`);
  /** The origin's localStorage, shared by every tab (each mount() loads its own copy of the hook module, as a tab does). */
  let shared: Map<string, string>;
  let failSet = false;
  beforeEach(() => {
    shared = new Map(); failSet = false;
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => shared.get(k) ?? null,
      setItem: (k: string, v: string) => { if (failSet) throw new Error("synthetic quota"); shared.set(k, v); },
      removeItem: (k: string) => { shared.delete(k); },
    });
  });

  it("the reviewers' interleaving: tab A's edit queued offline, tab B deletes the date, A's edit refused: not resent, the date stays deleted", async () => {
    const tabA = mount();
    const tabB = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await tabA.col.upsert({ id: "fp-6", title: "Synthetic library day (bag ticked)", childIds: ["a", "b"] }); // W1, kept on this phone
      await tabB.col.remove("fp-6"); // the parent deletes the date in another tab
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal()); // W1 refused on reconnect; the rejection reaches tab A
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.writes).toEqual([`set ${HOME}/fp-6 ["a","b"]`, `delete ${HOME}/fp-6`]);
      expect(fx.transactions).toBe(0);
      expect(errors()).toEqual([]);
    } finally { tabA.unmount(); tabB.unmount(); }
  });

  it("tab B's later edit of the date stands: tab A's refused edit is not resent over it, B's own refusal is resent", async () => {
    const tabA = mount();
    const tabB = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await tabA.col.upsert({ id: "fp-5", title: "Synthetic recital", childIds: ["a", "b"] }); // W1, held
      fx.holdNext = true;
      await tabB.col.upsert({ id: "fp-5", title: "Synthetic recital (moved)", childIds: ["a", "b"] }); // W2, held
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal());
      fx.held[1].reject(refusal());
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.setDoc.slice(2)).toEqual([{ path: `${HOME}/fp-5`, data: { id: "fp-5", title: "Synthetic recital (moved)", childIds: ["a"] } }]);
      expect(errors()).toEqual([]);
    } finally { tabA.unmount(); tabB.unmount(); }
  });

  it("another tab's write to a different date does not supersede: the refused edit is resent without the erased child", async () => {
    const tabA = mount();
    const tabB = mount();
    try {
      await tick();
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await tabA.col.upsert({ id: "fp-4", title: "Synthetic dentist", childIds: ["a", "b"] });
      await tabB.col.remove("fp-other");
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal());
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.writes).toEqual([`set ${HOME}/fp-4 ["a","b"]`, `delete ${HOME}/fp-other`, `set ${HOME}/fp-4 ["a"]`]);
      expect(errors()).toEqual([]);
    } finally { tabA.unmount(); tabB.unmount(); }
  });

  it("storage that cannot be written falls back to the tab's own record: the refused edit is still resent, never dropped on a stale token", async () => {
    const tabA = mount();
    const tabB = mount();
    try {
      await tick();
      await tabB.col.upsert({ id: "fp-3", title: "Synthetic bins", childIds: ["a"] }); // an earlier write leaves B's token stored
      failSet = true;
      vi.stubGlobal("navigator", { onLine: false });
      fx.holdNext = true;
      await tabA.col.upsert({ id: "fp-3", title: "Synthetic bins (moved)", childIds: ["a", "b"] });
      eraseElsewhere();
      vi.stubGlobal("navigator", { onLine: true });
      fx.held[0].reject(refusal());
      for (let i = 0; i < 5; i += 1) await tick();
      expect(fx.setDoc.at(-1)).toEqual({ path: `${HOME}/fp-3`, data: { id: "fp-3", title: "Synthetic bins (moved)", childIds: ["a"] } });
      expect(errors()).toEqual([]);
    } finally { tabA.unmount(); tabB.unmount(); }
  });
});
