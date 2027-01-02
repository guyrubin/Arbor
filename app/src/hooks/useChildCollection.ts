import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { collection, deleteDoc, doc, limit as fbLimit, onSnapshot, orderBy, query, runTransaction, setDoc, writeBatch, type QuerySnapshot } from "firebase/firestore";
import { db, firebaseEnabled } from "../lib/firebase";
import { useAuth } from "../context/AuthContext";
import { clearSyncError, getSyncSnapshot, reportSyncError, subscribeSyncStatus } from "../lib/syncStore";
import { markSynced, trackPendingWrite } from "../lib/offline/freshnessStore";
import { settleOrQueue, snapshotWritesConfirmed } from "../lib/firestoreWrite";
import { sameLocalHistoryRows } from "../lib/historyWindow";
import { transactRows, type TransactFn } from "../lib/rowTransact";

// Browser storage events skip the writing tab. Guide and Today mount
// independent sandbox readers. Invalidate just that key, without passing rows.
const sandboxActionChanges = new EventTarget();

type WithId = { id: string };

export type RowChange<T> = { before: T | null; after: T | null };
export interface ConditionalOptions<T> {
  /** Additional rows that must move in the same transaction. */
  also?: RowChange<T>[];
  valid?: () => boolean;
}

/** A parent-facing receipt can require confirmation without changing legacy queued writes. */
export interface ChildWriteOptions {
  awaitServer?: boolean;
  requireAcknowledgement?: boolean;
  /**
   * B-DATA-14: with `awaitServer`, answer in bounded time. Offline, or with no
   * server answer after QUEUED_ACK_MS, the write is already kept on this phone
   * (the persistent local cache sends it on reconnect): `onQueued` runs and
   * the call resolves, so the caller shows "saved on this phone" instead of an
   * endless "Saving…"; `onSynced` runs if the server acknowledges it later. A
   * rejection that arrives in time (rules, invalid data) still rejects. A
   * rejection that arrives AFTER the receipt is never swallowed: the one sync
   * banner reports it (Retry re-reads the true state) and `onRejected` lets
   * the caller take its receipt back and offer its own retry.
   */
  offline?: { onQueued: () => void; onSynced?: () => void; onRejected?: () => void };
  /**
   * B-DATA-14 r2: write only the fields given (a Firestore merge write), so a
   * change another device made to the rest of the document survives. The
   * sandbox merges into the stored row the same way.
   */
  merge?: boolean;
}

export interface ChildCollection<T extends WithId> {
  items: T[];
  loaded: boolean;
  /** Opt-in receipt gate: false for cache/pending/error snapshots. */
  confirmed: boolean;
  /** Revalidate this rendered read at an egress seam, including pre-render changes. */
  isCurrent: () => boolean;
  /**
   * W0.5: true while the live Firestore listener is in error state — `items`
   * then holds the localStorage fallback (possibly stale), NOT confirmed-empty
   * data. Cleared by the next successful snapshot. Screens may render a subtle
   * hint off this, but the global SyncStatusBanner is the canonical surface.
   */
  error: boolean;
  /** True when backed by Firestore (vs localStorage sandbox). */
  remote: boolean;
  /** A2-03: the signed-in owner the remote rows belong to (absent in the sandbox). */
  ownerUid?: string;
  /** Create or replace a single item. */
  upsert: (item: T, options?: ChildWriteOptions) => Promise<void>;
  /** Delete an item by id. */
  remove: (id: string, options?: ChildWriteOptions) => Promise<void>;
  /** Replace the whole collection in one shot (sandbox: state; remote: batch). */
  replaceAll: (next: T[]) => Promise<void>;
  /**
   * V15 CC-03: read-modify-write one row against the row AS STORED, so two
   * tabs or devices never overwrite each other with a stale copy. Online: a
   * Firestore transaction (it waits for the server). Offline: the row this
   * phone last read, written as an upsert would be (kept on this phone).
   * Sandbox: a fresh read of localStorage, where another tab writes too.
   */
  transact: <R>(id: string, fn: TransactFn<T, R>) => Promise<R>;
  /** Compare the full observed version before replacing, creating or removing a row.
   * Never queues a stale decision. A conflict resolves false; a failed write rejects. */
  replaceIfCurrent: (before: T | null, after: T | null, options?: ConditionalOptions<T>) => Promise<boolean>;
}

