/**
 * A2-03 (household scope; SHELL-01, NOW-05, FORYOU-08) — the family plan's
 * dates move from one child to the household, and the parent's saved reads and
 * read marks move from one child to the parent.
 *
 *   household  users/{uid}/householdPlanDates/{dateId}   was users/{uid}/children/{child}/familyPlanDates
 *   parent     users/{uid}/parentSavedLearn/{cardId}     was users/{uid}/children/{child}/savedLearn
 *   parent     users/{uid}/parentLearnReads/{cardId}     was users/{uid}/children/{child}/learnReads
 *
 * The move is LAZY and never deletes: new writes go to the new home only; a
 * reader reads the new home first and falls back to the old per-child rows of
 * every child not yet carried forward, then copies those rows forward (a row
 * already in the new home wins, by id, unless the old row is a newer write of
 * it) and records the children it carried in
 * a marker (users/{uid}/scopeMigrations/{newName}). The marker also keeps,
 * per child, a watermark: the latest write time (ROW_CHANGED_AT) among that
 * child's old rows already handled. A carried child's old rows at or below
 * the watermark are never read back, so a date cancelled or a read unsaved in
 * the new home does not come back from the old one. A LATE old row (written
 * after the carry, e.g. by an older cached client during rollout) is above the
 * watermark: it is shown and copied forward when the new home lacks it or
 * holds an older write of it, and the watermark moves past it, so it is
 * carried once and never duplicated (ids key both homes). The old rows stay
 * where they are (CHILD_SUBCOLLECTIONS still exports and erases them).
 *
 * Review fixes (docs/adr/0007-household-scope-migration.md): a late old write
 * is MERGED with the household copy (the merge option), never a wholesale replace; the
 * marker is written monotonically (mergeMarkers); the marker's carry LEDGER
 * records each old row handled and its time, so a carried child's old rows are
 * judged by what changed rather than by a client clock, and an old client's
 * delete of a carried row reaches the household (homeFirst `complete`).
 *
 * The household is the account: the owner's children and the adults the owner
 * let in on a live family_workspace grant (server/householdPlan.ts reads the
 * same homes for the co-parent, the carer, the calendar feed and phone
 * alerts). Account deletion's recursive delete of users/{uid} removes every
 * home here. A child's erase removes that child from each household date that
 * names it, and the date itself when it named only that child (childData.ts).
 * Before it reads the household it records the child as erased (ERASED_CHILDREN_DOC), and every
 * carry write drops an erased child (resolveCarryWrite), so a carry computed before the erase
 * that lands after it never puts the child back (ADR 0007, F).
 *
 * Pure (no Firebase, no React): the server (server/householdPlan.ts) and the
 * client's storage seam (lib/scopeMigration.ts) share it.
 */

export const HOUSEHOLD_PLAN_COLLECTION = "householdPlanDates";
export const PARENT_SAVED_LEARN_COLLECTION = "parentSavedLearn";
export const PARENT_LEARN_READS_COLLECTION = "parentLearnReads";
/** users/{uid}/scopeMigrations/{newName}: { children: [childId…], at }. */
export const SCOPE_MIGRATIONS_COLLECTION = "scopeMigrations";

export type AccountScopedHome = "household" | "parent";

/** The prefix of an account home id passed where a child id goes (hooks/useScopedCollection.ts);
 *  a child id never starts with it. */
export const ACCOUNT_HOME_PREFIX = "@";

/** Every collection above the child, its home and the per-child collection it replaces. */
export const ACCOUNT_SCOPED_COLLECTIONS: Readonly<Record<string, { home: AccountScopedHome; legacy: string }>> = Object.freeze({
  [HOUSEHOLD_PLAN_COLLECTION]: { home: "household", legacy: "familyPlanDates" },
  [PARENT_SAVED_LEARN_COLLECTION]: { home: "parent", legacy: "savedLearn" },
  [PARENT_LEARN_READS_COLLECTION]: { home: "parent", legacy: "learnReads" },
});

/** The field each account home's row keeps its last write time in (an ISO string): what makes an old row "late". */
export const ROW_CHANGED_AT: Readonly<Record<string, string>> = Object.freeze({
  [HOUSEHOLD_PLAN_COLLECTION]: "updatedAt",
  [PARENT_SAVED_LEARN_COLLECTION]: "savedAt",
  [PARENT_LEARN_READS_COLLECTION]: "readAt",
});

