/**
 * H29 — the phone-alerts job: Cloud Scheduler calls POST /api/jobs/phone-alerts
 * every 15 minutes (infra/scheduler-phone-alerts.yaml, OIDC like the digest).
 *
 * One run: read the adults who have a phone registered, read the open
 * family-plan dates of the next 15 days (one collection-group query,
 * firestore.indexes.json), derive each adult's alerts (lib/phoneAlerts), and
 * send what is due now, outside their quiet hours and under two a day. Every
 * handled alert is written to the adult's log, so a retry, an overlapping run
 * or a re-deploy never sends one twice. `dryRun` decides without sending or
 * writing. The report carries counts only: no uid, no child, no text.
 */
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { FAMILY_PLAN_COLLECTION, isPlanDate } from "../lib/familyPlan/model.js";
import { HOUSEHOLD_PLAN_COLLECTION, householdDateRef, legacyDateRef } from "./householdPlan.js";
import { ERASED_CHILDREN_DOC, SCOPE_MIGRATIONS_COLLECTION, dropCarriedChild, isErased, oldRowHandled, parseErased, parseMarker, stampChild, withoutErased, type ErasedChildren, type ScopeMarker } from "../lib/scopeHomes.js";
import { mergeDateWrites } from "../lib/familyPlan/model.js";
import type { FamilyPlanDate } from "../lib/familyPlan/model.js";
import {
  alertCandidates,
  alertText,
  planRecipient,
  shiftDay,
  wallClock,
  PHONE_ALERT_LOOKAHEAD_DAYS,
  type AlertDecision,
  type PhoneAlertCandidate,
  type PlanDateRef,
} from "../lib/phoneAlerts.js";
import type { PhoneAlertSender } from "./phoneAlertSender.js";
import { logger } from "./logger.js";
import { alertKey, type PushTokenStore } from "./pushTokens.js";
import { isShareActive, type ShareStore } from "../sharing/shares.js";
import { coParentGrantedChildren, coParentSeesDate } from "../lib/familyPlan/coParentView.js";

export interface PlanDateSource {
  /** Open family-plan dates whose day is within [fromDay, toDay]. */
  listPlanDates(fromDay: string, toDay: string, limit: number): Promise<PlanDateRef[]>;
}

/**
 * The adults (besides the owner) who may be reached about the owner's plan: co-parents on a
 * LIVE family_workspace grant, each with the children their grants cover. The plan rows are
 * owner-written (firestore.rules), so a `request.toUid` or `holder.uid` is only a claim: the
 * job sends to a uid other than the owner only when it is a live co-parent whose consent
 * covers that date (coParentSeesDate, the rule the co-parent's own list uses).
 */
export type FamilyAdultsOf = (ownerUid: string) => Promise<ReadonlyMap<string, readonly string[]>>;

/** Live co-parents of the owner, from the owner's share grants: uid → the children their grants name. */
export const familyAdultsFromShares = (shares: Pick<ShareStore, "listByOwner">): FamilyAdultsOf => async (ownerUid) => {
  const grants = await shares.listByOwner(ownerUid);
  const out = new Map<string, string[]>();
  for (const g of grants) {
    if (g.role !== "co_parent" || g.accessMode !== "family_workspace" || !isShareActive(g) || typeof g.recipientUid !== "string" || !g.recipientUid) continue;
    out.set(g.recipientUid, coParentGrantedChildren(grants, ownerUid, g.recipientUid, (x) => isShareActive({ revokedAt: x.revokedAt ?? null, expiresAt: x.expiresAt ?? null })));
  }
  return out;
};

export const PHONE_ALERT_RECIPIENT_LIMIT = 2000;
export const PHONE_ALERT_DATE_LIMIT = 10_000;
/** The old per-child rows are scanned in pages of this many, at most this many pages a run. */
export const PHONE_ALERT_SCAN_PAGE = 500;
export const PHONE_ALERT_SCAN_PAGES = 100;
/** Documents per batched read (getAll). */
const BATCH = 100;
const markerDocRef = (db: Firestore, uid: string) => db.doc(`users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}/${HOUSEHOLD_PLAN_COLLECTION}`);
/** H05 S2: the owner's erase record (written by the client's wipe and by the server erase). */
const erasedDocRef = (db: Firestore, uid: string) => db.doc(`users/${uid}/${SCOPE_MIGRATIONS_COLLECTION}/${ERASED_CHILDREN_DOC}`);

