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
import { ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, changedAtOf, dropCarriedChild, homeFirst, isErased, parseErased, parseMarker, stampChild, withoutErased, type ErasedChildren, type ScopeMarker } from "../lib/scopeHomes.js";
import { DEPARTED_ADULTS_DOC, FAMILY_PLAN_COLLECTION, departedKeysOf, isPlanDate, mergePlanWrites, parseDeparted, withoutDeparted, type DepartedAdults, type DepartingAdult, type FamilyPlanDate } from "../lib/familyPlan/model.js";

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

const erasedRef = (db: Firestore, ownerUid: string): DocumentReference =>
  ownerDoc(db, ownerUid).collection(SCOPE_MIGRATIONS_COLLECTION).doc(ERASED_CHILDREN_DOC);

/**
 * H05 S2: the owner's erase record as a server writer applies it: every child in it, listed or
 * not. A server erase records the child (step 1a) before it rewrites the household (1b), so a
 * writer that reads this inside its transaction can never put an erased child back: a write
 * that read the record before the child joined it conflicts with that write and is retried.
 */
export async function erasedChildrenOf(db: Firestore, ownerUid: string, tx?: Transaction): Promise<ErasedChildren> {
  const snap = await (tx ? tx.get(erasedRef(db, ownerUid)) : plainGet(erasedRef(db, ownerUid)));
  return parseErased(snap.exists ? snap.data() : null);
}

const departedRef = (db: Firestore, ownerUid: string): DocumentReference =>
  ownerDoc(db, ownerUid).collection(SCOPE_MIGRATIONS_COLLECTION).doc(DEPARTED_ADULTS_DOC);

/**
 * H05 S3: the owner's departed-adults record as a server writer applies it, without the keys of
 * `spare` (the live adult writing: their own grant was just checked, so a stale entry never
 * strips them). Read inside the writer's transaction, a removal's record write conflicts with it
 * and the writer is retried, so a late answer cannot put a removed adult back on the row.
 */
export async function departedAdultsOf(db: Firestore, ownerUid: string, tx?: Transaction, spare?: DepartingAdult): Promise<DepartedAdults> {
  const snap = await (tx ? tx.get(departedRef(db, ownerUid)) : plainGet(departedRef(db, ownerUid)));
  const record = parseDeparted(snap.exists ? snap.data() : null);
  if (spare) for (const k of departedKeysOf(spare)) delete record[k];
  return record;
}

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
/** The client's merge (dates field by field, usual weeks per adult). */
const mergePlan = mergePlanWrites;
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
 * A child in the owner's erase record is neither looked up nor kept on the row (H05 S2); an
 * adult on the owner's departed record (other than `spare`) is not kept on it either (H05 S3).
 */
export async function findPlanDate(db: Firestore, ownerUid: string, childIds: string | readonly string[], dateId: string, tx?: Transaction, spare?: DepartingAdult): Promise<FoundDate> {
  const read: Reader["get"] = tx ? (r) => tx.get(r) : plainGet;
  const ref = householdDateRef(db, ownerUid, dateId);
  const [row, marker, erased, departed] = await Promise.all([read(ref), householdMarker(db, ownerUid, tx), erasedChildrenOf(db, ownerUid, tx), departedAdultsOf(db, ownerUid, tx, spare)]);
  if (row.exists && !isPlanDate(row.data())) return { item: null, ref };
  const homeRow = row.exists ? ({ ...(row.data() as FamilyPlanDate), id: dateId }) : null;
  const legacy = [];
  const complete: string[] = [];
  for (const childId of typeof childIds === "string" ? [childIds] : childIds) {
    // An erased child's old row is never found, so never copied forward naming them (H05 S2).
    if (!childId || isErased(erased, childId)) continue;
    const old = await read(legacyDateRef(db, ownerUid, childId, dateId));
    const data = old.exists ? old.data() : null;
    // The one id this looks up was read exactly: its absence is a fact for that id.
    complete.push(childId);
    legacy.push({ childId, rows: isPlanDate(data) ? [{ ...(data as FamilyPlanDate), id: dateId }] : [] });
  }
  const merged = homeFirst<FamilyPlanDate>(homeRow ? [homeRow] : [], legacy, marker.children, planOpts(marker, complete));
  const found = merged.rows.find((r) => r.id === dateId) ?? null;
  // A household row not yet rewritten by the erase loses the erased child; one naming only them is not there.
  const kept = found ? withoutErased(found, erased) : null;
  // H05 S3: an adult on the departed record is not on the row a server writer writes (role only).
  return { item: kept ? withoutDeparted(kept, departed) : null, ref };
}

/**
 * The household's plan: its rows, then the old rows of each listed child not yet carried, and any late old row.
 * With `fromDay`, each source is read a page of 60 dates from that day on. `keep` (a reader that sees only
 * some of the household, e.g. a co-parent's grant) makes the household's page 60 dates it keeps: the
 * household holds every child's dates, so a page of 60 cut before that filter would let siblings' dates
 * (cancelled and done ones too) crowd out the reader's own. Further pages are read until 60 kept rows or
 * the end; every row read is returned (the caller filters after the merge, as before).
 */
/** Most household pages one filtered read takes (60 rows each). */
export const MAX_KEEP_PAGES = 8;

export async function listHouseholdPlan(db: Firestore, ownerUid: string, childIds: readonly string[], fromDay?: string, keep?: (row: FamilyPlanDate) => boolean): Promise<FamilyPlanDate[]> {
  const col = ownerDoc(db, ownerUid).collection(HOUSEHOLD_PLAN_COLLECTION);
  const toRow = (d: FirebaseFirestore.QueryDocumentSnapshot) => ({ ...(d.data() as object), id: d.id }) as FamilyPlanDate;
  const rowsOf = async (q: FirebaseFirestore.Query) => (await q.get()).docs.map(toRow);
  const PAGE = 60;
  const ranged = (q: FirebaseFirestore.Query) => (fromDay ? q.where("date", ">=", fromDay).orderBy("date").limit(PAGE) : q);
  const householdRows = async (): Promise<FamilyPlanDate[]> => {
    if (!fromDay || !keep) return rowsOf(ranged(col));
    const rows: FamilyPlanDate[] = [];
    let kept = 0;
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    // Bounded: a granted child with few dates in a busy household never reads the whole future plan.
    for (let page = 0; page < MAX_KEEP_PAGES; page += 1) {
      let q = ranged(col);
      if (cursor) q = q.startAfter(cursor);
      const docs = (await q.get()).docs;
      for (const d of docs) {
        const row = toRow(d);
        rows.push(row);
        if (isPlanDate(row) && keep(row)) kept += 1;
      }
      if (docs.length < PAGE || kept >= PAGE) return rows;
      cursor = docs[docs.length - 1];
    }
    return rows;
  };
  const [home, marker] = await Promise.all([householdRows(), householdMarker(db, ownerUid)]);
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