/** The row's last write time under `name`'s ROW_CHANGED_AT field, when it has one. */
export function changedAtOf(name: string): (row: unknown) => string | undefined {
  const field = ROW_CHANGED_AT[name];
  return (row) => {
    const v = field && row && typeof row === "object" ? (row as Record<string, unknown>)[field] : undefined;
    return typeof v === "string" && v ? v : undefined;
  };
}

/** Sandbox key of an account home's collection (useAccountCollection writes the same key). */
export const accountHomeKey = (name: string): string => `arbor.${name}.@${ACCOUNT_SCOPED_COLLECTIONS[name]?.home ?? "household"}`;

/** A watermark above every ISO time: a carried child whose carry time is unknown reads no late rows. */
export const NO_LATE_ROWS = "\uffff";

/**
 * The carry ledger (A2-03 review, E): per carried child, every old row id the carry handled and
 * the write time (ROW_CHANGED_AT, "" when the row had none) it had then. A child with a ledger is
 * judged by it, not by the watermark: an old row whose time differs from its ledger entry, or that
 * is absent from it, was written after the carry, whatever the old client's clock said; a ledger
 * entry whose old row is gone was deleted by the old client (C). A child carried before ledgers
 * (watermark only) gains a full one on its next complete read.
 */
export type CarryLedger = Record<string, Record<string, string>>;

/** The marker: the children carried, each one's watermark, and (once written) each one's ledger. */
export interface ScopeMarker {
  children: string[];
  carriedAt: Record<string, string>;
  sources?: CarryLedger;
}

function parseLedger(raw: unknown, children: readonly string[]): CarryLedger | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: CarryLedger = {};
  for (const c of children) {
    const entries = (raw as Record<string, unknown>)[c];
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) continue;
    const ledger: Record<string, string> = {};
    for (const [id, at] of Object.entries(entries as Record<string, unknown>)) if (id && typeof at === "string") ledger[id] = at;
    out[c] = ledger;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Parse a stored marker: `{ children, at, carriedAt, sources }` (Firestore), or a bare child-id array (sandbox, before watermarks). */
export function parseMarker(data: unknown, watermarks?: unknown, sources?: unknown): ScopeMarker {
  const obj = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const rawChildren = Array.isArray(data) ? data : obj?.children;
  const children = Array.isArray(rawChildren) ? [...new Set(rawChildren.filter((c): c is string => typeof c === "string" && !!c))] : [];
  const stored = (obj?.carriedAt ?? watermarks) as unknown;
  const at = typeof obj?.at === "string" && obj.at ? obj.at : NO_LATE_ROWS;
  const carriedAt: Record<string, string> = {};
  for (const c of children) {
    const w = stored && typeof stored === "object" ? (stored as Record<string, unknown>)[c] : undefined;
    // A marker written before watermarks: its one time stands for every child it lists.
    carriedAt[c] = typeof w === "string" ? w : at;
  }
  const ledger = parseLedger(obj?.sources ?? sources, children);
  return ledger ? { children, carriedAt, sources: ledger } : { children, carriedAt };
}

/**
 * B: two writers' markers made one, monotonically: the union of carried children, each child's
 * LATER watermark, and the union of ledgers (an id both name keeps `incoming`'s time, the newer
 * observation of that old row). Whatever order two devices write in, no carried child is dropped
 * and no watermark moves back.
 */
export function mergeMarkers(stored: ScopeMarker, incoming: ScopeMarker): ScopeMarker {
  const children = [...new Set([...stored.children, ...incoming.children])].sort();
  const carriedAt: Record<string, string> = {};
  for (const c of children) {
    const a = stored.carriedAt[c];
    const b = incoming.carriedAt[c];
    const w = typeof a === "string" && typeof b === "string" ? (a > b ? a : b) : typeof a === "string" ? a : b;
    if (typeof w === "string") carriedAt[c] = w;
  }
  const sources: CarryLedger = {};
  for (const c of children) {
    const a = stored.sources?.[c];
    const b = incoming.sources?.[c];
    if (a || b) sources[c] = { ...(a ?? {}), ...(b ?? {}) };
  }
  return Object.keys(sources).length ? { children, carriedAt, sources } : { children, carriedAt };
}

