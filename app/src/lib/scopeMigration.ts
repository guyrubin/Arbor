/**
 * A2-03 — the client's storage seam for the account homes (lib/scopeHomes.ts
 * holds the model): Firestore when signed in, this device's localStorage in
 * the sandbox.
 */
import { collection, doc, getDoc, getDocs, onSnapshot, runTransaction, serverTimestamp } from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";
import { defaultChildProfile } from "../initialData";
import { DEPARTED_ADULTS_DOC, parseDeparted, withoutDeparted, type DepartedAdults } from "./familyPlan/model";
import { ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, accountHomeKey, addErased, changedAtOf, erasedRecordAt, erasedUnlisted, householdAfterChildErase, isErased, mergeMarkers, parseErased, parseMarker, pruneErased, resolveCarryWrite, rowsWithoutErased, serializeMarker, withoutErased, type CarryDecision, type CarryOp, type ErasedChildren, type Row, type ScopeMarker } from "./scopeHomes";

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

/** Sandbox key of the device's profile list (ProfileContext LS_PROFILES). */
const SANDBOX_PROFILES_KEY = "arbor.children";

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

// Unlike the display reader, a read-modify-write must never treat damaged
// history as empty. Preserve every sibling marker or leave this sink pending.
function readSandboxEraseHistoryForWrite(): ErasedChildren {
  const raw = localStorage.getItem(migrationErasedKey);
  if (raw === null) return {};
  const invalid = () => new Error("sandbox child erase history unreadable");
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw invalid(); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const parsed = parseErased(value);
  for (const [id, stamp] of Object.entries(value)) {
    if (!Object.hasOwn(parsed, id) || typeof stamp !== "string" || parsed[id] !== stamp ||
        !Number.isFinite(Date.parse(stamp)) || new Date(stamp).toISOString() !== stamp) throw invalid();
  }
  return parsed;
}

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
  const erased = readSandboxErased();
  if (Object.keys(erased).length === 0) return rows;
  // A child this device lists again is living, whatever the record says: the built-in demo child
  // comes straight back under its fixed id once erased (an empty list reads as [demo child],
  // ProfileContext readLocalProfiles), and a profile whose delete failed is still shown. Its new
  // dates are kept, as on main; the erase's own household rewrite has already taken the old ones off.
  return rowsWithoutErased(rows, erasedUnlisted(erased, sandboxListedChildIds()));
}

/** The child ids this device's profile list names now, as ProfileContext reads it (an empty or unreadable list is the demo child). */
function sandboxListedChildIds(): string[] {
  const ids = readJsonArray(SANDBOX_PROFILES_KEY)
    .map((p) => (p && typeof p === "object" ? (p as { id?: unknown }).id : undefined))
    .filter((id): id is string => typeof id === "string");
  return ids.length ? ids : [defaultChildProfile.id];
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
  const expected = JSON.stringify(addErased(readSandboxEraseHistoryForWrite(), childId, nowIso, listed));
  localStorage.setItem(migrationErasedKey, expected);
  // A silently refused write must not allow an erase receipt to claim that the
  // stale-carry barrier was recorded. The caller keeps the household sink pending.
  if (localStorage.getItem(migrationErasedKey) !== expected) {
    throw new Error("sandbox child erase record write not verified");
  }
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
      // H05 S3: and the departed-adults record: a carried or merged old copy never brings back
      // an adult who left the household (the household plan only).
      const departedSnap = name === HOUSEHOLD_PLAN_COLLECTION ? await tx.get(departedRef(uid)) : null;
      const current = snap.exists() ? ({ ...(snap.data() as object), id } as T) : null;
      let d = resolveCarryWrite(op, current, changedAt, merge, parseErased(erasedSnap.exists() ? erasedSnap.data() : null), from);
      if (d.action === "set" && departedSnap) d = { ...d, row: withoutDeparted(d.row as T, parseDeparted(departedSnap.exists() ? departedSnap.data() : null)) };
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
 * kept on this phone offline). Nothing a parent edits is refused. A write from a device that has
 * not yet received the record (or an older build) can briefly put the erased child's id back on a
 * shared date; the next up-to-date reader takes it off again (healHouseholdRows, the self-heal).
 */
type LiveErased = { erased: ErasedChildren; received: boolean; refs: number; stop: () => void; subscribers: Set<(erased: ErasedChildren) => void> };
const liveErased = new Map<string, LiveErased>();

/**
 * Start (or join) the owner's live erase-record listener. Returns the leave function. `onChange`
 * is told the record each time it arrives (at once when this device already holds it).
 */
