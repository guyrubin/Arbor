/**
 * A2-10 self-heal — the ACTUAL useScopedCollection and useChildCollection under a minimal hooks
 * runtime (re-renders on a changed state value, re-runs an effect when its deps change), with
 * Firestore faked at its boundary as a transactional store whose listeners hear every commit.
 *
 * A device that has not yet received the erase record (or an older build) writes an erased
 * child's id back onto a shared date. A signed-in household reader that holds the live record and
 * the household rows takes it off again, in a transaction that re-reads the date and the record;
 * the date keeps its write time; a date naming only erased children goes; a date naming no erased
 * child is never touched; the reader settles (no loop). Synthetic ids and data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import type { ScopedCollection } from "./useScopedCollection";
import { sameLocalHistoryRows } from "../lib/historyWindow";
import { transactRows } from "../lib/rowTransact";
import * as syncStore from "../lib/syncStore";

const fx = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  listeners: new Map<string, Set<(snap: unknown) => void>>(),
  transactions: 0,
  /** Each committed transaction write, as "set <path>" / "delete <path>". */
  committed: [] as string[],
  beforeCommit: null as null | (() => void),
  /** This device's own writes not yet on the server: listeners see them, transactions do not (latency compensation). */
  pending: new Map<string, Record<string, unknown>>(),
  /**
   * Profile docs this device's persistent cache already knows are missing (a listener saw them
   * gone). As in the SDK: a later listener gets a cache answer first (exists=false,
   * fromCache=true); the server's confirmation changes only the sync state, so it is raised only
   * to a listener that asked for metadata changes.
   */
  cachedMissing: new Set<string>(),
}));
const docSnap = (v: Record<string, unknown> | undefined) => ({ exists: () => !!v, data: () => v });
const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/"));
const querySnap = (path: string) => {
  const docs = [...new Map([...fx.docs, ...fx.pending])].filter(([p]) => parentOf(p) === path).map(([p, v]) => ({ id: p.slice(path.length + 1), data: () => v }));
  return { docs, empty: docs.length === 0, metadata: { fromCache: false, hasPendingWrites: false } };
};
/** Tell every listener on `path` and on its collection. */
const notify = (path: string) => {
  for (const l of fx.listeners.get(path) ?? []) l(docSnap(fx.docs.get(path)));
  for (const l of fx.listeners.get(parentOf(path)) ?? []) l(querySnap(parentOf(path)));
};
vi.mock("../lib/firebase", () => ({ db: {}, firebaseEnabled: true }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, path: string | { path: string }, id?: string) => {
    const base = typeof path === "string" ? path : path.path;
    return { path: id ? `${base}/${id}` : base };
  },
  collection: (_db: unknown, path: string) => ({ path, collection: true }),
  query: (ref: unknown) => ref,
  orderBy: () => ({}),
  limit: () => ({}),
  writeBatch: () => ({ set: () => {}, commit: async () => {} }),
  deleteDoc: async (ref: { path: string }) => { fx.docs.delete(ref.path); notify(ref.path); },
  getDoc: async (ref: { path: string }) => docSnap(fx.docs.get(ref.path)),
  getDocs: async (ref: { path: string }) => querySnap(ref.path),
  serverTimestamp: () => ({ toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") }),
  setDoc: async (ref: { path: string }, data: Record<string, unknown>) => { fx.docs.set(ref.path, data); notify(ref.path); },
  onSnapshot: (ref: { path: string; collection?: boolean }, ...args: unknown[]) => {
    const next = args.find((a) => typeof a === "function") as (snap: unknown) => void;
    const set = fx.listeners.get(ref.path) ?? new Set();
    fx.listeners.set(ref.path, set);
    set.add(next);
    const profileDoc = !ref.collection && ref.path.includes("/children/");
    if (profileDoc && !fx.docs.has(ref.path) && fx.cachedMissing.has(ref.path)) {
      const opts = args.find((a) => a && typeof a === "object") as { includeMetadataChanges?: boolean } | undefined;
      queueMicrotask(() => { if (set.has(next)) next({ ...docSnap(undefined), metadata: { fromCache: true } }); });
      if (opts?.includeMetadataChanges) setTimeout(() => { if (set.has(next) && !fx.docs.has(ref.path)) next({ ...docSnap(undefined), metadata: { fromCache: false } }); }, 0);
      return () => { set.delete(next); };
    }
    queueMicrotask(() => { if (set.has(next)) next(ref.collection ? querySnap(ref.path) : docSnap(fx.docs.get(ref.path))); });
    return () => { set.delete(next); };
  },
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    for (;;) {
      fx.transactions += 1;
      const read = new Map<string, Record<string, unknown> | undefined>();
      const writes: Array<() => void> = [];
      const tx = {
        get: async (ref: { path: string }) => { const v = fx.docs.get(ref.path); read.set(ref.path, v); return docSnap(v); },
        set: (ref: { path: string }, d: Record<string, unknown>) => { writes.push(() => { fx.docs.set(ref.path, d); fx.committed.push(`set ${ref.path}`); notify(ref.path); }); },
        delete: (ref: { path: string }) => { writes.push(() => { fx.docs.delete(ref.path); fx.committed.push(`delete ${ref.path}`); notify(ref.path); }); },
      };
      const out = await fn(tx);
      const hook = fx.beforeCommit; fx.beforeCommit = null; hook?.();
      if ([...read].some(([p, v]) => fx.docs.get(p) !== v)) continue;
      for (const w of writes) w();
      return out;
    }
  },
}));

