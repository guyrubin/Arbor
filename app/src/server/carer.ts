/**
 * H36 (Arbor 2.0 Release 2) — the caregiver's side, through the server.
 *
 * A carer (an adult who is not a parent) holds a `carer` share grant that
 * names ONE family-plan date (`taskId`). The plan lives in the owner's child
 * tree, which Firestore rules keep owner-only; the carer reaches their one
 * ask here, and only here:
 *   POST /carer/invitations                 owner: a carer grant for one date (the client then writes the ask)
 *   GET  /carer/invitations                 the signed-in adult's open asks (verified email)
 *   POST /carer/:grantId/accept             bind the ask to the signed-in adult
 *   GET  /carer/:grantId/task               the ONE ask (lib/familyPlan/carerView): never the child's record
 *   POST /carer/:grantId/answer             yes / can't this time, for the version asked
 *   POST /carer/:grantId/picked-up          "Picked up": done, and the access ends
 *   POST /carer/:grantId/hand-back          back to Nobody yet, and the access ends
 * Every write rechecks the live grant INSIDE the same transaction as the row
 * write; a finished, handed-back or declined task revokes the grant in that
 * transaction, so access ends with the task. The grant never resolves a
 * scope or a domain (sharing/shares buildGrant), so no packet route opens it.
 */
import express from "express";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { departingAdultOf, queueAdultRemovals, runAdultRemovals, type HouseholdPlanLifecycle } from "./householdPlanLifecycle.js";
import { logger } from "./logger.js";
import { buildGrant, canAcceptCarer, type ShareGrant, type ShareStore } from "../sharing/shares.js";
import { dayKey, isDay, type FamilyPlanDate } from "../lib/familyPlan/model.js";
import { findPlanDate } from "./householdPlan.js";
import { carerAnswer, carerEndsAt, carerHandBack, carerPickedUp, carerTaskView, carerUid, type CarerError, type CarerTask } from "../lib/familyPlan/carerView.js";

type Identity = { uid: string; email: string; emailVerified: boolean };
type Outcome = ReturnType<typeof carerAnswer>;

/** The signed-in adult is this grant's carer (verified email, bound uid), and access has not ended.
 *  `endsAt`: the end computed from the task's LIVE date (liveEnd); absent = the stored expiry. */
export const carerAuthorized = (grant: ShareGrant, actor: Identity, endsAt?: string): boolean =>
  actor.emailVerified && canAcceptCarer(grant, actor.uid, actor.email, endsAt) && grant.recipientUid === actor.uid;

/** The access end from the live row: it follows the date when the owner moves it (re-asking the carer). */
export const liveEndOf = (grant: Pick<ShareGrant, "createdAt">, row: Pick<FamilyPlanDate, "date"> | null): string | undefined =>
  (row ? carerEndsAt(row.date, grant.createdAt) : null) ?? undefined;

export interface CarerSource {
  /** The owner's date (null when it does not exist or is not a date). */
  date(ownerUid: string, childId: string, dateId: string): Promise<FamilyPlanDate | null>;
  task(grant: ShareGrant): Promise<CarerTask | null>;
  /** Runs `change` on the grant's one row inside a transaction that rechecks the live grant; revokes it when the task ends. */
  mutate(grant: ShareGrant, actor: Identity, change: (item: FamilyPlanDate | null) => Outcome): Promise<CarerTask | null>;
}

export class CarerFailure extends Error {
  constructor(public code: CarerError) { super(code); }
}

const validId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_.-]{1,160}$/.test(value);

