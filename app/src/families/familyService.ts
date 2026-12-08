import { randomUUID } from "crypto";
import { logger } from "../server/logger.js";

/** Pre-OWN-1 memory appends stamped this shared literal; such a child has no real owner yet. */
export const LEGACY_FAMILY_ID = "default-family";

/** B-GA-09 round 5: `erasedChildren/{childId}` = { childId, familyId, erasedAt, expireAt }, written by
 *  the per-child erase before it deletes anything (FirestoreMemoryStore.eraseChild). Ids only, no child
 *  data; Firestore's TTL policy on `expireAt` removes it (docs/compliance/child-data-register.md). */
export const ERASED_CHILDREN_COLLECTION = "erasedChildren";
export const ERASE_TOMBSTONE_DAYS = 30;

/** OWN-1 legacy claim: a legacy child (familyId 'default-family' or none) moves
 *  only into the family of the account that provably created it. The proof is
 *  RELATIVE, not a calendar date (a date fixed in source would strand every
 *  child the still-live release parents to 'default-family' before this one
 *  ships): the account's own profile doc `users/{uid}/children/{childId}` must
 *  have a Firestore createTime (server-assigned, not client-settable) no later
 *  than this window after the child's anchor, the createTime of `children/{id}`
 *  (or of its oldest ledger event when that doc is missing). A child created
 *  from a profile has the profile first; a server-issued id (`issueChild`) has
 *  the child doc first and the profile moments later, and that id is returned
 *  only to its issuer. A profile doc written later for an id someone learnt
 *  (any account may write one under its own tree, for any id) proves nothing.
 *  The window allows for a device that was offline between issue and write. */
export const LEGACY_CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;

/** OWN-1: `legacyShared/{childId}` = { childId, markedAt }, server-only (rules
 *  deny every client read and write). Written the first time a legacy claim
 *  finds that two accounts hold a proving profile for one id, so the claim
 *  stays 'shared' for good: when one of those profiles later goes (account
 *  deletion removes it with users/{uid}), the other account must not turn
 *  'proven' and receive the ledger, which holds both households' facts. Ids
 *  only, no child data; removed only by the manual legacy migration. */
export const LEGACY_SHARED_COLLECTION = "legacyShared";

/** Ids every pre-OWN-1 install could use for its own child: the sample
 *  profile (`defaultChildProfile.id` in initialData.ts, also the fallback
 *  active profile). One legacy ledger under such an id can hold facts from
 *  many households, whatever the profiles' dates say, so a claim is always
 *  'shared'; only the manual legacy migration may split it. */
export const SHARED_LEGACY_CHILD_IDS: ReadonlySet<string> = new Set(["dylan-demo"]);

/** The unclaimed-legacy counter keeps at most this many ids per process. */
const UNCLAIMED_LEGACY_CAP = 10_000;

/** Why a legacy child was (or was not) moved to a claimant's family. */
export type LegacyClaim = "proven" | "no-claimant" | "no-proof" | "shared" | "lookup-failed";

/** May an account's deletion erase a child's server data?
 *  - "erase": it may (owner, its family's unfinished erase, or a legacy child it provably created);
 *  - "not-owned": the id is another family's child, or nothing this account can reach;
 *  - "unproven-legacy": a legacy child this account has no proof for (no-proof, or another
 *    account holds an in-window profile too): its server data stays where it is.
 *  A question that could not be answered (OwnershipUndecidedError) is none of these. */
export type EraseStanding = "erase" | "not-owned" | "unproven-legacy";

/** The ownership of a child could not be decided (a failed lookup, e.g. an index
 *  still building or a transient Firestore error). Never read as "not owned":
 *  account deletion keeps the profile, which is the only proof a legacy owner has. */
export class OwnershipUndecidedError extends Error {
  constructor(readonly childId: string) {
    super("The ownership of a child profile could not be checked");
    this.name = "OwnershipUndecidedError";
  }
}

/** B-GA-09 round 8: a write to a child whose erase is under way or done. The
 *  routes answer it as 410 Gone; nothing is written and nothing re-created. */