export function watchErased(uid: string, onChange?: (erased: ErasedChildren) => void): () => void {
  if (!remoteActive(uid)) return () => {};
  let entry = liveErased.get(uid);
  if (entry) entry.refs += 1;
  else {
    const fresh: LiveErased = { erased: {}, received: false, refs: 1, stop: () => {}, subscribers: new Set() };
    liveErased.set(uid, fresh);
    entry = fresh;
    // A listener error keeps the last record it received.
    fresh.stop = onSnapshot(erasedRef(uid), (snap) => {
      fresh.erased = parseErased(snap.exists() ? snap.data() : null);
      fresh.received = true;
      for (const s of [...fresh.subscribers]) s(fresh.erased);
    }, () => {});
  }
  const held = entry;
  if (onChange) {
    held.subscribers.add(onChange);
    if (held.received) onChange(held.erased);
  }
  let left = false;
  return () => {
    if (left) return;
    left = true;
    if (onChange) held.subscribers.delete(onChange);
    held.refs -= 1;
    if (held.refs > 0) return;
    held.stop();
    if (liveErased.get(uid) === held) liveErased.delete(uid);
  };
}

/**
 * A2-10 review round 3: whether the owner's profile of `childId` exists, live. Signed in, the
 * profile list a reader is given is read once (ProfileContext), so a device open when another
 * device erased the child still lists it; a child the erase record names counts as listed
 * (living) only while its profile doc exists. `onChange(false)` only on a server answer: a cache
 * answer or an unreadable doc says nothing (the child stays living, as before). Metadata changes
 * are listened to, so a cache "missing" answer is followed by the server's confirmation.
 */
export function watchChildProfile(uid: string, childId: string, onChange: (exists: boolean) => void): () => void {
  if (!remoteActive(uid)) return () => {};
  // includeMetadataChanges (review round 5): with the persistent cache, a later listener on a
  // profile already known gone gets a cache answer first; the server's confirmation changes only
  // the sync state, which the SDK raises only with this option. Without it, "gone" never arrives.
  return onSnapshot(doc(db!, `users/${uid}/children`, childId), { includeMetadataChanges: true }, (snap) => {
    const fromCache = snap.metadata?.fromCache === true;
    if (snap.exists()) onChange(true);
    else if (!fromCache) onChange(false);
  }, () => {});
}

