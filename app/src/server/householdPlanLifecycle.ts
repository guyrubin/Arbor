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
 * client) and retried by the phone-alerts job's run, AFTER its alerts and within a time budget
 * (runHouseholdSweeps): due records oldest first (`nextAt`), a failure pushed back with backoff
 * and counted (`attempts`; an error is logged from SWEEP_ALERT_ATTEMPTS on); deleted once done. Account
 * deletion deletes the records of the owner's household and settles those naming the adult; a
 * run that still meets an owner with nothing left drops the record without writing.
 *
 * Every way a grant ends reaches it: the owner's revoke (revoked and answered FIRST, never blocked by the plan;
 * decided once the revoke commits, so two revokes at once cannot both miss the last grant; a
 * removal that fails is queued, and one that cannot be queued is caught by the revoked-grant
 * sweep below), the carer's own done, hand-back or "can't" (server/carer.ts),
 * a grant that reaches its end date or is revoked (sweepExpiredGrants, run by the phone-alerts
 * job, reads from a cursor what ended since its last run; a carer's end follows the live date), account deletion and child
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
 * A co-parent who accepts a new grant is taken off the record (readmitAdult, after the accept,
 * best effort; one that fails is queued (queueReadmit) and retried by the same run); a removal with `spareLive` reads live co-parent grants in the record's own
 * transaction, so an accept racing it never leaves a live adult recorded as departed. Server
 * writers (the co-parent's answer, the carer's tap) apply the record in their transactions
 * (server/householdPlan.ts findPlanDate), sparing the adult writing.
 */
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { FieldValue, getFirestore, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { ERASED_CHILDREN_DOC, HOUSEHOLD_PLAN_COLLECTION, SCOPE_MIGRATIONS_COLLECTION, erasedRecordAt, householdAfterChildErase, parseErased, pruneErased } from "../lib/scopeHomes.js";
import { DEPARTED_ADULTS_DOC, FAMILY_PLAN_COLLECTION, FORMER_ADULT_UID, addDeparted, isPlanDate, isUsualWeek, parseDeparted, readmitDeparted, withoutAdult, type DepartingAdult } from "../lib/familyPlan/model.js";
import { isShareActive, type ShareGrant } from "../sharing/shares.js";
import { carerEndsAt, carerUid } from "../lib/familyPlan/carerView.js";
import { findPlanDate } from "./householdPlan.js";
import { logger } from "./logger.js";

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
  /**
   * S3: the adult comes off the owner's household and old plan rows; returns rows rewritten.
   * `spareLive`: a co-parent uid that holds a live co-parent grant from the owner when the
   * departed record is written (read in that transaction) is kept, never removed.
   */
  removeAdult(ownerUid: string, adult: DepartingAdult, opts?: RemoveOptions): Promise<number>;
  /** S3: a removal kept for a later run (throws when it cannot be kept); returns the record's id. `notBefore`: ISO, the earliest retry. */
  queueAdultSweep(ownerUid: string, adult: DepartingAdult, notBefore?: string): Promise<string | void>;
  /** S3: a queued removal that finished here (or is no longer due). */
  clearSweep(id: string): Promise<void>;
  /** S3: a co-parent who accepts a new grant is live again: off the owner's departed record. */
  readmitAdult(ownerUid: string, uid: string): Promise<void>;
  /**
   * S3: a readmit that failed, kept for the queue's next run (throws when it cannot be kept). The
   * run takes the uid off the departed record only while they still hold a live co-parent grant.
   */
  queueReadmit(ownerUid: string, uid: string): Promise<string | void>;
  /** Retries queued removals that are due, oldest first, until `deadline` (ms); returns how many finished. */
  runQueuedSweeps(limit?: number, now?: number, deadline?: number): Promise<{ done: number; failed: number }>;
  /** S3: co-parent and carer grants that ended (end date reached, or revoked) since the cursor take their adult off, until `deadline` (ms). */
  sweepExpiredGrants(now?: number, limit?: number, deadline?: number): Promise<SweepReport>;
  /**
   * S3 backfill: every adult whose grants from the owner have all ended comes off (any age), and
   * every adult the rows name that no live grant backs (their grant records are gone); `dryRun` only counts.
   */
  reconcileOwner(ownerUid: string, now?: number, dryRun?: boolean): Promise<{ adults: number; rewritten: number }>;
}

export interface RemoveOptions {
  /**
   * Keep a co-parent uid that holds a live co-parent grant from the owner (read in the departed
   * record's transaction). The removal's own grant ids never count as live: a child erase names
   * the erased child's grants, still live until the erase deletes them.
   */
  spareLive?: boolean;
  now?: number;
}

export interface SweepReport {
  /** Grants handled this run (removed, queued or deferred). */
  grants: number;
  adults: number;
  queued: number;
  /** Carer grants whose live date the owner moved later: queued for their live end. */
  deferred: number;
  /** True when the time budget ended the run before the window was read to its end. */
  partial: boolean;
}

/** A queued sweep this young is left alone: the revoke that queued it may still be running it. */
export const SWEEP_GRACE_MS = 5 * 60_000;
/** A queued removal that failed this many times logs an error on every further failure. */
export const SWEEP_ALERT_ATTEMPTS = 5;
/** Backoff after the n-th failure: 15 minutes doubled each time, at most a day. */
export const sweepBackoffMs = (attempts: number): number => Math.min(15 * 60_000 * 2 ** Math.max(0, attempts - 1), 86_400_000);
/** Where the expiry sweep stopped reading (per field), so each run reads only grants that ended since. Server-only. */
export const SWEEP_CURSOR_DOC = "householdSweepState/expiry";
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

  async removeAdult(ownerUid: string, leaving: DepartingAdult, opts: RemoveOptions = {}): Promise<number> {
    if (leaving.uids.length + (leaving.grantIds?.length ?? 0) === 0) return 0;
    // An owner with nothing left (their account was deleted) has no plan to rewrite: a late run
    // (a queued sweep) must never recreate users/{owner} with the departed record.
    if (!(await this.ownerHasPlan(ownerUid))) return 0;
    // The departed record first (merged in one transaction): from here every up-to-date writer
    // drops the adult, and a reader heals a row a stale writer puts them back on. With
    // `spareLive`, a co-parent who holds a live co-parent grant from the owner (accepted again
    // since the removal was decided) is read IN this transaction and kept: an accept that commits
    // before it is seen, one after it readmits them (server/coParent.ts readmitAdult).
    const record = this.departedRef(ownerUid);
    let adult: DepartingAdult = leaving;
    await this.db.runTransaction(async (tx) => {
      adult = leaving;
      if (opts.spareLive) {
        const live = await this.liveCoParentUids(ownerUid, leaving.uids, opts.now ?? Date.now(), (q) => tx.get(q), new Set(leaving.grantIds ?? []));
        if (live.size) adult = { uids: leaving.uids.filter((u) => !live.has(u)), grantIds: leaving.grantIds };
      }
      if (adult.uids.length + (adult.grantIds?.length ?? 0) === 0) return;
      const snap = await tx.get(record);
      const nowIso = new Date().toISOString();
      tx.set(record, { adults: addDeparted(parseDeparted(snap.exists ? snap.data() : null), adult, nowIso), at: nowIso });
    });
    if (adult.uids.length + (adult.grantIds?.length ?? 0) === 0) return 0;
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

  async queueAdultSweep(ownerUid: string, adult: DepartingAdult, notBefore?: string): Promise<string> {
    const ref = this.db.collection(ADULT_SWEEPS_COLLECTION).doc();
    const queuedAt = new Date().toISOString();
    // Due after the grace (the request that queued it may still be running it), or at `notBefore`.
    const nextAt = notBefore ?? new Date(Date.parse(queuedAt) + SWEEP_GRACE_MS).toISOString();
    await ref.set({ ownerUid, uids: [...adult.uids], grantIds: [...(adult.grantIds ?? [])], queuedAt, nextAt, attempts: 0 });
    return ref.id;
  }

  async clearSweep(id: string): Promise<void> {
    if (id) await this.db.collection(ADULT_SWEEPS_COLLECTION).doc(id).delete();
  }

  async queueReadmit(ownerUid: string, uid: string): Promise<string> {
    const ref = this.db.collection(ADULT_SWEEPS_COLLECTION).doc();
    const queuedAt = new Date().toISOString();
    // Due at once (idempotent); no `uids`, so account deletion's "removals naming this adult" never reads it as one.
    await ref.set({ ownerUid, readmitUid: uid, uids: [], grantIds: [], queuedAt, nextAt: queuedAt, attempts: 0 });
    return ref.id;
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

  /**
   * The co-parent uids among `uids` who hold a live CO-PARENT grant from the owner. The same rule
   * as adultsLeaving: a carer grant is its own adult (`carer:<grantId>`) and never keeps a
   * co-parent's uid in.
   */
  private async liveCoParentUids(ownerUid: string, uids: readonly string[], now: number, read: (q: FirebaseFirestore.Query) => Promise<FirebaseFirestore.QuerySnapshot> = (q) => q.get(), ending: ReadonlySet<string> = new Set()): Promise<Set<string>> {
    const live = new Set<string>();
    for (const uid of uids) {
      if (uid.startsWith("carer:")) continue; // one grant, one carer: never re-granted (its grant is checked by id)
      const snap = await read(this.db.collection("shares").where("ownerUid", "==", ownerUid).where("recipientUid", "==", uid));
      if (snap.docs.some((d) => { const g = d.data() as ShareGrant; return !ending.has(g.id ?? d.id) && !ending.has(d.id) && g.role === "co_parent" && isShareActive(g, now); })) live.add(uid);
    }
    return live;
  }

  /**
   * Until when this grant's access is on (ms; Infinity with no end), or null when it has ended.
   * Revoked: ended. A carer's (not revoked) ends two days after the task's LIVE date (the owner
   * may have moved it); any other grant by its stored end.
   */
  private async liveUntil(g: ShareGrant, now: number): Promise<number | null> {
    if (g.revokedAt) return null;
    if (g.role === "carer" && g.taskId && g.ownerUid) {
      const row = (await findPlanDate(this.db, g.ownerUid, g.childId, g.taskId)).item;
      const end = row ? carerEndsAt(row.date, g.createdAt) : null;
      if (end) return Date.parse(end) > now ? Date.parse(end) : null;
    }
    if (!isShareActive(g, now)) return null;
    return g.expiresAt ? Date.parse(g.expiresAt) : Infinity;
  }

  private async grantLive(g: ShareGrant, now: number): Promise<boolean> {
    return (await this.liveUntil(g, now)) !== null;
  }

  /**
   * Due records (nextAt reached), oldest first: a record that fails is pushed back (attempts,
   * backoff) so it never holds the head of the queue, and one that failed SWEEP_ALERT_ATTEMPTS
   * times logs an error on each further failure. Stops at `deadline`.
   */
  async runQueuedSweeps(limit = 20, now = Date.now(), deadline = Infinity): Promise<{ done: number; failed: number }> {
    const nowIso = new Date(now).toISOString();
    const snap = await this.db.collection(ADULT_SWEEPS_COLLECTION).where("nextAt", "<=", nowIso).orderBy("nextAt").limit(limit).get();
    let done = 0;
    let failed = 0;
    for (const d of snap.docs) {
      if (Date.now() >= deadline) break;
      const v = d.data() as { ownerUid?: unknown; uids?: unknown; grantIds?: unknown; attempts?: unknown; readmitUid?: unknown };
      const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && !!s) : []);
      try {
        if (typeof v.readmitUid === "string" && v.readmitUid) {
          // A failed readmit (server/coParent.ts accept): off the departed record only while the
          // adult still holds a live co-parent grant (a revoke since keeps them departed).
          if (typeof v.ownerUid === "string" && v.ownerUid && (await this.liveCoParentUids(v.ownerUid, [v.readmitUid], now)).has(v.readmitUid)) {
            await this.readmitAdult(v.ownerUid, v.readmitUid);
          }
          await d.ref.delete();
          done += 1;
          continue;
        }
        let later: { uids: string[]; grantIds: string[]; at: number } | null = null;
        if (typeof v.ownerUid === "string" && v.ownerUid) {
          // Only what has really ended goes. A grant still live (a revoke that failed after the
          // removal was queued, a 404 whose clear was lost) keeps its id, and its carer's uid; a
          // carer whose date the owner moved later is kept for their live end. An adult invited
          // again and accepted since keeps their uid (removeAdult spareLive; their old grants' rows go).
          const liveGrants = new Set<string>();
          for (const id of strings(v.grantIds)) {
            const g = await this.db.collection("shares").doc(id).get();
            if (!g.exists) continue;
            const grant = { ...(g.data() as ShareGrant), id };
            const until = await this.liveUntil(grant, now);
            if (until === null) continue;
            liveGrants.add(id);
            if (grant.role === "carer" && Number.isFinite(until)) {
              later = { uids: [...(later?.uids ?? []), carerUid(id)], grantIds: [...(later?.grantIds ?? []), id], at: Math.min(later?.at ?? Infinity, until) };
            }
          }
          const uids = strings(v.uids).filter((u) => !(u.startsWith("carer:") && liveGrants.has(u.slice("carer:".length))));
          const grantIds = strings(v.grantIds).filter((id) => !liveGrants.has(id));
          // An owner whose account is gone: removeAdult writes nothing, and the record is dropped.
          if (uids.length + grantIds.length > 0) await this.removeAdult(v.ownerUid, { uids, grantIds }, { spareLive: true, now });
        }
        if (later) await d.ref.update({ uids: later.uids, grantIds: later.grantIds, nextAt: new Date(later.at).toISOString(), attempts: 0 });
        else await d.ref.delete();
        done += 1;
      } catch (err: any) {
        failed += 1; // kept, pushed back
        const attempts = (typeof v.attempts === "number" && Number.isFinite(v.attempts) ? v.attempts : 0) + 1;
        try {
          await d.ref.update({ attempts, nextAt: new Date(now + sweepBackoffMs(attempts)).toISOString() });
        } catch { /* the record stays due; the next run retries it */ }
        if (attempts >= SWEEP_ALERT_ATTEMPTS) logger.error("Household adult sweep keeps failing", undefined, { sweepId: d.id, attempts, errorMessage: err?.message });
      }
    }
    return { done, failed };
  }

  /** Every grant of the owner's, with its id. */
  private async ownerGrants(ownerUid: string): Promise<ShareGrant[]> {
    return (await this.db.collection("shares").where("ownerUid", "==", ownerUid).get()).docs.map((d) => ({ ...(d.data() as ShareGrant), id: (d.data() as ShareGrant).id ?? d.id }));
  }

  /**
   * Grants that reached their end date, and grants revoked (a revoke handles its own removal, but
   * it runs after the response and two revokes of an adult's last two grants at once can each see
   * the other still live). Each field is read from its cursor (SWEEP_CURSOR_DOC; at most the
   * lookback on the first run) up to now, a page at a time, oldest first; the cursor moves past a
   * page once every grant on it is handled, so a run reads only what ended since the last one
   * and a run stopped by `deadline` resumes where it stopped. A carer whose date the owner moved
   * later is queued for their live end (deferred). A handled grant is marked householdSweptAt
   * with update(), which never recreates a grant deleted meanwhile (a child erase, an account
   * deletion). One owner's failure never stops the run (logged; the cursor stays before it).
   */
  async sweepExpiredGrants(now = Date.now(), limit = 200, deadline = Infinity): Promise<SweepReport> {
    const nowIso = new Date(now).toISOString();
    const since = new Date(now - EXPIRY_LOOKBACK_DAYS * 86_400_000).toISOString();
    const cursorRef = this.db.doc(SWEEP_CURSOR_DOC);
    const cursorSnap = await cursorRef.get();
    const cursor = (cursorSnap.exists ? cursorSnap.data() : null) as Record<string, unknown> | null;
    const report: SweepReport = { grants: 0, adults: 0, queued: 0, deferred: 0, partial: false };
    const handled = new Set<string>();
    for (const field of ["expiresAt", "revokedAt"] as const) {
      const stored = typeof cursor?.[field] === "string" ? (cursor[field] as string) : "";
      // `>=` the cursor: grants sharing its exact time are re-read, and skipped once marked.
      let from = stored > since ? stored : since;
      let after: FirebaseFirestore.QueryDocumentSnapshot | undefined;
      for (let page = 0; page < SWEEP_MAX_PAGES; page += 1) {
        if (Date.now() >= deadline) { report.partial = true; break; }
        let q = this.db.collection("shares").where(field, ">=", from).where(field, "<", nowIso).orderBy(field).limit(limit);
        if (after) q = q.startAfter(after);
        const snap = await q.get();
        const last = snap.docs.length ? (snap.docs[snap.docs.length - 1].data() as Record<string, unknown>)[field] : undefined;
        const due: Array<{ grant: ShareGrant; ref: DocumentReference; until: number | null }> = [];
        for (const d of snap.docs) {
          const g = { ...(d.data() as ShareGrant), id: (d.data() as ShareGrant).id ?? d.id };
          if ((g.role !== "co_parent" && g.role !== "carer") || (g as ShareGrant & { householdSweptAt?: string }).householdSweptAt || !g.ownerUid || handled.has(g.id)) continue;
          due.push({ grant: g, ref: d.ref, until: await this.liveUntil(g, now) });
        }
        const pageDone = await this.handleExpired(due, now, nowIso, deadline, report, handled);
        if (!pageDone) { report.partial = true; break; }
        if (typeof last === "string" && last > from) {
          await cursorRef.set({ [field]: last, at: nowIso }, { merge: true });
          from = last;
        }
        if (snap.docs.length < limit) break;
        after = snap.docs[snap.docs.length - 1];
        if (page === SWEEP_MAX_PAGES - 1) report.partial = true;
      }
    }
    return report;
  }

  /** One page of the expiry sweep, by owner; false when an owner failed or the budget ran out (the cursor stays). */
  private async handleExpired(
    due: ReadonlyArray<{ grant: ShareGrant; ref: DocumentReference; until: number | null }>,
    now: number,
    nowIso: string,
    deadline: number,
    report: SweepReport,
    handled: Set<string>,
  ): Promise<boolean> {
    const byOwner = new Map<string, typeof due[number][]>();
    for (const x of due) byOwner.set(x.grant.ownerUid, [...(byOwner.get(x.grant.ownerUid) ?? []), x]);
    let complete = true;
    for (const [ownerUid, list] of byOwner) {
      if (Date.now() >= deadline) return false;
      try {
        const ended = list.filter((x) => x.until === null);
        // A carer whose date the owner moved later is still on: queued for their live end.
        for (const x of list) {
          if (x.until === null || x.grant.role !== "carer" || !Number.isFinite(x.until)) continue;
          await this.queueAdultSweep(ownerUid, departingAdultOf([x.grant]), new Date(x.until).toISOString());
          report.deferred += 1;
        }
        if (ended.length) {
          const leaving = adultsLeaving(ended.map((x) => x.grant), await this.ownerGrants(ownerUid), now);
          const r = await removeAdultsOrQueue(this, ownerUid, leaving, { spareLive: true, now });
          report.adults += leaving.length;
          report.queued += r.queued;
        }
        // Done, queued or deferred: the grant is not swept again (never recreated if deleted meanwhile).
        for (const x of list) {
          if (x.until !== null && !(x.grant.role === "carer" && Number.isFinite(x.until))) continue; // live again: not handled
          handled.add(x.grant.id);
          report.grants += 1;
          await markSwept(x.ref, nowIso);
        }
      } catch (err: any) {
        complete = false;
        logger.error("Household expired-grant sweep: one owner failed (retried next run)", undefined, { errorMessage: err?.message });
      }
    }
    return complete;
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
    // spareLive: an adult who accepts a new grant while the backfill runs is never recorded departed.
    for (const adult of adults) rewritten += await this.removeAdult(ownerUid, adult, { spareLive: true, now });
    return { adults: count, rewritten };
  }
}

