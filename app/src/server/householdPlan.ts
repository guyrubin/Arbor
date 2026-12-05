/**
 * A2-03 (household scope) — the server's reads and writes of the household's
 * family plan (lib/scopeHomes.ts holds the model).
 *
 * The plan lives at users/{owner}/householdPlanDates. Until a child's old rows
 * are carried forward (users/{owner}/scopeMigrations/householdPlanDates lists
 * the children carried), that child's old users/{owner}/children/{child}/
 * familyPlanDates rows are read too, the household row winning by id unless
 * the old row is a newer write of the same date (an edit the old client made
 * after a co-parent's answer landed in the household). After
 * the carry, an old row written past the child's watermark (a late write from
 * an older client) is still read, and wins over an older household write of
 * the same id (lib/scopeHomes.ts homeFirst). A write always lands in the
 * household; a row found only in the old home is copied forward with the child
 * it came from (never deleted from the old home).
 *
 * The co-parent (server/familyPlanCoParent.ts), the carer (server/carer.ts),
 * the calendar feed and the phone alerts all read through here. A co-parent's
 * live family_workspace grants still cover only the children they name: the
 * co-parent's routes and the phone alerts keep the dates their consent covers
 * (lib/familyPlan/coParentView.ts coParentSeesDate); a carer still reaches
 * only their one date.
 */
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, changedAtOf, dropCarriedChild, homeFirst, parseMarker, stampChild, type ScopeMarker } from "../lib/scopeHomes.js";
import { FAMILY_PLAN_COLLECTION, isPlanDate, mergeDateWrites, type FamilyPlanDate } from "../lib/familyPlan/model.js";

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

/** The household marker: the children whose old rows are carried, and each one's watermark. */
export async function householdMarker(db: Firestore, ownerUid: string, tx?: Transaction): Promise<ScopeMarker> {
  const snap = await (tx ? tx.get(markerRef(db, ownerUid)) : plainGet(markerRef(db, ownerUid)));
  return parseMarker(snap.exists ? snap.data() : null);
}

/** The children whose old rows are already carried into the household. */
export async function carriedChildren(db: Firestore, ownerUid: string, tx?: Transaction): Promise<string[]> {
  return (await householdMarker(db, ownerUid, tx)).children;
}

const planChangedAt = changedAtOf(HOUSEHOLD_PLAN_COLLECTION) as (row: FamilyPlanDate) => string | undefined;
const stampPlan = (r: FamilyPlanDate, c: string) => (isPlanDate(r) ? stampChild(r, c) : r);
const mergePlan = (a: FamilyPlanDate, b: FamilyPlanDate) => (isPlanDate(a) && isPlanDate(b) ? mergeDateWrites(a, b) : (a.updatedAt ?? "") > (b.updatedAt ?? "") ? a : b);
/** The shared read options: merge a late old write into the household copy (A), judge carried rows by the ledger (E) and read a carried row deleted at its source as deleted (C). */
const planOpts = (marker: ScopeMarker, complete: readonly string[]) => ({
  stamp: stampPlan, merge: mergePlan, changedAt: planChangedAt, carriedAt: marker.carriedAt, sources: marker.sources, complete, dropChild: dropCarriedChild,
});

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
 * (`childIds` in order: the household is every child, the first wins a shared id); a
 * carried child's late old row (past its watermark, newer than the household's) wins.
 */
export async function findPlanDate(db: Firestore, ownerUid: string, childIds: string | readonly string[], dateId: string, tx?: Transaction): Promise<FoundDate> {
  const read: Reader["get"] = tx ? (r) => tx.get(r) : plainGet;
  const ref = householdDateRef(db, ownerUid, dateId);
  const [row, marker] = await Promise.all([read(ref), householdMarker(db, ownerUid, tx)]);
  if (row.exists && !isPlanDate(row.data())) return { item: null, ref };
  const homeRow = row.exists ? ({ ...(row.data() as FamilyPlanDate), id: dateId }) : null;
  const legacy = [];
  const complete: string[] = [];
  for (const childId of typeof childIds === "string" ? [childIds] : childIds) {
    if (!childId) continue;
    const old = await read(legacyDateRef(db, ownerUid, childId, dateId));
    const data = old.exists ? old.data() : null;
    // The one id this looks up was read exactly: its absence is a fact for that id.
    complete.push(childId);
    legacy.push({ childId, rows: isPlanDate(data) ? [{ ...(data as FamilyPlanDate), id: dateId }] : [] });
  }
  const merged = homeFirst<FamilyPlanDate>(homeRow ? [homeRow] : [], legacy, marker.children, planOpts(marker, complete));
  return { item: merged.rows.find((r) => r.id === dateId) ?? null, ref };
}

/** The household's plan: its rows, then the old rows of each listed child not yet carried, and any late old row. */
export async function listHouseholdPlan(db: Firestore, ownerUid: string, childIds: readonly string[], fromDay?: string): Promise<FamilyPlanDate[]> {
  const col = ownerDoc(db, ownerUid).collection(HOUSEHOLD_PLAN_COLLECTION);
  const rowsOf = async (q: FirebaseFirestore.Query) => (await q.get()).docs.map((d) => ({ ...(d.data() as object), id: d.id }) as FamilyPlanDate);
  const PAGE = 60;
  const ranged = (q: FirebaseFirestore.Query) => (fromDay ? q.where("date", ">=", fromDay).orderBy("date").limit(PAGE) : q);
  const [home, marker] = await Promise.all([rowsOf(ranged(col)), householdMarker(db, ownerUid)]);
  const legacy = [];
  const complete: string[] = [];
  for (const childId of childIds) {
    if (!childId) continue;
    const rows = await rowsOf(ranged(db.doc(`users/${ownerUid}/children/${childId}`).collection(FAMILY_PLAN_COLLECTION)));
    if (fromDay && rows.length >= PAGE) {
      // Cut at the page: nothing missing from it is read as deleted.
      legacy.push({ childId, rows });
      continue;
    }
    if (fromDay) {
      // A range alone never proves an old row gone (C): a late old-path edit merged into a
      // household copy the household had moved keeps the household's day and the old write's time
      // (mergeDateWrites), while its old row stays on the OLD day, outside this range. Each
      // household row the ledger would read as deleted has its old row read by id; a row found
      // joins the read (the ledger then says it was handled), so only a row truly gone is dropped.
      const ledger = marker.children.includes(childId) ? marker.sources?.[childId] : undefined;
      const inRange = new Set(rows.map((r) => r.id));
      const check = ledger ? home.filter((h) => !inRange.has(h.id) && Object.prototype.hasOwnProperty.call(ledger, h.id) && ledger[h.id] === (planChangedAt(h) ?? "")) : [];
      for (const h of check) {
        const old = await legacyDateRef(db, ownerUid, childId, h.id).get();
        if (old.exists) rows.push({ ...(old.data() as object), id: h.id } as FamilyPlanDate);
      }
    }
    complete.push(childId);
    legacy.push({ childId, rows });
  }
  return homeFirst<FamilyPlanDate>(home, legacy, marker.children, planOpts(marker, complete)).rows;
}