export class ChildErasedError extends Error {
  readonly status = 410;
  constructor() {
    super("This child's data was erased.");
    this.name = "ChildErasedError";
  }
}

/** Does this erase record still stand (unexpired)? */
const recordStands = (record: Record<string, unknown> | undefined): boolean =>
  !!record && toMillis(record.expireAt) > Date.now();

/** A Firestore Timestamp, Date or ISO string → epoch ms (NaN when absent). */
const toMillis = (v: unknown): number =>
  typeof v === "number" ? v
  : v instanceof Date ? v.getTime()
  : typeof v === "string" ? Date.parse(v)
  : v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis: () => number }).toMillis()
  : NaN;

/** Families and members are provisioned by the server only, at exactly
 *  `families/{familyId}/members/{uid}`. A collection-group hit on `members`
 *  anywhere else (any other tree that happens to hold a `members` collection)
 *  is not a membership. Returns the family id for a real membership doc of
 *  `uid`, else null. */
export function familyIdOfMembership(path: string, uid: string): string | null {
  const segs = path.split("/");
  return segs.length === 4 && segs[0] === "families" && segs[2] === "members" && segs[3] === uid && segs[1] ? segs[1] : null;
}

const isLegacyFamily = (familyId: unknown): boolean =>
  typeof familyId !== "string" || !familyId || familyId === LEGACY_FAMILY_ID;

export class FamilyService {
  private readonly legacyWindowMs: number;
  /** Legacy children a claimant was refused this process lifetime, kept in
   *  memory only so each is logged once (the log line carries counts only).
   *  Per instance and reset on restart: a signal, not an inventory. The
   *  inventory before a migration is a one-off admin query (runbook). */
  private readonly unclaimedLegacy = new Map<string, LegacyClaim>();

  constructor(private readonly db: FirebaseFirestore.Firestore, options: { legacyClaimWindowMs?: number } = {}) {
    this.legacyWindowMs = options.legacyClaimWindowMs ?? LEGACY_CLAIM_WINDOW_MS;
  }

  /** May `uid` move the legacy child `childId` into its family? Only when its
   *  own profile doc for that id was created no later than the window after
   *  the child's anchor (`anchorCreateTime`, see LEGACY_CLAIM_WINDOW_MS) AND no
   *  other account holds such a doc too (pre-OWN-1 ids such as a name slug
   *  could collide; their one shared ledger then mixes households, and handing
   *  it to either would show it the other's facts). Fails closed.
   *
   *  Other accounts' profiles are found by their `id` field. Every profile is
   *  written with it (ProfileContext: setDoc(doc(path, child.id), child)); a
   *  profile without it would be invisible here, and the first claimant of a
   *  collided id would then win. Only the exact profile path counts.
   *  A 'shared' answer is recorded (LEGACY_SHARED_COLLECTION) and is final. */
  async legacyClaim(uid: string | undefined, childId: string, anchorCreateTime: unknown): Promise<LegacyClaim> {
    if (!uid) return "no-claimant";
    const anchor = toMillis(anchorCreateTime);
    const inWindow = (createTime: unknown) => Number.isFinite(anchor) && toMillis(createTime) <= anchor + this.legacyWindowMs;
    if (SHARED_LEGACY_CHILD_IDS.has(childId)) return "shared";
    try {
      // Once shared, always shared (LEGACY_SHARED_COLLECTION).
      const marker = this.db.collection(LEGACY_SHARED_COLLECTION).doc(childId);
      if ((await marker.get()).exists) return "shared";
      const own = await this.db.collection("users").doc(uid).collection("children").doc(childId).get();
      if (!own.exists || !inWindow(own.createTime)) return "no-proof";
      // Collection-group field index on children.id (firestore.indexes.json).
      const profiles = await this.db.collectionGroup("children").where("id", "==", childId).get();
      for (const doc of profiles.docs) {
        const segs = doc.ref.path.split("/");
        const isProfile = segs.length === 4 && segs[0] === "users" && segs[2] === "children" && segs[3] === childId;
        if (isProfile && segs[1] !== uid && inWindow(doc.createTime)) {
          // A failed write fails the claim closed (lookup-failed, below).
          await marker.set({ childId, markedAt: new Date().toISOString() });
          return "shared";
        }
      }
      return "proven";
    } catch {
      return "lookup-failed";
    }
  }

