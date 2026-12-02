/**
 * H31 (works offline) — how fresh this phone's data is, for honest labels:
 * when the server last answered ("As of 14:02"), and how many writes are kept
 * on this phone waiting for the server ("3 changes … will sync").
 *
 * A plain module singleton beside lib/syncStore (same shape: subscribe +
 * reference-stable snapshot for useSyncExternalStore). The time is kept in
 * the device key `arbor.lastSyncedAt` (registered in lib/childDataSinks): a
 * number only, no child record.
 */
export const LAST_SYNCED_KEY = "arbor.lastSyncedAt";

export type FreshnessSnapshot = {
  /** When this phone last had data from the server (ms), or null. */
  lastSyncedAt: number | null;
  /** Writes kept on this phone the server has not confirmed yet. */
  pending: number;
};

function readLastSynced(): number | null {
  try {
    const n = Number(typeof localStorage === "undefined" ? NaN : localStorage.getItem(LAST_SYNCED_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

let lastSyncedAt: number | null = readLastSynced();
let pending = 0;
let snapshot: FreshnessSnapshot = { lastSyncedAt, pending };
const listeners = new Set<() => void>();

function emit(): void {
  snapshot = { lastSyncedAt, pending };
  listeners.forEach((l) => {
    try {
      l();
    } catch {
      /* a broken listener must never break the store */
    }
  });
}

export const getFreshnessSnapshot = (): FreshnessSnapshot => snapshot;

export function subscribeFreshness(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The server answered (a snapshot not from the phone's cache). Emits only when
 * the minute shown would change, so a busy listener does not re-render the
 * shell on every snapshot.
 */
export function markSynced(at: number = Date.now()): void {
  if (!Number.isFinite(at) || at <= 0) return;
  if (lastSyncedAt !== null && at <= lastSyncedAt) return;
  const sameMinute = lastSyncedAt !== null && Math.floor(at / 60_000) === Math.floor(lastSyncedAt / 60_000);
  lastSyncedAt = at;
  try {
    localStorage.setItem(LAST_SYNCED_KEY, String(at));
  } catch {
    /* private mode: the time still shows for this session */
  }
  if (!sameMinute) emit();
}

/**
 * A write kept on this phone: counted until the server confirms or refuses
 * it. The write's own outcome is untouched; a confirmation is also a sync.
 */
export function trackPendingWrite(write: Promise<unknown>): void {
  pending += 1;
  emit();
  const done = (ok: boolean) => {
    pending = Math.max(0, pending - 1);
    if (ok) markSynced();
    emit();
  };
  write.then(() => done(true), () => done(false));
}

/** Test-only. */
export function __resetFreshnessForTests(): void {
  lastSyncedAt = null;
  pending = 0;
  snapshot = { lastSyncedAt, pending };
  listeners.clear();
}
