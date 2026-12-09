/**
 * H05 S3 backfill (Guy, 8 Dec 2026: "Remove it"): adults who left a household BEFORE the
 * removal shipped still sit in users/{owner}/householdPlanDates and the old per-child
 * familyPlanDates rows: a co-parent revoked earlier, a carer whose grant ended more than the
 * sweep's 45-day lookback ago, and adults whose grant records are already gone (a co-parent who
 * deleted their account, whose grants were deleted by email; a child erased before H05, whose
 * grants were deleted with it). The owners are enumerated from the plan rows themselves
 * (collection groups householdPlanDates and familyPlanDates), plus every owner who ever granted
 * a co-parent or carer. For each, HouseholdPlanLifecycle.reconcileOwner takes off every adult
 * whose grants from the owner have all ended AND every non-owner uid or grant id the rows name
 * that no live grant from the owner backs: uid, email, grant id and usual-week line go; past
 * dates keep only the role. An adult who still holds a live grant is never touched. Idempotent.
 *
 *   npx tsx scripts/household-plan-backfill.mts            dry run: counts only, no writes
 *   npx tsx scripts/household-plan-backfill.mts --apply    write (Application Default
 *                                                          Credentials; FIREBASE_PROJECT_ID,
 *                                                          FIRESTORE_DATABASE_ID)
 *
 * Prints COUNTS only: no uids, emails or grant ids. Running it against production is Guy's
 * call (a production write); record the dated receipt where the release is recorded.
 */
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { FieldPath, getFirestore, type Firestore, type Query, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { FirestoreHouseholdPlanLifecycle, ownerOfPlanPath } from "../src/server/householdPlanLifecycle.ts";
import { HOUSEHOLD_PLAN_COLLECTION } from "../src/lib/scopeHomes.ts";
import { FAMILY_PLAN_COLLECTION } from "../src/lib/familyPlan/model.ts";

/** Reads a query a page at a time (document-name order), so no read holds the whole collection in memory. */
const PAGE = 500;
async function eachPage(query: Query, visit: (docs: QueryDocumentSnapshot[]) => void): Promise<void> {
  let after: QueryDocumentSnapshot | undefined;
  for (;;) {
    const snap = await (after ? query.startAfter(after) : query).limit(PAGE).get();
    visit(snap.docs);
    if (snap.docs.length < PAGE) return;
    after = snap.docs[snap.docs.length - 1];
  }
}

async function owners(db: Firestore): Promise<string[]> {
  const out = new Set<string>();
  for (const group of [HOUSEHOLD_PLAN_COLLECTION, FAMILY_PLAN_COLLECTION]) {
    await eachPage(db.collectionGroup(group).orderBy(FieldPath.documentId()).select(), (docs) => {
      for (const d of docs) { const o = ownerOfPlanPath(d.ref.path); if (o) out.add(o); }
    });
  }
  await eachPage(db.collection("shares").where("role", "in", ["co_parent", "carer"]).orderBy(FieldPath.documentId()).select("ownerUid"), (docs) => {
    for (const d of docs) { const o = d.get("ownerUid"); if (typeof o === "string" && o) out.add(o); }
  });
  return [...out];
}

const apply = process.argv.slice(2).includes("--apply");
if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID });
const db = getFirestore(process.env.FIRESTORE_DATABASE_ID || "(default)");
const life = new FirestoreHouseholdPlanLifecycle(db);

const list = await owners(db);
let adults = 0;
let rewritten = 0;
let failed = 0;
for (const owner of list) {
  try {
    const r = await life.reconcileOwner(owner, Date.now(), !apply);
    adults += r.adults;
    rewritten += r.rewritten;
  } catch {
    failed += 1; // rerun: every step is idempotent
  }
}
console.log(`${apply ? "applied" : "dry run"}: owners ${list.length}, adults leaving ${adults}, rows rewritten ${rewritten}, owners failed ${failed}`);
if (!apply) console.log("Add --apply to write.");
process.exit(failed ? 1 : 0);
