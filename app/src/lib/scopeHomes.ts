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
 * already in the new home wins, by id) and records the children it carried in
 * a marker (users/{uid}/scopeMigrations/{newName}). Once a child is in the
 * marker its old rows are never read again, so a date cancelled or a read
 * unsaved in the new home does not come back from the old one. The old rows
 * stay where they are (CHILD_SUBCOLLECTIONS still exports and erases them).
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
}

/**
 * Read the new home first; fall back to the old rows of each child not in
 * `migrated`. A row already in the new home wins by id. Between two children
 * the earlier one (the active child first) wins, unless `prefer` says the
 * later row should replace it (read marks keep the latest open).
 * `stamp` lets a household row name the child it came from.
 */
export function homeFirst<T extends Row>(
  home: readonly T[],
  legacy: readonly LegacyRows<T>[],
  migrated: readonly string[],
  opts: { prefer?: (kept: T, other: T) => boolean; stamp?: (row: T, childId: string) => T } = {},
): HomeFirst<T> {
  const done = new Set(migrated);
  const inHome = new Set(home.map((r) => r.id));
  const carried = new Map<string, T>();
  const children: string[] = [];
  for (const { childId, rows } of legacy) {
    if (!childId || done.has(childId)) continue;
    children.push(childId);
    for (const raw of rows) {
      if (!raw || typeof raw.id !== "string" || !raw.id || inHome.has(raw.id)) continue;
      const row = opts.stamp ? opts.stamp(raw, childId) : raw;
      const kept = carried.get(row.id);
      if (!kept || (opts.prefer && opts.prefer(kept, row))) carried.set(row.id, row);
    }
  }
  const copyForward = [...carried.values()];
  return { rows: [...home, ...copyForward], copyForward, children };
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