/** A2-10 review round 3: the household rows this device stores NOW (null when nothing readable is stored). */
export function readSandboxHousehold<T extends Row>(name: string): T[] | null {
  try {
    const raw = localStorage.getItem(accountHomeKey(name));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

/** The erase record this device holds now for `uid` (live listener; empty before its first answer). */
export function knownErased(uid: string): ErasedChildren {
  return liveErased.get(uid)?.erased ?? {};
}

/**
 * A household row as a signed-in non-carry write may send it: erased children (live record)
 * dropped from childIds; null when it named only erased children (the write is then skipped).
 * A child the writer's profile list still names (`listed`) is living and kept (erasedUnlisted),
 * as in the sandbox (sandboxRowsWithoutErased): the parent's new dates for it are stored.
 */
export function householdRowForWrite<T extends Row>(uid: string, row: T, listed?: readonly string[] | null): T | null {
  const kept = withoutErased(row, erasedUnlisted(knownErased(uid), listed));
  // H05 S3: and without an adult who left the household (the live departed record): an Undo,
  // an Ask sheet or an edit made from an older copy never writes them back.
  return kept ? withoutDeparted(kept, knownDeparted(uid)) : kept;
}

/* ── H05 S3: the departed-adults record (lib/familyPlan/model.ts withoutDeparted) ─────────── */

const departedRef = (uid: string) => doc(db!, `users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}`, DEPARTED_ADULTS_DOC);
type LiveDeparted = { record: DepartedAdults; received: boolean; refs: number; stop: () => void; subscribers: Set<(record: DepartedAdults) => void> };
const liveDeparted = new Map<string, LiveDeparted>();

/** Start (or join) the owner's live departed-adults listener (one per owner, shared). Returns the leave function. */
export function watchDeparted(uid: string, onChange?: (record: DepartedAdults) => void): () => void {
  if (!remoteActive(uid)) return () => {};
  let entry = liveDeparted.get(uid);
  if (entry) entry.refs += 1;
  else {
    const fresh: LiveDeparted = { record: {}, received: false, refs: 1, stop: () => {}, subscribers: new Set() };
    liveDeparted.set(uid, fresh);
    entry = fresh;
    fresh.stop = onSnapshot(departedRef(uid), (snap) => {
      fresh.record = parseDeparted(snap.exists() ? snap.data() : null);
      fresh.received = true;
      for (const s of [...fresh.subscribers]) s(fresh.record);
    }, () => {});
  }
  const held = entry;
  if (onChange) {
    held.subscribers.add(onChange);
    if (held.received) onChange(held.record);
  }
  let left = false;
  return () => {
    if (left) return;
    left = true;
    if (onChange) held.subscribers.delete(onChange);
    held.refs -= 1;
    if (held.refs > 0) return;
    held.stop();
    if (liveDeparted.get(uid) === held) liveDeparted.delete(uid);
  };
}

/** The departed record this device holds now for `uid` (empty before its first answer). */
export function knownDeparted(uid: string): DepartedAdults {
  return liveDeparted.get(uid)?.record ?? {};
}

/** Each departed heal this session, by account, collection, row and write time (never loops). */
const departedHealed = new Set<string>();

/**
 * H05 S3 self-heal: a reader holding the live departed record rewrites each household row that
 * names a departed adult again (a stale device's write), in a transaction that re-reads the row
 * and the record. At most once per (row, write time) per session; a failure or "nothing to do"
 * is forgotten so a later read tries again. Returns the ids it rewrote.
 */
export async function healDepartedRows<T extends Row>(uid: string, name: string, rows: readonly T[], record: Readonly<DepartedAdults>): Promise<string[]> {
  if (!remoteActive(uid) || Object.keys(record).length === 0) return [];
  const changedAt = changedAtOf(name);
  const done: string[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || withoutDeparted(row, record) === row) continue;
    const key = `${uid}\u0000${name}\u0000${row.id}\u0000${changedAt(row) ?? ""}`;
    if (departedHealed.has(key)) continue;
    departedHealed.add(key);
    try {
      const ref = doc(db!, `users/${uid}/${name}`, row.id);
      const wrote = await runTransaction(db!, async (tx) => {
        const snap = await tx.get(ref);
        const recordSnap = await tx.get(departedRef(uid));
        if (!snap.exists()) return false;
        const stored = { ...(snap.data() as object), id: row.id } as T;
        const kept = withoutDeparted(stored, parseDeparted(recordSnap.exists() ? recordSnap.data() : null));
        if (kept === stored) return false;
        tx.set(ref, kept as Record<string, unknown>);
        return true;
      });
      if (wrote) done.push(row.id); else departedHealed.delete(key);
    } catch {
      departedHealed.delete(key);
    }
  }
  return done;
}

/** Tests only: forget this session's departed heals. */
export function _resetDepartedHeals(): void {
  departedHealed.clear();
}

/**
 * A2-10 self-heal, one household date: against the date AND the erase record as they stand now
 * (one transaction that re-reads both, so a parent's edit or another device's heal that lands
 * meanwhile re-runs it): every child the record names comes off the date's childIds; the date goes
 * when it named erased children only (they were its only sources: it is an erased child's own
 * date); otherwise it stays for the living children. Nothing else changes: the date keeps its
 * write time (updatedAt), as the erase's own rewrite does (householdAfterChildErase), so a carry
 * ledger entry still matches it (homeFirst rule C) and a carry's version guard reads it as the
 * same write. A date naming no erased child (already healed, edited since, or no record) is left
 * as it is: "none", no write. A child the reader's profile list still names (`listed`) is living
 * (erasedUnlisted): it is never healed off a date, and a date naming it is never removed.
 */
export async function healHouseholdDate(uid: string, name: string, id: string, listed?: readonly string[] | null): Promise<"rewritten" | "removed" | "none"> {
  const ref = doc(db!, `users/${uid}/${name}`, id);
  return runTransaction(db!, async (tx) => {
    const snap = await tx.get(ref);
    const erasedSnap = await tx.get(erasedRef(uid));
    if (!snap.exists()) return "none" as const;
    const row = { ...(snap.data() as object), id } as Row;
    const kept = withoutErased(row, erasedUnlisted(parseErased(erasedSnap.exists() ? erasedSnap.data() : null), listed));
    if (kept === row) return "none" as const;
    if (!kept) { tx.delete(ref); return "removed" as const; }
    tx.set(ref, kept as Record<string, unknown>);
    return "rewritten" as const;
  });
}

/** At most this many heals of one date per session: a writer that keeps putting an erased child back (an older build) is not chased forever. */
export const HEALS_PER_DATE = 3;
/** Each heal this session, by account, collection, date, the date's write time and the erased children it named (and a count per date). */
const healed = new Set<string>();
const healsPerDate = new Map<string, number>();

/**
 * A2-10 self-heal: a signed-in household reader holding the live erase record (`erased`) and the
 * household rows (`rows`) heals every row whose childIds names an erased child (healHouseholdDate).
 * Rows naming no erased child are never touched, nor is a child the reader's profile list still
 * names (`listed`: living, erasedUnlisted). Each (row id, updatedAt, erased children it names) is
 * healed at most once per session (and one date at most HEALS_PER_DATE times), so the heal never
 * loops: its own write keeps the same (id, updatedAt) and names none of those children, while a
 * child erased later (its own household rewrite not reached) makes a new key and is healed off the
 * same date too; the carry never adds an erased child back (resolveCarryWrite
 * reads the record in its transaction), and a second device's heal of the same date re-reads it
 * and finds nothing to do. A heal that fails (offline, unreachable) or finds nothing to do on the
 * server ("none": the reader's row may be its own write still in flight) is forgotten, so a later
 * read tries again; a "none" writes nothing, so it starts no snapshot of its own. Returns the ids it healed.
 */
export async function healHouseholdRows<T extends Row>(uid: string, name: string, rows: readonly T[], erasedRecord: Readonly<ErasedChildren>, listed?: readonly string[] | null): Promise<string[]> {
  const erased = erasedUnlisted(erasedRecord, listed);
  if (!remoteActive(uid) || Object.keys(erased).length === 0) return [];
  const changedAt = changedAtOf(name);
  const due: Array<{ id: string; date: string; version: string }> = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || withoutErased(row, erased) === row) continue;
    const date = `${uid}\u0000${name}\u0000${row.id}`;
    const named = ((row as { childIds?: unknown }).childIds as unknown[]).filter((c): c is string => typeof c === "string" && isErased(erased, c));
    const version = `${date}\u0000${changedAt(row) ?? ""}\u0000${[...new Set(named)].sort().join("\u0000")}`;
    if (healed.has(version) || (healsPerDate.get(date) ?? 0) >= HEALS_PER_DATE) continue;
    healed.add(version);
    healsPerDate.set(date, (healsPerDate.get(date) ?? 0) + 1);
    due.push({ id: row.id, date, version });
  }
  const done: string[] = [];
  for (const { id, date, version } of due) {
    const forget = () => {
      healed.delete(version);
      healsPerDate.set(date, Math.max(0, (healsPerDate.get(date) ?? 1) - 1));
    };
    try {
      // "none": the server copy the transaction read names no erased child, so nothing was
      // healed. This reader may hold a write the server has not got yet (this device's own
      // pending edit, shown at once): forgotten, so the snapshot that confirms it is healed.
      if ((await healHouseholdDate(uid, name, id, listed)) !== "none") done.push(id);
      else forget();
    } catch {
      forget();
    }
  }
  return done;
}