/** The marker as stored in Firestore (sandbox keeps the same three parts under three keys). */
export function serializeMarker(marker: ScopeMarker, nowIso: string): { children: string[]; carriedAt: Record<string, string>; sources: CarryLedger; at: string } {
  const unique = [...new Set(marker.children)].sort();
  const carriedAt: Record<string, string> = {};
  const sources: CarryLedger = {};
  for (const c of unique) {
    if (typeof marker.carriedAt[c] === "string") carriedAt[c] = marker.carriedAt[c];
    if (marker.sources?.[c]) sources[c] = { ...marker.sources[c] };
  }
  return { children: unique, carriedAt, sources, at: nowIso };
}

/**
 * Has the carry already handled this old row (so it is never shown or carried again)? Not for a
 * child not yet carried. With the child's ledger: exactly when the row's time is the one recorded
 * (clock-independent). Without one (carried before ledgers): when its time is at or below the
 * child's watermark, or it has none.
 */
export function oldRowHandled(marker: ScopeMarker, childId: string, rowId: string, at: string | undefined): boolean {
  if (!marker.children.includes(childId)) return false;
  const ledger = marker.sources?.[childId];
  if (ledger) return Object.prototype.hasOwnProperty.call(ledger, rowId) && ledger[rowId] === (at ?? "");
  const mark = marker.carriedAt[childId] ?? NO_LATE_ROWS;
  return !at || at <= mark;
}

export type Row = { id: string };

export interface LegacyRows<T extends Row> {
  childId: string;
  rows: readonly T[];
}

export interface HomeFirst<T extends Row> {
  /** What the reader shows: the new home's rows, then the old rows not yet carried. */
  rows: T[];
  /** Old rows to copy into the new home (not already there by id), and household rows a carried deletion rewrote. */
  copyForward: T[];
  /** The children whose old rows this read covered (the marker gains them once copied). */
  children: string[];
  /** Each child's watermark after this read, where it moved (a newly carried child always has one). */
  watermarks: Record<string, string>;
  /** Ledger entries to add to the marker (only from complete reads). */
  ledger: CarryLedger;
  /** Household rows an old client deleted at their source, unchanged since the carry: delete them. */
  remove: string[];
  /**
   * The same writes (copyForward, then remove) as guarded operations: each carries the household
   * row's version (its write time, null when absent) in THIS snapshot, so the write is applied
   * against the row as it stands when it lands, never blindly over a write made since
   * (resolveCarryWrite; lib/scopeMigration.ts carryWrite runs it in a transaction).
   */
  ops: CarryOp<T>[];
  /**
   * Each op's provenance, by its row id (absent when there are no ops): the children whose old
   * rows (or whose old rows' deletion, C) the write comes from. A write whose every source child
   * is erased by the time it lands is skipped when it is a removal or a row without childIds
   * (resolveCarryWrite): an erased child's missing old rows never delete the parent's own rows
   * (A2-10); a household date is decided by the children it names (withoutErased).
   */
  from?: Record<string, string[]>;
}

/**
 * One carry write against the household row it was computed from. `expected` is that row's
 * version in the snapshot (carryVersion: its write time, "" when it has none, null when the
 * household had no row). `onlyIfUnchanged` marks a C rewrite (a carried child taken off a date),
 * which holds only while the household copy is the one the ledger recorded.
 */
export type CarryOp<T extends Row> =
  | { kind: "put"; row: T; expected: string | null; onlyIfUnchanged?: boolean }
  | { kind: "remove"; id: string; expected: string | null };

export type CarryDecision<T extends Row> = { action: "set"; row: T } | { action: "delete" } | { action: "skip" };