const firestore = await import("firebase/firestore");
const firebase = await import("../lib/firebase");
const scopeMigration = await import("../lib/scopeMigration");
const { settleOrQueue } = await import("../lib/firestoreWrite");
const { HOUSEHOLD_PLAN_COLLECTION, ERASED_CHILDREN_DOC, SCOPE_MIGRATIONS_COLLECTION, _resetHouseholdHeals, HEALS_PER_DATE } = scopeMigration;

const OWNER = "owner-heal";
const ERASED = `users/${OWNER}/${SCOPE_MIGRATIONS_COLLECTION}/${ERASED_CHILDREN_DOC}`;
const HOME = `users/${OWNER}/${HOUSEHOLD_PLAN_COLLECTION}`;
const T1 = "2026-12-05T08:00:00.000Z";
const T2 = "2026-12-06T12:00:00.000Z";
type Row = { id: string; title?: string; childIds?: string[]; updatedAt?: string };
const ts1 = { toMillis: () => Date.parse("2026-12-06T11:00:00.000Z") };
const recordErase = (...ids: string[]) => { fx.docs.set(ERASED, { children: Object.fromEntries(ids.map((c) => [c, ts1])), at: ts1 }); notify(ERASED); };
/** A write from a device that has not seen the record (or an older build): a plain set, no filter. */
const staleWrite = (row: Row) => { fx.docs.set(`${HOME}/${row.id}`, row as Record<string, unknown>); notify(`${HOME}/${row.id}`); };
const stored = (id: string) => fx.docs.get(`${HOME}/${id}`) as Row | undefined;
/** The owner's profile doc of a child (review round 3: an erased child is living only while it exists). */
const profilePath = (childId: string) => `users/${OWNER}/children/${childId}`;
const putProfile = (childId: string) => { fx.docs.set(profilePath(childId), { name: `Synthetic ${childId}` }); notify(profilePath(childId)); };
const deleteProfile = (childId: string) => { fx.docs.delete(profilePath(childId)); fx.cachedMissing.add(profilePath(childId)); notify(profilePath(childId)); };
/** This device's own write, shown to its listeners at once while the server has not got it yet. */
const pendingWrite = (row: Row) => { fx.pending.set(`${HOME}/${row.id}`, row as Record<string, unknown>); notify(`${HOME}/${row.id}`); };
/** The pending write reaches the server (its listeners hear the confirmation). */
const commitPending = (id: string) => { const path = `${HOME}/${id}`; fx.docs.set(path, fx.pending.get(path)!); fx.pending.delete(path); notify(path); };
const flush = async () => { for (let k = 0; k < 6; k += 1) await new Promise<void>((r) => setTimeout(r, 0)); };

