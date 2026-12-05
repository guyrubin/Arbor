/**
 * A2-03 — the client's storage seam for the account homes (lib/scopeHomes.ts
 * holds the model): Firestore when signed in, this device's localStorage in
 * the sandbox.
 */
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { ACCOUNT_SCOPED_COLLECTIONS, SCOPE_MIGRATIONS_COLLECTION, type Row } from "./scopeHomes";

export * from "./scopeHomes";

/* ── storage seam ───────────────────────────────────────────────────────── */

const remoteActive = (uid?: string | null): uid is string => firebaseEnabled && !!db && !!uid && uid !== "local-sandbox";

/** Sandbox key of an account home's collection (useAccountCollection writes the same key). */
export const accountHomeKey = (name: string): string => `arbor.${name}.@${ACCOUNT_SCOPED_COLLECTIONS[name]?.home ?? "household"}`;
/** Sandbox key of the migration marker. */
export const migrationMarkerKey = (name: string): string => `arbor.scopeMigrations.${name}`;

const readJsonArray = (key: string): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** The children already carried forward into `name`'s home. */
export async function readMigrated(uid: string | null | undefined, name: string): Promise<string[]> {
  if (remoteActive(uid)) {
    const snap = await getDoc(doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, name));
    const children = snap.exists() ? (snap.data() as { children?: unknown }).children : [];
    return Array.isArray(children) ? children.filter((c): c is string => typeof c === "string") : [];
  }
  return readJsonArray(migrationMarkerKey(name)).filter((c): c is string => typeof c === "string");
}

export async function writeMigrated(uid: string | null | undefined, name: string, children: readonly string[]): Promise<void> {
  const unique = [...new Set(children)].sort();
  if (remoteActive(uid)) {
    await setDoc(doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, name), { children: unique, at: new Date().toISOString() });
    return;
  }
  localStorage.setItem(migrationMarkerKey(name), JSON.stringify(unique));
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
