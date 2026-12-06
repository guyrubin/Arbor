/**
 * B-PLAY-20: the parent's Learn reads, synced. A2-03: they are the parent's
 * own (users/{uid}/parentLearnReads), no longer one child's.
 *
 * Reads and writes the parent's collection through `useScopedCollection`
 * (old per-child `learnReads` rows carried forward) — Firestore when signed in (the SDK's persistent cache
 * keeps a read made offline and sends it on reconnect), the device's
 * `arbor.learnReads.<childId>` key when signed out — so both memory modes
 * behave the same.
 *
 * MIGRATION: the device ledger `arbor.learn.read.<childId>` (pre-sync) stays
 * visible from the first render. Once the collection has been read and the
 * read is confirmed (not a cache or error snapshot), every device id the
 * collection lacks is written, and the device ledger is dropped only after
 * those writes are acknowledged. Offline the writes wait and the ledger stays;
 * nothing is lost either way.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useScopedCollection } from "../hooks/useScopedCollection";
import { PARENT_LEARN_READS_COLLECTION, laterRead } from "../lib/scopeMigration";
import { clearLearnReadLedger, markLearnCardRead, MAX_TRACKED_READS, readLearnReadIds } from "./learnReadState";
import { learnReadIdsFromRows, learnReadMigrationRows, learnReadRow, mergeLearnReadIds, type LearnRead } from "./learnReads";

/** One lift per child scope at a time, across every mounted reader. */
const lifting = new Set<string>();

export interface LearnReads {
  /** Card ids the parent opened for this child, most recent first. */
  readIds: string[];
  /** Record an open of `cardId` (moves it to the front). */
  markRead: (cardId: string) => void;
}

export function useLearnReads(childId: string, childIds: readonly string[] = [childId]): LearnReads {
  // A2-03: the parent's own reads (users/{uid}/parentLearnReads), read first; each child's
  // old `learnReads` rows carry forward (the later open wins a shared card).
  const col = useScopedCollection<LearnRead>(PARENT_LEARN_READS_COLLECTION, childIds, {
    orderByField: "readAt",
    orderDir: "desc",
    max: MAX_TRACKED_READS,
    trackConfirmation: true,
    prefer: laterRead,
  });
  const [device, setDevice] = useState<{ childId: string; ids: string[] }>(() => ({ childId, ids: readLearnReadIds(childId) }));
  const deviceIds = device.childId === childId ? device.ids : readLearnReadIds(childId);
  useEffect(() => { setDevice({ childId, ids: readLearnReadIds(childId) }); }, [childId]);

  const syncedIds = useMemo(() => learnReadIdsFromRows(col.items), [col.items]);
  const readIds = useMemo(() => mergeLearnReadIds(syncedIds, deviceIds), [syncedIds, deviceIds]);

  // The device ledger lifts on the parent's own read (not waiting for the old per-child fallback).
  const { upsert, homeLoaded: loaded, homeConfirmed: confirmed, error, remote } = col;
  useEffect(() => {
    if (!childId || !loaded || error || !confirmed || deviceIds.length === 0) return;
    const scope = `${remote ? "remote" : "local"}:${childId}`;
    if (lifting.has(scope)) return;
    lifting.add(scope);
    const rows = learnReadMigrationRows(deviceIds, syncedIds, new Date());
    void (async () => {
      try {
        for (const row of rows) await upsert(row, { awaitServer: true });
        clearLearnReadLedger(childId);
        setDevice((d) => (d.childId === childId ? { childId, ids: [] } : d));
      } catch {
        /* the device ledger stays; the next confirmed read lifts again */
      } finally {
        lifting.delete(scope);
      }
    })();
  }, [childId, loaded, error, confirmed, remote, deviceIds, syncedIds, upsert]);

  const markRead = useCallback((cardId: string) => {
    const row = learnReadRow(cardId, new Date());
    if (!row) return;
    upsert(row).catch(() => {
      // The collection refused the write (storage blocked, rules): keep the
      // open on this device so the shelf still shows it.
      setDevice({ childId, ids: markLearnCardRead(childId, row.cardId) });
    });
  }, [childId, upsert]);

  return { readIds, markRead };
}