export interface PhoneAlertsJobReport {
  dryRun: boolean;
  senderEnabled: boolean;
  recipients: number;
  dates: number;
  decisions: Record<AlertDecision, number>;
  sent: number;
  failed: number;
  deadTokens: number;
  /** Alerts addressed to a uid that is not the owner or a live co-parent: dropped. */
  unauthorized: number;
  /** Adults whose run failed (the others still ran). */
  errors: number;
}

export async function runPhoneAlertsJob(opts: {
  store: PushTokenStore;
  source: PlanDateSource;
  sender: PhoneAlertSender;
  now: number;
  dryRun?: boolean;
  /** Who besides the owner may be alerted. Absent: the owner only (fail closed). */
  familyAdults?: FamilyAdultsOf;
}): Promise<PhoneAlertsJobReport> {
  const { store, source, sender, now } = opts;
  const dryRun = !!opts.dryRun;
  const report: PhoneAlertsJobReport = {
    dryRun, senderEnabled: sender.enabled, recipients: 0, dates: 0,
    decisions: { send: 0, not_due: 0, stale: 0, already: 0, quiet: 0, capped: 0 },
    sent: 0, failed: 0, deadTokens: 0, unauthorized: 0, errors: 0,
  };
  const recipients = await store.list(PHONE_ALERT_RECIPIENT_LIMIT);
  report.recipients = recipients.length;
  if (recipients.length === 0) return report;
  const byUid = new Map(recipients.map((r) => [r.uid, r]));

  // A day either side of UTC covers every time zone's "today".
  const todayUtc = wallClock(now, "UTC").day;
  const dates = await source.listPlanDates(shiftDay(todayUtc, -1), shiftDay(todayUtc, PHONE_ALERT_LOOKAHEAD_DAYS), PHONE_ALERT_DATE_LIMIT);
  report.dates = dates.length;

  const tzOf = (uid: string) => byUid.get(uid)?.timeZone ?? "UTC";
  // Security: a uid other than the plan's owner is reached only when it is a live co-parent
  // whose grants cover the date (the row's uids are the owner's own writes): a date naming a
  // child reaches only a co-parent of that child. An alert only ever goes to an adult the
  // date names (who has it, was asked, or asked), so for a date naming no child the rule's
  // "the owner put them on it" branch decides, and the owner's children are not needed.
  const adultsCache = new Map<string, Promise<ReadonlyMap<string, readonly string[]>>>();
  const adultsOf = (ownerUid: string): Promise<ReadonlyMap<string, readonly string[]>> => {
    let p = adultsCache.get(ownerUid);
    if (!p) {
      p = opts.familyAdults ? opts.familyAdults(ownerUid).catch(() => new Map<string, readonly string[]>()) : Promise.resolve(new Map<string, readonly string[]>());
      adultsCache.set(ownerUid, p);
    }
    return p;
  };
  const mayReach = async (ref: PlanDateRef, uid: string): Promise<boolean> => {
    if (uid === ref.ownerUid) return true;
    const granted = (await adultsOf(ref.ownerUid)).get(uid);
    if (!granted) return false;
    // An old row not yet stamped names the child it was read from.
    const named = Array.isArray(ref.item.childIds) && ref.item.childIds.length ? ref.item.childIds : ref.childId ? [ref.childId] : [];
    return coParentSeesDate({ ...ref.item, childIds: named }, uid, granted, []);
  };
  const perUid = new Map<string, PhoneAlertCandidate[]>();
  for (const ref of dates) {
    for (const c of alertCandidates([ref], tzOf)) {
      if (!byUid.has(c.toUid)) continue;
      if (!(await mayReach(ref, c.toUid))) {
        report.unauthorized += 1;
        continue;
      }
      const list = perUid.get(c.toUid) ?? [];
      list.push(c);
      perUid.set(c.toUid, list);
    }
  }

  for (const [uid, list] of perUid) {
    // One adult's failure (a store write, a bad record) never stops the others.
    try {
      await alertOneAdult(uid, list);
    } catch (err) {
      report.errors += 1;
      logger.error("Phone alerts job: one adult failed", undefined, { errorMessage: (err as Error)?.message });
    }
  }
  return report;

  async function alertOneAdult(uid: string, list: PhoneAlertCandidate[]) {
    const rec = byUid.get(uid)!;
    const plan = planRecipient(list, rec, now, alertKey);
    for (const [k, n] of Object.entries(plan.counts)) report.decisions[k as AlertDecision] += n;
    if (dryRun || !sender.enabled) return;
    const handled: string[] = plan.consumed.map((c) => alertKey(c.id));
    let delivered = 0;
    let devices = rec.devices;
    for (const c of plan.send) {
      if (devices.length === 0) break;
      const text = alertText({ kind: c.kind, locale: rec.locale, date: c.date, time: c.time, holds: c.holds, nowMs: now, timeZone: rec.timeZone });
      const res = await sender.send(devices, { ...text, tag: `arbor-${c.kind}`, locale: rec.locale });
      report.failed += res.failed;
      if (res.deadTokens.length) {
        report.deadTokens += res.deadTokens.length;
        await store.dropTokens(uid, res.deadTokens);
        devices = devices.filter((d) => !res.deadTokens.includes(d.token));
      }
      if (res.delivered > 0) {
        delivered += 1;
        report.sent += 1;
        handled.push(alertKey(c.id));
      }
      // Not delivered anywhere: left unmarked, so the next run tries again
      // while it is still fresh.
    }
    if (handled.length) await store.markSent(uid, handled, plan.day, delivered, now);
  }
}