/**
 * A2-03 erase race: the children whose erase has run, each with its erase time
 * (users/{uid}/scopeMigrations/erased `{ children: { [childId]: at }, at }`; sandbox: arbor.scopeMigrations.erased).
 * The erase records it in one transaction BEFORE it reads the household (lib/scopeMigration.ts
 * recordChildErase), and every carry write reads it in its own transaction (carryWrite): a carry
 * computed before the erase that lands after it drops the erased child (withoutErased), and a row
 * that would then name no child is not written. A carry that commits before the record is in the
 * household before the erase reads it, so the erase takes the child off it. Kept apart from the
 * per-home markers, so a build that rewrites a marker whole never wipes it. The markers keep the
 * erased child carried (watermark and ledger): a reader that still lists it settles, and an old
 * row that survived the erase stays handled (oldRowHandled). Ids and times only;
 * an entry older than ERASE_TOMBSTONE_DAYS is dropped on the next erase (a carry is in flight for
 * seconds, not weeks).
 *
 * Signed in, every time in the record is the SERVER's (serverTimestamp on each entry and on the
 * record's `at`), and an erase prunes against the record's stored `at`, never its own clock: a
 * device whose clock is weeks off can neither stamp an entry that a correct device then reads as
 * expired, nor expire another device's entry early, so an erased child stays in the record for
 * the full window whatever the clocks say (pruneErased). An entry whose child is still listed
 * in the profiles the erasing device reads (a profile whose delete failed) is never pruned
 * (A2-10): the child can still be read, so its old rows could still be carried.
 */
export const ERASED_CHILDREN_DOC = "erased";
export const ERASE_TOMBSTONE_DAYS = 30;
export type ErasedChildren = Record<string, string>;

/**
 * A stored time as an ISO string: a string as it is, a Firestore Timestamp (anything with
 * toMillis) converted; undefined for anything else.
 */
