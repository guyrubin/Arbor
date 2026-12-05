/**
 * A2-03 (household scope) — a collection above the child, read new home first
 * with a lazy copy-forward from the old per-child rows (lib/scopeMigration.ts).
 *
 * Writes go to the new home only. Until every child's old rows are carried
 * forward, the reader shows the new home's rows plus the old rows of each child
 * not yet carried; once the new home's read is confirmed, those old rows are
 * written into it and the children are recorded in the marker, so later reads
 * never fall back for them again. Nothing old is deleted.
 */
import { useEffect, useMemo, useState } from "react";
import { useChildCollection, type ChildCollection, type CollectionOpts } from "./useChildCollection";
import { ACCOUNT_HOME_PREFIX, ACCOUNT_SCOPED_COLLECTIONS, homeFirst, readLegacyRows, readMigrated, writeMigrated, type LegacyRows, type Row } from "../lib/scopeMigration";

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
}

/** `loaded`/`confirmed` wait for the fallback read too; `homeLoaded`/`homeConfirmed` are the new home's own read. */
export type ScopedCollection<T extends Row> = ChildCollection<T> & { homeLoaded: boolean; homeConfirmed: boolean };

export function useScopedCollection<T extends Row>(name: string, childIds: readonly string[], opts: ScopedOptions<T> = {}): ScopedCollection<T> {
  const spec = ACCOUNT_SCOPED_COLLECTIONS[name];
  if (!spec) throw new Error(`Unregistered account-scoped collection: ${name}`);
  const home: AccountHome = spec.home;
  const enabled = opts.enabled ?? true;
  const col = useAccountCollection<T>(home, name, {
    orderByField: opts.orderByField, orderDir: opts.orderDir, max: opts.max, trackConfirmation: opts.trackConfirmation, enabled,
  });
  const uid = col.remote ? col.ownerUid ?? null : null;
  const kids = useMemo(() => [...new Set(childIds.filter(Boolean))], [childIds.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = `${col.remote ? uid : "local"}:${name}:${kids.join("|")}`;
  const [legacy, setLegacy] = useState<{ key: string; migrated: string[]; rows: LegacyRows<T>[] } | null>(null);
  // `prefer` and `stamp` are module-level functions in every caller (stable across renders).
  const { prefer, stamp } = opts;

  // The fallback read: the marker, then the old rows of each child not yet carried.
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void (async () => {
      let migrated: string[] = [];
      try { migrated = await readMigrated(uid, name); } catch { migrated = []; }
      const rows: LegacyRows<T>[] = [];
      for (const childId of kids) {
        if (migrated.includes(childId)) continue;
        try { rows.push({ childId, rows: await readLegacyRows<T>(uid, childId, spec.legacy) }); }
        catch { /* unreadable now: not carried, so the next read tries again */ }
      }
      if (live) setLegacy({ key, migrated, rows });
    })();
    return () => { live = false; };
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = legacy && legacy.key === key ? legacy : null;
  const merged = useMemo(
    () => homeFirst<T>(col.items, current?.rows ?? [], current?.migrated ?? [], { prefer, stamp }),
    [col.items, current, prefer, stamp],
  );

  // The copy-forward, once the new home's read is confirmed (never from a cache or error snapshot).
  const { upsert, loaded, error, confirmed } = col;
  useEffect(() => {
    if (!enabled || !current || !loaded || error || !confirmed || merged.children.length === 0) return;
    const lock = key;
    if (carrying.has(lock)) return;
    carrying.add(lock);
    const { copyForward, children } = merged;
    void (async () => {
      try {
        for (const row of copyForward) await upsert(row, { awaitServer: true });
        const migrated = [...current.migrated, ...children];
        await writeMigrated(uid, name, migrated);
        setLegacy((l) => (l && l.key === lock ? { key: lock, migrated, rows: [] } : l));
      } catch {
        /* the old rows stay readable; the next confirmed read carries them again */
      } finally {
        carrying.delete(lock);
      }
    })();
  }, [enabled, current, loaded, error, confirmed, merged, key, uid, name, upsert]);

  const ready = col.loaded && (!enabled || !!current);
  return { ...col, items: merged.rows, loaded: ready, confirmed: col.confirmed && ready, homeLoaded: col.loaded, homeConfirmed: col.confirmed };
}