/* ── Firestore source (Cloud Run ADC) ───────────────────────────────────── */

export class FirestorePlanDateSource implements PlanDateSource {
  private readonly db: Firestore;
  constructor(config: ArborConfig) {
    if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    this.db = getFirestore(config.firestoreDatabaseId);
  }

  async listPlanDates(fromDay: string, toDay: string, limit: number): Promise<PlanDateRef[]> {
    const db = this.db;
    const ranged = (group: string) => db.collectionGroup(group).where("date", ">=", fromDay).where("date", "<=", toDay);
    // A2-03 review (D): one marker read per owner per run, batched (getAll) and cached, never one per old row.
    const markers = new Map<string, ScopeMarker | null>();
    // H05 S2: each owner's erase record, read with the marker: an erased child's dates never
    // alert (an unreadable record, like an unreadable marker, means no alert for that owner).
    const erased = new Map<string, ErasedChildren | null>();
    const loadMarkers = async (uids: Iterable<string>) => {
      const missing = [...new Set(uids)].filter((u) => !markers.has(u));
      const half = BATCH / 2;
      for (let i = 0; i < missing.length; i += half) {
        const chunk = missing.slice(i, i + half);
        try {
          const snaps = await db.getAll(...chunk.flatMap((u) => [markerDocRef(db, u), erasedDocRef(db, u)]));
          chunk.forEach((u, j) => {
            const [m, e] = [snaps[2 * j], snaps[2 * j + 1]];
            markers.set(u, parseMarker(m.exists ? m.data() : null));
            erased.set(u, parseErased(e.exists ? e.data() : null));
          });
        } catch {
          for (const u of chunk) { markers.set(u, null); erased.set(u, null); } // unreadable: never alert from a row that may be stale
        }
      }
    };
    // The household's dates: their own query (never starved by old rows).
    const householdRead = await ranged(HOUSEHOLD_PLAN_COLLECTION).limit(limit).get().then((v) => ({ ok: true as const, v }), (e: unknown) => ({ ok: false as const, e }));
    // The old per-child rows, paged: an old row of a carried child the carry already handled is
    // skipped BEFORE it counts toward the limit, so a backlog of them never crowds out the rest.
    const legacyRead = await this.scanLegacy(ranged(FAMILY_PLAN_COLLECTION), limit, householdRead.ok, loadMarkers, markers, erased).then((v) => ({ ok: true as const, v }), (e: unknown) => ({ ok: false as const, e }));
    if ("e" in householdRead && "e" in legacyRead) throw householdRead.e;
    if ("e" in householdRead) logger.error("Phone alerts job: plan read failed", undefined, { collection: HOUSEHOLD_PLAN_COLLECTION, errorMessage: (householdRead.e as Error)?.message });
    if ("e" in legacyRead) logger.error("Phone alerts job: plan read failed", undefined, { collection: FAMILY_PLAN_COLLECTION, errorMessage: (legacyRead.e as Error)?.message });
    const household = "v" in householdRead ? householdRead.v.docs : [];
    const legacy = "v" in legacyRead ? legacyRead.v.rows : [];
    const householdOk = householdRead.ok;

    // Every date, by owner/id: the household row unless a newer old row replaces it.
    const chosen = new Map<string, PlanDateRef>();
    const homeOf = new Map<string, FamilyPlanDate | null>();
    const householdOwners: string[] = [];
    for (const doc of household) {
      // users/{uid}/householdPlanDates/{id}
      const parts = doc.ref.path.split("/");
      if (parts.length !== 4 || parts[0] !== "users") continue;
      const item = { id: doc.id, ...doc.data() };
      const key = `${parts[1]}/${doc.id}`;
      homeOf.set(key, isPlanDate(item) ? item : null);
      householdOwners.push(parts[1]);
      if (isPlanDate(item)) chosen.set(key, { ownerUid: parts[1], childId: "", item });
    }

    // C: a household date carried from a child, untouched since the carry (its time is the
    // ledger's), whose old row the older client deleted, is not a date any more. Read only from a
    // complete scan of the old rows (every page read, none refused). The window scan alone cannot
    // prove the old row gone: a late old-path edit merged into a household copy the household had
    // moved (mergeDateWrites keeps the household's day, the old write's time) leaves the old row on
    // its OLD day, outside the window, with the ledger's time. So each candidate's old row is read
    // by id (batched); only a row that read says is absent is read as deleted, and an unreadable
    // batch deletes nothing.
    if ("v" in legacyRead && legacyRead.v.complete) {
      await loadMarkers(householdOwners);
      const oldKeys = new Set(legacyRead.v.seen);
      const candidates: Array<{ key: string; uid: string; childId: string; id: string }> = [];
      for (const [key, ref] of chosen) {
        const marker = markers.get(ref.ownerUid);
        if (!marker?.sources) continue;
        for (const [childId, ledger] of Object.entries(marker.sources)) {
          const recorded = ledger[ref.item.id];
          if (recorded === undefined || recorded !== (typeof ref.item.updatedAt === "string" ? ref.item.updatedAt : "")) continue;
          if (oldKeys.has(`${ref.ownerUid}/${childId}/${ref.item.id}`)) continue;
          candidates.push({ key, uid: ref.ownerUid, childId, id: ref.item.id });
        }
      }
      const gone = new Set<string>();
      for (let i = 0; i < candidates.length; i += BATCH) {
        const chunk = candidates.slice(i, i + BATCH);
        try {
          const snaps = await db.getAll(...chunk.map((c) => legacyDateRef(db, c.uid, c.childId, c.id)));
          snaps.forEach((snap, j) => { if (!snap.exists) gone.add(`${chunk[j].uid}/${chunk[j].childId}/${chunk[j].id}`); });
        } catch {
          // unreadable: a missing old row is not proven deleted, so the household date stays
        }
      }
      for (const c of candidates) {
        if (!gone.has(`${c.uid}/${c.childId}/${c.id}`)) continue;
        const ref = chosen.get(c.key);
        if (!ref) continue;
        const next = dropCarriedChild(ref.item, c.childId);
        if (next === ref.item) continue;
        if (!next) chosen.delete(c.key);
        else ref.item = next;
      }
    }

    // The old rows face the same filter whether or not the household query ran: the marker
    // says which children are carried and which old rows the carry handled, and the household
    // copy of the date (a document read, batched) says whether it was cancelled, moved or answered there.
    const needHome = legacy.filter((r) => !homeOf.has(`${r.uid}/${r.id}`)).map((r) => ({ uid: r.uid, id: r.id }));
    const unreadable = new Set<string>();
    for (let i = 0; i < needHome.length; i += BATCH) {
      const chunk = [...new Map(needHome.slice(i, i + BATCH).map((x) => [`${x.uid}/${x.id}`, x])).values()];
      try {
        const snaps = await db.getAll(...chunk.map((x) => householdDateRef(db, x.uid, x.id)));
        snaps.forEach((snap, j) => {
          const { uid, id } = chunk[j];
          const item = snap.exists ? { id, ...(snap.data() as object) } : null;
          homeOf.set(`${uid}/${id}`, item && isPlanDate(item) ? item : null);
        });
      } catch {
        for (const x of chunk) unreadable.add(`${x.uid}/${x.id}`); // unreadable: the old row is not trusted against it
      }
    }
    for (const { uid, childId, id, item, stale } of legacy) {
      const key = `${uid}/${id}`;
      if (unreadable.has(key)) continue;
      const home = homeOf.get(key) ?? null;
      const at = typeof item.updatedAt === "string" ? item.updatedAt : "";
      if (stale || (home && (typeof home.updatedAt === "string" ? home.updatedAt : "") >= at)) {
        if (!home) continue;
        // The household's copy is the date (cancelled, moved or answered there): it alerts, if open and in the window.
        if (!chosen.has(key) && home.date >= fromDay && home.date <= toDay) chosen.set(key, { ownerUid: uid, childId: "", item: home });
        continue;
      }
      const kept = chosen.get(key);
      if (kept && kept.childId && (typeof kept.item.updatedAt === "string" ? kept.item.updatedAt : "") >= at) continue;
      chosen.set(key, { ownerUid: uid, childId, item: home ? mergeDateWrites(home, stampChild(item, childId)) : item });
    }
    // H05 S2: the erase record decides last: an erased child comes off every date, a date that
    // named only erased children (or an old row of an erased child) never alerts.
    await loadMarkers([...chosen.values()].map((r) => r.ownerUid));
    const out: PlanDateRef[] = [];
    for (const r of chosen.values()) {
      if (r.item.status !== "open") continue;
      const gone = erased.get(r.ownerUid);
      if (gone === undefined || gone === null) continue;
      if (r.childId && isErased(gone, r.childId)) continue;
      const item = withoutErased(r.item, gone);
      if (!item) continue;
      out.push(item === r.item ? r : { ...r, item });
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * The old per-child rows of the window, page by page (ordered by day, then path). A row the
   * carry already handled (oldRowHandled) is dropped before it counts toward `limit` when the
   * household read works (its household copy alerts instead); a page's owners' markers are read
   * in one batch. `complete` is true when the scan reached the end of the window.
   */
  private async scanLegacy(
    query: FirebaseFirestore.Query,
    limit: number,
    householdOk: boolean,
    loadMarkers: (uids: Iterable<string>) => Promise<void>,
    markers: ReadonlyMap<string, ScopeMarker | null>,
    erased: ReadonlyMap<string, ErasedChildren | null> = new Map(),
  ): Promise<{ rows: Array<{ uid: string; childId: string; id: string; item: FamilyPlanDate; stale: boolean }>; seen: string[]; complete: boolean }> {
    const rows: Array<{ uid: string; childId: string; id: string; item: FamilyPlanDate; stale: boolean }> = [];
    const seen: string[] = [];
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    for (let page = 0; page < PHONE_ALERT_SCAN_PAGES; page += 1) {
      let q = query.orderBy("date").limit(PHONE_ALERT_SCAN_PAGE);
      if (cursor) q = q.startAfter(cursor);
      const snap = await q.get();
      const docs = snap.docs;
      const parsed = docs.map((doc) => {
        // users/{uid}/children/{childId}/familyPlanDates/{id}
        const parts = doc.ref.path.split("/");
        if (parts.length !== 6 || parts[0] !== "users" || parts[2] !== "children") return null;
        return { uid: parts[1], childId: parts[3], id: doc.id, item: { id: doc.id, ...doc.data() } };
      }).filter((x): x is { uid: string; childId: string; id: string; item: Record<string, unknown> & { id: string } } => !!x);
      await loadMarkers(parsed.map((p) => p.uid));
      for (const p of parsed) {
        seen.push(`${p.uid}/${p.childId}/${p.id}`);
        if (!isPlanDate(p.item)) continue;
        const marker = markers.get(p.uid);
        if (!marker) continue; // the marker is unreadable: never alert from a row that may be stale
        const gone = erased.get(p.uid);
        if (!gone || isErased(gone, p.childId)) continue; // H05 S2: an erased child's old row never counts
        const at = typeof p.item.updatedAt === "string" ? p.item.updatedAt : undefined;
        const stale = oldRowHandled(marker, p.childId, p.id, at);
        if (stale && householdOk) continue; // handled by the carry: never counts toward the limit
        if (rows.length >= limit) return { rows, seen, complete: false };
        rows.push({ uid: p.uid, childId: p.childId, id: p.id, item: p.item, stale });
      }
      if (docs.length < PHONE_ALERT_SCAN_PAGE) return { rows, seen, complete: true };
      cursor = docs[docs.length - 1];
    }
    return { rows, seen, complete: false };
  }
}

/** Local dev: the family plan lives in the browser's storage, so there is nothing to read. */
export const emptyPlanDateSource: PlanDateSource = { async listPlanDates() { return []; } };

export const createPlanDateSource = (config: ArborConfig): PlanDateSource =>
  config.memoryAdapter === "firestore" ? new FirestorePlanDateSource(config) : emptyPlanDateSource;
