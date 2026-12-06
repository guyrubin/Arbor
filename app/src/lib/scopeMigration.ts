/**
 * A2-03 — the client's storage seam for the account homes (lib/scopeHomes.ts
 * holds the model): Firestore when signed in, this device's localStorage in
 * the sandbox.
 */
import { collection, doc, getDoc, getDocs, onSnapshot, runTransaction, serverTimestamp, type Firestore } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { ERASED_CHILDREN_DOC, SCOPE_MIGRATIONS_COLLECTION, accountHomeKey, addErased, changedAtOf, erasedRecordAt, householdAfterChildErase, mergeMarkers, parseErased, parseMarker, pruneErased, resolveCarryWrite, rowsWithoutErased, serializeMarker, withoutErased, type CarryDecision, type CarryOp, type ErasedChildren, type Row, type ScopeMarker } from "./scopeHomes";

export * from "./scopeHomes";

/* ── storage seam ───────────────────────────────────────────────────────── */

const remoteActive = (uid?: string | null): uid is string => firebaseEnabled && !!db && !!uid && uid !== "local-sandbox";

/** Sandbox key of the migration marker (the carried child ids). */
export const migrationMarkerKey = (name: string): string => `arbor.scopeMigrations.${name}`;
/** Sandbox key of the marker's per-child watermarks (child id → ISO time). */
export const migrationWatermarkKey = (name: string): string => `arbor.scopeMigrations.${name}.carriedAt`;
/** Sandbox key of the marker's carry ledger (child id → old row id → write time). */
export const migrationSourcesKey = (name: string): string => `arbor.scopeMigrations.${name}.sources`;
/** Sandbox key of the erase record (erased child id → erase time; scopeHomes ERASED_CHILDREN_DOC). */
export const migrationErasedKey = "arbor.scopeMigrations.erased";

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

const erasedRef = (uid: string) => doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, ERASED_CHILDREN_DOC);
const readSandboxErased = (): ErasedChildren => parseErased(readJson(migrationErasedKey));

/** The erase record (Firestore when signed in, this device otherwise). A reader skips these children (useScopedCollection). */
export async function readErased(uid: string | null | undefined): Promise<ErasedChildren> {
  if (remoteActive(uid)) {
    const snap = await getDoc(erasedRef(uid));
    return parseErased(snap.exists() ? snap.data() : null);
  }
  return readSandboxErased();
}

/**
 * A2-10: this device's household rows as they may be stored NOW, read against the device's erase
 * record at the moment of the write (rowsWithoutErased). useChildCollection runs it inside every
 * sandbox write of the household home (upsert, remove, replaceAll and the mirror effect), in the
 * same synchronous step as localStorage.setItem, so no stale list or decision puts an erased
 * child back, whatever was decided before.
 */
export function sandboxRowsWithoutErased<T extends Row>(rows: T[]): T[] {
  return rowsWithoutErased(rows, readSandboxErased());
}

const writeSandboxMarker = (name: string, marker: ScopeMarker): void => {
  const stored = serializeMarker(marker, "");
  localStorage.setItem(migrationMarkerKey(name), JSON.stringify(stored.children));
  localStorage.setItem(migrationWatermarkKey(name), JSON.stringify(stored.carriedAt));
  if (Object.keys(stored.sources).length) localStorage.setItem(migrationSourcesKey(name), JSON.stringify(stored.sources));
  else localStorage.removeItem(migrationSourcesKey(name));
};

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
  writeSandboxMarker(name, merged);
  return merged;
}

/**
 * A2-03 erase race: record a child's erase BEFORE the erase reads the household (childData.ts).
 * One transaction (sandbox: one synchronous read-modify-write) adds the child to the erase record
 * (scopeHomes ERASED_CHILDREN_DOC). Every carry write reads the record in its own transaction
 * (carryWrite), so a carry computed before the erase that lands after it can neither put the
 * child back on a shared date nor recreate the child's own date; a carry that committed first is
 * already in the household the erase reads next.
 *
 * The carry markers are left as they are: the erased child stays carried, with its watermark and
 * ledger. A reader that still lists the child (another tab or device open during the erase, or a
 * profile whose delete failed) then sees it as carried and settles; a marker without it would
 * read as "not yet carried" on every read, and each carry's marker write would strip it again,
 * without end. The ledger also keeps an old row that survived the erase handled (oldRowHandled),
 * so phone alerts and the server's household reads never use it.
 *
 * `nowIso` stamps the sandbox record only (one device, one clock); signed in, the server's time
 * stamps every entry and the record, and the prune reads only server times (scopeHomes pruneErased).
 * `listed` is the child ids the erasing device reads in the profile list (A2-10): an entry whose
 * child is still listed (its profile delete failed) is never pruned; null (the list could not be
 * read) prunes nothing; omitted, the 30-day rule alone applies.
 */
