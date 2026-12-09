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
 * client) and retried by the phone-alerts job's run; the record is deleted once done. Account
 * deletion deletes the records of the owner's household and settles those naming the adult; a
 * run that still meets an owner with nothing left drops the record without writing.
 *
 * Every way a grant ends reaches it: the owner's revoke (revoked FIRST, never blocked by the plan;
 * decided once the revoke commits, so two revokes at once cannot both miss the last grant; a
 * removal that fails is queued, and one that cannot be queued is caught by the revoked-grant
 * sweep below), the carer's own done, hand-back or "can't" (server/carer.ts),
 * a grant that reaches its end date or is revoked (sweepExpiredGrants, run by the phone-alerts
 * job, pages the 45-day window; a carer's end follows the live date), account deletion and child
 * erase. A queued removal only ever takes off grants that really ended (a removal queued for a
 * grant that is live again is spared by the retry). Adults who left before this shipped are taken
 * off once by scripts/household-plan-backfill.mts (reconcileOwner): every owner with plan rows,
 * and every non-owner uid or grant id their rows name that no live grant from the owner backs,
 * so an adult whose grant records were already deleted (an account deleted, a child erased
 * before H05) is found from the rows themselves.
 *
 * The removal first records the adult in users/{owner}/scopeMigrations/departed (one-way keys,
 * lib/familyPlan/model.ts withoutDeparted), so an owner's device that writes a row from an older
 * copy, or a row that starts naming the adult while the rewrite runs, cannot keep them: the
 * client's write filter drops them and a reader heals the row, as it does for an erased child.
 * A co-parent who accepts a new grant is taken off the record (readmitAdult).
 */
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { FieldValue, getFirestore, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, erasedRecordAt, householdAfterChildErase, parseErased, pruneErased } from "../lib/scopeHomes.js";
import { DEPARTED_ADULTS_DOC, FAMILY_PLAN_COLLECTION, FORMER_ADULT_UID, addDeparted, isPlanDate, isUsualWeek, parseDeparted, readmitDeparted, withoutAdult, type DepartingAdult } from "../lib/familyPlan/model.js";
import { isShareActive, type ShareGrant } from "../sharing/shares.js";
import { carerEndsAt, carerUid } from "../lib/familyPlan/carerView.js";
import { findPlanDate } from "./householdPlan.js";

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
  /** S3: a removal kept for a later run (throws when it cannot be kept); returns the record's id. */
  queueAdultSweep(ownerUid: string, adult: DepartingAdult): Promise<string | void>;
  /** S3: a queued removal that finished here (or is no longer due). */
  clearSweep(id: string): Promise<void>;
  /** S3: a co-parent who accepts a new grant is live again: off the owner's departed record. */
  readmitAdult(ownerUid: string, uid: string): Promise<void>;
  /** Retries queued removals; returns how many finished. */
  runQueuedSweeps(limit?: number): Promise<{ done: number; failed: number }>;
  /** S3: co-parent and carer grants that ended (end date reached, or revoked) in the lookback take their adult off. */
  sweepExpiredGrants(now?: number, limit?: number): Promise<{ grants: number; adults: number; queued: number }>;
  /**
   * S3 backfill: every adult whose grants from the owner have all ended comes off (any age), and
   * every adult the rows name that no live grant backs (their grant records are gone); `dryRun` only counts.
   */
  reconcileOwner(ownerUid: string, now?: number, dryRun?: boolean): Promise<{ adults: number; rewritten: number }>;
}

