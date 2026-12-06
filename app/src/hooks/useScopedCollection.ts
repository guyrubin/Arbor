/**
 * A2-03 (household scope) — a collection above the child, read new home first
 * with a lazy copy-forward from the old per-child rows (lib/scopeMigration.ts).
 *
 * Writes go to the new home only. Until every child's old rows are carried
 * forward, the reader shows the new home's rows plus the old rows of each child
 * not yet carried; once the new home's read is confirmed, those old rows are
 * written into it and the children are recorded in the marker with a
 * watermark. A carried child's old rows are still read, and a LATE one (written
 * after the watermark, e.g. by an older cached client) is shown and carried the
 * same way, so no write to the old home is lost and none is carried twice
 * (lib/scopeHomes.ts). Nothing old is deleted.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { reportSyncError } from "../lib/syncStore";
import { useChildCollection, type ChildCollection, type ChildWriteOptions, type CollectionOpts } from "./useChildCollection";
import { ACCOUNT_HOME_PREFIX, ACCOUNT_SCOPED_COLLECTIONS, HOUSEHOLD_PLAN_COLLECTION, adoptStoredMarker, carryWrite, changedAtOf, dropCarriedChild, homeFirst, isErased, readErased, readLegacyRowsChecked, readMarker, sandboxCarryDecision, householdRowForWrite, sandboxRowsWithoutErased, watchErased, withoutErased, writeMarker, type ErasedChildren, type LegacyRows, type Row, type ScopeMarker } from "../lib/scopeMigration";

/**
 * A2-03: the two homes above the child. `household` holds what the family shares (the
 * family plan's dates); `parent` holds the parent's own things (saved reads, read marks).
 * Both live directly under the account, users/{uid}/<name> (sandbox: `arbor.<name>.@<home>`),
 * so a child switch never moves them and account deletion's recursive delete of users/{uid}
 * removes them. It rides useChildCollection with an account home id, so every receipt,
 * offline and sync-banner behaviour is the same one.
 */
export type AccountHome = "household" | "parent";

export function useAccountCollection<T extends Row>(home: AccountHome, name: string, opts?: CollectionOpts<T> & { enabled?: boolean }): ChildCollection<T> {
  return useChildCollection<T>(opts?.enabled === false ? "" : `${ACCOUNT_HOME_PREFIX}${home}`, name, opts);
}

/** One copy-forward per account and collection at a time, across every mounted reader. */
const carrying = new Set<string>();

/**
 * A2-10 (review 4, made device-wide in review 5): the parent's household writes, marked per account
 * and date (`uid:name:id`). A refused write is resent only while it is still the latest write this
 * device made to that date: a later edit, delete or Undo has already said what the date should be,
 * and resending the stale row after it would bring the date back.
 *
 * "This device" is every tab of the app, not one JavaScript context: Firestore runs with multi-tab
 * persistence (lib/firebase.ts), so the tabs share one write queue, and a refusal comes back to the
 * tab that made the write. Each write therefore stores a token unique to it in localStorage, which
 * every tab of the origin reads synchronously (`arbor.householdWrite.<uid>:<name>:<id>`; a date id,
 * never child data); a write is superseded once that key holds another write's token. Last set
 * wins, so two tabs never need to agree on a counter. Where localStorage cannot be written (storage
 * off or full) the write falls back to this tab's own record, the narrower guarantee.
 */
const householdWrites = new Map<string, string>();
const HOUSEHOLD_WRITE_PREFIX = "arbor.householdWrite.";
const thisTab = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
let householdWriteCount = 0;
function sharedStore(): Storage | null {
  try { return typeof globalThis.localStorage === "undefined" ? null : globalThis.localStorage; } catch { return null; }
}
/** Marks a household write to one date as the device's latest; returns the check that it still is. */
function markHouseholdWrite(key: string): () => boolean {
  householdWriteCount += 1;
  const token = `${thisTab}:${householdWriteCount}`;
  householdWrites.set(key, token);
  let shared = false;
  try { const store = sharedStore(); if (store) { store.setItem(HOUSEHOLD_WRITE_PREFIX + key, token); shared = true; } } catch { shared = false; }
  return () => {
    if (householdWrites.get(key) !== token) return true;
    if (!shared) return false;
    try { const stored = sharedStore()?.getItem(HOUSEHOLD_WRITE_PREFIX + key); return stored != null && stored !== token; } catch { return false; }
  };
}

