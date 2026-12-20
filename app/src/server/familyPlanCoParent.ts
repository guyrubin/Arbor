/**
 * Family plan v1 — the co-parent's side, through the server.
 *
 * The family plan lives in the owner's household (A2-03: users/{owner}/
 * householdPlanDates, old per-child rows read until carried forward;
 * server/householdPlan.ts), which Firestore rules keep owner-only. A
 * co-parent who joined the family on a live `family_workspace` share grant
 * (server/coParent.ts) reaches it here, and only here:
 *   GET  /co-parent/:grantId/family-plan                  the plan's dates (a projection)
 *   POST /co-parent/:grantId/family-plan/:dateId/answer   yes / no to a request addressed to them
 *   POST /co-parent/:grantId/family-plan/:dateId/done     done, for a date they have
 *   POST /co-parent/:grantId/family-plan/:dateId/handback hand back a date they have (H36)
 * A2-03: the household's plan is read, but a co-parent sees and answers only
 * the dates their consent covers (lib/familyPlan/coParentView.ts
 * coParentSeesDate): dates naming a child one of their live grants names, the
 * family's dates when their grants cover every child, and a date the owner put
 * them on. A sibling's date outside their grants is neither listed nor
 * answerable (404 not_found).
 * Every write rechecks the live grant INSIDE the same transaction as the row
 * write (a revoked grant ends at once), answers only a request addressed to
 * the signed-in adult, and only for the version it was asked for (a changed
 * date answers 409 `date_changed` and the adult sees the new version).
 */
import express from "express";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { isShareActive, type ShareGrant, type ShareStore } from "../sharing/shares.js";
import { coParentAuthorized } from "./coParent.js";
import { addDays, dayKey, isPlanDate, type FamilyPlanAdult, type FamilyPlanDate } from "../lib/familyPlan/model.js";
import { findPlanDate, listHouseholdPlan, ownerChildIds } from "./householdPlan.js";
import { coParentAnswer, coParentDateView, coParentDone, coParentGrantedChildren, coParentHandBack, coParentSeesDate, type CoParentFamilyPlan, type CoParentPlanDate, type CoParentPlanError } from "../lib/familyPlan/coParentView.js";

type Identity = { uid: string; email: string; emailVerified: boolean };

export interface FamilyPlanCoParentSource {
  /** `grantedChildIds`: the children this adult's live co-parent grants from the owner cover
   *  (the route reads them; absent, the one grant's child). */
  list(grant: ShareGrant, actorUid: string, fromDay: string, grantedChildIds?: readonly string[]): Promise<CoParentFamilyPlan | null>;
  /** Runs `change` on one row inside a transaction that rechecks the live grant. */
  mutate(
    grant: ShareGrant,
    actor: Identity,
    dateId: string,
    change: (item: FamilyPlanDate | null, adult: FamilyPlanAdult) => { ok: true; item: FamilyPlanDate; changed: boolean } | { ok: false; error: CoParentPlanError },
    grantedChildIds?: readonly string[],
  ): Promise<CoParentPlanDate>;
}

/** The children the grant's adult may see dates of: every live co-parent grant they hold from this owner (the grant's own child always). */
export async function grantedChildrenOf(shareStore: Pick<ShareStore, "listByOwner">, grant: ShareGrant, actorUid: string): Promise<string[]> {
  const grants = await shareStore.listByOwner(grant.ownerUid);
  return [...new Set([grant.childId, ...coParentGrantedChildren(grants, grant.ownerUid, actorUid, (g) => isShareActive({ revokedAt: g.revokedAt ?? null, expiresAt: g.expiresAt ?? null }))])];
}

const validId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_.-]{1,160}$/.test(value);
const text = (value: unknown, max = 160): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

export class PlanError extends Error {
  constructor(public code: CoParentPlanError | "access_ended") { super(code); }
}

const adultOf = (grant: ShareGrant, actor: Identity): FamilyPlanAdult => ({ uid: actor.uid, role: "co_parent", email: actor.email.toLowerCase(), grantId: grant.id });