export class FirestoreCarerSource implements CarerSource {
  private readonly db;
  constructor(config: ArborConfig) {
    if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    this.db = getFirestore(config.firestoreDatabaseId);
  }
  private child(g: Pick<ShareGrant, "ownerUid" | "childId">) { return this.db.doc(`users/${g.ownerUid}/children/${g.childId}`); }
  // A2-03: the household's date (server/householdPlan.ts), else the child's old row.
  async date(ownerUid: string, childId: string, dateId: string) {
    return (await findPlanDate(this.db, ownerUid, childId, dateId)).item;
  }
  async task(grant: ShareGrant) {
    if (!grant.taskId) return null;
    const ref = this.child(grant);
    const [child, found] = await Promise.all([ref.get(), findPlanDate(this.db, grant.ownerUid, grant.childId, grant.taskId, undefined, { uids: [carerUid(grant.id)], grantIds: [grant.id] })]);
    if (!child.exists) return null;
    // Only the child's name is read from the child document, and only its first word reaches the view.
    return carerTaskView(found.item, grant, typeof child.data()?.name === "string" ? child.data()!.name : null);
  }
  async mutate(grant: ShareGrant, actor: Identity, change: (item: FamilyPlanDate | null) => Outcome) {
    return this.db.runTransaction(async (tx) => {
      const grantRef = this.db.doc(`shares/${grant.id}`);
      const current = (await tx.get(grantRef)).data() as ShareGrant | undefined;
      if (!current || !current.taskId) throw new CarerFailure("access_ended");
      const childRef = this.child(current);
      const [{ item: live, ref }, child] = await Promise.all([findPlanDate(this.db, current.ownerUid, current.childId, current.taskId, tx, { uids: [carerUid(grant.id)], grantIds: [grant.id] }), tx.get(childRef)]);
      // The end follows the LIVE date (a moved date re-asks the carer), capped 30 days from the ask.
      if (!carerAuthorized(current, actor, liveEndOf(current, live))) throw new CarerFailure("access_ended");
      if (!child.exists) throw new CarerFailure("access_ended");
      const result = change(live);
      if ("error" in result) throw new CarerFailure(result.error);
      if (result.changed) tx.set(ref, JSON.parse(JSON.stringify(result.item)));
      const end = liveEndOf(current, result.item) ?? current.expiresAt;
      const ended = result.ends ? { ...current, expiresAt: end, revokedAt: current.revokedAt ?? new Date().toISOString() } : { ...current, expiresAt: end };
      if (result.ends && !current.revokedAt) tx.update(grantRef, { revokedAt: ended.revokedAt, expiresAt: end });
      // The stored expiry follows the live date in the same transaction (extended or shortened).
      else if (end !== current.expiresAt) tx.update(grantRef, { expiresAt: end });
      return carerTaskView(result.item, ended, typeof child.data()?.name === "string" ? child.data()!.name : null);
    });
  }
}

