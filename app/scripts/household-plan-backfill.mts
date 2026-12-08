/**
 * H05 S3 backfill (Guy, 8 Dec 2026: "Remove it"): adults who left a household BEFORE the
 * removal shipped — a co-parent revoked earlier, a carer whose grant ended more than the
 * sweep's 45-day lookback ago — still sit in users/{owner}/householdPlanDates and the old
 * per-child familyPlanDates rows. This runs the same removal once over every owner who ever
 * granted a co-parent or carer (HouseholdPlanLifecycle.reconcileOwner): an adult whose every
 * grant from the owner has ended loses uid, email, grant id and usual-week line; past dates
 * keep only the role. An adult who still holds a live grant is never touched. Idempotent.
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
import { getFirestore } from "firebase-admin/firestore";
import { FirestoreHouseholdPlanLifecycle } from "../src/server/householdPlanLifecycle.ts";

const apply = process.argv.slice(2).includes("--apply");
if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID });
const db = getFirestore(process.env.FIRESTORE_DATABASE_ID || "(default)");
const life = new FirestoreHouseholdPlanLifecycle(db);

const snap = await db.collection("shares").where("role", "in", ["co_parent", "carer"]).select("ownerUid").get();
const owners = [...new Set(snap.docs.map((d) => d.get("ownerUid")).filter((u): u is string => typeof u === "string" && !!u))];
let adults = 0;
let rewritten = 0;
let failed = 0;
for (const owner of owners) {
  try {
    const r = await life.reconcileOwner(owner, Date.now(), !apply);
    adults += r.adults;
    rewritten += r.rewritten;
  } catch {
    failed += 1; // rerun: every step is idempotent
  }
}
console.log(`${apply ? "applied" : "dry run"}: owners ${owners.length}, adults leaving ${adults}, rows rewritten ${rewritten}, owners failed ${failed}`);
if (!apply) console.log("Add --apply to write.");
process.exit(failed ? 1 : 0);
