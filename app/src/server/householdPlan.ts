/**
 * A2-03 (household scope) — the server's reads and writes of the household's
 * family plan (lib/scopeHomes.ts holds the model).
 *
 * The plan lives at users/{owner}/householdPlanDates. Until a child's old rows
 * are carried forward (users/{owner}/scopeMigrations/householdPlanDates lists
 * the children carried), that child's old users/{owner}/children/{child}/
 * familyPlanDates rows are read too, the household row winning by id. A write
 * always lands in the household; a row found only in the old home is copied
 * forward with the child it came from (never deleted from the old home).
 *
 * The co-parent (server/familyPlanCoParent.ts), the carer (server/carer.ts),
 * the calendar feed and the phone alerts all read through here. A co-parent's
 * live family_workspace grant admits them to the household's plan, whichever
 * child the grant was made from; a carer still reaches only their one date.
 */
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, homeFirst, stampChild } from "../lib/scopeHomes.js";
import { FAMILY_PLAN_COLLECTION, isPlanDate, type FamilyPlanDate } from "../lib/familyPlan/model.js";

export { HOUSEHOLD_PLAN_COLLECTION };

type Reader = { get: (ref: DocumentReference) => Promise<{ exists: boolean; data: () => unknown }> };

const ownerDoc = (db: Firestore, ownerUid: string) => db.doc(`users/${ownerUid}`);

export const householdDateRef = (db: Firestore, ownerUid: string, dateId: string): DocumentReference =>
  ownerDoc(db, ownerUid).collection(HOUSEHOLD_PLAN_COLLECTION).doc(dateId);

export const legacyDateRef = (db: Firestore, ownerUid: string, childId: string, dateId: string): DocumentReference =>
  db.doc(`users/${ownerUid}/children/${childId}`).collection(FAMILY_PLAN_COLLECTION).doc(dateId);

const markerRef = (db: Firestore, ownerUid: string): DocumentReference =>
  ownerDoc(db, ownerUid).collection(SCOPE_MIGRATIONS_COLLECTION).doc(HOUSEHOLD_PLAN_COLLECTION);

const plainGet = (ref: DocumentReference) => ref.get();

/** The children whose old rows are already carried into the household. */
export async function carriedChildren(db: Firestore, ownerUid: string, tx?: Transaction): Promise<string[]> {
  const snap = await (tx ? tx.get(markerRef(db, ownerUid)) : plainGet(markerRef(db, ownerUid)));
  const children = snap.exists ? (snap.data() as { children?: unknown } | undefined)?.children : [];
  return Array.isArray(children) ? children.filter((c): c is string => typeof c === "string") : [];
}

export interface FoundDate {
  /** The row as the reader sees it (an old row names the child it came from). */
  item: FamilyPlanDate | null;
  /** Where a write lands: always the household. */
  ref: DocumentReference;
}

/** The owner's children, `first` leading (the order an old row's id is looked up in). */
export async function ownerChildIds(db: Firestore, ownerUid: string, first?: string): Promise<string[]> {
  const snap = await ownerDoc(db, ownerUid).collection("children").get();
  const ids = snap.docs.map((d) => d.id).filter((id) => id && id !== first);
  return first ? [first, ...ids] : ids;
}

/**
 * One date: the household row first, else the first old row of a child not yet carried
 * (`childIds` in order: the household is every child, the first wins a shared id).
 */
export async function findPlanDate(db: Firestore, ownerUid: string, childIds: string | readonly string[], dateId: string, tx?: Transaction): Promise<FoundDate> {
  const read: Reader["get"] = tx ? (r) => tx.get(r) : plainGet;
  const ref = householdDateRef(db, ownerUid, dateId);
  const [row, carried] = await Promise.all([read(ref), carriedChildren(db, ownerUid, tx)]);
  if (row.exists && isPlanDate(row.data())) return { item: row.data() as FamilyPlanDate, ref };
  if (row.exists) return { item: null, ref };
  for (const childId of typeof childIds === "string" ? [childIds] : childIds) {
    if (!childId || carried.includes(childId)) continue;
    const old = await read(legacyDateRef(db, ownerUid, childId, dateId));
    const data = old.exists ? old.data() : null;
    if (isPlanDate(data)) return { item: stampChild(data as FamilyPlanDate, childId), ref };
  }
  return { item: null, ref };
}

/** The household's plan: its rows, then the old rows of each listed child not yet carried. */
export async function listHouseholdPlan(db: Firestore, ownerUid: string, childIds: readonly string[], fromDay?: string): Promise<FamilyPlanDate[]> {
  const col = ownerDoc(db, ownerUid).collection(HOUSEHOLD_PLAN_COLLECTION);
  const rowsOf = async (q: FirebaseFirestore.Query) => (await q.get()).docs.map((d) => ({ ...(d.data() as object), id: d.id }) as FamilyPlanDate);
  const ranged = (q: FirebaseFirestore.Query) => (fromDay ? q.where("date", ">=", fromDay).orderBy("date").limit(60) : q);
  const [home, carried] = await Promise.all([rowsOf(ranged(col)), carriedChildren(db, ownerUid)]);
  const legacy = [];
  for (const childId of childIds) {
    if (!childId || carried.includes(childId)) continue;
    legacy.push({ childId, rows: await rowsOf(ranged(db.doc(`users/${ownerUid}/children/${childId}`).collection(FAMILY_PLAN_COLLECTION))) });
  }
  return homeFirst<FamilyPlanDate>(home, legacy, carried, { stamp: (r, c) => (isPlanDate(r) ? stampChild(r, c) : r) }).rows;
}
