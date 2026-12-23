import { getFirestore, FieldPath, FieldValue, type Firestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import type { ArborConfig } from "../config/env.js";
import { isMissingStorageBucket, verifyEmptyStoragePrefix } from "./bookAssets.js";
import { logger } from "./logger.js";
import { ADULT_SWEEPS_COLLECTION, departingAdultOf, removeAdultsOrQueue, FirestoreHouseholdPlanLifecycle, type HouseholdPlanLifecycle } from "./householdPlanLifecycle.js";
import type { ShareGrant } from "../sharing/shares.js";
import { ERASED_CHILDREN_COLLECTION, LEGACY_FAMILY_ID, familyIdOfMembership, type EraseStanding } from "../families/familyService.js";

/**
 * STORE-4 — full account deletion (Apple 5.1.1(v) / Play account-deletion /
 * GDPR Art. 17). Deletes EVERY server-held record keyed to the uid — not just
 * the per-child erase that /privacy/erase performs — plus Storage, the
 * RevenueCat subscriber, and finally the Firebase Auth user.
 *
 * Honesty contract (the `eraseEverything` zeros-receipt bug class): every data
 * class reports { attempted, deleted, failed, error } from what actually
 * happened; one retry per failed class; ANY failure ⇒ `complete: false` and the
 * Auth user is NOT deleted — the parent keeps a sign-in that can retry, instead
 * of an orphaned, unreachable dataset. Guard-tested in accountDeletion.test.ts:
 * a simulated delete failure can never yield a clean receipt.
 *
 * Class order matters:
 *   RevenueCat subscriber FIRST (so no late webhook rewrites entitlements),
 *   then Firestore classes, then the users/{uid} tree, then Storage,
 *   then Auth LAST (only when everything else succeeded).
 */

export type DeletionClassResult = {
  class: string;
  attempted: boolean;
  deleted: number;
  failed: number;
  error?: string;
  note?: string;
};

export type AccountDeletionReceipt = {
  uid: string;
  complete: boolean;
  authDeleted: boolean;
  receiptAt: string;
  classes: DeletionClassResult[];
};

/** One executor per data class — injected so tests can fail any class. */
export interface DeletionOps {
  revenuecat: (uid: string) => Promise<{ deleted: number; note?: string }>;
  entitlements: (uid: string) => Promise<number>;
  referral: (uid: string) => Promise<number>;
  pushTokens: (uid: string) => Promise<number>;
  aiQuota: (uid: string) => Promise<{ deleted: number; note?: string }>;
  consultRequests: (uid: string) => Promise<number>;
  waitlist: (email: string | null) => Promise<{ deleted: number; note?: string }>;
  shares: (uid: string, email: string | null) => Promise<number | { deleted: number; note?: string }>;
  childData: (uid: string) => Promise<{ deleted: number; note?: string }>;
  families: (uid: string) => Promise<{ deleted: number; note?: string }>;
  /** B-DATA-01: the weekly-digest mailing consent `digestOptIn/{uid}` (holds the email). */
  digestOptIn: (uid: string) => Promise<number>;
  /** B-DATA-01: the per-family retention rollup `retentionRollups/{uid}`. */
  retentionRollup: (uid: string) => Promise<number>;
  userTree: (uid: string, preserveChildProof?: boolean) => Promise<{ deleted: number; note?: string }>;
  storageFiles: (uid: string) => Promise<{ deleted: number; note?: string }>;
  authUser: (uid: string) => Promise<void>;
}

const CLASS_ORDER: Array<Exclude<keyof DeletionOps, "authUser">> = [
  "revenuecat",
  "entitlements",
  "referral",
  "pushTokens",
  "aiQuota",
  "consultRequests",
  "waitlist",
  "shares",
  "childData",
  "families",
  "digestOptIn",
  "retentionRollup",
  "userTree",
  "storageFiles",
];

/**
 * B-DATA-01: every TOP-LEVEL Firestore collection whose document id is the uid
 * (as declared in firestore.rules), and the deletion class that removes it.
 * accountDeletion.test.ts parses the rules file and fails when a uid-keyed
 * collection appears with no class here — the omission that left
 * `digestOptIn/{uid}` (an email address) and `retentionRollups/{uid}` behind
 * after a "complete" deletion.
 */
export const UID_KEYED_COLLECTIONS: Readonly<Record<string, Exclude<keyof DeletionOps, "authUser">>> = {
  users: "userTree",
  entitlements: "entitlements",
  retentionRollups: "retentionRollup",
  digestOptIn: "digestOptIn",
};

/** Top-level collection names (server-side copies of the client constants,
 *  which live behind the browser SDK in lib/retentionRollup.ts). */
export const RETENTION_ROLLUP_COLLECTION = "retentionRollups";

export const DELETION_CLASS_ORDER: ReadonlyArray<Exclude<keyof DeletionOps, "authUser">> = CLASS_ORDER;

export async function runAccountDeletion(
  ops: DeletionOps,
  uid: string,
  email: string | null,
): Promise<AccountDeletionReceipt> {
  const classes: DeletionClassResult[] = [];

  for (const name of CLASS_ORDER) {
    // An unsuccessful child sweep must be discoverable and authorized on
    // the next request. Membership anchors family pointers and tombstones.
    // A legacy owner's original profile may be their only proof.
    const childPending = classes.some(c => c.class === "childData" && c.failed > 0);
    if (name === "families" && childPending) {
      classes.push({ class: name, attempted: false, deleted: 0, failed: 1, error: "Family cleanup deferred until child deletion succeeds" });
      continue;
    }
    const run = async (): Promise<DeletionClassResult> => {
      const result =
        name === "waitlist" ? await ops.waitlist(email)
          : name === "shares" ? await ops.shares(uid, email)
            : name === "userTree" ? await ops.userTree(uid, childPending)
              : await (ops[name] as (uid: string) => Promise<number | { deleted: number; note?: string }>)(uid);
      const { deleted, note } = typeof result === "number" ? { deleted: result, note: undefined } : result;
      return { class: name, attempted: true, deleted, failed: 0, ...(note ? { note } : {}) };
    };
    try {
      classes.push(await run());
    } catch (err1) {
      // One retry per class — transient Firestore errors are common at scale.
      try {
        classes.push(await run());
      } catch (err2: unknown) {
        const message = err2 instanceof Error ? err2.message : String(err2);
        classes.push({ class: name, attempted: true, deleted: 0, failed: 1, error: message });
        logger.error("Account deletion class failed after retry", err2 instanceof Error ? err2 : undefined, { uid, class: name });
      }
    }
  }

  const complete = classes.every((c) => c.failed === 0);
  let authDeleted = false;
  if (complete) {
    // Auth LAST, and only on a fully clean sweep — a partial failure keeps the
    // account alive so the deletion can be retried (honest partial state).
    try {
      await ops.authUser(uid);
      authDeleted = true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      classes.push({ class: "authUser", attempted: true, deleted: 0, failed: 1, error: message });
    }
  }

  return {
    uid,
    complete: complete && authDeleted,
    authDeleted,
    receiptAt: new Date().toISOString(),
    classes,
  };
}

/* ────────────────────────── Firestore wiring ────────────────────────── */

/** aiQuota meters that key on the uid (quotaStore doc id = `{name}_{key}_{start}`).
 *  These docs also self-expire ≤24h via the TTL policy on `expireAt`. */
const UID_METERS = ["ai_hourly", "coach_daily", "tts_chars_daily", "img_user_daily", "live_session", "right_now_daily"];

/** Batch-delete every doc a query matches; returns the count. */
async function deleteByQuery(db: Firestore, query: FirebaseFirestore.Query): Promise<number> {
  let total = 0;
  for (;;) {
    const snap = await query.limit(400).get();
    if (snap.empty) return total;
    const batch = db.batch();
    for (const doc of snap.docs) batch.delete(doc.ref);
    await batch.commit();
    total += snap.size;
    if (snap.size < 400) return total;
  }
}

export interface FirestoreDeletionStores {
  /** B-GA-09 round 7: the ONE per-child server erase (server/childErase.eraseChildServerData,
   *  the same /privacy/erase runs, with its erase record dropped): returns what it removed. */
  eraseChild: (ownerUid: string, childId: string) => Promise<number>;
  /** Children this device still has an unfinished erase for, each already checked
   *  with mayEraseChild by the route (DeleteAccountModal sends them). */
  pendingChildIds?: readonly string[];
  /** FamilyService.mayEraseChild: the owner check every per-child server erase
   *  needs. A profile doc under users/{uid}/children is client-writable for any
   *  id, so it is never authority to erase that id's server data. */
  mayEraseChild: (uid: string, childId: string) => Promise<boolean>;
  /** FamilyService.eraseStanding: mayEraseChild with its reason, and a THROW when
   *  ownership could not be decided (a legacy claim's lookup failed). Account
   *  deletion uses it when present, so a failed lookup is never read as "not
   *  owned" (which would delete the legacy owner's only proof with userTree). */
  eraseStanding?: (uid: string, childId: string) => Promise<EraseStanding>;
  pushTokensRemove: (uid: string) => Promise<void>;
  /** B-DATA-01: DigestOptInStore.remove — the same delete DELETE /digest/email-optin runs. */
  digestOptInRemove: (uid: string) => Promise<void>;
  /** H05 S3: the household plan's writer (default: Firestore on the same database). */
  householdPlan?: HouseholdPlanLifecycle;
}

export function createFirestoreDeletionOps(
  config: ArborConfig,
  stores: FirestoreDeletionStores,
  fetchImpl: typeof fetch = fetch,
): DeletionOps {
  if (!getApps().length) {
    initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
  }
  const db = getFirestore(config.firestoreDatabaseId);
  const standingOf = (uid: string, childId: string): Promise<EraseStanding> =>
    stores.eraseStanding
      ? stores.eraseStanding(uid, childId)
      : stores.mayEraseChild(uid, childId).then((may) => (may ? "erase" : "not-owned"));

  return {
    async revenuecat(uid) {
      if (!config.revenuecatSecretApiKey) {
        return { deleted: 0, note: "skipped: REVENUECAT_SECRET_API_KEY not configured" };
      }
      const res = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${config.revenuecatSecretApiKey}` },
      });
      // 404 = no subscriber record — nothing to delete is a clean outcome.
      if (res.ok || res.status === 404) return { deleted: res.ok ? 1 : 0 };
      throw new Error(`RevenueCat subscriber delete failed: HTTP ${res.status}`);
    },

    async entitlements(uid) {
      await db.collection("entitlements").doc(uid).delete();
      return 1;
    },

    async referral(uid) {
      let count = await deleteByQuery(db, db.collection("referralCodes").where("uid", "==", uid));
      await db.collection("referralGrants").doc(uid).delete();
      count += 1;
      // B-GROWTH-43: the family's one offer redemption.
      await db.collection("offerRedemptions").doc(uid).delete();
      count += 1;
      // This uid also appears inside OTHER referrers' activatedBy ledgers.
      const ledgers = await db.collection("referralGrants").where("activatedBy", "array-contains", uid).get();
      for (const doc of ledgers.docs) {
        await doc.ref.update({ activatedBy: FieldValue.arrayRemove(uid) });
        count += 1;
      }
      return count;
    },

    async pushTokens(uid) {
      await stores.pushTokensRemove(uid);
      return 1;
    },

    async aiQuota(uid) {
      let deleted = 0;
      for (const meter of UID_METERS) {
        const prefix = `${meter}_${uid}_`;
        deleted += await deleteByQuery(
          db,
          db.collection("aiQuota")
            .where(FieldPath.documentId(), ">=", prefix)
            .where(FieldPath.documentId(), "<", `${prefix}`),
        );
      }
      return { deleted, note: "quota windows also self-expire within 24h (TTL)" };
    },

    async consultRequests(uid) {
      return deleteByQuery(db, db.collection("consultRequests").where("ownerUid", "==", uid));
    },

    async waitlist(email) {
      if (!email) return { deleted: 0, note: "no account email — nothing to match" };
      const id = Buffer.from(email.toLowerCase()).toString("base64url");
      const ref = db.collection("waitlist").doc(id);
      const snap = await ref.get();
      if (!snap.exists) return { deleted: 0 };
      await ref.delete();
      return { deleted: 1 };
    },

    async shares(uid, email) {
      // H05 S3 (ii): before the grants this adult RECEIVED go, every owner who let them in
      // forgets them in the household plan (uid, email, usual-week line; past dates keep the
      // role). One owner's failure is queued for a later run (householdAdultSweeps) and never
      // aborts the deletion; if even the queue fails, this class fails BEFORE any grant is
      // deleted, so the retry still finds the owners.
      const received = new Map<string, ShareGrant>();
      for (const snap of await Promise.all([
        db.collection("shares").where("recipientUid", "==", uid).get(),
        ...(email ? [db.collection("shares").where("recipientEmail", "==", email.toLowerCase()).get()] : []),
      ])) for (const d of snap.docs) { const g = d.data() as ShareGrant; if (g && g.ownerUid && g.ownerUid !== uid) received.set(d.ref.id, { ...g, id: g.id ?? d.ref.id }); }
      const byOwner = new Map<string, ShareGrant[]>();
      for (const g of received.values()) byOwner.set(g.ownerUid, [...(byOwner.get(g.ownerUid) ?? []), g]);
      const lifecycle = stores.householdPlan ?? new FirestoreHouseholdPlanLifecycle(db);
      let rewritten = 0;
      let queued = 0;
      // Queued removals (householdAdultSweeps): this account's own household goes whole with
      // userTree, so the removals queued for it go now (a late run would otherwise write into the
      // deleted tree, and the records hold other adults' uids). A removal queued to take THIS adult
      // off another owner's plan is run now and its record deleted; one that fails again stays,
      // since only it still takes the adult off that plan.
      const sweeps = db.collection(ADULT_SWEEPS_COLLECTION);
      const ownSweeps = await deleteByQuery(db, sweeps.where("ownerUid", "==", uid));
      for (const d of (await sweeps.where("uids", "array-contains", uid).get()).docs) {
        const v = d.data() as { ownerUid?: unknown; uids?: unknown; grantIds?: unknown };
        const strings = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string" && !!y) : []);
        if (typeof v.ownerUid !== "string" || !v.ownerUid || v.ownerUid === uid) { await d.ref.delete(); continue; }
        try {
          rewritten += await lifecycle.removeAdult(v.ownerUid, { uids: strings(v.uids), grantIds: strings(v.grantIds) });
          await d.ref.delete();
        } catch {
          queued += 1;
        }
      }
      for (const [ownerUid, grants] of byOwner) {
        const adult = departingAdultOf(grants);
        const r = await removeAdultsOrQueue(lifecycle, ownerUid, [{ uids: [...new Set([uid, ...adult.uids])], grantIds: adult.grantIds }]);
        rewritten += r.rewritten;
        queued += r.queued;
      }
      let count = await deleteByQuery(db, db.collection("shares").where("ownerUid", "==", uid));
      if (email) {
        // Grants where this user is the RECIPIENT — deleting revokes their access.
        count += await deleteByQuery(db, db.collection("shares").where("recipientEmail", "==", email.toLowerCase()));
      }
      // H05 S3: an accepted grant whose recipient email changed since is still this adult's.
      count += await deleteByQuery(db, db.collection("shares").where("recipientUid", "==", uid));
      const notes = [
        ...(byOwner.size || rewritten || queued ? [`${byOwner.size} household plan(s) cleared of this adult (${rewritten} row(s))${queued ? `; ${queued} queued for retry` : ""}`] : []),
        ...(ownSweeps ? [`${ownSweeps} queued household removal(s) of this account's plan deleted`] : []),
      ];
      return notes.length ? { deleted: count + ownSweeps, note: notes.join("; ") } : count;
    },

    async childData(uid) {
      // Enumerate the user's children, then run the SAME per-child server erase
      // /privacy/erase uses (server/childErase). The client tree under
      // users/{uid} falls to userTree's recursiveDelete afterwards.
      const children = await db.collection(`users/${uid}/children`).get();
      // The account may write users/{uid}/children/{anyId}, so a profile doc
      // names a child, it does not prove it is this account's: only an id this
      // account may erase (its family's child, its family's unfinished erase, or
      // a legacy child it provably created) reaches the server erase. For any
      // other id only the account's own profile copy goes, with userTree.
      // A child whose ownership could not be decided (a failed lookup) is NOT
      // "not owned": the class fails after the decided children are erased, so
      // the receipt is incomplete, Auth is kept and the parent can retry; and
      // userTree keeps that profile, the only proof a legacy owner has.
      const ids = new Set<string>();
      let notOwned = 0;
      let unprovenLegacy = 0;
      let undecided = 0;
      for (const child of children.docs) {
        let standing: EraseStanding;
        try {
          standing = await standingOf(uid, child.id);
        } catch {
          undecided += 1;
          continue;
        }
        if (standing === "erase") ids.add(child.id);
        else if (standing === "unproven-legacy") unprovenLegacy += 1;
        else notOwned += 1;
      }
      const owned = ids.size;
      // B-GA-09 round 7: children this device still has an unfinished erase for
      // (the route checked each with mayEraseChild).
      for (const id of stores.pendingChildIds ?? []) ids.add(id);
      // B-GA-09 round 6: a child whose erase stopped half way is no longer under
      // users/{uid}/children (the device half removed its profile), but the
      // server still holds its record, ledger, consents and book files. Find it
      // through the user's real families: every child an erase was started for
      // (erasedChildren, written first by /privacy/erase), and every child
      // pointer of a family this account is the last member of. Round 7: never
      // through the shared placeholder family (its members are unrelated
      // accounts), and never a child whose record now names another family (a
      // re-parented child leaves its old pointer behind): only that stale
      // pointer or record goes.
      let stale = 0;
      const memberships = await db.collectionGroup("members").where("userId", "==", uid).get();
      for (const member of memberships.docs) {
        // Only a real families/{id}/members/{uid} doc is a membership.
        if (!familyIdOfMembership(member.ref.path, uid)) continue;
        const familyRef = member.ref.parent.parent;
        if (!familyRef || familyRef.id === LEGACY_FAMILY_ID) continue;
        const found: Array<{ id: string; ref: FirebaseFirestore.DocumentReference }> = [];
        const started = await db.collection(ERASED_CHILDREN_COLLECTION).where("familyId", "==", familyRef.id).get();
        for (const record of started.docs) found.push({ id: record.id, ref: record.ref });
        const members = await familyRef.collection("members").limit(2).get();
        if (members.docs.every((m) => m.id === uid)) {
          for (const pointer of (await familyRef.collection("childRefs").get()).docs) found.push({ id: pointer.id, ref: pointer.ref });
        }
        for (const { id, ref } of found) {
          if (ids.has(id)) continue;
          const owner = (await db.collection("children").doc(id).get()).data()?.familyId;
          if (typeof owner === "string" && owner && owner !== familyRef.id) {
            await ref.delete(); // the stale pointer or record only; the child is another family's
            stale += 1;
            continue;
          }
          ids.add(id);
        }
      }
      if (stale > 0) logger.info("Account deletion left children of another family untouched", { staleReferences: stale });
      let deleted = 0;
      for (const childId of ids) {
        deleted += await stores.eraseChild(uid, childId);
        deleted += 1; // the child profile doc itself (eraseChild removes children/{id}; the users-tree copy falls to userTree)
      }
      if (notOwned > 0) logger.info("Account deletion removed profile copies of children it does not own; their server data is untouched", { profileCopies: notOwned });
      // Counted apart: a legacy child with no proof may be this parent's own, and
      // its server data stays in the placeholder family for a manual migration.
      if (unprovenLegacy > 0) logger.warn("Account deletion left legacy children it could not prove this account created; their server data is untouched", { unprovenLegacyChildren: unprovenLegacy });
      if (undecided > 0) {
        throw new Error(`the ownership of ${undecided} child profile(s) could not be checked; their server data and profiles were kept, retry the deletion later`);
      }
      const left = ids.size - owned;
      return { deleted, note: `${owned} child profile(s) erased${left > 0 ? `; ${left} left by an unfinished erase` : ""}${notOwned > 0 ? `; ${notOwned} profile copy(ies) of a child this account does not own removed, its server data untouched` : ""}${unprovenLegacy > 0 ? `; ${unprovenLegacy} legacy child(ren) without proof that this account created them: server data left for a manual check` : ""}${stale > 0 ? `; ${stale} stale reference(s) to another family's child removed` : ""}` };
    },

    async families(uid) {
      // ⚠ default-family trap: family docs are shared-literal-keyed, so a
      // family is ONLY removed when this uid was its last member.
      const memberships = await db.collectionGroup("members").where("userId", "==", uid).get();
      let deleted = 0;
      for (const member of memberships.docs) {
        // Only a real families/{id}/members/{uid} doc is a membership (a stray
        // one in the account's own tree goes with userTree).
        if (!familyIdOfMembership(member.ref.path, uid)) continue;
        const familyRef = member.ref.parent.parent;
        await member.ref.delete();
        deleted += 1;
        if (familyRef) {
          const remaining = await familyRef.collection("members").limit(1).get();
          if (remaining.empty) {
            await db.recursiveDelete(familyRef);
            deleted += 1;
          }
        }
      }
      return { deleted };
    },

    async digestOptIn(uid) {
      await stores.digestOptInRemove(uid);
      return 1;
    },

    async retentionRollup(uid) {
      await db.collection(RETENTION_ROLLUP_COLLECTION).doc(uid).delete();
      return 1;
    },

    async userTree(uid, preserveChildProof = false) {
      // users/{uid} recursiveDelete covers children/** (all 33 subcollections),
      // insights, and users/{uid}/events (analytics + attribution). It runs even
      // when childData failed, so it re-checks every child profile itself and
      // keeps undecided profiles plus owned profiles pending a child retry.
      // Their original creation times can be a legacy owner's only proof.
      const userRef = db.doc(`users/${uid}`);
      const keep = new Set<string>();
      for (const child of (await db.collection(`users/${uid}/children`).get()).docs) {
        try {
          const standing = await standingOf(uid, child.id);
          if (preserveChildProof && standing === "erase") keep.add(child.id);
        } catch {
          keep.add(child.id);
        }
      }
      if (keep.size === 0) {
        await db.recursiveDelete(userRef);
        return { deleted: 1, note: "users/{uid} tree removed recursively" };
      }
      for (const sub of await userRef.listCollections()) {
        if (sub.id !== "children") {
          await db.recursiveDelete(sub);
          continue;
        }
        for (const ref of await sub.listDocuments()) {
          if (!keep.has(ref.id)) await db.recursiveDelete(ref);
        }
      }
      await userRef.delete();
      throw new Error(`kept ${keep.size} child profile(s) needed for an ownership check or unfinished erase; retry the deletion later`);
    },

    async storageFiles(uid) {
      const bucketName = config.storageBucket;
      if (!bucketName) return { deleted: 0, note: "skipped: no storage bucket configured" };
      const prefix = `users/${uid}/`;
      try {
        const bucket = getStorage().bucket(bucketName);
        const listing = await bucket.getFiles({ prefix, maxResults: 1, autoPaginate: false }).catch((error: unknown) => {
          if (isMissingStorageBucket(error)) return null;
          throw error;
        });
        if (listing === null) return { deleted: 0, note: "bucket not provisioned" };
        await bucket.deleteFiles({ prefix });
        await verifyEmptyStoragePrefix(bucket, prefix);
        return { deleted: 1, note: `storage prefix users/${uid}/ removed` };
      } catch {
        // A failed class appears in the parent's receipt. Keep private paths out.
        throw new Error("Account storage deletion could not be verified");
      }
    },

    async authUser(uid) {
      const auth = getAuth();
      await auth.revokeRefreshTokens(uid);
      await auth.deleteUser(uid);
    },
  };
}
