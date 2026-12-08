/**
 * H05 S2/S3 — the household plan's data lifecycle on the server (ADR 0007 addendum).
 *
 * S2, a child's server erase (server/childErase.ts) is a complete second writer:
 *  1. the erase record (users/{owner}/scopeMigrations/erased) gains the child in ONE
 *     transaction, merged with what is stored (never a blind set, which would drop a
 *     sibling's pending entry), with the client's own helpers (lib/scopeHomes.ts
 *     parseErased / erasedRecordAt / pruneErased) and the same shape the client's
 *     recordChildErase writes: server times on the entry and on `at`;
 *  2. each household date naming the child loses it, and a date that named only that
 *     child goes (householdAfterChildErase), each row re-read in its own transaction;
 *  3. the child's old users/{owner}/children/{child}/familyPlanDates rows are deleted.
 * Every step is idempotent: a retry (the pending erase, a lost response) finds nothing
 * left to change and counts 0.
 *
 * S3, an adult who leaves the household (Guy, 8 Dec 2026: "Remove it"): when a
 * co-parent or carer loses their last grant from the owner, deletes their own account,
 * or the child their grant named is erased, the owner's household rows and the old
 * per-child rows not yet carried forget them (lib/familyPlan/model.ts withoutAdult):
 * uid, email and grantId go, a date keeps only the role, and their usual-week line goes.
 * A rewrite that fails is queued in `householdAdultSweeps` (server-only: rules deny the
 * client) and retried by the phone-alerts job's run; the record is deleted once done.
 */
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { FieldValue, getFirestore, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, erasedRecordAt, householdAfterChildErase, parseErased, pruneErased } from "../lib/scopeHomes.js";
import { FAMILY_PLAN_COLLECTION, withoutAdult, type DepartingAdult } from "../lib/familyPlan/model.js";
import { isShareActive, type ShareGrant } from "../sharing/shares.js";
import { carerUid } from "../lib/familyPlan/carerView.js";

export interface ChildPlanErase {
  /** Household dates rewritten or removed. */
  householdPlanDates: number;
  /** The child's old per-child familyPlanDates rows deleted. */
  legacyPlanDates: number;
}

export interface HouseholdPlanLifecycle {
  /** S2 step 1: the child joins the owner's erase record (one transaction, merged). */
  recordChildErase(ownerUid: string, childId: string): Promise<void>;
  /** S2 steps 2–3: the child comes off the household and its old plan rows go. */
  eraseChild(ownerUid: string, childId: string): Promise<ChildPlanErase>;
  /** S3: the adult comes off the owner's household and old plan rows; returns rows rewritten. */
  removeAdult(ownerUid: string, adult: DepartingAdult): Promise<number>;
  /** S3: a removal that failed, kept for a later run (throws when it cannot be kept). */
  queueAdultSweep(ownerUid: string, adult: DepartingAdult): Promise<void>;
  /** Retries queued removals; returns how many finished. */
  runQueuedSweeps(limit?: number): Promise<{ done: number; failed: number }>;
}

export const ADULT_SWEEPS_COLLECTION = "householdAdultSweeps";

type Row = { id: string; childIds?: unknown };

/** Rewrite one row inside a transaction that re-reads it; `change` null = delete, same object = no write. */
async function rewriteRow<T extends Row>(db: Firestore, ref: DocumentReference, change: (row: T) => T | null): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const row = { ...(snap.data() as object), id: ref.id } as T;
    const next = change(row);
    if (next === row) return false;
    if (next === null) tx.delete(ref);
    else {
      const { id: _id, ...data } = next as T & Record<string, unknown>;
      tx.set(ref, data);
    }
    return true;
  });
}