// A single reviewed message line can mention siblings whose names are absent
// from the title. Keep the existing date grant and only include that evidence
// when live grants cover the full household. Never edit the owner's record.
function grantedDateView(item: FamilyPlanDate, uid: string, grants: readonly string[], kids: readonly string[]) {
  const view = coParentDateView(item, uid);
  if (!kids.length || !kids.every(id => grants.includes(id))) delete view.sourceLine;
  return view;
}

export class FirestoreFamilyPlanCoParentSource implements FamilyPlanCoParentSource {
  private readonly db;
  constructor(config: ArborConfig) {
    if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    this.db = getFirestore(config.firestoreDatabaseId);
  }
  private child(g: Pick<ShareGrant, "ownerUid" | "childId">) {
    return this.db.doc(`users/${g.ownerUid}/children/${g.childId}`);
  }
  async list(grant: ShareGrant, actorUid: string, fromDay: string, grantedChildIds: readonly string[] = [grant.childId]): Promise<CoParentFamilyPlan | null> {
    const ref = this.child(grant);
    // A2-03: the household's plan, with the old rows of every child of the owner not yet carried
    // forward (the grant's child first; an old row is stamped with its child), then only the
    // dates this adult's consent covers (coParentSeesDate).
    const kids = await ownerChildIds(this.db, grant.ownerUid, grant.childId);
    // The household's page is 60 dates this adult sees, not 60 of the household's (siblings' dates
    // would otherwise crowd theirs out of the page, as the per-child page never did).
    const sees = (d: FamilyPlanDate) => coParentSeesDate(d, actorUid, grantedChildIds, kids);
    const [child, rows] = await Promise.all([ref.get(), listHouseholdPlan(this.db, grant.ownerUid, kids, fromDay, sees)]);
    if (!child.exists) return null;
    return {
      childName: text(child.data()?.name, 120),
      ownerEmail: grant.ownerEmail,
      dates: rows.filter(isPlanDate).filter(sees).filter((d) => d.date >= fromDay).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 60).filter((d) => d.status !== "cancelled").map((d) => grantedDateView(d, actorUid, grantedChildIds, kids)),
    };
  }
  async mutate(grant: ShareGrant, actor: Identity, dateId: string, change: Parameters<FamilyPlanCoParentSource["mutate"]>[3], grantedChildIds: readonly string[] = [grant.childId]): Promise<CoParentPlanDate> {
    // A2-03: the owner's children (read once, outside the transaction: the grant re-read inside
    // it is what admits the write); an old row of any not-yet-carried child is found.
    const kids = await ownerChildIds(this.db, grant.ownerUid, grant.childId);
    return this.db.runTransaction(async (tx) => {
      const grantDoc = await tx.get(this.db.doc(`shares/${grant.id}`));
      const current = grantDoc.data() as ShareGrant | undefined;
      if (!current || !coParentAuthorized(current, actor)) throw new PlanError("access_ended");
      // A2-03: the household row, else the child's old row (copied forward on write).
      const found = await findPlanDate(this.db, current.ownerUid, kids, dateId, tx, { uids: [actor.uid], grantIds: [current.id ?? grant.id] });
      // A date outside this adult's consent is, for them, not there.
      const item = found.item && coParentSeesDate(found.item, actor.uid, grantedChildIds, kids) ? found.item : null;
      const { ref } = found;
      // D5: the usual-week record is not a date; a co-parent can never answer or move it.
      const result = change(item, adultOf(current, actor));
      if ("error" in result) throw new PlanError(result.error);
      if (result.changed) tx.set(ref, JSON.parse(JSON.stringify(result.item)));
      return grantedDateView(result.item, actor.uid, grantedChildIds, kids);
    });
  }
}