/** A queued sweep this young is left alone: the revoke that queued it may still be running it. */
export const SWEEP_GRACE_MS = 5 * 60_000;
/** How far back the expiry sweep looks (a job down for longer still catches up within it). */
export const EXPIRY_LOOKBACK_DAYS = 45;
/** The sweep pages through the window (a swept or skipped grant never starves a newer one); at most this many pages a run. */
export const SWEEP_MAX_PAGES = 25;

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
  // Stored data is not trusted to be well formed: a missing or non-string email keys the grant alone.
  const key = (g: Pick<ShareGrant, "id" | "role" | "recipientUid" | "recipientEmail">) =>
    g.role === "carer" ? `carer:${g.id}`
      : typeof g.recipientUid === "string" && g.recipientUid ? `uid:${g.recipientUid}`
      : typeof g.recipientEmail === "string" && g.recipientEmail ? `email:${g.recipientEmail.toLowerCase()}`
      : `grant:${g.id}`;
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

/**
 * S3 backfill: every uid and grant id the owner's rows name, other than the owner's, that no
 * live grant backs (`liveUids`: co-parent recipient uids and `carer:<grantId>` of live grants;
 * `liveGrantIds`). A grant id is spared wherever a row pairs it with a live uid (a co-parent
 * re-invited on a new grant keeps the rows of their old one). Pure.
 */
export function unbackedAdult(rows: readonly unknown[], ownerUid: string, liveUids: ReadonlySet<string>, liveGrantIds: ReadonlySet<string>): DepartingAdult {
  const uids = new Set<string>();
  const grantIds = new Set<string>();
  const spared = new Set<string>();
  const other = (u: unknown): u is string => typeof u === "string" && u !== FORMER_ADULT_UID && u !== ownerUid;
  const uid = (u: unknown) => { if (other(u) && !liveUids.has(u)) uids.add(u); };
  const pair = (u: unknown, g: unknown) => {
    uid(u);
    if (typeof g !== "string" || !g || liveGrantIds.has(g)) return;
    if (typeof u === "string" && (u === ownerUid || liveUids.has(u))) spared.add(g);
    else grantIds.add(g);
  };
  for (const row of rows) {
    if (isUsualWeek(row)) {
      for (const u of Object.keys(row.usual)) uid(u);
      uid(row.updatedBy);
    } else if (isPlanDate(row)) {
      pair(row.holder?.uid, row.holder?.grantId);
      pair(row.request?.toUid, row.request?.grantId);
      uid(row.request?.fromUid);
      for (const l of row.history ?? []) { uid(l?.by); uid(l?.who); }
      uid(row.createdBy);
    }
  }
  return { uids: [...uids], grantIds: [...grantIds].filter((g) => !spared.has(g)) };
}

