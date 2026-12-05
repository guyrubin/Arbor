/**
 * A2-03 — the client's storage seam for the account homes (lib/scopeHomes.ts
 * holds the model): Firestore when signed in, this device's localStorage in
 * the sandbox.
 */
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { SCOPE_MIGRATIONS_COLLECTION, accountHomeKey, parseMarker, type Row, type ScopeMarker } from "./scopeHomes";

export * from "./scopeHomes";

/* ── storage seam ───────────────────────────────────────────────────────── */

const remoteActive = (uid?: string | null): uid is string => firebaseEnabled && !!db && !!uid && uid !== "local-sandbox";

/** Sandbox key of the migration marker (the carried child ids). */
export const migrationMarkerKey = (name: string): string => `arbor.scopeMigrations.${name}`;
/** Sandbox key of the marker's per-child watermarks (child id → ISO time). */
export const migrationWatermarkKey = (name: string): string => `arbor.scopeMigrations.${name}.carriedAt`;

const readJsonArray = (key: string): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** The marker: the children already carried forward into `name`'s home, and each one's watermark. */
export async function readMarker(uid: string | null | undefined, name: string): Promise<ScopeMarker> {
  if (remoteActive(uid)) {
    const snap = await getDoc(doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, name));
    return parseMarker(snap.exists() ? snap.data() : null);
  }
  let watermarks: unknown = null;
  try { watermarks = JSON.parse(localStorage.getItem(migrationWatermarkKey(name)) || "null"); } catch { watermarks = null; }
  return parseMarker(readJsonArray(migrationMarkerKey(name)), watermarks);
}

export async function writeMarker(uid: string | null | undefined, name: string, marker: ScopeMarker): Promise<void> {
  const unique = [...new Set(marker.children)].sort();
  const carriedAt: Record<string, string> = {};
  for (const c of unique) if (typeof marker.carriedAt[c] === "string") carriedAt[c] = marker.carriedAt[c];
  if (remoteActive(uid)) {
    await setDoc(doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, name), { children: unique, carriedAt, at: new Date().toISOString() });
    return;
  }
  localStorage.setItem(migrationMarkerKey(name), JSON.stringify(unique));
  localStorage.setItem(migrationWatermarkKey(name), JSON.stringify(carriedAt));
}

/** One child's old rows of `legacyName` (Firestore when signed in, this device otherwise). */
export async function readLegacyRows<T extends Row>(uid: string | null | undefined, childId: string, legacyName: string): Promise<T[]> {
  if (remoteActive(uid)) {
    const snap = await getDocs(collection(db!, `users/${uid}/children/${childId}/${legacyName}`));
    return snap.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T);
  }
  return readJsonArray(`arbor.${legacyName}.${childId}`).filter((r): r is T => !!r && typeof r === "object" && typeof (r as Row).id === "string");
}

/** Every row of an account home, for the export (Firestore when signed in, this device otherwise). */
export async function readAccountHome(uid: string | null | undefined, name: string): Promise<unknown[]> {
  if (remoteActive(uid)) {
    const snap = await getDocs(collection(db!, `users/${uid}/${name}`));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return readJsonArray(accountHomeKey(name));
}
