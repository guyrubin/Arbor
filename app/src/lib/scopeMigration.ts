/**
 * A2-03 — the client's storage seam for the account homes (lib/scopeHomes.ts
 * holds the model): Firestore when signed in, this device's localStorage in
 * the sandbox.
 */
import { collection, doc, getDoc, getDocs, runTransaction } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { SCOPE_MIGRATIONS_COLLECTION, accountHomeKey, mergeMarkers, parseMarker, serializeMarker, type Row, type ScopeMarker } from "./scopeHomes";

export * from "./scopeHomes";

/* ── storage seam ───────────────────────────────────────────────────────── */

const remoteActive = (uid?: string | null): uid is string => firebaseEnabled && !!db && !!uid && uid !== "local-sandbox";

/** Sandbox key of the migration marker (the carried child ids). */
export const migrationMarkerKey = (name: string): string => `arbor.scopeMigrations.${name}`;
/** Sandbox key of the marker's per-child watermarks (child id → ISO time). */
export const migrationWatermarkKey = (name: string): string => `arbor.scopeMigrations.${name}.carriedAt`;
/** Sandbox key of the marker's carry ledger (child id → old row id → write time). */
export const migrationSourcesKey = (name: string): string => `arbor.scopeMigrations.${name}.sources`;

const readJson = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
};

const readJsonArray = (key: string): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** The marker: the children already carried forward into `name`'s home, each one's watermark and ledger. */
export async function readMarker(uid: string | null | undefined, name: string): Promise<ScopeMarker> {
  if (remoteActive(uid)) {
    const snap = await getDoc(doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, name));
    return parseMarker(snap.exists() ? snap.data() : null);
  }
  return readSandboxMarker(name);
}

const readSandboxMarker = (name: string): ScopeMarker =>
  parseMarker(readJsonArray(migrationMarkerKey(name)), readJson(migrationWatermarkKey(name)), readJson(migrationSourcesKey(name)));

/**
 * B: record a carry MONOTONICALLY. The marker this writer read may be stale (another tab or
 * device carried meanwhile), so the write never replaces the stored one: inside one transaction
 * (sandbox: one synchronous read-modify-write) it is merged with what is stored now (mergeMarkers:
 * union of children, later watermark per child, union of ledgers). Returns the stored result.
 */
export async function writeMarker(uid: string | null | undefined, name: string, marker: ScopeMarker): Promise<ScopeMarker> {
  if (remoteActive(uid)) {
    const ref = doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, name);
    return runTransaction(db!, async (tx) => {
      const snap = await tx.get(ref);
      const merged = mergeMarkers(parseMarker(snap.exists() ? snap.data() : null), marker);
      tx.set(ref, serializeMarker(merged, new Date().toISOString()));
      return merged;
    });
  }
  const merged = mergeMarkers(readSandboxMarker(name), marker);
  const stored = serializeMarker(merged, "");
  localStorage.setItem(migrationMarkerKey(name), JSON.stringify(stored.children));
  localStorage.setItem(migrationWatermarkKey(name), JSON.stringify(stored.carriedAt));
  if (Object.keys(stored.sources).length) localStorage.setItem(migrationSourcesKey(name), JSON.stringify(stored.sources));
  return merged;
}

/** One child's old rows of `legacyName` (Firestore when signed in, this device otherwise). */
export async function readLegacyRows<T extends Row>(uid: string | null | undefined, childId: string, legacyName: string): Promise<T[]> {
  return (await readLegacyRowsChecked<T>(uid, childId, legacyName)).rows;
}

/**
 * The same read, saying whether it is COMPLETE: every old row as the server holds it now (never a
 * cache served offline). Only a complete read may extend a carry ledger or read a missing row as
 * deleted (lib/scopeHomes.ts homeFirst `complete`).
 */
export async function readLegacyRowsChecked<T extends Row>(uid: string | null | undefined, childId: string, legacyName: string): Promise<{ rows: T[]; complete: boolean }> {
  if (remoteActive(uid)) {
    const snap = await getDocs(collection(db!, `users/${uid}/children/${childId}/${legacyName}`));
    return { rows: snap.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T), complete: !snap.metadata?.fromCache };
  }
  const rows = readJsonArray(`arbor.${legacyName}.${childId}`).filter((r): r is T => !!r && typeof r === "object" && typeof (r as Row).id === "string");
  return { rows, complete: true };
}

/** Every row of an account home, for the export (Firestore when signed in, this device otherwise). */
export async function readAccountHome(uid: string | null | undefined, name: string): Promise<unknown[]> {
  if (remoteActive(uid)) {
    const snap = await getDocs(collection(db!, `users/${uid}/${name}`));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return readJsonArray(accountHomeKey(name));
}