  /** The anchor of a child whose `children/{id}` doc is missing: the oldest
   *  createTime in a ledger left under it (Firestore keeps subcollections of a
   *  missing doc). undefined = no ledger, so the id is genuinely new. */
  private async orphanLedgerAnchor(childId: string): Promise<number | undefined> {
    const events = await this.db.collection("children").doc(childId).collection("memoryEvents").get();
    if (!events.docs.length) return undefined;
    return Math.min(...events.docs.map((d) => toMillis((d as { createTime?: unknown }).createTime)));
  }

  /** Logged once per child and reason: a child first refused while the index
   *  was building (lookup-failed) is logged again when it is refused for another
   *  reason (no-proof, shared), so the line says why it is unclaimed now. */
  private noteUnclaimedLegacy(childId: string, reason: LegacyClaim) {
    const known = this.unclaimedLegacy.get(childId);
    if (known === reason || (known === undefined && this.unclaimedLegacy.size >= UNCLAIMED_LEGACY_CAP)) return;
    this.unclaimedLegacy.set(childId, reason);
    logger.warn("Legacy child left in the placeholder family", { reason, unclaimedLegacyChildren: this.unclaimedLegacy.size });
  }

  /** The family `uid` is a member of, or null. Read only: it never creates one.
   *  Only a real `families/{id}/members/{uid}` doc counts, and never the legacy
   *  shared placeholder family (its members are unrelated accounts). */
  async findFamilyForUser(uid: string): Promise<{ familyId: string } | null> {
    const existing = await this.db.collectionGroup("members").where("userId", "==", uid).limit(50).get();
    for (const doc of existing.docs) {
      const familyId = familyIdOfMembership(doc.ref.path, uid);
      if (familyId && familyId !== LEGACY_FAMILY_ID) return { familyId };
    }
    return null;
  }

  async ensureFamilyForUser(uid: string): Promise<{ familyId: string }> {
    const found = await this.findFamilyForUser(uid);
    if (found) return found;

    const nextFamilyId = randomUUID();
    const now = new Date().toISOString();
    await this.db.runTransaction(async (transaction) => {
      const familyRef = this.db.collection("families").doc(nextFamilyId);
      const memberRef = familyRef.collection("members").doc(uid);
      transaction.set(familyRef, { familyId: nextFamilyId, createdAt: now, updatedAt: now }, { merge: true });
      transaction.set(memberRef, { userId: uid, role: "parent", createdAt: now, updatedAt: now }, { merge: true });
    });

    return { familyId: nextFamilyId };
  }

  async ensureFamilyMembership(familyId: string, uid: string) {
    const now = new Date().toISOString();
    await this.db.runTransaction(async (transaction) => {
      const familyRef = this.db.collection("families").doc(familyId);
      const memberRef = familyRef.collection("members").doc(uid);
      transaction.set(familyRef, { familyId, createdAt: now, updatedAt: now }, { merge: true });
      transaction.set(memberRef, { userId: uid, role: "parent", createdAt: now, updatedAt: now }, { merge: true });
    });
  }

  /** Authorization: does `uid` belong to the family that owns `childId`?
   *  Fails closed — an unknown child or a missing membership returns false. */
  async ownsChild(uid: string, childId: string): Promise<boolean> {
    if (!uid || !childId) return false;
    const childSnap = await this.db.collection("children").doc(childId).get();
    const familyId = childSnap.exists ? (childSnap.data()?.familyId as string | undefined) : undefined;
    // The shared placeholder family is nobody's: its members are unrelated accounts.
    if (isLegacyFamily(familyId)) return false;
    const memberSnap = await this.db.collection("families").doc(familyId!).collection("members").doc(uid).get();
    return memberSnap.exists;
  }

  /** B-GA-09 round 8: is this child's erase under way or done (an unexpired erase record)? */
  async isErased(childId: string): Promise<boolean> {
    return recordStands((await this.db.collection(ERASED_CHILDREN_COLLECTION).doc(childId).get()).data());
  }