/** The owner uid of a plan row's path (users/{owner}/householdPlanDates/{id} or users/{owner}/children/{child}/familyPlanDates/{id}); null for any other path. */
export function ownerOfPlanPath(path: string): string | null {
  const parts = path.split("/");
  if (parts[0] !== "users" || !parts[1]) return null;
  if (parts.length === 4 && parts[2] === HOUSEHOLD_PLAN_COLLECTION) return parts[1];
  if (parts.length === 6 && parts[2] === "children" && parts[4] === FAMILY_PLAN_COLLECTION) return parts[1];
  return null;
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

  /** Does the owner still hold anything the plan lives in (household rows, or a child whose old rows may hold dates)? */
  private async ownerHasPlan(ownerUid: string): Promise<boolean> {
    const [rows, children] = await Promise.all([
      this.household(ownerUid).limit(1).get(),
      this.db.collection(`users/${ownerUid}/children`).limit(1).get(),
    ]);
    return rows.docs.length + children.docs.length > 0;
  }

  private departedRef(ownerUid: string) {
    return this.db.doc(`users/${ownerUid}/${SCOPE_MIGRATIONS_COLLECTION}/${DEPARTED_ADULTS_DOC}`);
  }

  async removeAdult(ownerUid: string, adult: DepartingAdult): Promise<number> {
    if (adult.uids.length + (adult.grantIds?.length ?? 0) === 0) return 0;
    // An owner with nothing left (their account was deleted) has no plan to rewrite: a late run
    // (a queued sweep) must never recreate users/{owner} with the departed record.
    if (!(await this.ownerHasPlan(ownerUid))) return 0;
    // The departed record first (merged in one transaction): from here every up-to-date writer
    // drops the adult, and a reader heals a row a stale writer puts them back on.
    const record = this.departedRef(ownerUid);
    await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(record);
      const nowIso = new Date().toISOString();
      tx.set(record, { adults: addDeparted(parseDeparted(snap.exists ? snap.data() : null), adult, nowIso), at: nowIso });
    });
    const pass = async (): Promise<number> => {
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
    };
    // A second pass catches a row that started naming the adult while the first one ran
    // (the read above is not in the rewrite's transaction); later ones are the record's to heal.
    const first = await pass();
    return first + (first > 0 ? await pass() : 0);
  }

  async queueAdultSweep(ownerUid: string, adult: DepartingAdult): Promise<string> {
    const ref = this.db.collection(ADULT_SWEEPS_COLLECTION).doc();
    await ref.set({ ownerUid, uids: [...adult.uids], grantIds: [...(adult.grantIds ?? [])], queuedAt: new Date().toISOString() });
    return ref.id;
  }

  async clearSweep(id: string): Promise<void> {
    if (id) await this.db.collection(ADULT_SWEEPS_COLLECTION).doc(id).delete();
  }

  async readmitAdult(ownerUid: string, uid: string): Promise<void> {
    const record = this.departedRef(ownerUid);
    await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(record);
      if (!snap.exists) return;
      const stored = parseDeparted(snap.data());
      const next = readmitDeparted(stored, uid);
      if (next !== stored) tx.set(record, { adults: next, at: new Date().toISOString() });
    });
  }

  /** The co-parent uids among `uids` who hold a live co-parent or carer grant from the owner again. */
  private async stillLive(ownerUid: string, uids: readonly string[], now: number): Promise<Set<string>> {
    const live = new Set<string>();
    for (const uid of uids) {
      if (uid.startsWith("carer:")) continue; // one grant, one carer: never re-granted (its grant is checked by id)
      const snap = await this.db.collection("shares").where("ownerUid", "==", ownerUid).where("recipientUid", "==", uid).get();
      if (snap.docs.some((d) => { const g = d.data() as ShareGrant; return (g.role === "co_parent" || g.role === "carer") && isShareActive(g, now); })) live.add(uid);
    }
    return live;
  }

  /**
   * Is this grant's access still on? Revoked: no. A carer's (not revoked) ends two days after
   * the task's LIVE date (the owner may have moved it); any other grant by its stored end.
   */
  private async grantLive(g: ShareGrant, now: number): Promise<boolean> {
    if (g.revokedAt) return false;
    if (g.role === "carer" && g.taskId && g.ownerUid) {
      const row = (await findPlanDate(this.db, g.ownerUid, g.childId, g.taskId)).item;
      const end = row ? carerEndsAt(row.date, g.createdAt) : null;
      if (end) return Date.parse(end) > now;
    }
    return isShareActive(g, now);
  }

  async runQueuedSweeps(limit = 20, now = Date.now()): Promise<{ done: number; failed: number }> {
    const snap = await this.db.collection(ADULT_SWEEPS_COLLECTION).limit(limit).get();
    let done = 0;
    let failed = 0;
    for (const d of snap.docs) {
      const v = d.data() as { ownerUid?: unknown; uids?: unknown; grantIds?: unknown; queuedAt?: unknown };
      const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && !!s) : []);
      // A removal queued just now (a carer's end) is still being run by the request that queued it.
      if (typeof v.queuedAt === "string" && now - Date.parse(v.queuedAt) < SWEEP_GRACE_MS) continue;
      try {
        if (typeof v.ownerUid === "string" && v.ownerUid) {
          // Only what has really ended goes. A grant still live (a revoke that failed after the
          // removal was queued, a 404 whose clear was lost) keeps its id, and its carer's uid;
          // an adult invited again and accepted since keeps their uid (their old grants' rows go).
          const liveGrants = new Set<string>();
          for (const id of strings(v.grantIds)) {
            const g = await this.db.collection("shares").doc(id).get();
            if (g.exists && (await this.grantLive({ ...(g.data() as ShareGrant), id }, now))) liveGrants.add(id);
          }
          const liveUids = await this.stillLive(v.ownerUid, strings(v.uids), now);
          const uids = strings(v.uids).filter((u) => !liveUids.has(u) && !(u.startsWith("carer:") && liveGrants.has(u.slice("carer:".length))));
          const grantIds = strings(v.grantIds).filter((id) => !liveGrants.has(id));
          // An owner whose account is gone: removeAdult writes nothing, and the record is dropped.
          if (uids.length + grantIds.length > 0) await this.removeAdult(v.ownerUid, { uids, grantIds });
        }
        await d.ref.delete();
        done += 1;
      } catch {
        failed += 1; // kept for the next run
      }
    }
    return { done, failed };
  }

  /** Every grant of the owner's, with its id. */
  private async ownerGrants(ownerUid: string): Promise<ShareGrant[]> {
    return (await this.db.collection("shares").where("ownerUid", "==", ownerUid).get()).docs.map((d) => ({ ...(d.data() as ShareGrant), id: (d.data() as ShareGrant).id ?? d.id }));
  }

  async sweepExpiredGrants(now = Date.now(), limit = 200): Promise<{ grants: number; adults: number; queued: number }> {
    const nowIso = new Date(now).toISOString();
    const since = new Date(now - EXPIRY_LOOKBACK_DAYS * 86_400_000).toISOString();
    const due = new Map<string, { grant: ShareGrant; ref: DocumentReference }>();
    // Grants that reached their end date, and grants revoked (a revoke handles its own removal, but
    // two revokes of an adult's last two grants at once can each see the other still live): both
    // windows are paged, so grants already swept or skipped never crowd out a newer one.
    for (const field of ["expiresAt", "revokedAt"] as const) {
      let after: FirebaseFirestore.QueryDocumentSnapshot | undefined;
      for (let page = 0; page < SWEEP_MAX_PAGES; page += 1) {
        let q = this.db.collection("shares").where(field, ">=", since).where(field, "<", nowIso).orderBy(field).limit(limit);
        if (after) q = q.startAfter(after);
        const snap = await q.get();
        for (const d of snap.docs) {
          const g = { ...(d.data() as ShareGrant), id: (d.data() as ShareGrant).id ?? d.id };
          if ((g.role !== "co_parent" && g.role !== "carer") || (g as ShareGrant & { householdSweptAt?: string }).householdSweptAt || !g.ownerUid || due.has(g.id)) continue;
          // A carer whose date the owner moved later is still on: swept once their live end passes.
          if (await this.grantLive(g, now)) continue;
          due.set(g.id, { grant: g, ref: d.ref });
        }
        if (snap.docs.length < limit) break;
        after = snap.docs[snap.docs.length - 1];
      }
    }
    const byOwner = new Map<string, Array<{ grant: ShareGrant; ref: DocumentReference }>>();
    for (const x of due.values()) byOwner.set(x.grant.ownerUid, [...(byOwner.get(x.grant.ownerUid) ?? []), x]);
    let adults = 0;
    let queued = 0;
    for (const [ownerUid, list] of byOwner) {
      const leaving = adultsLeaving(list.map((x) => x.grant), await this.ownerGrants(ownerUid), now);
      const r = await removeAdultsOrQueue(this, ownerUid, leaving);
      adults += leaving.length;
      queued += r.queued;
      // Done (or queued): the grant is not swept again.
      for (const x of list) await x.ref.set({ householdSweptAt: nowIso }, { merge: true });
    }
    return { grants: due.size, adults, queued };
  }

  /** Every household row and old per-child row the owner holds. */
  private async ownerRows(ownerUid: string): Promise<Row[]> {
    const rows: Row[] = (await this.household(ownerUid).get()).docs.map((d) => ({ ...(d.data() as object), id: d.id }) as Row);
    for (const child of (await this.db.collection(`users/${ownerUid}/children`).get()).docs) {
      const legacy = await this.db.collection(`users/${ownerUid}/children/${child.id}/${FAMILY_PLAN_COLLECTION}`).get();
      for (const d of legacy.docs) rows.push({ ...(d.data() as object), id: d.id } as Row);
    }
    return rows;
  }

  async reconcileOwner(ownerUid: string, now = Date.now(), dryRun = false): Promise<{ adults: number; rewritten: number }> {
    const all = await this.ownerGrants(ownerUid);
    const ended: ShareGrant[] = [];
    const liveGrantIds = new Set<string>();
    const liveUids = new Set<string>();
    for (const g of all) {
      if (g.role !== "co_parent" && g.role !== "carer") continue;
      if (await this.grantLive(g, now)) {
        liveGrantIds.add(g.id);
        if (g.role === "carer") liveUids.add(carerUid(g.id));
        else if (typeof g.recipientUid === "string" && g.recipientUid) liveUids.add(g.recipientUid);
      } else ended.push(g);
    }
    const leaving = adultsLeaving(ended, all, now);
    // Adults the rows still name whose grant records are gone (deleted with their account, or with
    // a child erased before H05) or never backed by a live grant: found from the rows themselves.
    const found = unbackedAdult(await this.ownerRows(ownerUid), ownerUid, liveUids, liveGrantIds);
    const covered = new Set(leaving.flatMap((x) => [...x.uids, ...(x.grantIds ?? [])]));
    const unbacked: DepartingAdult = { uids: found.uids.filter((u) => !covered.has(u)), grantIds: (found.grantIds ?? []).filter((g) => !covered.has(g)) };
    const adults = [...leaving, ...(unbacked.uids.length + (unbacked.grantIds?.length ?? 0) > 0 ? [unbacked] : [])];
    const count = leaving.length + unbacked.uids.length;
    if (dryRun) return { adults: count, rewritten: 0 };
    let rewritten = 0;
    for (const adult of adults) rewritten += await this.removeAdult(ownerUid, adult);
    return { adults: count, rewritten };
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

/**
 * S3 (carer end): the removal is queued FIRST, then run, and its record cleared once it ran. A
 * queue that cannot be written throws (the caller logs it; the expiry sweep still finds the grant);
 * a removal that fails stays queued for the phone-alerts run.
 */
export async function queueAdultRemovals(lifecycle: HouseholdPlanLifecycle, ownerUid: string, adults: readonly DepartingAdult[]): Promise<Array<{ adult: DepartingAdult; sweepId: string }>> {
  const out: Array<{ adult: DepartingAdult; sweepId: string }> = [];
  for (const adult of adults) out.push({ adult, sweepId: (await lifecycle.queueAdultSweep(ownerUid, adult)) || "" });
  return out;
}

export async function runAdultRemovals(lifecycle: HouseholdPlanLifecycle, ownerUid: string, queued: ReadonlyArray<{ adult: DepartingAdult; sweepId: string }>): Promise<{ rewritten: number; left: number }> {
  let rewritten = 0;
  let left = 0;
  for (const { adult, sweepId } of queued) {
    try {
      rewritten += await lifecycle.removeAdult(ownerUid, adult);
      await lifecycle.clearSweep(sweepId);
    } catch {
      left += 1; // the queued record retries it
    }
  }
  return { rewritten, left };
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
    clearSweep: (id) => get().clearSweep(id),
    readmitAdult: (o, u) => get().readmitAdult(o, u),
    runQueuedSweeps: (n) => get().runQueuedSweeps(n),
    sweepExpiredGrants: (now, n) => get().sweepExpiredGrants(now, n),
    reconcileOwner: (o, now, dry) => get().reconcileOwner(o, now, dry),
  };
}
