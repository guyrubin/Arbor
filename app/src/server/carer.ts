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
import { buildGrant, canAcceptCarer, isShareActive, type ShareGrant, type ShareStore } from "../sharing/shares.js";
import { FAMILY_PLAN_COLLECTION, isPlanDate, type FamilyPlanDate } from "../lib/familyPlan/model.js";
import { carerAnswer, carerExpiry, carerHandBack, carerPickedUp, carerTaskView, type CarerError, type CarerTask } from "../lib/familyPlan/carerView.js";

type Identity = { uid: string; email: string; emailVerified: boolean };
type Outcome = ReturnType<typeof carerAnswer>;

/** The signed-in adult is this grant's carer (verified email, bound uid). */
export const carerAuthorized = (grant: ShareGrant, actor: Identity): boolean =>
  actor.emailVerified && canAcceptCarer(grant, actor.uid, actor.email) && grant.recipientUid === actor.uid;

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
  async date(ownerUid: string, childId: string, dateId: string) {
    const row = await this.child({ ownerUid, childId }).collection(FAMILY_PLAN_COLLECTION).doc(dateId).get();
    const data = row.exists ? row.data() : null;
    return isPlanDate(data) ? data : null;
  }
  async task(grant: ShareGrant) {
    if (!grant.taskId) return null;
    const ref = this.child(grant);
    const [child, row] = await Promise.all([ref.get(), ref.collection(FAMILY_PLAN_COLLECTION).doc(grant.taskId).get()]);
    if (!child.exists) return null;
    const data = row.exists ? row.data() : null;
    // Only the child's name is read from the child document, and only its first word reaches the view.
    return carerTaskView(isPlanDate(data) ? data : null, grant, typeof child.data()?.name === "string" ? child.data()!.name : null);
  }
  async mutate(grant: ShareGrant, actor: Identity, change: (item: FamilyPlanDate | null) => Outcome) {
    return this.db.runTransaction(async (tx) => {
      const grantRef = this.db.doc(`shares/${grant.id}`);
      const current = (await tx.get(grantRef)).data() as ShareGrant | undefined;
      if (!current || !carerAuthorized(current, actor) || !current.taskId) throw new CarerFailure("access_ended");
      const ref = this.child(current).collection(FAMILY_PLAN_COLLECTION).doc(current.taskId);
      const childRef = this.child(current);
      const [row, child] = await Promise.all([tx.get(ref), tx.get(childRef)]);
      if (!child.exists) throw new CarerFailure("access_ended");
      const data = row.exists ? row.data() : null;
      const result = change(isPlanDate(data) ? data : null);
      if ("error" in result) throw new CarerFailure(result.error);
      if (result.changed) tx.set(ref, JSON.parse(JSON.stringify(result.item)));
      const ended = result.ends ? { ...current, revokedAt: current.revokedAt ?? new Date().toISOString() } : current;
      if (result.ends && !current.revokedAt) tx.update(grantRef, { revokedAt: ended.revokedAt });
      return carerTaskView(result.item, ended, typeof child.data()?.name === "string" ? child.data()!.name : null);
    });
  }
}

export function createCarerRouter(deps: { config: ArborConfig; shareStore: ShareStore; requireOwnership: express.RequestHandler; source?: CarerSource | null }) {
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
      let expiresAt: string;
      if (source) {
        const item = await source.date(actor.uid, childId, dateId);
        if (!item || item.status !== "open") { res.status(404).json({ error: "not_found" }); return; }
        expiresAt = carerExpiry(item.date, now);
      } else {
        const day = typeof req.body?.date === "string" ? req.body.date : "";
        expiresAt = carerExpiry(day, now);
      }
      const ownerName = (req as express.Request & { user?: { name?: string } }).user?.name ?? null;
      const grant = await deps.shareStore.create(buildGrant({ ownerUid: actor.uid, ownerEmail: actor.email, ownerName, childId, childName: null, recipientEmail, role: "carer", taskId: dateId, expiresAt }, now));
      res.json(grant);
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  router.get("/carer/invitations", async (req, res) => {
    const actor = identity(req);
    if (!actor.emailVerified) { res.status(403).json({ error: "verify_email" }); return; }
    try {
      const grants = (await deps.shareStore.listByRecipient(actor.email)).filter((g) => canAcceptCarer(g, actor.uid, actor.email));
      // Only what finds the ask: the id and when access ends (no child or plan field).
      res.json({ asks: grants.map((g) => ({ id: g.id, askedBy: g.ownerName || g.ownerEmail || "", endsAt: g.expiresAt })) });
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  router.post("/carer/:grantId/accept", async (req, res) => {
    const actor = identity(req);
    if (!actor.emailVerified) { res.status(403).json({ error: "verify_email" }); return; }
    if (!validId(req.params.grantId)) { res.status(403).json({ error: "access_ended" }); return; }
    try {
      const grant = await deps.shareStore.acceptCarer(req.params.grantId, actor.uid, actor.email);
      if (!grant) { res.status(403).json({ error: "access_ended" }); return; }
      res.json({ id: grant.id, endsAt: grant.expiresAt });
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });

  router.use("/carer/:grantId", async (req, res, next) => {
    if (!validId(req.params.grantId)) { res.status(403).json({ error: "access_ended" }); return; }
    try {
      const grant = await deps.shareStore.get(req.params.grantId);
      if (!grant || !isShareActive(grant) || !carerAuthorized(grant, identity(req))) { res.status(403).json({ error: "access_ended" }); return; }
      res.locals.carerGrant = grant;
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
        const task = await source.mutate(grant, identity(req), change(req, new Date().toISOString()));
        res.json(task);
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