export function createFamilyPlanCoParentRouter(deps: { config: ArborConfig; shareStore: ShareStore; source?: FamilyPlanCoParentSource | null }) {
  const router = express.Router();
  const source = deps.source !== undefined ? deps.source : deps.config.memoryAdapter === "firestore" ? new FirestoreFamilyPlanCoParentSource(deps.config) : null;
  const identity = (req: express.Request): Identity => {
    const user = (req as express.Request & { user?: { uid?: string; email?: string; emailVerified?: boolean } }).user;
    return { uid: user?.uid ?? "", email: user?.email ?? "", emailVerified: user?.emailVerified === true };
  };
  router.use("/co-parent/:grantId/family-plan", async (req, res, next) => {
    const actor = identity(req);
    res.setHeader("Cache-Control", "no-store");
    if (!actor.uid || actor.uid === "local-sandbox") { res.status(401).json({ error: "sign_in_required" }); return; }
    if (!validId(req.params.grantId)) { res.status(403).json({ error: "access_ended" }); return; }
    try {
      const grant = await deps.shareStore.get(req.params.grantId);
      if (!grant || !coParentAuthorized(grant, actor)) { res.status(403).json({ error: "access_ended" }); return; }
      res.locals.familyPlanGrant = grant;
      res.locals.familyPlanChildren = await grantedChildrenOf(deps.shareStore, grant, actor.uid);
      next();
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });
  const fail = (res: express.Response, err: unknown) => {
    const code = err instanceof PlanError ? err.code : "save_failed";
    const status = code === "access_ended" ? 403 : code === "not_found" ? 404 : code === "date_changed" ? 409 : code === "not_asked" || code === "not_for_you" || code === "not_yours" ? 409 : 503;
    res.status(status).json({ error: code });
  };
  router.get("/co-parent/:grantId/family-plan", async (req, res) => {
    try {
      if (!source) { res.status(503).json({ error: "unavailable" }); return; }
      // From two days back, the same window the owner's ribbon starts at.
      const plan = await source.list(res.locals.familyPlanGrant as ShareGrant, identity(req).uid, addDays(dayKey(new Date()), -2), res.locals.familyPlanChildren as string[]);
      if (!plan) { res.status(404).json({ error: "child_unavailable" }); return; }
      res.json(plan);
    } catch { res.status(503).json({ error: "sharing_unavailable" }); }
  });
  router.post("/co-parent/:grantId/family-plan/:dateId/answer", async (req, res) => {
    const answer = req.body?.answer;
    const version = req.body?.version;
    if (!validId(req.params.dateId) || (answer !== "yes" && answer !== "no") || !Number.isInteger(version) || version < 1) { res.status(400).json({ error: "invalid_answer" }); return; }
    try {
      if (!source) throw new Error("unavailable");
      const now = new Date().toISOString();
      const view = await source.mutate(res.locals.familyPlanGrant as ShareGrant, identity(req), req.params.dateId, (item, adult) => coParentAnswer(item, adult, answer, version, now), res.locals.familyPlanChildren as string[]);
      res.json(view);
    } catch (err) { fail(res, err); }
  });
  router.post("/co-parent/:grantId/family-plan/:dateId/done", async (req, res) => {
    if (!validId(req.params.dateId)) { res.status(400).json({ error: "invalid_answer" }); return; }
    try {
      if (!source) throw new Error("unavailable");
      const now = new Date().toISOString();
      const view = await source.mutate(res.locals.familyPlanGrant as ShareGrant, identity(req), req.params.dateId, (item, adult) => coParentDone(item, adult.uid, now), res.locals.familyPlanChildren as string[]);
      res.json(view);
    } catch (err) { fail(res, err); }
  });
  // H36: "Can't make it after all" — the date goes back to Nobody yet; the owner sees it with its history line.
  // The same in-transaction grant recheck as answer and done; only a date this adult has.
  router.post("/co-parent/:grantId/family-plan/:dateId/handback", async (req, res) => {
    if (!validId(req.params.dateId)) { res.status(400).json({ error: "invalid_answer" }); return; }
    try {
      if (!source) throw new Error("unavailable");
      const now = new Date().toISOString();
      const view = await source.mutate(res.locals.familyPlanGrant as ShareGrant, identity(req), req.params.dateId, (item, adult) => coParentHandBack(item, adult.uid, now), res.locals.familyPlanChildren as string[]);
      res.json(view);
    } catch (err) { fail(res, err); }
  });
  return router;
}