/** The adult a set of share grants names, as the plan knows them (uid, carer uid, grant ids). */
export function departingAdultOf(grants: readonly Pick<ShareGrant, "id" | "role" | "recipientUid">[]): DepartingAdult {
  const uids = new Set<string>();
  const grantIds = new Set<string>();
  for (const g of grants) {
    grantIds.add(g.id);
    if (g.role === "carer") uids.add(carerUid(g.id));
    else if (typeof g.recipientUid === "string" && g.recipientUid) uids.add(g.recipientUid);
  }
  return { uids: [...uids], grantIds: [...grantIds] };
}

/**
 * The adults who leave the owner's household when `ending` grants end: per adult (their
 * uid, else their email), the grants that end, unless the adult still holds another live
 * grant from the owner (`remaining`). A carer grant is its own adult (`carer:<grantId>`).
 */
export function adultsLeaving(
  ending: readonly ShareGrant[],
  remaining: readonly ShareGrant[],
  now = Date.now(),
): DepartingAdult[] {
  const endingIds = new Set(ending.map((g) => g.id));
  const key = (g: Pick<ShareGrant, "id" | "role" | "recipientUid" | "recipientEmail">) =>
    g.role === "carer" ? `carer:${g.id}` : g.recipientUid ? `uid:${g.recipientUid}` : `email:${(g.recipientEmail ?? "").toLowerCase()}`;
  const stillIn = new Set(remaining.filter((g) => !endingIds.has(g.id) && isShareActive(g, now) && (g.role === "co_parent" || g.role === "carer")).map(key));
  const groups = new Map<string, ShareGrant[]>();
  for (const g of ending) {
    if (g.role !== "co_parent" && g.role !== "carer") continue;
    const k = key(g);
    if (stillIn.has(k)) continue;
    groups.set(k, [...(groups.get(k) ?? []), g]);
  }
  // A co-parent's every grant from this owner (revoked ones too) names requests they were sent.
  for (const [k, list] of groups) {
    if (!k.startsWith("uid:")) continue;
    for (const g of remaining) if (key(g) === k && !list.some((x) => x.id === g.id)) list.push(g);
  }
  return [...groups.values()].map(departingAdultOf).filter((a) => a.uids.length + (a.grantIds?.length ?? 0) > 0);
}

export class FirestoreHouseholdPlanLifecycle implements HouseholdPlanLifecycle {
  constructor(private readonly db: Firestore) {}

  private household(ownerUid: string) {
    return this.db.collection(`users/${ownerUid}/${HOUSEHOLD_PLAN_COLLECTION}`);
  }

