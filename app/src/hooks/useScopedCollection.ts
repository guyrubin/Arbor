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
import { useChildCollection, type ChildCollection, type ChildWriteOptions, type CollectionOpts } from "./useChildCollection";
import type { DepartedAdults } from "../lib/familyPlan/model";
import { ACCOUNT_HOME_PREFIX, ACCOUNT_SCOPED_COLLECTIONS, HOUSEHOLD_PLAN_COLLECTION, adoptStoredMarker, carryWrite, changedAtOf, dropCarriedChild, healDepartedRows, healHouseholdRows, homeFirst, householdRowForWrite, isErased, readErased, readLegacyRowsChecked, readMarker, readSandboxHousehold, sandboxCarryDecision, sandboxRowsWithoutErased, watchChildProfile, watchDeparted, watchErased, writeMarker, type ErasedChildren, type LegacyRows, type Row, type ScopeMarker } from "../lib/scopeMigration";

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

  // A2-10: one live listener on the owner's erase record, shared by every mounted household
  // reader; this reader holds the record it last received (null until the first answer).
  const [erasedLive, setErasedLive] = useState<ErasedChildren | null>(null);
  useEffect(() => {
    setErasedLive(null);
    return household && uid ? watchErased(uid, setErasedLive) : undefined;
  }, [household, uid]);

  // A2-10 review rounds 3-4: signed in, whether a child the live record names is living is read
  // from its profile doc, never from this device's in-memory profile list. That list is a one-shot
  // read (ProfileContext) and can be wrong both ways: a device open when another device erased the
  // child still lists it, and the erasing device drops the child from its list even when the
  // profile delete failed (and while profiles load, the list is only the active or demo child).
  // So every child the record names is watched live (watchChildProfile, those children only) and
  // counts as living until its profile is known to be gone, listed or not: a profile whose delete
  // failed keeps its dates and the parent's new dates for it on every device, and once the
  // profile goes this device's writes drop the child and its heal takes it off.
  const recordKids = household && uid && erasedLive ? Object.keys(erasedLive).filter((c) => isErased(erasedLive, c)).sort().join("|") : "";
  const [profileGone, setProfileGone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!uid || !recordKids) return;
    const stops = recordKids.split("|").map((c) => watchChildProfile(uid, c, (exists) => {
      const k = `${uid}\u0000${c}`;
      setProfileGone((g) => (g[k] === !exists ? g : { ...g, [k]: !exists }));
    }));
    return () => { for (const stop of stops) stop(); };
  }, [uid, recordKids]);
  const livingKids = useMemo(() => {
    if (!uid) return kids;
    const all = [...new Set([...kids, ...(recordKids ? recordKids.split("|") : [])])];
    return all.filter((c) => !profileGone[`${uid}\u0000${c}`]);
  }, [uid, kids, recordKids, profileGone]);

  // A2-10 self-heal: a device that had not yet received the erase record (or an older build) can
  // write an erased child's id back onto a shared date. A reader holding both the live record and
  // the household rows takes it off again: signed in, each such date is rewritten in a
  // transaction that re-reads the date and the record (healHouseholdRows; at most once per date
  // and write time per session; the date keeps its updatedAt). On this device, when the rows this
  // reader holds name an erased child, the rows STORED now (not this reader's copy, which may be
  // older than another reader's edits: each sandbox reader loads storage once) are written back
  // through replaceAll, which applies the device's erase record as it persists
  // (sandboxRowsWithoutErased) in the same synchronous step as the read, and become this reader's
  // rows. Rows naming no erased child are never touched, nor is a living child (`livingKids`;
  // erasedUnlisted): signed in, one whose profile doc is not known to be gone, whatever this
  // device's profile list says; on this device, one its profile list names. A profile whose
  // delete failed, or an erase cut short before the profile went, keeps its dates until the
  // profile is gone.
  const { items: homeItems, replaceAll } = col;

  // H05 S3: the owner's departed-adults record, live (one listener per owner). Every household
  // write drops those adults (householdRowForWrite reads it), and a row a stale device wrote with
  // one of them again is healed here, as an erased child is.
  const [departedLive, setDepartedLive] = useState<DepartedAdults | null>(null);
  useEffect(() => {
    setDepartedLive(null);
    return household && uid ? watchDeparted(uid, setDepartedLive) : undefined;
  }, [household, uid]);
  useEffect(() => {
    if (!household || !enabled || !loaded || error || !uid || !departedLive) return;
    void healDepartedRows<T>(uid, name, homeItems, departedLive);
  }, [household, enabled, loaded, error, uid, name, homeItems, departedLive]);
  useEffect(() => {
    if (!household || !enabled || !loaded || error) return;
    if (uid) {
      if (erasedLive) void healHouseholdRows<T>(uid, name, homeItems, erasedLive, livingKids);
      return;
    }
    if (col.remote || sandboxRowsWithoutErased(homeItems) === homeItems) return;
    const stored = readSandboxHousehold<T>(name);
    if (stored) void replaceAll(stored).catch(() => { /* storage unavailable: the next read tries again */ });
  }, [household, enabled, loaded, error, uid, col.remote, name, homeItems, erasedLive, replaceAll, livingKids]);

  // A2-10: a signed-in household write (the owner's edits and new dates, Care's visit sync) drops
  // the children in the erase record this device holds now, except a living child (`livingKids`: signed in,
  // its profile is not known to be gone; householdRowForWrite: its new dates are stored), and then goes
  // the ordinary way (col.upsert: shown at once, kept on this phone offline, its receipts and the
  // active-scope check). A row left naming no child is not written. Nothing is refused or resent:
  // a write from a device that has not yet received the record is healed by the next reader.
  const colUpsert = col.upsert;
  const upsertHousehold = useCallback(async (item: T, options?: ChildWriteOptions) => {
    if (!household || !uid) return colUpsert(item, options);
    const kept = householdRowForWrite<T>(uid, item, livingKids);
    if (!kept) return;
    return colUpsert(kept, options);
  }, [household, uid, colUpsert, livingKids]);

  // Main's row transact (V15 CC-03) writes past the erase-record filter above, so the household
  // refuses it until a caller needs it; no caller does today (A2-10 merge review).
  const colTransact = col.transact;
  const transact = useCallback(<R,>(id: string, fn: Parameters<typeof colTransact<R>>[1]): Promise<R> =>
    household ? Promise.reject(new Error("Household rows are written through upsert, which applies the erase record")) : colTransact(id, fn),
  [household, colTransact]);

  const ready = col.loaded && (!enabled || !!current);
  const replace = col.replaceIfCurrent;
  const replaceIfCurrent = useCallback<ChildCollection<T>["replaceIfCurrent"]>((before, after, options) => {
    if (!household) return replace(before, after, options);
    // Week may only update an existing, migrated household row. Check the
    // erase/departure filters again inside every Firestore retry, including Undo.
    if (!before || !after || options?.also?.length || !ready || !col.confirmed || col.error) return Promise.resolve(false);
    return replace(before, after, { valid: () => {
      if (options?.valid?.() === false) return false;
      const kept = uid ? householdRowForWrite<T>(uid, after, livingKids) : sandboxRowsWithoutErased([after])[0];
      return !!kept && JSON.stringify(kept) === JSON.stringify(after);
    } });
  }, [household, ready, col.confirmed, col.error, uid, livingKids, replace]);
  return { ...col, upsert: upsertHousehold, transact, replaceIfCurrent, items: merged.rows, loaded: ready, confirmed: col.confirmed && ready, homeLoaded: col.loaded, homeConfirmed: col.confirmed };
}