function hooksRuntime() {
  type Slot = { v?: unknown; current?: unknown; fn?: unknown; deps?: unknown[]; cleanup?: unknown; memo?: unknown };
  const slots: Slot[] = [];
  const pending: Array<() => void> = [];
  let i = 0;
  let dirty = false;
  const changed = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((v, k) => !Object.is(v, b[k]));
  const react = {
    useState: (init: unknown) => {
      const k = i++;
      if (!slots[k]) slots[k] = { v: typeof init === "function" ? (init as () => unknown)() : init };
      const slot = slots[k];
      return [slot.v, (n: unknown) => { const v = typeof n === "function" ? (n as (p: unknown) => unknown)(slot.v) : n; if (!Object.is(v, slot.v)) { slot.v = v; dirty = true; } }];
    },
    useRef: (init: unknown) => { const k = i++; if (!slots[k]) slots[k] = { current: init }; return slots[k]; },
    useMemo: (fn: () => unknown, deps?: unknown[]) => { const k = i++; const slot = slots[k]; if (slot && !changed(slot.deps, deps)) return slot.memo; const memo = fn(); slots[k] = { memo, deps }; return memo; },
    useCallback: (fn: unknown, deps?: unknown[]) => { const k = i++; const slot = slots[k]; if (slot && !changed(slot.deps, deps)) return slot.fn; slots[k] = { fn, deps }; return fn; },
    useEffect: (fn: () => unknown, deps?: unknown[]) => {
      const k = i++;
      const slot = slots[k];
      if (slot && deps && !changed(slot.deps, deps)) return;
      slots[k] = { deps, cleanup: slot?.cleanup };
      pending.push(() => { const c = slots[k].cleanup; if (typeof c === "function") c(); slots[k].cleanup = fn(); });
    },
    useSyncExternalStore: () => 0,
  };
  let renders = 0;
  const unmount = () => { for (const s of slots) if (s && typeof s.cleanup === "function") { (s.cleanup as () => void)(); s.cleanup = undefined; } };
  /** Render, run effects, let async work land; repeat until nothing changes (or the cap). */
  const settle = async (render: () => void, cap = 60) => {
    dirty = true;
    let rounds = 0;
    while (dirty && rounds < cap) {
      dirty = false; i = 0; renders += 1; rounds += 1;
      render();
      for (const effect of pending.splice(0)) effect();
      await flush();
    }
    return { settled: !dirty, rounds };
  };
  return { react, settle, unmount, renders: () => renders };
}

function load<M>(file: string, imports: Record<string, unknown>): M {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as M };
  new Function("require", "module", "exports", code)((n: string) => { if (!(n in imports)) throw Error("Unmocked boundary: " + n); return imports[n]; }, module, module.exports);
  return module.exports;
}

/** One household reader (useFamilyPlan's options), mounted under the hooks runtime. */
function mountReader(initialIds: readonly string[] = []) {
  const runtime = hooksRuntime();
  const freshness = { trackPendingWrite: () => {}, markSynced: () => {} };
  const childCollection = load<{ useChildCollection: unknown }>("./useChildCollection.ts", {
    react: runtime.react, "firebase/firestore": firestore, "../lib/firebase": firebase,
    "../context/AuthContext": { useAuth: () => ({ user: { uid: OWNER } }) },
    "../lib/syncStore": syncStore, "../lib/offline/freshnessStore": freshness, "../lib/firestoreWrite": { settleOrQueue, snapshotWritesConfirmed: () => true }, "../lib/historyWindow": { sameLocalHistoryRows }, "../lib/rowTransact": { transactRows },
  });
  const scoped = load<{ useScopedCollection: <T extends Row>(name: string, ids: readonly string[], opts?: { trackConfirmation?: boolean }) => ScopedCollection<T> }>("./useScopedCollection.ts", {
    react: runtime.react, "./useChildCollection": childCollection, "../lib/scopeMigration": scopeMigration,
  });
  let col: ScopedCollection<Row> | null = null;
  // The profile list the reader is given (useHouseholdPlan: the active child, then every listed one).
  let ids = initialIds;
  const render = () => { col = scoped.useScopedCollection<Row>(HOUSEHOLD_PLAN_COLLECTION, ids, { trackConfirmation: true }); };
  return { settle: () => runtime.settle(render), unmount: runtime.unmount, renders: runtime.renders, col: () => col!, list: (next: readonly string[]) => { ids = next; } };
}