export async function recordChildErase(uid: string | null | undefined, childId: string, nowIso = new Date().toISOString(), listed?: readonly string[] | null): Promise<void> {
  if (remoteActive(uid)) {
    await runTransaction(db!, async (tx) => {
      const eRef = erasedRef(uid);
      const erasedSnap = await tx.get(eRef);
      const data = erasedSnap.exists() ? erasedSnap.data() : null;
      // Server time only: the new entry and the record's `at` are stamped by the server, and the
      // prune runs against the record's stored `at`, never this device's clock (pruneErased).
      // A device clock weeks slow or fast can neither expire another erase's entry nor have its
      // own entry expired early, so a carry in flight never finds the child gone from the record.
      const kept = pruneErased(parseErased(data), erasedRecordAt(data), listed);
      tx.set(eRef, { children: { ...kept, [childId]: serverTimestamp() }, at: serverTimestamp() });
    });
    return;
  }
  localStorage.setItem(migrationErasedKey, JSON.stringify(addErased(readSandboxErased(), childId, nowIso, listed)));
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

const opId = <T extends Row>(op: CarryOp<T>): string => (op.kind === "put" ? op.row.id : op.id);

/**
 * One carry write (copy-forward, C rewrite or C removal), applied against the household row as it
 * stands when the write lands, never blindly from the carry's snapshot: signed in, inside one
 * transaction that re-reads the row (resolveCarryWrite: unchanged → as computed; changed since the
 * snapshot → merged, or skipped), so a co-parent's answer or the owner's own action that landed
 * while the carry ran is never replaced by the stale copy. Returns what was decided and whether it
 * was applied here. In the sandbox the decision is made against this device's current row and left
 * to the caller to apply (useChildCollection holds the sandbox state the write must go through);
 * useScopedCollection decides with sandboxCarryDecision and writes in the same synchronous step,
 * and the household's sandbox writes re-check the erase record as they persist
 * (sandboxRowsWithoutErased), so an erase between a decision and its write is still honoured.
 * `from` is the op's provenance (HomeFirst.from; resolveCarryWrite).
 */
export async function carryWrite<T extends Row>(
  uid: string | null | undefined,
  name: string,
  op: CarryOp<T>,
  merge?: (a: T, b: T) => T,
  /** Not signed in: the row as this device's collection holds it now (default: its stored copy). */
  localRow?: (id: string) => T | null,
  from?: readonly string[],
): Promise<{ decision: CarryDecision<T>; applied: boolean }> {
  const changedAt = changedAtOf(name) as (row: T) => string | undefined;
  const id = opId(op);
  if (remoteActive(uid)) {
    const ref = doc(db!, `users/${uid}/${name}`, id);
    const decision = await runTransaction(db!, async (tx) => {
      const snap = await tx.get(ref);
      // The erase record, read in the same transaction: an erase that commits before this write
      // makes it re-run, so the carry always sees an erase that ran before it lands.
      const erasedSnap = await tx.get(erasedRef(uid));
      const current = snap.exists() ? ({ ...(snap.data() as object), id } as T) : null;
      const d = resolveCarryWrite(op, current, changedAt, merge, parseErased(erasedSnap.exists() ? erasedSnap.data() : null), from);
      if (d.action === "set") tx.set(ref, d.row as Record<string, unknown>);
      else if (d.action === "delete") tx.delete(ref);
      return d;
    });
    return { decision, applied: true };
  }
  return { decision: sandboxCarryDecision(name, op, merge, localRow, from), applied: false };
}

/**
 * The sandbox carry decision, synchronously: against this device's current row and its erase
 * record as they are at this moment. The caller writes it before yielding (useScopedCollection),
 * so the decision and its write are one step: no erase can run between them.
 */
export function sandboxCarryDecision<T extends Row>(
  name: string,
  op: CarryOp<T>,
  merge?: (a: T, b: T) => T,
  localRow?: (id: string) => T | null,
  from?: readonly string[],
): CarryDecision<T> {
  const changedAt = changedAtOf(name) as (row: T) => string | undefined;
  const id = opId(op);
  const current = localRow ? localRow(id) : (readJsonArray(accountHomeKey(name)).find((r) => !!r && typeof r === "object" && (r as Row).id === id) as T | undefined) ?? null;
  return resolveCarryWrite(op, current, changedAt, merge, readSandboxErased(), from);
}

/**
 * A2-10: the erase record as this device last received it, kept current by ONE live listener per
 * signed-in owner (users/{uid}/scopeMigrations/erased), shared by every mounted household reader
 * (watchErased counts them; the last one to leave stops it). A household write that is not a
 * carry (the owner's date edits and new dates, Care's visit sync) is filtered against it as it is
 * made (householdRowForWrite) and then goes the ordinary local-first way (setDoc: shown at once,
 * kept on this phone offline). The window this cannot close (a device that has not yet received
 * the record, or a write queued offline before it) is closed by firestore.rules: a household date
 * naming a child in the owner's erase record is refused, and the SDK rolls the local write back.
 */
type LiveErased = { erased: ErasedChildren; refs: number; stop: () => void };
const liveErased = new Map<string, LiveErased>();

/** Start (or join) the owner's live erase-record listener. Returns the leave function. */
export function watchErased(uid: string): () => void {
  if (!remoteActive(uid)) return () => {};
  let entry = liveErased.get(uid);
  if (entry) entry.refs += 1;
  else {
    const fresh: LiveErased = { erased: {}, refs: 1, stop: () => {} };
    liveErased.set(uid, fresh);
    entry = fresh;
    // A listener error keeps the last record it received; the rule still refuses an erased child.
    fresh.stop = onSnapshot(erasedRef(uid), (snap) => { fresh.erased = parseErased(snap.exists() ? snap.data() : null); }, () => {});
  }
  const held = entry;
  let left = false;
  return () => {
    if (left) return;
    left = true;
    held.refs -= 1;
    if (held.refs > 0) return;
    held.stop();
    if (liveErased.get(uid) === held) liveErased.delete(uid);
  };
}

/** The erase record this device holds now for `uid` (live listener; empty before its first answer). */
export function knownErased(uid: string): ErasedChildren {
  return liveErased.get(uid)?.erased ?? {};
}

/**
 * A household row as a signed-in non-carry write may send it: erased children (live record)
 * dropped from childIds; null when it named only erased children (the write is then skipped).
 */
export function householdRowForWrite<T extends Row>(uid: string, row: T): T | null {
  return withoutErased(row, knownErased(uid));
}

/**
 * A child's erase on one household date, against the date as it stands now (one transaction that
 * re-reads it): the child is taken off what is stored when the write lands, and the date goes only
 * when that stored copy names no one else, so a co-parent's answer or the owner's edit made after
 * the erase read the household is never replaced by the earlier copy. Returns what it did.
 *
 * A2-10 (review 3): this runs on the client, so firestore.rules applies to it (namesNoErasedChild:
 * a household date naming a child in the erase record is refused). The erase record is read in the
 * same transaction and EVERY child it names comes off the date too, not only `childId`: a date
 * naming two erased children (two siblings erased, one erase's household write failed or both ran
 * at once) is written naming neither, so neither erase is refused, and the date goes when no
 * living child is left on it. `firestore` is the app's instance unless given (the rules test).
 */
export async function eraseChildFromHouseholdDate(uid: string, name: string, id: string, childId: string, firestore: Firestore = db!): Promise<"rewritten" | "removed" | "none"> {
  const ref = doc(firestore, `users/${uid}/${name}`, id);
  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(ref);
    // Unreadable record: only `childId` comes off, as before (the write is no worse than that).
    let erased: ErasedChildren = {};
    try {
      const erasedSnap = await tx.get(doc(firestore, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, ERASED_CHILDREN_DOC));
      erased = parseErased(erasedSnap.exists() ? erasedSnap.data() : null);
    } catch { erased = {}; }
    if (!snap.exists()) return "none" as const;
    const { rewrite, remove } = householdAfterChildErase([{ ...(snap.data() as object), id } as Row & { childIds?: unknown }], childId);
    const kept = rewrite.length ? withoutErased(rewrite[0], erased) : null;
    if (remove.length || (rewrite.length && !kept)) { tx.delete(ref); return "removed" as const; }
    if (kept) { tx.set(ref, kept as Record<string, unknown>); return "rewritten" as const; }
    return "none" as const;
  });
}