  /** B-GA-09 round 5: may `uid` (re)run the erase of `childId`? While the child doc
   *  exists, only its owner (ownsChild). Once it is gone (an earlier erase reached
   *  its last step), a member of the family named in the child's unexpired erase
   *  tombstone, so a retry after a lost response still reaches every sink. Fails
   *  closed: no doc and no tombstone, an expired one, or a non-member → false.
   *  A legacy child (placeholder family) only by the account that provably
   *  created it (legacyClaim); a claim that could not be decided → false here. */
  async mayEraseChild(uid: string, childId: string): Promise<boolean> {
    try {
      return (await this.eraseStanding(uid, childId)) === "erase";
    } catch (err) {
      if (err instanceof OwnershipUndecidedError) return false;
      throw err;
    }
  }

  /** mayEraseChild with the reason, for account deletion. Throws
   *  OwnershipUndecidedError when a legacy claim could not be decided, so the
   *  caller never mistakes a failed lookup for "not this account's child". */
  async eraseStanding(uid: string, childId: string): Promise<EraseStanding> {
    if (!uid || !childId) return "not-owned";
    const childSnap = await this.db.collection("children").doc(childId).get();
    if (childSnap.exists) {
      // A legacy child is nobody's until claimed; its proven creator may erase it.
      if (isLegacyFamily(childSnap.data()?.familyId)) {
        const claim = await this.legacyClaim(uid, childId, childSnap.createTime);
        if (claim === "proven") return "erase";
        if (claim === "no-proof" || claim === "shared") return "unproven-legacy";
        throw new OwnershipUndecidedError(childId);
      }
      return (await this.ownsChild(uid, childId)) ? "erase" : "not-owned";
    }
    const tomb = (await this.db.collection(ERASED_CHILDREN_COLLECTION).doc(childId).get()).data();
    const familyId = typeof tomb?.familyId === "string" ? tomb.familyId : "";
    // Round 7: the shared placeholder family is nobody's (its members are unrelated accounts).
    if (!familyId || familyId === LEGACY_FAMILY_ID || !(toMillis(tomb?.expireAt) > Date.now())) return "not-owned";
    const memberSnap = await this.db.collection("families").doc(familyId).collection("members").doc(uid).get();
    return memberSnap.exists ? "erase" : "not-owned";
  }

  /** OWN-1 backfill contract: a new child is parented to the caller's real
   *  family. A child doc still stamped with the legacy 'default-family' id (or
   *  none) moves to the caller's family ONLY when `claimantUid` provably created
   *  it (legacyClaim); otherwise it stays where it is, untouched, owned by
   *  nobody (ownsChild is false for the placeholder family), and a count is
   *  logged so it can be migrated deliberately. Memory ledger events fold by
   *  childId (listEvents), so existing events survive a re-parenting untouched.
   *
   *  A child that already belongs to ANOTHER real family is never moved and
   *  never written: any signed-in account could otherwise claim a child by
   *  posting its id to /onboarding/family-child and pass requireChildOwnership
   *  on its ledger, private book files, export and erase. Returns whether the
   *  child is now parented to `familyId` (false = left with its own family). */
  async ensureChild(familyId: string, childId: string, profileSeed: Record<string, unknown> = {}, claimantUid?: string): Promise<boolean> {
    // Nothing is ever parented to the placeholder family.
    if (isLegacyFamily(familyId)) return false;
    const now = new Date().toISOString();
    let unclaimed = null as LegacyClaim | null;
    const parented = await this.db.runTransaction(async (transaction) => {
      unclaimed = null;
      const familyRef = this.db.collection("families").doc(familyId);
      const childRef = this.db.collection("children").doc(childId);
      const childRefInFamily = familyRef.collection("childRefs").doc(childId);

      // B-GA-09 round 8: an erase under way or done (an unexpired erase record)
      // is final: a request that passed the owner check before the erase must
      // not bring children/{id} back for its family afterwards.
      const erased = await transaction.get(this.db.collection(ERASED_CHILDREN_COLLECTION).doc(childId));
      if (erased.exists && recordStands(erased.data())) return false;

      const existing = await transaction.get(childRef);
      const ownerFamily = existing.exists ? (existing.data()?.familyId as unknown) : undefined;
      // A ledger left under a missing child doc is a legacy child too: it is
      // claimed like one, never handed to whoever names its id first.
      const orphanAnchor = existing.exists ? undefined : await this.orphanLedgerAnchor(childId);
      if ((existing.exists && ownerFamily !== familyId) || orphanAnchor !== undefined) {
        if (existing.exists && !isLegacyFamily(ownerFamily)) return false;
        const claim = await this.legacyClaim(claimantUid, childId, existing.exists ? existing.createTime : orphanAnchor);
        if (claim !== "proven") {
          // A ledger append (no claimant) is routine, not a refused claim.
          if (claim !== "no-claimant") unclaimed = claim;
          return false;
        }
      }

      transaction.set(familyRef, { familyId, updatedAt: now }, { merge: true });
      transaction.set(childRef, {
        ...profileSeed,
        childId,
        familyId,
        ...(existing.exists ? {} : { createdAt: now }),
        updatedAt: now
      }, { merge: true });
      transaction.set(childRefInFamily, {
        childId,
        familyId,
        updatedAt: now
      }, { merge: true });
      return true;
    });
    if (unclaimed) this.noteUnclaimedLegacy(childId, unclaimed);
    return parented;
  }