export function createCarerRouter(deps: { config: ArborConfig; shareStore: ShareStore; requireOwnership: express.RequestHandler; source?: CarerSource | null; householdPlan?: HouseholdPlanLifecycle }) {
  const router = express.Router();
  const source = deps.source !== undefined ? deps.source : deps.config.memoryAdapter === "firestore" ? new FirestoreCarerSource(deps.config) : null;
  const identity = (req: express.Request): Identity => {
    const user = (req as express.Request & { user?: { uid?: string; email?: string; emailVerified?: boolean } }).user;
    return { uid: user?.uid ?? "", email: user?.email ?? "", emailVerified: user?.emailVerified === true };
  };
  router.use("/carer", (req, res, next) => {
    const actor = identity(req);
    res.setHeader("Cache-Control", "no-store");
    if (!actor.uid || actor.uid === "local-sandbox") { res.status(401).json({ error: "sign_in_required" }); return; }
    next();
  });
  const fail = (res: express.Response, err: unknown) => {
    const code = err instanceof CarerFailure ? err.code : "save_failed";
    const status = code === "access_ended" ? 403 : code === "not_found" ? 404 : code === "save_failed" ? 503 : 409;
    res.status(status).json({ error: code });
  };

  // The owner asks a carer for one date. The grant ends two days after the date.
  router.post("/carer/invitations", deps.requireOwnership, async (req, res) => {
    const actor = identity(req);
    const { childId, dateId } = req.body ?? {};
    const recipientEmail = typeof req.body?.recipientEmail === "string" ? req.body.recipientEmail.trim().toLowerCase().slice(0, 254) : "";
    if (!validId(childId) || !validId(dateId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail) || recipientEmail === actor.email.toLowerCase()) {
      res.status(400).json({ error: "invalid_invitation" }); return;
    }
    try {
      const now = Date.now();
      const createdAt = new Date(now).toISOString();
      let day: string;
      if (source) {
        const item = await source.date(actor.uid, childId, dateId);
        if (!item || item.status !== "open") { res.status(404).json({ error: "not_found" }); return; }
        day = item.date;
      } else {
        day = typeof req.body?.date === "string" ? req.body.date : "";
      }
      // A date already past is never asked for (minor 2).
      if (!isDay(day) || day < dayKey(new Date(now))) { res.status(400).json({ error: "date_past" }); return; }
      const expiresAt = carerEndsAt(day, createdAt)!;
      const ownerName = (req as express.Request & { user?: { name?: string } }).user?.name ?? null;
      const grant = await deps.shareStore.create(buildGrant({ ownerUid: actor.uid, ownerEmail: actor.email, ownerName, childId, childName: null, recipientEmail, role: "carer", taskId: dateId, expiresAt }, now));
      res.json(grant);
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  /** The end from the task's live row (undefined = the stored expiry, e.g. no source). */
  const liveEnd = async (grant: ShareGrant): Promise<string | undefined> =>
    source && grant.taskId ? liveEndOf(grant, await source.date(grant.ownerUid, grant.childId, grant.taskId)) : undefined;

  router.get("/carer/invitations", async (req, res) => {
    const actor = identity(req);
    if (!actor.emailVerified) { res.status(403).json({ error: "verify_email" }); return; }
    try {
      // listByRecipient drops grants past their STORED expiry; a moved date may have extended it, so read carers unfiltered by expiry here.
      const all = (await deps.shareStore.listByRecipient(actor.email, { includeExpired: true })).filter((g) => g.role === "carer");
      const live = await Promise.all(all.map(async (g) => ({ g, end: await liveEnd(g) })));
      const asks = live.filter(({ g, end }) => canAcceptCarer(g, actor.uid, actor.email, end));
      // Only what finds the ask: the id and when access ends (no child or plan field).
      res.json({ asks: asks.map(({ g, end }) => ({ id: g.id, askedBy: g.ownerName || g.ownerEmail || "", endsAt: end ?? g.expiresAt })) });
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  router.post("/carer/:grantId/accept", async (req, res) => {
    const actor = identity(req);
    if (!actor.emailVerified) { res.status(403).json({ error: "verify_email" }); return; }
    if (!validId(req.params.grantId)) { res.status(403).json({ error: "access_ended" }); return; }
    try {
      const found = await deps.shareStore.get(req.params.grantId);
      if (!found || found.role !== "carer") { res.status(403).json({ error: "access_ended" }); return; }
      const grant = await deps.shareStore.acceptCarer(req.params.grantId, actor.uid, actor.email, await liveEnd(found));
      if (!grant) { res.status(403).json({ error: "access_ended" }); return; }
      res.json({ id: grant.id, endsAt: grant.expiresAt });
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  router.use("/carer/:grantId", async (req, res, next) => {
    if (!validId(req.params.grantId)) { res.status(403).json({ error: "access_ended" }); return; }
    try {
      const grant = await deps.shareStore.get(req.params.grantId);
      if (!grant || grant.role !== "carer") { res.status(403).json({ error: "access_ended" }); return; }
      // The end follows the task's LIVE date: moved later, access lasts; moved earlier, it ends sooner.
      const end = await liveEnd(grant);
      if (!carerAuthorized(grant, identity(req), end)) { res.status(403).json({ error: "access_ended" }); return; }
      res.locals.carerGrant = end ? { ...grant, expiresAt: end } : grant;
      next();
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  router.get("/carer/:grantId/task", async (_req, res) => {
    try {
      if (!source) { res.status(503).json({ error: "unavailable" }); return; }
      const task = await source.task(res.locals.carerGrant as ShareGrant);
      if (!task) { res.status(404).json({ error: "not_found" }); return; }
      res.json(task);
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });
  const write = (change: (req: express.Request, nowIso: string) => (item: FamilyPlanDate | null) => Outcome) =>
    async (req: express.Request, res: express.Response) => {
      try {
        if (!source) throw new Error("unavailable");
        const grant = res.locals.carerGrant as ShareGrant;
        // Whether the committed attempt ended the task (the transaction may run `change` again).
        let ended = false;
        const apply = change(req, new Date().toISOString());
        const task = await source.mutate(grant, identity(req), (item) => {
          const outcome = apply(item);
          ended = !("error" in outcome) && !!outcome.ends;
          return outcome;
        });
        res.json(task);
        // H05 S3: done, handed back or "can't": the carer's grant ended (revoked in the same
        // transaction), so the owner's household plan forgets them, AFTER the response (queued
        // first; a failure stays queued for the next run).
        const lifecycle = deps.householdPlan;
        if (ended && !grant.revokedAt && lifecycle) {
          void (async () => {
            try {
              const pending = await queueAdultRemovals(lifecycle, grant.ownerUid, [departingAdultOf([grant])]);
              await runAdultRemovals(lifecycle, grant.ownerUid, pending);
            } catch (err: any) {
              // The revoked-grant sweep still finds the grant.
              logger.error("Carer task ended: household plan removal not queued", undefined, { errorMessage: err?.message });
            }
          })();
        }
      } catch (err) { fail(res, err); }
    };
  router.post("/carer/:grantId/answer", (req, res, next) => {
    const { answer, version } = req.body ?? {};
    if ((answer !== "yes" && answer !== "no") || !Number.isInteger(version) || version < 1) { res.status(400).json({ error: "invalid_answer" }); return; }
    next();
  }, write((req, now) => (item) => carerAnswer(item, res_grant(req), req.body.answer, req.body.version, now)));
  router.post("/carer/:grantId/picked-up", write((req, now) => (item) => carerPickedUp(item, res_grant(req), now)));
  router.post("/carer/:grantId/hand-back", write((req, now) => (item) => carerHandBack(item, res_grant(req), now)));
  return router;
}

/** The grant the middleware resolved for this request. */
function res_grant(req: express.Request): ShareGrant {
  return (req.res?.locals.carerGrant ?? {}) as ShareGrant;
}
