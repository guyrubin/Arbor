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
import { HOUSEHOLD_PLAN_COLLECTION, householdDateRef, householdMarker } from "./householdPlan.js";
import type { ScopeMarker } from "../lib/scopeHomes.js";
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
    const ranged = (group: string) => this.db.collectionGroup(group).where("date", ">=", fromDay).where("date", "<=", toDay).limit(limit).get();
    // A2-03: the household's dates first, then the old per-child rows. Each read stands alone: a
    // refused household read (an index still building) never stops the old rows' alerts.
    const [householdRead, legacyRead] = await Promise.allSettled([ranged(HOUSEHOLD_PLAN_COLLECTION), ranged(FAMILY_PLAN_COLLECTION)]);
    if (householdRead.status === "rejected" && legacyRead.status === "rejected") throw householdRead.reason;
    for (const [name, read] of [[HOUSEHOLD_PLAN_COLLECTION, householdRead], [FAMILY_PLAN_COLLECTION, legacyRead]] as const) {
      if (read.status === "rejected") logger.error("Phone alerts job: plan read failed", undefined, { collection: name, errorMessage: (read.reason as Error)?.message });
    }
    const household = householdRead.status === "fulfilled" ? householdRead.value.docs : [];
    const legacy = legacyRead.status === "fulfilled" ? legacyRead.value.docs : [];
    const householdOk = householdRead.status === "fulfilled";

    // Every date, by owner/id: the household row unless a newer old row replaces it.
    const chosen = new Map<string, PlanDateRef>();
    const homeOf = new Map<string, FamilyPlanDate | null>();
    for (const doc of household) {
      // users/{uid}/householdPlanDates/{id}
      const parts = doc.ref.path.split("/");
      if (parts.length !== 4 || parts[0] !== "users") continue;
      const item = { id: doc.id, ...doc.data() };
      const key = `${parts[1]}/${doc.id}`;
      homeOf.set(key, isPlanDate(item) ? item : null);
      if (isPlanDate(item)) chosen.set(key, { ownerUid: parts[1], childId: "", item });
    }

    // The old rows face the same filter whether or not the household query ran: the marker
    // (a document read, no index) says which children are carried and to which watermark,
    // and the household copy of the date (a document read too) says whether it was cancelled,
    // moved or answered there. A carried child's old row counts only when it is a late write.
    const markers = new Map<string, Promise<ScopeMarker | null>>();
    const markerOf = (uid: string) => {
      let p = markers.get(uid);
      if (!p) { p = householdMarker(this.db, uid).catch(() => null); markers.set(uid, p); }
      return p;
    };
    const homeRowOf = async (uid: string, id: string): Promise<FamilyPlanDate | null | undefined> => {
      const key = `${uid}/${id}`;
      if (homeOf.has(key)) return homeOf.get(key);
      try {
        const snap = await householdDateRef(this.db, uid, id).get();
        const item = snap.exists ? { id, ...(snap.data() as object) } : null;
        const row = item && isPlanDate(item) ? item : null;
        homeOf.set(key, row);
        return row;
      } catch {
        return undefined; // unreadable: the old row is not trusted against it
      }
    };
    for (const doc of legacy) {
      // users/{uid}/children/{childId}/familyPlanDates/{id}
      const parts = doc.ref.path.split("/");
      if (parts.length !== 6 || parts[0] !== "users" || parts[2] !== "children") continue;
      const [, uid, , childId] = parts;
      const item = { id: doc.id, ...doc.data() };
      if (!isPlanDate(item)) continue;
      const marker = await markerOf(uid);
      if (!marker) continue; // the marker is unreadable: never alert from a row that may be stale
      const at = typeof item.updatedAt === "string" ? item.updatedAt : "";
      const stale = marker.children.includes(childId) && !(at && at > (marker.carriedAt[childId] ?? ""));
      // A stale old row is never the date. With the household query refused, its household copy
      // (read by id) still alerts, so a carried date is not silenced while the index builds.
      if (stale && householdOk) continue;
      const home = await homeRowOf(uid, doc.id);
      if (home === undefined) continue;
      const key = `${uid}/${doc.id}`;
      if (stale || (home && (typeof home.updatedAt === "string" ? home.updatedAt : "") >= at)) {
        if (!home) continue;
        // The household's copy is the date (cancelled, moved or answered there): it alerts, if open and in the window.
        if (!chosen.has(key) && home.date >= fromDay && home.date <= toDay) chosen.set(key, { ownerUid: uid, childId: "", item: home });
        continue;
      }
      const kept = chosen.get(key);
      if (kept && kept.childId && (typeof kept.item.updatedAt === "string" ? kept.item.updatedAt : "") >= at) continue;
      chosen.set(key, { ownerUid: uid, childId, item });
    }
    return [...chosen.values()].filter((r) => r.item.status === "open").slice(0, limit);
  }
}

/** Local dev: the family plan lives in the browser's storage, so there is nothing to read. */
export const emptyPlanDateSource: PlanDateSource = { async listPlanDates() { return []; } };

export const createPlanDateSource = (config: ArborConfig): PlanDateSource =>
  config.memoryAdapter === "firestore" ? new FirestorePlanDateSource(config) : emptyPlanDateSource;
