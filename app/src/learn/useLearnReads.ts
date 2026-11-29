/**
 * B-PLAY-20: the parent's Learn reads for the active child, synced.
 *
 * Reads and writes the registered `learnReads` child collection through
 * `useChildCollection` — Firestore when signed in (the SDK's persistent cache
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
import { useChildCollection } from "../hooks/useChildCollection";
import { clearLearnReadLedger, markLearnCardRead, MAX_TRACKED_READS, readLearnReadIds } from "./learnReadState";
import { LEARN_READS, learnReadIdsFromRows, learnReadMigrationRows, learnReadRow, mergeLearnReadIds, type LearnRead } from "./learnReads";

/** One lift per child scope at a time, across every mounted reader. */
const lifting = new Set<string>();

export interface LearnReads {
  /** Card ids the parent opened for this child, most recent first. */
  readIds: string[];
  /** Record an open of `cardId` (moves it to the front). */
  markRead: (cardId: string) => void;
}

export function useLearnReads(childId: string): LearnReads {
  const col = useChildCollection<LearnRead>(childId, LEARN_READS, {
    orderByField: "readAt",
    orderDir: "desc",
    max: MAX_TRACKED_READS,
    trackConfirmation: true,
  });
  const [device, setDevice] = useState<{ childId: string; ids: string[] }>(() => ({ childId, ids: readLearnReadIds(childId) }));
  const deviceIds = device.childId === childId ? device.ids : readLearnReadIds(childId);
  useEffect(() => { setDevice({ childId, ids: readLearnReadIds(childId) }); }, [childId]);

  const syncedIds = useMemo(() => learnReadIdsFromRows(col.items), [col.items]);
  const readIds = useMemo(() => mergeLearnReadIds(syncedIds, deviceIds), [syncedIds, deviceIds]);

  const { upsert, loaded, error, confirmed, remote } = col;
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