  /** B-DATA-15: a NEW child id is issued here, never chosen by a client. The
   *  id is random (not guessable, no shared timestamp namespace) and its
   *  children/{id} doc is created in the same transaction, already parented
   *  to the caller's family — so no other account can collide with it or
   *  claim it before the parent's own profile write lands. */
  async issueChild(familyId: string): Promise<string> {
    const now = new Date().toISOString();
    for (let attempt = 0; attempt < 3; attempt++) {
      const childId = `child-${randomUUID()}`;
      const created = await this.db.runTransaction(async (transaction) => {
        const childRef = this.db.collection("children").doc(childId);
        if ((await transaction.get(childRef)).exists) return false;
        const familyRef = this.db.collection("families").doc(familyId);
        transaction.set(familyRef, { familyId, updatedAt: now }, { merge: true });
        transaction.set(childRef, { childId, familyId, createdAt: now, updatedAt: now, issuedAt: now });
        transaction.set(familyRef.collection("childRefs").doc(childId), { childId, familyId, updatedAt: now }, { merge: true });
        return true;
      });
      if (created) return childId;
    }
    throw new Error("Could not issue a child id");
  }

  /** B-DATA-15 (defense in depth behind requireChildOwnership): may an event
   *  stamped `familyId` be written to `childId`'s memory ledger? Yes when the
   *  child is (now) parented to that family; when the stamp is the legacy
   *  'default-family' of a pre-OWN-1 fact (no request mints it — it is only
   *  carried by that fact's own later transitions), the child doc exists and
   *  its ledger already holds a legacy-stamped event (this guard does not
   *  check WHICH family may transition it: the routes' ownsChild does);
   *  or when the stamping family shares a member with the owning real family
   *  (one parent, two family docs from concurrent first-login provisioning).
   *  Any other family — a caller who is not a member of the owning family —
   *  is refused, and an append never claims a legacy child (no claimant). */
  async admitsLedgerAppend(familyId: string, childId: string): Promise<boolean> {
    if (await this.ensureChild(familyId, childId)) return true;
    const childSnap = await this.db.collection("children").doc(childId).get();
    if (familyId === LEGACY_FAMILY_ID) {
      if (!childSnap.exists) return false;
      const legacyFacts = await this.db.collection("children").doc(childId).collection("memoryEvents")
        .where("familyId", "==", LEGACY_FAMILY_ID).limit(1).get();
      return legacyFacts.docs.length > 0;
    }
    const owner = childSnap.data()?.familyId;
    if (typeof owner !== "string" || isLegacyFamily(owner)) return false;
    const members = await this.db.collection("families").doc(familyId).collection("members").get();
    for (const member of members.docs) {
      if ((await this.db.collection("families").doc(owner).collection("members").doc(member.id).get()).exists) return true;
    }
    return false;
  }
}