export type CollectionOpts<T> = {
  seed?: T[]; sandboxSeed?: T[]; orderByField?: string; orderDir?: "asc" | "desc"; max?: number; trackConfirmation?: boolean; acceptCachedNoPendingWrites?: boolean;
  /**
   * A2-10: the sandbox list as it may be stored, applied in the same synchronous step as every
   * sandbox write (upsert, remove, replaceAll, the mirror). The household home passes the erase
   * record's filter (lib/scopeMigration.ts sandboxRowsWithoutErased). Must be stable.
   */
  sandboxRows?: (rows: T[]) => T[];
};

/**
 * A child-scoped collection that persists to Firestore (real-time via onSnapshot)
 * when authenticated, and falls back to localStorage keyed by child in sandbox mode.
 *
 * `seed` is written to Firestore once if the collection is empty (e.g. the milestone
 * template). `sandboxSeed` is the initial value used in localStorage mode (e.g. demo
 * data) when nothing is stored yet.
 */
export function useChildCollection<T extends WithId>(
  childId: string,
  name: string,
  opts?: CollectionOpts<T>
): ChildCollection<T> {
  // A2-03 (household scope): an account home id (ACCOUNT_HOME_PREFIX + "household" | "parent",
  // from hooks/useScopedCollection.ts useAccountCollection) reads users/{uid}/<name> instead
  // of a child's subcollection. Child ids never start with the prefix.
  const accountHome = childId.startsWith("@"); // lib/scopeHomes.ts ACCOUNT_HOME_PREFIX
  const { user } = useAuth();
  const remote = firebaseEnabled && !!user && user.uid !== "local-sandbox" && !!db;
  const uid = user?.uid;

  const [storedItems, setItems] = useState<T[]>([]);
  const [storedLoaded, setLoaded] = useState(false);
  const [storedError, setError] = useState(false);
  const [storedConfirmed, setConfirmed] = useState(false);
  const scope = `${remote ? uid : "local"}:${childId}:${name}`;
  const scopeRef = useRef(scope);
  const receiptRef = useRef(0);
  const [storedReceipt, setReceipt] = useState(0);
  if (scopeRef.current !== scope) {
    scopeRef.current = scope;
    receiptRef.current++;
  }
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  // Effects run after render: hide the previous child's rows immediately, and
  // never mirror them under the next child's localStorage key.
  const inScope = loadedScope === scope;
  const items = inScope ? storedItems : [];
  const loaded = inScope && storedLoaded;
  const error = inScope && storedError;
  const confirmed = remote ? loaded && !error && storedConfirmed : loaded && !error;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const lsKey = `arbor.${name}.${childId}`;
  // Firestore path of the collection: under the child, or directly under the account.
  const colPath = (u: string) => (accountHome ? `users/${u}/${name}` : `users/${u}/children/${childId}/${name}`);
  const seededRef = useRef(false);
  const sandboxRows = opts?.sandboxRows;
  /** Sandbox: the list as stored (A2-10 sandboxRows), persisted in this same synchronous step. */
  const persistLocal = useCallback((rows: T[]): T[] => {
    const kept = sandboxRows ? sandboxRows(rows) : rows;
    localStorage.setItem(lsKey, JSON.stringify(kept));
    return kept;
  }, [lsKey, sandboxRows]);
  /**
   * Sandbox: take the stored list as the collection's state. A2-10 (review 1): a write that left
   * the stored list as it was (the erase record dropped the row: a visit date naming only an
   * erased child) changes no state, so a writer that recomputes the same write from `items`
   * (useVisitPlanSync) settles instead of rewriting on every render.
   */
  const commitLocal = useCallback((next: T[]) => {
    const previous = itemsRef.current;
    if (next === previous || (next.length === previous.length && JSON.stringify(next) === JSON.stringify(previous))) return;
    itemsRef.current = next;
    setReceipt(++receiptRef.current);
    setItems(next);
  }, []);

  // W0.6: the SyncStatusBanner's Retry bumps the store version — having it in
  // the subscribe-effect deps re-mounts the Firestore listener (full retry).
  // On the happy path the version never changes, so behavior is identical.
  const syncVersion = useSyncExternalStore(
    subscribeSyncStatus,
    () => getSyncSnapshot().version,
    () => 0
  );

  const readLocal = useCallback(
    (fallback?: T[]): T[] => {
      try {
        const raw = localStorage.getItem(lsKey);
        if (raw) { const parsed: unknown = JSON.parse(raw); if (Array.isArray(parsed)) return parsed as T[]; }
      } catch {
        /* ignore */
      }
      return fallback ? fallback : [];
    },
    [lsKey]
  );

  // Subscribe / load when the active child (or auth mode) changes.
  useEffect(() => {
    if (!childId) return;
    let active = true;
    // B-DATA-14: the banner's Retry (a new subscription) also retires a late
    // write rejection it reported; the caller keeps its own retry in place.
    clearSyncError(`${name}:write`, childId);
    receiptRef.current++;
    seededRef.current = false;
    setLoaded(false);
    setError(false);
    setConfirmed(false);

    if (remote && db && uid) {
      const colRef = collection(db, colPath(uid));
      // Bound large collections with orderBy + limit (pagination guardrail).
      const q = opts?.orderByField
        ? query(colRef, orderBy(opts.orderByField, opts.orderDir || "desc"), fbLimit(opts.max || 300))
        : colRef;
      const onNext: (snap: QuerySnapshot) => void = (snap) => {
        if (!active || scopeRef.current !== scope) return;
        // Retire held export callbacks before React commits the next read.
        setReceipt(++receiptRef.current);
        if (snap.empty && opts?.seed && opts.seed.length > 0 && !seededRef.current) {
          seededRef.current = true;
          const batch = writeBatch(db!);
          opts.seed.forEach((it) => batch.set(doc(colRef, it.id), it as Record<string, unknown>));
          batch.commit().catch(() => {});
          return; // snapshot fires again once seeded
        }
        setConfirmed(!opts?.trackConfirmation || snapshotWritesConfirmed(snap.metadata, opts?.acceptCachedNoPendingWrites));
        setLoadedScope(scope);
        setItems(snap.docs.map((d) => ({ ...(d.data() as object), id: d.id })) as T[]);
        setLoaded(true);
        // W0.5: a successful snapshot clears the error state (additive — the
        // two lines above are byte-identical to the pre-W0.5 happy path).
        setError(false);
        clearSyncError(name, childId);
        // H31: a server answer (not the phone's cache) is the freshness time.
        if (!snap.metadata.fromCache) markSynced();
      };
      const onError = () => {
        if (!active || scopeRef.current !== scope) return;
        setReceipt(++receiptRef.current);
        setLoadedScope(scope);
        // Permission/network error → degrade to local (unchanged), but no
        // longer silently: W0.5 surfaces it. The local fallback KEEPS
        // rendering; error just says "this may be stale, not empty", and the
        // store registration lets ONE global banner report it app-wide.
        setItems(readLocal());
        setLoaded(true);
        setError(true);
        setConfirmed(false);
        reportSyncError(name, childId);
      };
      const unsub = opts?.trackConfirmation
        ? onSnapshot(q, { includeMetadataChanges: true }, onNext, onError)
        : onSnapshot(q, onNext, onError);
      return () => {
        active = false;
        receiptRef.current++;
        unsub();
        // Leaving the screen (or switching child) retires this listener's
        // banner registration — a stale entry must not outlive its listener.
        clearSyncError(name, childId);
      };
    }

    setLoadedScope(scope);
    // Initialize a missing sandbox key only at load. A later render cannot
    // recreate rows erased by another tab while this view was mounted.
    try {
      if (localStorage.getItem(lsKey) === null) persistLocal(opts?.sandboxSeed ?? []);
    } catch { /* private browsing can disallow local storage */ }
    setItems(readLocal(opts?.sandboxSeed));
    setReceipt(++receiptRef.current);
    setLoaded(true);
    const refresh = () => {
      if (active && scopeRef.current === scope) commitLocal(readLocal());
    };
    if (name === "actionLoops") sandboxActionChanges.addEventListener(lsKey, refresh);
    return () => {
      active = false;
      receiptRef.current++;
      if (name === "actionLoops") sandboxActionChanges.removeEventListener(lsKey, refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remote, uid, childId, name, syncVersion]);

  // Mirror to localStorage in sandbox mode.
  useEffect(() => {
    if (!remote && loaded) {
      try {
        // Writers already persist synchronously. A delayed effect may only
        // apply the erase filter to the same snapshot, never a newer edit.
        const raw = localStorage.getItem(lsKey);
        if (raw !== null && sameLocalHistoryRows(items, raw) && sandboxRows) persistLocal(items);
      } catch {
        /* ignore */
      }
    }
  }, [items, remote, loaded, lsKey, persistLocal]);

  const upsert = useCallback(
    async (item: T, options?: ChildWriteOptions) => {
      if (scopeRef.current !== scope) throw new Error("The active child changed");
      if (remote && db && uid) {
        const ref = doc(db, colPath(uid), item.id);
        const write = options?.merge ? setDoc(ref, item as Record<string, unknown>, { merge: true }) : setDoc(ref, item as Record<string, unknown>);
        trackPendingWrite(write); // H31: "N saved on this phone · will sync"
        // Existing callers retain queued-write semantics. A receipt that claims
        // acknowledgement opts in and stays pending while offline — unless it
        // also takes the B-DATA-14 bounded answer (`offline`).
        if (options?.awaitServer && options.offline) {
          const { onQueued, onSynced, onRejected } = options.offline;
          if ((await settleOrQueue(write)) === "queued") {
            if (scopeRef.current !== scope) throw new Error("The active child changed");
            onQueued();
            void write.then(
              () => { if (scopeRef.current === scope) onSynced?.(); },
              () => {
                reportSyncError(`${name}:write`, childId);
                if (scopeRef.current === scope) onRejected?.();
              },
            );
          }
        } else if (options?.awaitServer) await write;
        else await settleOrQueue(write, options);
        if (scopeRef.current !== scope) throw new Error("The active child changed");
      } else {
        const previous = itemsRef.current;
        const listed = previous.some(value => value.id === item.id)
          ? previous.map(value => value.id === item.id ? (options?.merge ? { ...value, ...item } : item) : value)
          : [item, ...previous];
        // Persist before acknowledging the write. Quota/privacy-mode failures
        // reject the promise; the caller can keep its draft and offer retry.
        const next = persistLocal(listed);
        commitLocal(next);
      }
    },
    [remote, uid, childId, name, scope, lsKey, persistLocal, commitLocal]
  );

  const remove = useCallback(
    async (id: string, options?: ChildWriteOptions) => {
      if (scopeRef.current !== scope) throw new Error("The active child changed");
      if (remote && db && uid) {
        const write = deleteDoc(doc(db, colPath(uid), id));
        trackPendingWrite(write);
        if (options?.awaitServer) await write;
        else await settleOrQueue(write, options);
        if (scopeRef.current !== scope) throw new Error("The active child changed");
      } else {
        const next = persistLocal(itemsRef.current.filter(item => item.id !== id));
        commitLocal(next);
      }
    },
    [remote, uid, childId, name, scope, lsKey, persistLocal, commitLocal]
  );

  const replaceAll = useCallback(
    async (next: T[]) => {
      if (scopeRef.current !== scope) throw new Error("The active child changed");
      if (remote && db && uid) {
        const colRef = collection(db, colPath(uid));
        const batch = writeBatch(db);
        next.forEach((it) => batch.set(doc(colRef, it.id), it as Record<string, unknown>));
        await batch.commit();
      } else {
        const kept = persistLocal(next);
        commitLocal(kept);
      }
    },
    [remote, uid, childId, name, scope, lsKey, persistLocal, commitLocal]
  );

  const isCurrent = useCallback(() => {
    if (scopeRef.current !== scope || storedReceipt !== receiptRef.current || !loaded || error || !confirmed) return false;
    if (remote) return true;
    // Same-tab sandbox writes emit no storage event. Check the existing store
    // without accepting malformed data or writing a cached fallback back to it.
    try { return sameLocalHistoryRows(items, localStorage.getItem(lsKey) || "[]"); }
    catch { return false; }
  }, [scope, storedReceipt, loaded, error, confirmed, remote, items, lsKey]);

  const transact = useCallback(
    async <R,>(id: string, fn: TransactFn<T, R>): Promise<R> => {
      if (scopeRef.current !== scope) throw new Error("The active child changed");
      if (remote && db && uid) {
        const ref = doc(db, colPath(uid), id);
        const offline = typeof navigator !== "undefined" && navigator.onLine === false;
        let result: R;
        if (offline) {
          // No transaction offline: the phone's own copy, queued like an upsert.
          const step = fn(itemsRef.current.find((r) => r.id === id));
          result = step.result;
          if (step.write) {
            const write = setDoc(ref, { ...step.write, id } as Record<string, unknown>);
            trackPendingWrite(write);
            await settleOrQueue(write);
          }
        } else {
          result = await runTransaction(db, async (tx) => {
            const snap = await tx.get(ref);
            const step = fn(snap.exists() ? ({ ...(snap.data() as object), id } as T) : undefined);
            if (step.write) tx.set(ref, { ...step.write, id } as Record<string, unknown>);
            return step.result;
          });
        }
        if (scopeRef.current !== scope) throw new Error("The active child changed");
        return result;
      }
      const { rows, result } = transactRows(readLocal(itemsRef.current), id, fn);
      if (rows) {
        localStorage.setItem(lsKey, JSON.stringify(rows));
        itemsRef.current = rows;
        setReceipt(++receiptRef.current);
        setItems(rows);
      }
      return result;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remote, uid, childId, name, scope, lsKey, readLocal]
  );

  const replaceIfCurrent = useCallback(async (before: T | null, after: T | null, options?: ConditionalOptions<T>) => {
    const changes = [{ before, after }, ...(options?.also ?? [])];
    const ids = changes.map(change => {
      const id = (change.before ?? change.after)?.id;
      if (!id || id.includes("/") || (change.after && id !== change.after.id)) throw new Error("Invalid row change");
      return id;
    });
    if (new Set(ids).size !== ids.length) throw new Error("Repeated row change");
    const valid = () => scopeRef.current === scope && !!childId && (options?.valid?.() ?? true);
    if (!valid()) return false;
    const matches = (current: T | undefined, i: number) => {
      const expected = changes[i].before;
      return expected === null ? !current : !!current && sameLocalHistoryRows([current], JSON.stringify([expected]));
    };
    if (remote && db && uid) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("Connection required");
      const refs = ids.map(id => doc(db!, colPath(uid), id));
      const changed = await runTransaction(db, async tx => {
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        if (!valid() || !snapshots.every((snap, i) => matches(snap.exists() ? { ...snap.data(), id: ids[i] } as T : undefined, i))) return false;
        changes.forEach(({ after }, i) => {
          if (after) tx.set(refs[i], after as Record<string, unknown>);
          else tx.delete(refs[i]);
        });
        return true;
      });
      if (scopeRef.current !== scope) throw new Error("The active child changed");
      return changed;
    }

    // In the offline demo, one storage write commits all rows. Read inside
    // the lock so two tabs cannot both accept the version they first saw.
    const local = () => {
      if (!valid()) return false;
      const rows: T[] = JSON.parse(localStorage.getItem(lsKey) ?? "[]");
      if (!Array.isArray(rows)) throw new Error("Invalid collection");
      if (!ids.every((id, i) => matches(rows.find(row => row.id === id), i))) {
        commitLocal(rows);
        return false;
      }
      const next = rows.filter(row => !ids.includes(row.id));
      for (const { after } of changes) if (after) next.unshift(after);
      const kept = persistLocal(next);
      commitLocal(kept);
      if (name === "actionLoops") sandboxActionChanges.dispatchEvent(new Event(lsKey));
      return changes.every(({ after }) => !after || sameLocalHistoryRows(kept.filter(r => r.id === after.id), JSON.stringify([after])));
    };
    return typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request(lsKey, local) : local();
  }, [scope, childId, remote, uid, name, lsKey, commitLocal, persistLocal]);

  const ownerUid = remote ? uid : undefined; // A2-03: the account the rows belong to
  return { items, loaded, error, remote, upsert, remove, replaceAll, transact, replaceIfCurrent, confirmed, isCurrent, ownerUid };
}