/** Tests only: forget this session's heals. */
export function _resetHouseholdHeals(): void {
  healed.clear();
  healsPerDate.clear();
}

/**
 * A child's erase on one household date, against the date as it stands now (one transaction that
 * re-reads it): the child is taken off what is stored when the write lands, and the date goes only
 * when that stored copy names no one else, so a co-parent's answer or the owner's edit made after
 * the erase read the household is never replaced by the earlier copy. Returns what it did.
 *
 * A2-10 (review 3): the erase record is read in the same transaction and EVERY child it names
 * comes off the date too, not only `childId`: a date naming two erased children (two siblings
 * erased, one erase's household write failed or both ran at once) is written naming neither, and
 * the date goes when no living child is left on it. Another erased child the erasing device's
 * profile list still names (`listed`: its profile delete failed) is living and stays on the date
 * (erasedUnlisted); `childId` itself always comes off.
 */
export async function eraseChildFromHouseholdDate(uid: string, name: string, id: string, childId: string, listed?: readonly string[] | null): Promise<"rewritten" | "removed" | "none"> {
  const ref = doc(db!, `users/${uid}/${name}`, id);
  return runTransaction(db!, async (tx) => {
    const snap = await tx.get(ref);
    // Unreadable record: only `childId` comes off, as before (the write is no worse than that).
    let erased: ErasedChildren = {};
    try {
      const erasedSnap = await tx.get(erasedRef(uid));
      erased = erasedUnlisted(parseErased(erasedSnap.exists() ? erasedSnap.data() : null), listed?.filter((c) => c !== childId));
    } catch { erased = {}; }
    if (!snap.exists()) return "none" as const;
    const { rewrite, remove } = householdAfterChildErase([{ ...(snap.data() as object), id } as Row & { childIds?: unknown }], childId);
    const kept = rewrite.length ? withoutErased(rewrite[0], erased) : null;
    if (remove.length || (rewrite.length && !kept)) { tx.delete(ref); return "removed" as const; }
    if (kept) { tx.set(ref, kept as Record<string, unknown>); return "rewritten" as const; }
    return "none" as const;
  });
}
