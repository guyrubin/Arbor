/**
 * learnReads — B-PLAY-20: which Learn cards the parent has opened, as a
 * registered child record instead of a device key.
 *
 * `users/{uid}/children/{childId}/learnReads/{cardId}`: one row per Learn card
 * the parent opened for this child — the card id and the time it was last
 * opened. Nothing else: no free text, no helpfulness pulse, no course progress,
 * no reflection. The parent's private course reflections stay on the device
 * (Masterclasses `arbor.masterclasses.reflection`); the "was this helpful"
 * pulse stays a device preference (learn/learnFeedback.ts). Per-child data →
 * CHILD_SUBCOLLECTIONS (export + erase); firestore.rules holds the row to
 * exactly `{ id, cardId, readAt }`.
 *
 * Purpose-scoped: the row exists so the same read shows as read on the
 * parent's other signed-in device. It records what the PARENT did; it is never
 * evidence about the child, never a score, a fraction or a streak (the
 * clinical firewall in learn/learnReadState.ts applies unchanged).
 *
 * The device ledger `arbor.learn.read.<childId>` (learn/learnReadState.ts) is
 * the pre-sync store. `learnReadMigrationRows` lifts it into this collection
 * once the collection has been read; the hook (learn/useLearnReads.ts) drops
 * the device ledger only after every lifted row is written.
 */
import { MAX_TRACKED_READS } from "./learnReadState";

export const LEARN_READS = "learnReads";

export interface LearnRead {
  /** Document id = the card id (one row per card; a re-open moves `readAt`). */
  id: string;
  cardId: string;
  /** ISO time of the latest open (`Date.prototype.toISOString`). */
  readAt: string;
}

/** A Learn catalogue card id: lowercase words joined by hyphens, ≤ 64 chars. */
const CARD_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Exactly what `toISOString` writes; firestore.rules checks the same shape. */
const READ_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export const validLearnCardId = (v: unknown): v is string => typeof v === "string" && CARD_ID.test(v);

/** The row for one open, or null for an id that is not a catalogue card id. */
export function learnReadRow(cardId: string, now: Date): LearnRead | null {
  const id = typeof cardId === "string" ? cardId.trim() : "";
  if (!validLearnCardId(id) || !Number.isFinite(now.getTime())) return null;
  return { id, cardId: id, readAt: now.toISOString() };
}

/**
 * The card ids in stored rows, most recent open first. A row the reader cannot
 * trust (wrong shape, id ≠ cardId, unparsable or future time) is skipped.
 */
export function learnReadIdsFromRows(rows: readonly unknown[] | null | undefined, nowMs: number = Date.now()): string[] {
  if (!Array.isArray(rows)) return [];
  const valid: { id: string; at: number }[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as { id?: unknown; cardId?: unknown; readAt?: unknown };
    if (!validLearnCardId(r.cardId) || (r.id !== undefined && r.id !== r.cardId)) continue;
    if (typeof r.readAt !== "string" || !READ_AT.test(r.readAt)) continue;
    const at = Date.parse(r.readAt);
    if (!Number.isFinite(at) || at > nowMs + 60_000) continue;
    valid.push({ id: r.cardId, at });
  }
  valid.sort((a, b) => b.at - a.at);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of valid) {
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    out.push(v.id);
    if (out.length >= MAX_TRACKED_READS) break;
  }
  return out;
}

/** Synced reads first, then device reads not yet lifted; no duplicates. */
export function mergeLearnReadIds(synced: readonly string[], device: readonly string[]): string[] {
  const out = [...synced];
  const seen = new Set(synced);
  for (const id of device) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(0, MAX_TRACKED_READS);
}

/**
 * The rows that lift the device ledger into the collection: one per device id
 * the collection does not hold yet. The device ledger kept no times, only the
 * order (most recent first), so the lifted rows take the migration time and
 * keep that order one millisecond apart. Ids that are not card ids are
 * dropped, never written.
 */
export function learnReadMigrationRows(deviceIds: readonly string[], syncedIds: readonly string[], now: Date): LearnRead[] {
  const held = new Set(syncedIds);
  const base = now.getTime();
  if (!Number.isFinite(base)) return [];
  const rows: LearnRead[] = [];
  for (const id of deviceIds) {
    if (held.has(id) || !validLearnCardId(id)) continue;
    held.add(id);
    const row = learnReadRow(id, new Date(base - rows.length));
    if (row) rows.push(row);
  }
  return rows;
}