/** Mark a grant swept, only if it still exists (update() fails on a deleted doc; that is not an error here). */
async function markSwept(ref: DocumentReference, nowIso: string): Promise<void> {
  try {
    await ref.update({ householdSweptAt: nowIso });
  } catch (err: any) {
    // NOT_FOUND (gRPC 5): the grant was deleted meanwhile (an erase, an account deletion): nothing to mark.
    if (err?.code === 5 || err?.code === "not-found" || /NOT_FOUND|No document to update/i.test(String(err?.message))) return;
    throw err;
  }
}

/**
 * S3 (i)/(iii): take the adults off the owner's household; a failure is queued for the next
 * run instead (best effort: a revoke or an erase never fails on it, and the adult still goes).
 * Returns rows rewritten now.
 */
export async function removeAdultsOrQueue(lifecycle: HouseholdPlanLifecycle, ownerUid: string, adults: readonly DepartingAdult[], opts?: RemoveOptions): Promise<{ rewritten: number; queued: number }> {
  let rewritten = 0;
  let queued = 0;
  for (const adult of adults) {
    try {
      rewritten += await lifecycle.removeAdult(ownerUid, adult, opts);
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

/** How long the phone-alerts run gives the household sweeps after its alerts (well inside the scheduler's 300 s deadline). */
export const HOUSEHOLD_SWEEP_BUDGET_MS = 60_000;
/** Past the budget, the response stops waiting this much later even if one step overruns (it carries on in the background). */
const HOUSEHOLD_SWEEP_GRACE_MS = 15_000;

/**
 * The phone-alerts run's household step, AFTER its alerts: the expiry sweep (two thirds of the
 * budget at most), then the queued retries (to the end of it). Never throws: every failure is
 * logged. Resolves within budget + grace whatever a step does.
 */
export async function runHouseholdSweeps(lifecycle: HouseholdPlanLifecycle, requestId?: string, budgetMs = HOUSEHOLD_SWEEP_BUDGET_MS, graceMs = HOUSEHOLD_SWEEP_GRACE_MS): Promise<void> {
  const start = Date.now();
  const deadline = start + budgetMs;
  const work = (async () => {
    try {
      const expired = await lifecycle.sweepExpiredGrants(start, undefined, start + Math.floor((budgetMs * 2) / 3));
      if (expired.grants > 0 || expired.partial) logger.info("Household expired grants swept", { requestId, ...expired });
    } catch (err: any) {
      logger.error("Household expired-grant sweep failed", undefined, { requestId, errorMessage: err?.message });
    }
    try {
      const sweeps = await lifecycle.runQueuedSweeps(undefined, Date.now(), deadline);
      if (sweeps.done + sweeps.failed > 0) logger.info("Household adult sweeps ran", { requestId, ...sweeps });
    } catch (err: any) {
      logger.error("Household adult sweeps failed", undefined, { requestId, errorMessage: err?.message });
    }
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      logger.error("Household sweeps overran their budget (left running)", undefined, { requestId, budgetMs });
      resolve();
    }, budgetMs + graceMs);
  });
  await Promise.race([work, cap]);
  clearTimeout(timer);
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
    removeAdult: (o, a, opts) => get().removeAdult(o, a, opts),
    queueAdultSweep: (o, a, at) => get().queueAdultSweep(o, a, at),
    clearSweep: (id) => get().clearSweep(id),
    readmitAdult: (o, u) => get().readmitAdult(o, u),
    queueReadmit: (o, u) => get().queueReadmit(o, u),
    runQueuedSweeps: (n, now, deadline) => get().runQueuedSweeps(n, now, deadline),
    sweepExpiredGrants: (now, n, deadline) => get().sweepExpiredGrants(now, n, deadline),
    reconcileOwner: (o, now, dry) => get().reconcileOwner(o, now, dry),
  };
}