function erasedTime(at: unknown): string | undefined {
  if (typeof at === "string") return at || undefined;
  const ms = at && typeof at === "object" && typeof (at as { toMillis?: unknown }).toMillis === "function" ? (at as { toMillis: () => number }).toMillis() : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

/** Parse the stored erase record: `{ children: { id: at } }` (Firestore, server Timestamps) or the bare map (sandbox). */
export function parseErased(data: unknown): ErasedChildren {
  const obj = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const raw = obj && obj.children && typeof obj.children === "object" && !Array.isArray(obj.children) ? (obj.children as Record<string, unknown>) : obj;
  const out: ErasedChildren = {};
  if (!raw) return out;
  for (const [id, at] of Object.entries(raw)) {
    const t = id ? erasedTime(at) : undefined;
    if (t) out[id] = t;
  }
  return out;
}

/** The stored record's own write time (`at`: the server's, signed in), undefined without one. */
export function erasedRecordAt(data: unknown): string | undefined {
  const obj = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return obj && obj.children ? erasedTime(obj.at) : undefined;
}

/**
 * The erase record without entries older than ERASE_TOMBSTONE_DAYS before `referenceIso`. Signed
 * in, the reference is the record's stored `at` (the server time of its last write) and every
 * entry is a server time, so no device clock decides what expires; without a reference nothing
 * is dropped.
 */
export function pruneErased(stored: ErasedChildren, referenceIso: string | undefined, listed?: readonly string[] | null): ErasedChildren {
  const ref = referenceIso ? Date.parse(referenceIso) : NaN;
  // `listed === null`: the profiles could not be read, so no entry is known safe to drop.
  if (!Number.isFinite(ref) || listed === null) return { ...stored };
  const keep = new Set(listed ?? []);
  const cutoff = new Date(ref - ERASE_TOMBSTONE_DAYS * 86_400_000).toISOString();
  const out: ErasedChildren = {};
  for (const [id, at] of Object.entries(stored)) if (at >= cutoff || keep.has(id)) out[id] = at;
  return out;
}

/**
 * The sandbox erase record (one device, one clock) with `childId` added at `nowIso`, entries older
 * than ERASE_TOMBSTONE_DAYS dropped unless their child is still `listed`. Signed in,
 * recordChildErase uses pruneErased against the record's server `at` and stamps the entry with
 * the server time instead.
 */
export function addErased(stored: ErasedChildren, childId: string, nowIso: string, listed?: readonly string[] | null): ErasedChildren {
  return { ...pruneErased(stored, nowIso, listed), [childId]: nowIso };
}

/** Is `childId` in the erase record? */
export const isErased = (erased: Readonly<ErasedChildren> | undefined, childId: string): boolean =>
  !!erased && Object.prototype.hasOwnProperty.call(erased, childId);

/**
 * A2-10: the erase record as a household reader or writer applies it: without the children the
 * profile list still names (`listed`). A listed child is living, whatever the record says: a
 * profile whose delete failed (or an erase cut short before the profile went) is still shown, and
 * its dates and the parent's new ones for it are kept; the record entry is never pruned while the
 * child is listed (pruneErased), so once the profile goes the child comes off again. `listed`
 * omitted or null: the record as it is. The same object when nothing is dropped.
 */
export function erasedUnlisted(erased: Readonly<ErasedChildren>, listed?: readonly string[] | null): ErasedChildren {
  if (!listed || listed.length === 0 || !listed.some((c) => isErased(erased, c))) return erased as ErasedChildren;
  const keep = new Set(listed);
  return Object.fromEntries(Object.entries(erased).filter(([id]) => !keep.has(id)));
}

/**
 * Household rows as a writer may store them once `erased` children are gone (withoutErased on
 * each; a row left naming no child is dropped). The same array when nothing changes.
 */
export function rowsWithoutErased<T extends Row>(rows: readonly T[], erased: Readonly<ErasedChildren> | undefined): T[] {
  if (!erased || Object.keys(erased).length === 0) return rows as T[];
  let changed = false;
  const out: T[] = [];
  for (const row of rows) {
    const kept = row && typeof row === "object" ? withoutErased(row, erased) : row;
    if (kept !== row) changed = true;
    if (kept) out.push(kept);
  }
  return changed ? out : (rows as T[]);
}

/**
 * A row as a carry may write it once `erased` children are gone: an erased child is dropped from
 * its childIds; null when it named children and every one is erased (the row is not written). A
 * row with no childIds (the family's date, a parent's saved read) is returned as it is.
 */
export function withoutErased<T extends Row>(row: T, erased: Readonly<ErasedChildren> | undefined): T | null {
  const ids = (row as { childIds?: unknown }).childIds;
  if (!erased || !Array.isArray(ids)) return row;
  const named = ids.filter((c): c is string => typeof c === "string");
  const rest = named.filter((c) => !isErased(erased, c));
  if (rest.length === named.length) return row;
  return rest.length ? ({ ...row, childIds: rest } as T) : null;
}

/** A household row's version for a carry guard: its write time ("" without one), null when there is no row. */
export function carryVersion<T extends Row>(row: T | null | undefined, changedAt?: (row: T) => string | undefined): string | null {
  return row ? (changedAt?.(row) ?? "") : null;
}

/**
 * What a carry write does to the household row as it stands NOW (`current`, read inside the
 * transaction). Unchanged since the snapshot (same version): the write goes as computed. Changed
 * (a co-parent's answer, the owner's own take, cancel or edit landed while the carry ran):
 *   - a removal or a C rewrite is skipped (both hold only for the copy the ledger recorded);
 *   - a row deleted since the snapshot stays deleted (the old row is never resurrected over it);
 *   - given a merge function, the carried row is merged into the current one (household dates keep every
 *     field group's latest line, so a newer answer is never replaced by the stale copy);
 *   - without one, the carried row goes only when it is a newer write than the current one.
 * Whatever is written, a child in `erased` (the erase record, read in the same transaction) is
 * dropped from it first; a row left naming no child is skipped (withoutErased).
 *
 * `from` is the op's provenance (HomeFirst.from): when every child it names is erased, a removal
 * is skipped, and so is a put of a row that names no children (a parent's saved read or read
 * mark) (A2-10): a removal read from an erased child's deleted old rows (C) never deletes the
 * parent's own saved read or read mark, nor any household date. A put of a household date (a row
 * with childIds) is decided by its children instead (withoutErased): a parent's late edit read
 * from the erased child's old row still lands on a date that names a living child, naming only
 * the living children (A2-10 review round 4), and a date naming only erased children is not
 * written.
 */
export function resolveCarryWrite<T extends Row>(
  op: CarryOp<T>,
  current: T | null,
  changedAt?: (row: T) => string | undefined,
  merge?: (a: T, b: T) => T,
  erased?: Readonly<ErasedChildren>,
  from?: readonly string[],
): CarryDecision<T> {
  const household = op.kind === "put" && Array.isArray((op.row as { childIds?: unknown }).childIds);
  if (!household && from && from.length > 0 && from.every((c) => isErased(erased, c))) return { action: "skip" };
  const d = decideCarryWrite(op, current, changedAt, merge);
  if (d.action !== "set") return d;
  // An erased child never comes back through a carry computed before its erase: neither on a
  // shared date (the version guard and the merge's union of childIds would restore it) nor as a
  // date of its own recreated from the old row the erase deleted.
  const row = withoutErased(d.row, erased);
  return row ? { action: "set", row } : { action: "skip" };
}

function decideCarryWrite<T extends Row>(
  op: CarryOp<T>,
  current: T | null,
  changedAt?: (row: T) => string | undefined,
  merge?: (a: T, b: T) => T,
): CarryDecision<T> {
  const now = carryVersion(current, changedAt);
  const unchanged = now === op.expected;
  if (op.kind === "remove") return unchanged && current ? { action: "delete" } : { action: "skip" };
  if (unchanged) return { action: "set", row: op.row };
  if (!current || op.onlyIfUnchanged) return { action: "skip" };
  if (merge) return { action: "set", row: { ...merge(current, op.row), id: op.row.id } };
  return (changedAt?.(op.row) ?? "") > (changedAt?.(current) ?? "") ? { action: "set", row: op.row } : { action: "skip" };
}

/**
 * Read the new home first; fall back to the old rows of each child not in
 * `migrated`. A row already in the new home wins by id, unless (with
 * `changedAt`) the old row is a newer write of it: then the old row is shown
 * and copied forward, so an old-path edit made before the first carry is not
 * buried under the watermark that carry records. Between two children
 * the earlier one (the active child first) wins, unless `prefer` says the
 * later row should replace it (read marks keep the latest open).
 * `stamp` lets a household row name the child it came from; the merge option makes a
 * newer old row and the household row it meets one row (A: household dates
 * keep every named child and the household-only state recorded after the old
 * row's own change), instead of the old row replacing it wholesale.
 *
 * With `changedAt`, the old rows of a child already in `migrated` are read too:
 * a row not yet handled (oldRowHandled: by the ledger, else the watermark) is
 * LATE and is shown and copied forward when the new home lacks it or holds an
 * older write of it; it is recorded in the ledger (and moves the watermark),
 * so the next read skips it (no duplicate).
 *
 * `complete` names the children whose old rows were read whole from the server
 * (not a cache, not a page): only those gain ledger entries they did not have,
 * and only for those is a ledger entry whose old row is gone read as a delete
 * (C): when the household copy is unchanged since the carry (its time is the
 * ledger's), `dropChild` takes that child off it (null: the row goes).
 */
export function homeFirst<T extends Row>(
  home: readonly T[],
  legacy: readonly LegacyRows<T>[],
  migrated: readonly string[],
  opts: {
    prefer?: (kept: T, other: T) => boolean;
    stamp?: (row: T, childId: string) => T;
    merge?: (a: T, b: T) => T;
    changedAt?: (row: T) => string | undefined;
    carriedAt?: Readonly<Record<string, string>>;
    sources?: Readonly<CarryLedger>;
    complete?: readonly string[];
    dropChild?: (row: T, childId: string) => T | null;
  } = {},
): HomeFirst<T> {
  const done = new Set(migrated);
  const whole = new Set(opts.complete ?? []);
  const homeById = new Map(home.map((r) => [r.id, r]));
  const carried = new Map<string, T>();
  const late = new Map<string, T>();
  const rewritten = new Map<string, T>();
  const removed = new Set<string>();
  // A2-10 provenance: which children's old rows each carried, late, rewritten or removed row comes from.
  const carriedFrom = new Map<string, Set<string>>();
  const lateFrom = new Map<string, Set<string>>();
  const rewrittenFrom = new Map<string, Set<string>>();
  const removedFrom = new Map<string, Set<string>>();
  const note = (m: Map<string, Set<string>>, id: string, childId: string) => { const s = m.get(id) ?? new Set<string>(); s.add(childId); m.set(id, s); };
  const children: string[] = [];
  const watermarks: Record<string, string> = {};
  const ledger: CarryLedger = {};
  const t = opts.changedAt;
  const marker: ScopeMarker = { children: [...migrated], carriedAt: { ...(opts.carriedAt ?? {}) }, ...(opts.sources ? { sources: opts.sources as CarryLedger } : {}) };
  const record = (childId: string, id: string, at: string) => { (ledger[childId] ??= {})[id] = at; };
  const takeLate = (raw: T, childId: string, at: string) => {
    const row = opts.stamp ? opts.stamp(raw, childId) : raw;
    note(lateFrom, raw.id, childId);
    const kept = late.get(raw.id);
    if (kept && (t?.(kept) ?? "") >= at) {
      if (opts.merge) late.set(raw.id, opts.merge(kept, row));
      return;
    }
    const base = kept ?? homeById.get(raw.id);
    late.set(raw.id, base && opts.merge ? opts.merge(base, row) : row);
  };
  for (const { childId, rows } of legacy) {
    if (!childId) continue;
    const isWhole = whole.has(childId);
    if (done.has(childId)) {
      if (!t) continue;
      const hadLedger = !!opts.sources?.[childId];
      const mark = opts.carriedAt?.[childId] ?? NO_LATE_ROWS;
      let next = mark;
      const seen = new Set<string>();
      for (const raw of rows) {
        if (!raw || typeof raw.id !== "string" || !raw.id) continue;
        seen.add(raw.id);
        const at = t(raw) ?? "";
        if (oldRowHandled(marker, childId, raw.id, at)) {
          // A child carried before ledgers gains a whole one from a complete read.
          if (!hadLedger && isWhole) record(childId, raw.id, at);
          continue;
        }
        if (hadLedger || isWhole) record(childId, raw.id, at);
        if (at && at > next) next = at;
        const inHome = homeById.get(raw.id);
        const homeAt = inHome ? t(inHome) ?? "" : "";
        if (inHome && homeAt >= at) continue;
        takeLate(raw, childId, at);
      }
      if (next !== mark) watermarks[childId] = next;
      // C: a ledger entry whose old row is gone, its household copy untouched since the carry.
      if (hadLedger && isWhole) {
        for (const [id, at] of Object.entries(opts.sources![childId])) {
          if (seen.has(id) || late.has(id)) continue;
          const wasRemoved = removed.has(id);
          const current = wasRemoved ? homeById.get(id) : rewritten.get(id) ?? homeById.get(id);
          if (!current || (t(current) ?? "") !== at) continue;
          const next2 = opts.dropChild ? opts.dropChild(current, childId) : null;
          if (next2 === current) continue;
          // Already removed by another child's deletion: this child is one more source of it.
          if (wasRemoved) { note(removedFrom, id, childId); continue; }
          if (next2) { rewritten.set(id, next2); note(rewrittenFrom, id, childId); }
          else { removed.add(id); rewritten.delete(id); note(removedFrom, id, childId); for (const c of rewrittenFrom.get(id) ?? []) note(removedFrom, id, c); rewrittenFrom.delete(id); }
        }
      }
      continue;
    }
    children.push(childId);
    let next = "";
    for (const raw of rows) {
      if (!raw || typeof raw.id !== "string" || !raw.id) continue;
      const at = t?.(raw);
      if (at && at > next) next = at;
      if (isWhole && t) record(childId, raw.id, at ?? "");
      const inHome = homeById.get(raw.id);
      if (inHome) {
        // The household wins by id unless this old row is a NEWER write of it (an old-path edit
        // made after the household copy, before this child's first carry): that edit is shown and
        // carried, never dropped under the watermark this carry records.
        if (!t || !at || at <= (t(inHome) ?? "")) continue;
        takeLate(raw, childId, at);
        continue;
      }
      const row = opts.stamp ? opts.stamp(raw, childId) : raw;
      const kept = carried.get(row.id);
      note(carriedFrom, row.id, childId);
      if (!kept) carried.set(row.id, row);
      // Two children hold the same id (each once had its own usual-week record): given a
      // merge option they become one row (nothing either child's record held is dropped);
      // else `prefer` decides, else a newer write (by `changedAt`) replaces the older.
      else if (opts.merge) carried.set(row.id, opts.merge(kept, row));
      else if (opts.prefer ? opts.prefer(kept, row) : !!t && (t(row) ?? "") > (t(kept) ?? "")) carried.set(row.id, row);
    }
    if (isWhole && t) ledger[childId] ??= {};
    watermarks[childId] = next;
  }
  for (const [id, row] of late) carried.set(id, row);
  const copyForward = [...carried.values(), ...[...rewritten.values()].filter((r) => !carried.has(r.id))];
  const shown = home.filter((r) => !late.has(r.id) && !removed.has(r.id)).map((r) => rewritten.get(r.id) ?? r);
  const was = (id: string) => carryVersion(homeById.get(id), t);
  const ops: CarryOp<T>[] = [
    ...copyForward.map((row): CarryOp<T> => (carried.has(row.id) ? { kind: "put", row, expected: was(row.id) } : { kind: "put", row, expected: was(row.id), onlyIfUnchanged: true })),
    ...[...removed].map((id): CarryOp<T> => ({ kind: "remove", id, expected: was(id) })),
  ];
  // A late row replaces a carried one with its id, so its content comes from the late rows' children.
  const from: Record<string, string[]> = {};
  for (const op of ops) {
    const id = op.kind === "put" ? op.row.id : op.id;
    const src = removed.has(id) ? removedFrom.get(id) : late.has(id) ? lateFrom.get(id) : carried.has(id) ? carriedFrom.get(id) : rewrittenFrom.get(id);
    if (src?.size) from[id] = [...src].sort();
  }
  return { rows: [...shown, ...[...carried.values()]], copyForward, children, watermarks, ledger, remove: [...removed], ops, ...(Object.keys(from).length ? { from } : {}) };
}

/**
 * After this reader's own carry, the marker it gets back is the STORED one (writeMarker
 * merges): it can hold another device's ledger entries for old rows written after this
 * reader's snapshot of the old rows. Paired with that stale snapshot, such an entry would
 * look like a row an old client deleted (C) and remove a live household date. So the stored
 * marker is adopted with no child read whole (`complete: []`, no deletions), and the caller
 * reads the old rows again before any deletion is judged.
 */
export function adoptStoredMarker<S extends { marker: ScopeMarker; complete: readonly string[] }>(snapshot: S, stored: ScopeMarker): S {
  return { ...snapshot, marker: stored, complete: [] };
}

/** A household date carried from one child names that child (DS-Scope: a date names the children it concerns). */
export function stampChild<T extends Row & { childIds?: string[] }>(row: T, childId: string): T {
  const ids = Array.isArray(row.childIds) ? row.childIds.filter((c) => typeof c === "string") : [];
  return { ...row, childIds: ids.includes(childId) ? ids : [...ids, childId] };
}

/**
 * C: an old client deleted a carried row at its source. A household date that names the child
 * loses it (and goes when it named only that child); a date that does not name the child is not
 * that child's to delete; a row with no children (the parent's saved reads and read marks) goes.
 */
export function dropCarriedChild<T extends Row>(row: T, childId: string): T | null {
  const ids = (row as { childIds?: unknown }).childIds;
  if (!Array.isArray(ids)) return null;
  const named = ids.filter((c): c is string => typeof c === "string");
  if (!named.includes(childId)) return row;
  const rest = named.filter((c) => c !== childId);
  return rest.length ? ({ ...row, childIds: rest } as T) : null;
}

/** Read marks: the later open wins. */
export const laterRead = (kept: { readAt?: unknown }, other: { readAt?: unknown }): boolean =>
  typeof other.readAt === "string" && (typeof kept.readAt !== "string" || other.readAt > kept.readAt);

/**
 * A child's erase and the household: each household date that names the child
 * loses it; a date that named ONLY that child is removed. A date naming no
 * child is the family's and stays, whatever its title says: a title is never
 * read as a child's name here (a word like "שלי" or "באביב" is not a child, and
 * a family date deleted by mistake cannot come back). Returns what to rewrite
 * and what to delete.
 */
export function householdAfterChildErase<T extends Row & { childIds?: unknown }>(rows: readonly T[], childId: string): { rewrite: T[]; remove: string[] } {
  const rewrite: T[] = [];
  const remove: string[] = [];
  for (const row of rows) {
    const ids = Array.isArray(row.childIds) ? (row.childIds as unknown[]).filter((c): c is string => typeof c === "string") : [];
    if (!ids.includes(childId)) continue;
    const rest = ids.filter((c) => c !== childId);
    if (rest.length === 0) remove.push(row.id);
    else rewrite.push({ ...row, childIds: rest });
  }
  return { rewrite, remove };
}