export interface ScopedOptions<T extends Row> {
  orderByField?: string;
  orderDir?: "asc" | "desc";
  max?: number;
  trackConfirmation?: boolean;
  enabled?: boolean;
  /** Between two children's old rows with one id: true when `other` should replace `kept`. */
  prefer?: (kept: T, other: T) => boolean;
  /** Mark an old row with the child it came from (household dates name their children). */
  stamp?: (row: T, childId: string) => T;
  /** Make a newer old row and the household row it meets one row (household dates: lib/familyPlan/model.ts mergeDateWrites). */
  merge?: (a: T, b: T) => T;
}

/** `loaded`/`confirmed` wait for the fallback read too; `homeLoaded`/`homeConfirmed` are the new home's own read. */
export type ScopedCollection<T extends Row> = ChildCollection<T> & { homeLoaded: boolean; homeConfirmed: boolean };

export function useScopedCollection<T extends Row>(name: string, childIds: readonly string[], opts: ScopedOptions<T> = {}): ScopedCollection<T> {
  const spec = ACCOUNT_SCOPED_COLLECTIONS[name];
  if (!spec) throw new Error(`Unregistered account-scoped collection: ${name}`);
  const home: AccountHome = spec.home;
  const enabled = opts.enabled ?? true;
  const household = name === HOUSEHOLD_PLAN_COLLECTION;
  const col = useAccountCollection<T>(home, name, {
    orderByField: opts.orderByField, orderDir: opts.orderDir, max: opts.max, trackConfirmation: opts.trackConfirmation, enabled,
    // A2-10: every sandbox write of the household re-reads the erase record as it persists.
    ...(household ? { sandboxRows: sandboxRowsWithoutErased as (rows: T[]) => T[] } : {}),
  });
  const uid = col.remote ? col.ownerUid ?? null : null;
  const kids = useMemo(() => [...new Set(childIds.filter(Boolean))], [childIds.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = `${col.remote ? uid : "local"}:${name}:${kids.join("|")}`;
  const [legacy, setLegacy] = useState<{ key: string; marker: ScopeMarker; rows: LegacyRows<T>[]; complete: string[] } | null>(null);
  // Bumped after each carry: the old rows are read again under the stored marker (adoptStoredMarker).
  const [reread, setReread] = useState(0);
  // prefer, stamp and merge are module-level functions in every caller (stable across renders).
  const { prefer, stamp, merge } = opts;

  // The fallback read: the marker, then the old rows of every child (a carried child's for late writes).
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void (async () => {
      let marker: ScopeMarker = { children: [], carriedAt: {} };
      try { marker = await readMarker(uid, name); } catch { marker = { children: [], carriedAt: {} }; }
      // A2-10: an erased child a stale profile list still names is not read at all: its old rows
      // are neither shown nor carried, and their absence is never read as a delete (C) of the
      // parent's own rows. (A carry racing the erase is caught again at write time: carryWrite.)
      let erased: ErasedChildren = {};
      try { erased = await readErased(uid); } catch { erased = {}; }
      const rows: LegacyRows<T>[] = [];
      const complete: string[] = [];
      for (const childId of kids) {
        if (isErased(erased, childId)) continue;
        try {
          const read = await readLegacyRowsChecked<T>(uid, childId, spec.legacy);
          rows.push({ childId, rows: read.rows });
          if (read.complete) complete.push(childId);
        } catch { /* unreadable now: not carried, so the next read tries again */ }
      }
      if (live) setLegacy({ key, marker, rows, complete });
    })();
    return () => { live = false; };
  }, [key, enabled, reread]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = legacy && legacy.key === key ? legacy : null;
  const changedAt = useMemo(() => changedAtOf(name) as (row: T) => string | undefined, [name]);
  const merged = useMemo(
    () => homeFirst<T>(col.items, current?.rows ?? [], current?.marker.children ?? [], {
      prefer, stamp, merge, changedAt, carriedAt: current?.marker.carriedAt, sources: current?.marker.sources,
      // Deletions are read only once the household's own read is confirmed (never from a cached snapshot).
      complete: col.confirmed && !col.error ? current?.complete : [],
      dropChild: dropCarriedChild,
    }),
    [col.items, col.confirmed, col.error, current, prefer, stamp, merge, changedAt],
  );

  // The copy-forward, once the new home's read is confirmed (never from a cache or error snapshot).
  const { upsert, remove, loaded, error, confirmed } = col;
  // Not signed in, a carry write is decided against the rows this device holds at that moment.
  // (A stable holder from useState, refreshed each render, works as a ref.)
  const [homeRows] = useState(() => ({ current: col.items }));
  homeRows.current = col.items;
  useEffect(() => {
    if (!enabled || !current || !loaded || error || !confirmed) return;
    if (merged.children.length === 0 && merged.copyForward.length === 0 && merged.remove.length === 0 && Object.keys(merged.watermarks).length === 0 && Object.keys(merged.ledger).length === 0) return;
    const lock = key;
    if (carrying.has(lock)) return;
    carrying.add(lock);
    const { ops, children, watermarks, ledger, from } = merged;
    void (async () => {
      try {
        // Each copy-forward, C rewrite and C removal is applied against the household row as it
        // stands when the write lands (carryWrite: a transaction that re-reads it), never from this
        // snapshot: a co-parent's answer or the owner's own action made while the carry runs is
        // merged with or kept, never replaced by the stale copy.
        for (const op of ops) {
          const id = op.kind === "put" ? op.row.id : op.id;
          const localRow = (rid: string) => homeRows.current.find((r) => r.id === rid) ?? null;
          if (!uid) {
            // Sandbox (A2-10): decided against the erase record and written in ONE synchronous step
            // (no await between the decision and the upsert's localStorage write).
            const decision = sandboxCarryDecision<T>(name, op, merge, localRow, from?.[id]);
            if (decision.action === "set") await upsert(decision.row, { awaitServer: true });
            else if (decision.action === "delete") await remove(id, { awaitServer: true });
            continue;
          }
          const { decision, applied } = await carryWrite<T>(uid, name, op, merge, localRow, from?.[id]);
          if (applied) continue;
          if (decision.action === "set") await upsert(decision.row, { awaitServer: true });
          else if (decision.action === "delete") await remove(id, { awaitServer: true });
        }
        // The marker last: a failed copy leaves the watermark where it was, so the next read carries again.
        // writeMarker merges with the stored marker (B), so a stale read never drops a child or a watermark.
        const sources: NonNullable<ScopeMarker["sources"]> = {};
        for (const [c, entries] of Object.entries({ ...(current.marker.sources ?? {}) })) sources[c] = { ...entries };
        for (const [c, entries] of Object.entries(ledger)) sources[c] = { ...(sources[c] ?? {}), ...entries };
        const marker: ScopeMarker = {
          children: [...new Set([...current.marker.children, ...children])],
          carriedAt: { ...current.marker.carriedAt, ...watermarks },
          ...(Object.keys(sources).length ? { sources } : {}),
        };
        const stored = await writeMarker(uid, name, marker);
        // The stored marker may name old rows this snapshot never saw: no deletion is read from
        // the old snapshot under it, and the old rows are read again (adoptStoredMarker).
        setLegacy((l) => (l && l.key === lock ? adoptStoredMarker(l, stored) : l));
        setReread((n) => n + 1);
      } catch {
        /* the old rows stay readable; the next confirmed read carries them again */
      } finally {
        carrying.delete(lock);
      }
    })();
  }, [enabled, current, loaded, error, confirmed, merged, key, uid, name, upsert, remove, merge]);

  // A2-10: one live listener on the owner's erase record, shared by every mounted household reader.
  useEffect(() => (household && uid ? watchErased(uid) : undefined), [household, uid]);

  // A2-10: a signed-in household write (the owner's edits and new dates, Care's visit sync) drops
  // the children in the erase record this device holds now (householdRowForWrite) and then goes
  // the ordinary way (col.upsert: shown at once, kept on this phone offline, its receipts and the
  // active-scope check). A row left naming no child is not written. A write from a device that has
  // not yet received the record is refused by firestore.rules and rolled back by the SDK.
  //
  // A2-10 (review 3): that refusal must not cost the parent their edit for the living children (a
  // date edit or prep tick queued offline while a sibling on the date was erased elsewhere). When
  // the write is refused, in time or after it was kept on this phone (onLateRejection), the erase
  // record is read again; if it names a child the row still names, the same edit is sent once more
  // without that child (an ordinary write again, never a transaction). A row naming only erased
  // children has nothing of a living child's to keep. A refusal for any other reason, or a resend
  // that cannot be made, rejects in time or raises the sync banner after the receipt, never silent.
  //
  // A2-10 (review 4): the resend is a full write of the row as it was edited, issued only once the
  // refusal arrives, after any write the parent queued behind it has landed. So it is made only
  // while the refused write is still the latest this device made to that date, in any of its tabs
  // (markHouseholdWrite, review 5):
  // after a later edit, delete or Undo of the date, the refused edit is superseded and dropped
  // without a resend and without the banner (the later write stands, and reports its own refusal).
  // A write from another device is not ordered against it: the refused edit was always going to
  // land after it (last write wins, as for any edit made offline), and the resend keeps that order.
  const colUpsert = col.upsert;
  const colRemove = col.remove;
  const upsertHousehold = useCallback(async (item: T, options?: ChildWriteOptions) => {
    if (!household || !uid) return colUpsert(item, options);
    const kept = householdRowForWrite<T>(uid, item);
    if (!kept) return;
    const writeKey = `${uid}:${name}:${kept.id}`;
    const superseded = markHouseholdWrite(writeKey);
    const banner = () => reportSyncError(`${name}:write`, `${ACCOUNT_HOME_PREFIX}${home}`);
    const { onLateRejection: callerLate, ...rest } = options ?? {};
    /** true: the edit is kept (resent without the erased children, nothing living to keep, or superseded by a later write). */
    const resend = async (): Promise<boolean> => {
      if (superseded()) return true;
      const erasedNow = await readErased(uid);
      if (superseded()) return true;
      const again = withoutErased(kept, erasedNow);
      if (again === kept) return false;
      if (again) await colUpsert(again, { ...rest, onLateRejection: (err) => { banner(); callerLate?.(err); } });
      return true;
    };
    const late = (err: unknown) => {
      void resend().then((ok) => { if (!ok) { banner(); callerLate?.(err); } }, () => { banner(); callerLate?.(err); });
    };
    try {
      await colUpsert(kept, { ...rest, onLateRejection: late });
    } catch (err) {
      let ok = false;
      try { ok = await resend(); } catch { ok = false; }
      if (!ok) throw err;
    }
  }, [household, uid, colUpsert, name, home]);

  // A2-10 (review 4): a signed-in household delete is marked too (in every tab, review 5), so an earlier refused edit of
  // the same date is never resent after it (the parent's delete or Undo stands).
  const removeHousehold = useCallback(async (id: string, options?: ChildWriteOptions) => {
    if (household && uid) markHouseholdWrite(`${uid}:${name}:${id}`);
    return colRemove(id, options);
  }, [household, uid, colRemove, name]);

  const ready = col.loaded && (!enabled || !!current);
  return { ...col, upsert: upsertHousehold, remove: removeHousehold, items: merged.rows, loaded: ready, confirmed: col.confirmed && ready, homeLoaded: col.loaded, homeConfirmed: col.confirmed };
}
