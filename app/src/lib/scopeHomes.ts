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
 * The household is the account: the owner's children and the adults the owner
 * let in on a live family_workspace grant (server/householdPlan.ts reads the
 * same homes for the co-parent, the carer, the calendar feed and phone
 * alerts). Account deletion's recursive delete of users/{uid} removes every
 * home here. A child's erase removes that child from each household date that
 * names it, and the date itself when it named only that child (childData.ts).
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

/** The marker: the children carried, and each one's watermark (see the header). */
export interface ScopeMarker {
  children: string[];
  carriedAt: Record<string, string>;
}

/** Parse a stored marker: `{ children, at, carriedAt }` (Firestore), or a bare child-id array (sandbox, before watermarks). */
export function parseMarker(data: unknown, watermarks?: unknown): ScopeMarker {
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
  return { children, carriedAt };
}

export type Row = { id: string };

export interface LegacyRows<T extends Row> {
  childId: string;
  rows: readonly T[];
}

export interface HomeFirst<T extends Row> {
  /** What the reader shows: the new home's rows, then the old rows not yet carried. */
  rows: T[];
  /** Old rows to copy into the new home (not already there by id). */
  copyForward: T[];
  /** The children whose old rows this read covered (the marker gains them once copied). */
  children: string[];
  /** Each child's watermark after this read, where it moved (a newly carried child always has one). */
  watermarks: Record<string, string>;
}

/**
 * Read the new home first; fall back to the old rows of each child not in
 * `migrated`. A row already in the new home wins by id, unless (with
 * `changedAt`) the old row is a newer write of it: then the old row is shown
 * and copied forward, so an old-path edit made before the first carry is not
 * buried under the watermark that carry records. Between two children
 * the earlier one (the active child first) wins, unless `prefer` says the
 * later row should replace it (read marks keep the latest open).
 * `stamp` lets a household row name the child it came from.
 *
 * With `changedAt`, the old rows of a child already in `migrated` are read too:
 * a row written after that child's watermark (`carriedAt`) is LATE and is shown
 * and copied forward when the new home lacks it or holds an older write of it;
 * every late row moves the watermark, so the next read skips it (no duplicate).
 */
export function homeFirst<T extends Row>(
  home: readonly T[],
  legacy: readonly LegacyRows<T>[],
  migrated: readonly string[],
  opts: {
    prefer?: (kept: T, other: T) => boolean;
    stamp?: (row: T, childId: string) => T;
    changedAt?: (row: T) => string | undefined;
    carriedAt?: Readonly<Record<string, string>>;
  } = {},
): HomeFirst<T> {
  const done = new Set(migrated);
  const homeById = new Map(home.map((r) => [r.id, r]));
  const carried = new Map<string, T>();
  const late = new Map<string, T>();
  const children: string[] = [];
  const watermarks: Record<string, string> = {};
  const t = opts.changedAt;
  for (const { childId, rows } of legacy) {
    if (!childId) continue;
    if (done.has(childId)) {
      if (!t) continue;
      const mark = opts.carriedAt?.[childId] ?? NO_LATE_ROWS;
      let next = mark;
      for (const raw of rows) {
        if (!raw || typeof raw.id !== "string" || !raw.id) continue;
        const at = t(raw);
        if (!at || at <= mark) continue;
        if (at > next) next = at;
        const inHome = homeById.get(raw.id);
        const homeAt = inHome ? t(inHome) ?? "" : "";
        if (inHome && homeAt >= at) continue;
        const kept = late.get(raw.id);
        if (kept && (t(kept) ?? "") >= at) continue;
        late.set(raw.id, opts.stamp ? opts.stamp(raw, childId) : raw);
      }
      if (next !== mark) watermarks[childId] = next;
      continue;
    }
    children.push(childId);
    let next = "";
    for (const raw of rows) {
      if (!raw || typeof raw.id !== "string" || !raw.id) continue;
      const at = t?.(raw);
      if (at && at > next) next = at;
      const inHome = homeById.get(raw.id);
      if (inHome) {
        // The household wins by id unless this old row is a NEWER write of it (an old-path edit
        // made after the household copy, before this child's first carry): that edit is shown and
        // carried, never dropped under the watermark this carry records.
        if (!t || !at || at <= (t(inHome) ?? "")) continue;
        const kept = late.get(raw.id);
        if (kept && (t(kept) ?? "") >= at) continue;
        late.set(raw.id, opts.stamp ? opts.stamp(raw, childId) : raw);
        continue;
      }
      const row = opts.stamp ? opts.stamp(raw, childId) : raw;
      const kept = carried.get(row.id);
      if (!kept || (opts.prefer && opts.prefer(kept, row))) carried.set(row.id, row);
    }
    watermarks[childId] = next;
  }
  for (const [id, row] of late) carried.set(id, row);
  const copyForward = [...carried.values()];
  const rows = late.size ? home.filter((r) => !late.has(r.id)) : [...home];
  return { rows: [...rows, ...copyForward], copyForward, children, watermarks };
}

/** A household date carried from one child names that child (DS-Scope: a date names the children it concerns). */
export function stampChild<T extends Row & { childIds?: string[] }>(row: T, childId: string): T {
  const ids = Array.isArray(row.childIds) ? row.childIds.filter((c) => typeof c === "string") : [];
  return { ...row, childIds: ids.includes(childId) ? ids : [...ids, childId] };
}

/** Read marks: the later open wins. */
export const laterRead = (kept: { readAt?: unknown }, other: { readAt?: unknown }): boolean =>
  typeof other.readAt === "string" && (typeof kept.readAt !== "string" || other.readAt > kept.readAt);

/**
 * A child's erase and the household: each household date that names the child
 * loses it; a date that named ONLY that child is removed. A date naming no
 * child is the family's and stays. Returns what to rewrite and what to delete.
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