beforeEach(() => {
  fx.docs.clear(); fx.listeners.clear(); fx.pending.clear(); fx.cachedMissing.clear(); fx.transactions = 0; fx.committed.length = 0; fx.beforeCommit = null;
  _resetHouseholdHeals();
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("A2-10 self-heal · a signed-in household reader takes an erased child back off", () => {
  it("a stale write restores b on a shared date: healed to the living child, updatedAt kept; b's own date goes; other dates untouched; the reader settles", async () => {
    recordErase("b");
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "b"], updatedAt: T1 });
    staleWrite({ id: "only-b", title: "Synthetic speech visit", childIds: ["b"], updatedAt: T1 });
    const clean = { id: "clean", title: "Synthetic pickup", childIds: ["a"], updatedAt: T1 };
    const family = { id: "family", title: "Synthetic bins", updatedAt: T1 };
    staleWrite(clean);
    staleWrite(family);
    const reader = mountReader();
    try {
      const { settled } = await reader.settle();
      expect(settled).toBe(true);
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["a"], updatedAt: T1 });
      expect(stored("only-b")).toBeUndefined();
      // Never touched: no transaction wrote them, and they are the very objects stored.
      expect(fx.committed.sort()).toEqual([`delete ${HOME}/only-b`, `set ${HOME}/shared`]);
      expect(stored("clean")).toBe(clean);
      expect(stored("family")).toBe(family);
      expect(reader.col().items.map((r) => r.id).sort()).toEqual(["clean", "family", "shared"]);
      // Settled: another render pass makes no transaction.
      const before = fx.transactions;
      await reader.settle();
      expect(fx.transactions).toBe(before);
    } finally { reader.unmount(); }
  });

  it("review round 1: this device's own write naming b, still in flight when the record arrives, is healed once it commits (a heal that found nothing on the server is not remembered)", async () => {
    staleWrite({ id: "shared", title: "Synthetic trip", childIds: ["a"], updatedAt: T1 });
    const reader = mountReader();
    try {
      await reader.settle();
      // The parent's edit on this device (it has not got the record yet): shown at once, not on the server.
      pendingWrite({ id: "shared", title: "Synthetic trip (moved)", childIds: ["a", "b"], updatedAt: T2 });
      recordErase("b");
      await reader.settle();
      // The heal's transaction read the server copy (no b): nothing to do, nothing written.
      expect(fx.committed).toEqual([]);
      expect(stored("shared")).toMatchObject({ childIds: ["a"], updatedAt: T1 });
      // The write commits with b; the reader that confirms it heals it (updatedAt kept).
      commitPending("shared");
      const { settled } = await reader.settle();
      expect(settled).toBe(true);
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic trip (moved)", childIds: ["a"], updatedAt: T2 });
      expect(fx.committed).toEqual([`set ${HOME}/shared`]);
      expect(reader.col().items.find((r) => r.id === "shared")?.childIds).toEqual(["a"]);
      // Settled: another pass makes no transaction.
      const before = fx.transactions;
      await reader.settle();
      expect(fx.transactions).toBe(before);
    } finally { reader.unmount(); }
  });

  it("the record arriving later (an erase on another device) heals the rows already held", async () => {
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "b"], updatedAt: T1 });
    const reader = mountReader();
    try {
      await reader.settle();
      expect(fx.transactions).toBe(0);
      recordErase("b");
      await reader.settle();
      expect(stored("shared")).toMatchObject({ childIds: ["a"], updatedAt: T1 });
    } finally { reader.unmount(); }
  });

  it("idempotent and loop-free: the same stale (id, updatedAt) is healed once per session; a stale writer that keeps re-adding b is not chased past the cap", async () => {
    recordErase("b");
    staleWrite({ id: "shared", childIds: ["a", "b"], updatedAt: T1 });
    const reader = mountReader();
    try {
      await reader.settle();
      expect(stored("shared")?.childIds).toEqual(["a"]);
      const healsOf = () => fx.committed.filter((c) => c === `set ${HOME}/shared`).length;
      expect(healsOf()).toBe(1);
      // The same write again (same updatedAt): not healed again this session.
      staleWrite({ id: "shared", childIds: ["a", "b"], updatedAt: T1 });
      await reader.settle();
      expect(healsOf()).toBe(1);
      expect(stored("shared")?.childIds).toEqual(["a", "b"]);
      // A newer stale write is healed, up to HEALS_PER_DATE heals of one date per session.
      for (let n = 0; n < HEALS_PER_DATE + 2; n += 1) {
        staleWrite({ id: "shared", childIds: ["a", "b"], updatedAt: `2026-12-06T13:0${n}:00.000Z` });
        const { settled } = await reader.settle();
        expect(settled).toBe(true);
      }
      expect(healsOf()).toBe(HEALS_PER_DATE);
    } finally { reader.unmount(); }
  });

  it("a parent's edit that lands while the heal runs is kept (the transaction re-reads the date)", async () => {
    recordErase("b");
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "b"], updatedAt: T1 });
    // The parent edits the date on a device that has not seen the record either: still names b.
    fx.beforeCommit = () => { fx.docs.set(`${HOME}/shared`, { id: "shared", title: "Synthetic class trip (coats)", time: "10:00", childIds: ["a", "b"], updatedAt: T2 }); };
    const reader = mountReader();
    try {
      await reader.settle();
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip (coats)", time: "10:00", childIds: ["a"], updatedAt: T2 });
    } finally { reader.unmount(); }
  });

  it("an up-to-date parent's edit landing meanwhile is left exactly as written (nothing to heal on the re-read)", async () => {
    recordErase("b");
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "b"], updatedAt: T1 });
    const edit = { id: "shared", title: "Synthetic class trip (moved)", childIds: ["a"], updatedAt: T2 };
    fx.beforeCommit = () => { fx.docs.set(`${HOME}/shared`, edit); };
    const reader = mountReader();
    try {
      await reader.settle();
      expect(stored("shared")).toBe(edit);
      expect(fx.committed).toEqual([]);
    } finally { reader.unmount(); }
  });

  it("the reader's own household write still drops b (live record) and goes the ordinary way", async () => {
    recordErase("b");
    const reader = mountReader();
    try {
      await reader.settle();
      await reader.col().upsert({ id: "fp-new", title: "Synthetic fair", childIds: ["a", "b"], updatedAt: T2 });
      expect(stored("fp-new")).toEqual({ id: "fp-new", title: "Synthetic fair", childIds: ["a"], updatedAt: T2 });
      await reader.settle();
      expect(fx.committed).toEqual([]);
    } finally { reader.unmount(); }
  });

  it("review round 2: a child still listed is living, whatever the record says: its dates are not healed and the parent's new dates for it are stored; once its profile goes, the heal takes it off", async () => {
    // An erase cut short (the app killed before the profile delete, or the delete refused): b is
    // in the record and still in the profile list (its profile exists).
    putProfile("b");
    recordErase("b");
    staleWrite({ id: "b-visit", title: "Synthetic speech visit", childIds: ["b"], updatedAt: T1 });
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "b"], updatedAt: T1 });
    const reader = mountReader(["a", "b"]);
    try {
      const { settled } = await reader.settle();
      expect(settled).toBe(true);
      // (The carry marker is written for the listed children; no household date is.)
      const homeWrites = () => fx.committed.filter((c) => c.includes(`${HOME}/`));
      expect(homeWrites()).toEqual([]);
      expect(stored("b-visit")).toMatchObject({ childIds: ["b"] });
      expect(stored("shared")).toMatchObject({ childIds: ["a", "b"] });
      // The parent's new date for b is stored, not dropped.
      await reader.col().upsert({ id: "b-new", title: "Synthetic swim lesson", childIds: ["b"], updatedAt: T2 });
      expect(stored("b-new")).toEqual({ id: "b-new", title: "Synthetic swim lesson", childIds: ["b"], updatedAt: T2 });
      await reader.settle();
      expect(reader.col().items.map((r) => r.id).sort()).toEqual(["b-new", "b-visit", "shared"]);
      expect(homeWrites()).toEqual([]);
      // The profile goes (the erase is finished): b is no longer listed and comes off every date.
      deleteProfile("b");
      reader.list(["a"]);
      const after = await reader.settle();
      expect(after.settled).toBe(true);
      expect(stored("b-visit")).toBeUndefined();
      expect(stored("b-new")).toBeUndefined();
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["a"], updatedAt: T1 });
      // And a write naming b now drops it again.
      await reader.col().upsert({ id: "fp-late", title: "Synthetic fair", childIds: ["a", "b"], updatedAt: T2 });
      expect(stored("fp-late")).toMatchObject({ childIds: ["a"] });
    } finally { reader.unmount(); }
  });

  it("review round 2: a child erased later on a date this reader already healed is healed off it too (the once-per-session key names the erased children)", async () => {
    recordErase("b");
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["x", "b", "c"], updatedAt: T1 });
    const reader = mountReader(["x", "c"]);
    try {
      await reader.settle();
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["x", "c"], updatedAt: T1 });
      // c's erase is recorded (its household rewrite not reached) and its profile goes.
      recordErase("b", "c");
      reader.list(["x"]);
      const { settled } = await reader.settle();
      expect(settled).toBe(true);
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["x"], updatedAt: T1 });
      expect(fx.committed.filter((c) => c === `set ${HOME}/shared`)).toHaveLength(2);
      // Settled: another pass makes no transaction.
      const before = fx.transactions;
      await reader.settle();
      expect(fx.transactions).toBe(before);
    } finally { reader.unmount(); }
  });
  it("review round 3: a device that still lists x from its one-shot profile read, once x's profile is gone, drops x from its writes and heals it off (no cap reached, nothing re-added)", async () => {
    // Device B was open when another device erased x: its profile list (read once) still names x.
    putProfile("x");
    recordErase("x");
    staleWrite({ id: "visit-x", title: "Synthetic speech visit", childIds: ["x"], updatedAt: T1 });
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "x"], updatedAt: T1 });
    const reader = mountReader(["a", "x"]);
    try {
      expect((await reader.settle()).settled).toBe(true);
      // While x's profile exists (an erase cut short), x is living: nothing healed.
      expect(stored("visit-x")).toMatchObject({ childIds: ["x"] });
      // The erasing device deletes the profile; B's list still names x.
      deleteProfile("x");
      expect((await reader.settle()).settled).toBe(true);
      expect(stored("visit-x")).toBeUndefined();
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["a"], updatedAt: T1 });
      // Care's visit sync on B keeps recomputing x's visit date: it is never written again.
      for (let round = 0; round < HEALS_PER_DATE + 2; round += 1) {
        if (!stored("visit-x")) await reader.col().upsert({ id: "visit-x", title: "Synthetic speech visit", childIds: ["x"], updatedAt: T2 });
        await reader.col().upsert({ id: "shared", title: "Synthetic class trip", childIds: ["a", "x"], updatedAt: T2 });
        await reader.settle();
      }
      expect(stored("visit-x")).toBeUndefined();
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["a"], updatedAt: T2 });
      expect(fx.committed.filter((c) => c === `delete ${HOME}/visit-x`)).toHaveLength(1);
    } finally { reader.unmount(); }
  });
  it("review round 4: the erasing device whose profile delete failed has already dropped b from its list; it neither heals off nor drops another device's dates for b while b's profile exists", async () => {
    // The record is written, the profile delete failed: ProfileContext.deleteChild dropped b from
    // this device's in-memory list anyway, so this reader is given ["a"] only.
    putProfile("b");
    recordErase("b");
    const reader = mountReader(["a"]);
    try {
      expect((await reader.settle()).settled).toBe(true);
      // Device B still lists b (its profile exists) and keeps writing b's date with a new time.
      for (let round = 0; round < HEALS_PER_DATE + 1; round += 1) {
        staleWrite({ id: "b-swim", title: "Synthetic swim lesson", childIds: ["b"], updatedAt: `2026-12-06T12:0${round}:00.000Z` });
        staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "b"], updatedAt: `2026-12-06T12:0${round}:00.000Z` });
        expect((await reader.settle()).settled).toBe(true);
        expect(stored("b-swim")).toMatchObject({ childIds: ["b"] });
        expect(stored("shared")).toMatchObject({ childIds: ["a", "b"] });
      }
      expect(fx.committed.filter((c) => c.includes(`${HOME}/`))).toEqual([]);
      // This device's own write for b (the parent's new date, or its visit sync) is stored too.
      await reader.col().upsert({ id: "b-new", title: "Synthetic swim kit", childIds: ["b"], updatedAt: T2 });
      expect(stored("b-new")).toMatchObject({ childIds: ["b"] });
      // Once the profile goes ("Finish deleting"), the heal takes b off and writes drop it.
      deleteProfile("b");
      expect((await reader.settle()).settled).toBe(true);
      expect(stored("b-swim")).toBeUndefined();
      expect(stored("b-new")).toBeUndefined();
      expect(stored("shared")).toMatchObject({ childIds: ["a"] });
      await reader.col().upsert({ id: "fp-late", title: "Synthetic fair", childIds: ["a", "b"], updatedAt: T2 });
      expect(stored("fp-late")).toMatchObject({ childIds: ["a"] });
    } finally { reader.unmount(); }
  });

  it("review round 5: a reader mounted after this device's cache already knows c's profile is gone (route change, reload) still treats c as erased and heals an older build's write-back", async () => {
    // Device A erased c and its profile is gone; a reader on A saw that from the server.
    putProfile("c");
    recordErase("c");
    deleteProfile("c");
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "c"], updatedAt: T1 });
    const first = mountReader(["a"]);
    try {
      expect((await first.settle()).settled).toBe(true);
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["a"], updatedAt: T1 });
    } finally { first.unmount(); }
    // Every listener on c's profile released; device B (an older build) writes c back onto the date.
    staleWrite({ id: "shared", title: "Synthetic class trip", childIds: ["a", "c"], updatedAt: T2 });
    // A reloads: a new session, a new reader. Its profile listener hears the cache first.
    _resetHouseholdHeals();
    const second = mountReader(["a"]);
    try {
      expect((await second.settle()).settled).toBe(true);
      expect(stored("shared")).toEqual({ id: "shared", title: "Synthetic class trip", childIds: ["a"], updatedAt: T2 });
      // And this device's own edit naming c drops it.
      await second.col().upsert({ id: "fp-late", title: "Synthetic fair", childIds: ["a", "c"], updatedAt: T2 });
      expect(stored("fp-late")).toMatchObject({ childIds: ["a"] });
    } finally { second.unmount(); }
  });

  it("review round 4: while profiles load (the list holds only the active or demo child), a recorded child whose profile exists is living", async () => {
    putProfile("b");
    recordErase("b");
    staleWrite({ id: "b-visit", title: "Synthetic speech visit", childIds: ["b"], updatedAt: T1 });
    const reader = mountReader(["dylan-demo"]);
    try {
      expect((await reader.settle()).settled).toBe(true);
      expect(stored("b-visit")).toMatchObject({ childIds: ["b"] });
      expect(fx.committed.filter((c) => c.includes(`${HOME}/`))).toEqual([]);
    } finally { reader.unmount(); }
  });
});