  async recordChildErase(ownerUid: string, childId: string): Promise<void> {
    const ref = this.db.doc(`users/${ownerUid}/${SCOPE_MIGRATIONS_COLLECTION}/${ERASED_CHILDREN_DOC}`);
    // The profiles the account lists (A2-10): an older entry whose child is still listed is
    // never pruned; unreadable, nothing is pruned.
    let listed: string[] | null;
    try { listed = (await this.db.collection(`users/${ownerUid}/children`).get()).docs.map((d) => d.id); } catch { listed = null; }
    await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists ? snap.data() : null;
      const kept = pruneErased(parseErased(data), erasedRecordAt(data), listed);
      tx.set(ref, { children: { ...kept, [childId]: FieldValue.serverTimestamp() }, at: FieldValue.serverTimestamp() });
    });
  }

  async eraseChild(ownerUid: string, childId: string): Promise<ChildPlanErase> {
    const snap = await this.household(ownerUid).get();
    const rows = snap.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as Row);
    const { rewrite, remove } = householdAfterChildErase(rows, childId);
    let householdPlanDates = 0;
    for (const id of [...remove, ...rewrite.map((r) => r.id)]) {
      // Re-read: a co-parent's answer or the owner's edit since the read above survives.
      const changed = await rewriteRow<Row>(this.db, this.household(ownerUid).doc(id), (row) => {
        const after = householdAfterChildErase([row], childId);
        return after.remove.length ? null : after.rewrite[0] ?? row;
      });
      if (changed) householdPlanDates += 1;
    }
    const legacy = await this.db.collection(`users/${ownerUid}/children/${childId}/${FAMILY_PLAN_COLLECTION}`).get();
    for (const d of legacy.docs) await d.ref.delete();
    return { householdPlanDates, legacyPlanDates: legacy.docs.length };
  }

  async removeAdult(ownerUid: string, adult: DepartingAdult): Promise<number> {
    if (adult.uids.length + (adult.grantIds?.length ?? 0) === 0) return 0;
    const refs: DocumentReference[] = [];
    const collect = (docs: FirebaseFirestore.QueryDocumentSnapshot[]) => {
      for (const d of docs) {
        const row = { ...(d.data() as object), id: d.id } as Row;
        if (withoutAdult(row, adult) !== row) refs.push(d.ref);
      }
    };
    collect((await this.household(ownerUid).get()).docs);
    // The old per-child rows not yet carried hold the same adults (a carry would bring them back).
    for (const child of (await this.db.collection(`users/${ownerUid}/children`).get()).docs) {
      collect((await this.db.collection(`users/${ownerUid}/children/${child.id}/${FAMILY_PLAN_COLLECTION}`).get()).docs);
    }
    let n = 0;
    for (const ref of refs) if (await rewriteRow<Row>(this.db, ref, (row) => withoutAdult(row, adult))) n += 1;
    return n;
  }

  async queueAdultSweep(ownerUid: string, adult: DepartingAdult): Promise<void> {
    await this.db.collection(ADULT_SWEEPS_COLLECTION).doc().set({
      ownerUid, uids: [...adult.uids], grantIds: [...(adult.grantIds ?? [])], queuedAt: new Date().toISOString(),
    });
  }

  async runQueuedSweeps(limit = 20): Promise<{ done: number; failed: number }> {
    const snap = await this.db.collection(ADULT_SWEEPS_COLLECTION).limit(limit).get();
    let done = 0;
    let failed = 0;
    for (const d of snap.docs) {
      const v = d.data() as { ownerUid?: unknown; uids?: unknown; grantIds?: unknown };
      const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && !!s) : []);
      try {
        if (typeof v.ownerUid === "string" && v.ownerUid) await this.removeAdult(v.ownerUid, { uids: strings(v.uids), grantIds: strings(v.grantIds) });
        await d.ref.delete();
        done += 1;
      } catch {
        failed += 1; // kept for the next run
      }
    }
    return { done, failed };
  }
}

/**
 * S3 (i)/(iii): take the adults off the owner's household; a failure is queued for the next
 * run instead (best effort: a revoke or an erase never fails on it, and the adult still goes).
 * Returns rows rewritten now.
 */
export async function removeAdultsOrQueue(lifecycle: HouseholdPlanLifecycle, ownerUid: string, adults: readonly DepartingAdult[]): Promise<{ rewritten: number; queued: number }> {
  let rewritten = 0;
  let queued = 0;
  for (const adult of adults) {
    try {
      rewritten += await lifecycle.removeAdult(ownerUid, adult);
    } catch {
      await lifecycle.queueAdultSweep(ownerUid, adult);
      queued += 1;
    }
  }
  return { rewritten, queued };
}

/** The production writer (Cloud Run ADC), connected on first use. */
export function createHouseholdPlanLifecycle(config: ArborConfig): HouseholdPlanLifecycle {
  let real: FirestoreHouseholdPlanLifecycle | null = null;
  const get = () => {
    if (!real) {
      if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
      real = new FirestoreHouseholdPlanLifecycle(getFirestore(config.firestoreDatabaseId));
    }
    return real;
  };
  return {
    recordChildErase: (o, c) => get().recordChildErase(o, c),
    eraseChild: (o, c) => get().eraseChild(o, c),
    removeAdult: (o, a) => get().removeAdult(o, a),
    queueAdultSweep: (o, a) => get().queueAdultSweep(o, a),
    runQueuedSweeps: (n) => get().runQueuedSweeps(n),
  };
}
