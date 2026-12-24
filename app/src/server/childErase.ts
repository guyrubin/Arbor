/**
 * B-GA-09 round 7 — the ONE per-child server erase. The /privacy/erase route
 * (a parent erasing one child) and account deletion (every child of the
 * account, including one whose erase stopped half way) both run this, so the
 * two can never drift apart again: before round 7 account deletion skipped the
 * consult requests the route had erased since round 2.
 *
 * Order (round 5): the erase record first, the child doc (the owner check's
 * anchor) last, so any failure in between leaves the owner able to retry.
 *  1. memoryStore.recordErase — erasedChildren/{childId}: lets the same family
 *     retry once the anchor is gone, and lets account deletion find the child;
 *  2. the caller's share grants for the child;
 *  3. every consent record of the child;
 *  4. every consult request naming the child, a co-parent's included;
 *  5. Storage: the child's photos (users/{uid}/children/{childId}/) and private
 *     book files (children/{childId}/books/), each counted;
 *  6. memoryStore.eraseChild — the family's pointer, the ledger, the child doc;
 *  7. with `dropRecord` (account deletion), the erase record itself: the erase
 *     is finished and the account is going. The route keeps it (30-day TTL) so
 *     a retry after a lost response still passes.
 *
 * H05 S2/S3 (server/householdPlanLifecycle.ts), between 1 and 2, when a household
 * store is wired (Firestore) and this is not account deletion (`dropRecord`: the
 * owner's users/{uid} tree goes whole with userTree):
 *  1a. the child joins the household erase record users/{uid}/scopeMigrations/erased
 *      (one transaction, merged; the readers and the phone alerts honour it);
 *  1b. household dates naming the child lose it, a date naming only the child goes,
 *      and the child's old familyPlanDates rows are deleted;
 *  1c. a co-parent or carer whose only grants from this owner were for this child
 *      leaves the household plan (uid, email, usual-week line; the role stays),
 *      read from the grants BEFORE step 2 deletes them, so a retry finds them again.
 * A failure in 1a or 1b throws: the profile stays and the erase can be retried.
 * The co-parent and carer grants for the child are still live during 1b; their server writers
 * (server/householdPlan.ts findPlanDate, read in their transactions) honour the record from 1a,
 * so an answer or a carer's tap in that window never carries an erased child's date forward.
 */
import type { MemoryStore } from "../memory/types.js";
import { checkEraseListing, eraseChildBookAssets, isMissingStorageBucket, verifyEmptyStoragePrefix, type BookAssetBucket } from "./bookAssets.js";
import { adultsLeaving, removeAdultsOrQueue, type HouseholdPlanLifecycle } from "./householdPlanLifecycle.js";
import type { ShareGrant, ListByOwnerOptions } from "../sharing/shares.js";

export interface ChildEraseStores {
  memoryStore: Pick<MemoryStore, "eraseChild" | "recordErase" | "dropEraseRecord">;
  shareStore: {
    eraseByChild(ownerUid: string, childId: string): Promise<number>;
    /** H05 S3: the grants an erase ends (absent: no adult is taken off the household plan). */
    listByOwner?(ownerUid: string, childId?: string, opts?: ListByOwnerOptions): Promise<ShareGrant[]>;
  };
  /** H05 S2/S3: the household plan's server writer (none in the sandbox: the plan is on the device). */
  householdPlan?: HouseholdPlanLifecycle;
  consentStore: { eraseByChild(childId: string): Promise<number> };
  consultStore: { eraseByChild(childId: string): Promise<number> };
  /** The Storage bucket; none configured = the Storage step is skipped (and says so). */
  storageBucket?: string;
}

export interface ChildEraseResult {
  memoryEvents: number;
  shares: number;
  consents: number;
  consultRequests: number;
  storageFiles: number;
  /** Per registered prefix, only when the bucket was actually checked (B-BOOK-20 round 4):
   *  with no bucket the client receipt must read "Not reached", never "erased · 0". */
  storage?: { photos: number; books: number };
  storageNote: string;
  /** H05 S2: the household plan, only when it was reached (the client receipt merges these). */
  familyPlan?: { householdPlanDates: number; legacyPlanDates: number; adultsRewritten: number; adultsQueued: number };
}

export async function eraseChildServerData(
  stores: ChildEraseStores,
  uid: string,
  childId: string,
  opts: { dropRecord?: boolean } = {},
): Promise<ChildEraseResult> {
  await stores.memoryStore.recordErase?.(childId);
  let familyPlan: ChildEraseResult["familyPlan"];
  if (stores.householdPlan && !opts.dropRecord) {
    await stores.householdPlan.recordChildErase(uid, childId);
    const plan = await stores.householdPlan.eraseChild(uid, childId);
    let adults = { rewritten: 0, queued: 0 };
    if (stores.shareStore.listByOwner) {
      const all = await stores.shareStore.listByOwner(uid, undefined, { includeInactive: true });
      const ending = all.filter((g) => g.childId === childId);
      // spareLive (the erased child's own grants excluded): an adult who accepts a sibling's new
      // grant while this runs is never recorded departed.
      adults = await removeAdultsOrQueue(stores.householdPlan, uid, adultsLeaving(ending, all), { spareLive: true });
    }
    familyPlan = { ...plan, adultsRewritten: adults.rewritten, adultsQueued: adults.queued };
  }
  const shares = await stores.shareStore.eraseByChild(uid, childId);
  const consents = await stores.consentStore.eraseByChild(childId);
  const consultRequests = await stores.consultStore.eraseByChild(childId);
  // GDPR Art. 17 parity with account deletion: the child's own Storage
  // prefixes only, so a sibling's files are never touched.
  let storageFiles = 0;
  let storage: { photos: number; books: number } | undefined;
  let storageNote: string;
  if (!stores.storageBucket) {
    storageNote = "skipped: no storage bucket configured";
  } else {
    try {
      const { getStorage } = await import("firebase-admin/storage");
      const bucket = getStorage().bucket(stores.storageBucket);
      const prefix = `users/${uid}/children/${childId}/`;
      const listing = await bucket.getFiles({ prefix }).catch((error: unknown) => {
        if (isMissingStorageBucket(error)) return null;
        throw error;
      });
      if (listing !== null) {
        const [photoFiles, next] = listing;
        checkEraseListing(photoFiles, next, prefix);
        await bucket.deleteFiles({ prefix: `users/${uid}/children/${childId}/` });
        const bookFiles = await eraseChildBookAssets(bucket as unknown as BookAssetBucket, childId);
        await verifyEmptyStoragePrefix(bucket, prefix);
        storageFiles = photoFiles.length + bookFiles;
        storage = { photos: photoFiles.length, books: bookFiles };
        storageNote = `storage prefixes users/{uid}/children/${childId}/ and children/${childId}/books/ removed`;
      } else {
        storageNote = "bucket not provisioned";
        storage = { photos: 0, books: 0 };
      }
    } catch {
      // The route surfaces the message. Do not expose SDK errors with object names.
      throw new Error("Child storage deletion could not be verified");
    }
  }
  const memoryEvents = await stores.memoryStore.eraseChild(childId);
  if (opts.dropRecord) await stores.memoryStore.dropEraseRecord?.(childId);
  return { memoryEvents, shares, consents, consultRequests, storageFiles, storage, storageNote, ...(familyPlan ? { familyPlan } : {}) };
}

/** Everything one erase removed, as one count (account deletion's receipt). */
export function childEraseTotal(r: ChildEraseResult): number {
  return r.memoryEvents + r.shares + r.consents + r.consultRequests + r.storageFiles;
}
