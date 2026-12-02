/**
 * H36 (Arbor 2.0 Release 2) — the caregiver's routes on a live carer grant.
 * A fake source holds the owner's rows (and one child record) and rechecks the
 * live grant on every write, as the Firestore source does inside its
 * transaction. Read scope: the carer sees ONLY their ask — never another date,
 * never the child's record, and never through any co-parent or packet route.
 * Synthetic only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { CarerFailure, carerAuthorized, createCarerRouter, type CarerSource } from "./carer.js";
import { createFamilyPlanCoParentRouter } from "./familyPlanCoParent.js";
import { createCoParentRouter } from "./coParent.js";
import { buildGrant, canAcceptCoParent, LocalShareStore, type ShareGrant } from "../sharing/shares.js";
import { resolveSharedPacket } from "./sharedPacket.js";
import { createTestConfig } from "../testConfig.js";
import { addPrep, askAdult, createDate, type FamilyPlanDate } from "../lib/familyPlan/model.js";
import { carerExpiry, carerTaskView, carerUid } from "../lib/familyPlan/carerView.js";

const owner = { uid: "owner-1", email: "parent.one@example.test", emailVerified: true };
const savta = { uid: "carer-1", email: "grandparent@example.test", emailVerified: true };
const stranger = { uid: "x-1", email: "someone@example.test", emailVerified: true };
const NOW = "2026-11-16T08:00:00.000Z";
const store = new LocalShareStore();
const rows = new Map<string, FamilyPlanDate>();
/** The child's record, which must never reach the carer. */
const CHILD = { name: "Synthetic Child", challenges: ["SECRET-CHALLENGE"], notes: "SECRET-NOTE" };

const source: CarerSource = {
  date: async (_o, _c, id) => rows.get(id) ?? null,
  task: async (g) => carerTaskView(rows.get(g.taskId ?? "") ?? null, g, CHILD.name),
  mutate: async (g, actor, change) => {
    const live = await store.get(g.id);
    if (!live || !carerAuthorized(live, actor) || !live.taskId) throw new CarerFailure("access_ended");
    const result = change(rows.get(live.taskId) ?? null);
    if ("error" in result) throw new CarerFailure(result.error);
    if (result.changed) rows.set(live.taskId, result.item);
    const ended = result.ends ? (await store.revoke(live.id, live.ownerUid)) ?? live : live;
    return carerTaskView(result.item, ended, CHILD.name);
  },
};

let server: Server;
let base = "";
const call = async (who: typeof owner | null, path: string, body?: unknown) => {
  const res = await fetch(`${base}/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(who ? { "x-uid": who.uid, "x-email": who.email, "x-verified": String(who.emailVerified) } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) as any, text: "" };
};

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (req.header("x-uid")) (req as any).user = { uid: req.header("x-uid"), email: req.header("x-email"), emailVerified: req.header("x-verified") === "true" };
    next();
  });
  const requireOwnership: express.RequestHandler = (req, res, next) => { if ((req as any).user?.uid !== owner.uid) { res.status(403).end(); return; } next(); };
  const config = createTestConfig();
  app.use("/api", createCarerRouter({ config, shareStore: store, requireOwnership, source }));
  app.use("/api", createFamilyPlanCoParentRouter({ config, shareStore: store, source: { list: async () => ({ childName: CHILD.name, ownerEmail: null, dates: [] }), mutate: async () => { throw new Error("never"); } } }));
  app.use("/api", createCoParentRouter({ config, shareStore: store, requireOwnership, source: { childExists: async () => true, activities: async () => null, chooseActivity: async () => {}, completeOwnedActivity: async () => {}, load: async () => ({ childId: "child-1", childName: CHILD.name, ownerEmail: null, activity: null, moments: [{ id: "m", text: "SECRET-NOTE", at: NOW, addedByYou: false }] }), addMoment: async () => {}, completeActivity: async () => {} } }));
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });

let grant: ShareGrant;
beforeEach(async () => {
  rows.clear();
  const pickup = addPrep(createDate({ id: "pickup", kind: "join", title: "Early pickup", date: "2026-11-24", time: "13:00", origin: "message", sourceLine: "We close at 13:00" }, owner.uid, NOW), "Sunflower group, gate B", "p1", owner.uid, NOW);
  rows.set("pickup", pickup);
  rows.set("party", createDate({ id: "party", kind: "event", title: "Noa's party", date: "2026-11-29", origin: "manual" }, owner.uid, NOW));
  const res = await call(owner, "carer/invitations", { childId: "child-1", dateId: "pickup", recipientEmail: savta.email });
  expect(res.status).toBe(200);
  grant = res.body;
  // The owner's client writes the ask to the carer's plan identity (useFamilyPlan.ask).
  rows.set("pickup", askAdult(rows.get("pickup")!, owner.uid, { uid: carerUid(grant.id), role: "carer", email: savta.email, grantId: grant.id }, "Can you pick him up? He eats lunch there.", NOW));
});

describe("H36 · the carer grant", () => {
  it("is a carer grant for ONE date: no scope, no domain, ends two days after the date", () => {
    expect(grant).toMatchObject({ role: "carer", taskId: "pickup", scopes: [], domains: [], recipientEmail: savta.email });
    expect(grant.expiresAt).toBe(carerExpiry("2026-11-24", Date.parse(grant.createdAt)));
    expect(grant.accessMode).toBeUndefined();
  });
  it("a carer role without a task is never built (falls back to viewer); a carer is never a co-parent", () => {
    const loose = buildGrant({ ownerUid: owner.uid, ownerEmail: owner.email, childId: "child-1", recipientEmail: savta.email, role: "carer" });
    expect(loose.role).toBe("viewer");
    expect(canAcceptCoParent(grant, savta.uid, savta.email)).toBe(false);
  });
  it("only the owner can ask; bad input → 400; an unknown date → 404", async () => {
    expect((await call(stranger, "carer/invitations", { childId: "child-1", dateId: "pickup", recipientEmail: savta.email })).status).toBe(403);
    expect((await call(owner, "carer/invitations", { childId: "child-1", dateId: "pickup", recipientEmail: "nope" })).status).toBe(400);
    expect((await call(owner, "carer/invitations", { childId: "child-1", dateId: "missing", recipientEmail: savta.email })).status).toBe(404);
  });
});

describe("H36 · read scope: the carer sees only their ask", () => {
  it("before accepting: listed by verified email only; the task is closed until the carer signs in on it", async () => {
    expect((await call({ ...savta, emailVerified: false }, "carer/invitations")).status).toBe(403);
    const list = await call(savta, "carer/invitations");
    expect(list.body.asks.map((a: any) => a.id)).toContain(grant.id);
    expect(Object.keys(list.body.asks[0]).sort()).toEqual(["askedBy", "endsAt", "id"]);
    expect(JSON.stringify(list.body)).not.toMatch(/Synthetic|pickup|SECRET/);
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(403);
    expect((await call(stranger, `carer/${grant.id}/accept`, {})).status).toBe(403);
  });
  it("after accepting: one ask, its instructions, the child's first name — nothing else", async () => {
    expect((await call(savta, `carer/${grant.id}/accept`, {})).status).toBe(200);
    const { status, body } = await call(savta, `carer/${grant.id}/task`);
    expect(status).toBe(200);
    expect(body).toMatchObject({ grantId: grant.id, childFirstName: "Synthetic", title: "Early pickup", date: "2026-11-24", time: "13:00", status: "asked",
      note: "Can you pick him up? He eats lunch there.", instructions: ["Sunflower group, gate B"] });
    const flat = JSON.stringify(body);
    expect(flat).not.toMatch(/SECRET|Noa's party|party|sourceLine|history|holder|Child"/);
    expect(Object.keys(body).sort()).toEqual(["askedBy", "childFirstName", "date", "endsAt", "grantId", "instructions", "note", "status", "time", "title", "version"]);
  });
  it("never reads through the co-parent workspace, the co-parent plan or a shared packet", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    expect((await call(savta, `co-parent/${grant.id}/workspace`)).status).toBe(403);
    expect((await call(savta, `co-parent/${grant.id}/family-plan`)).status).toBe(403);
    const packet = await resolveSharedPacket({ grantId: grant.id, recipientEmail: savta.email, shareStore: store, source: { load: async () => { throw new Error("never read"); } } as any });
    expect(packet.status).toBe(403);
  });
  it("another account, or the owner, cannot open the carer's task", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    expect((await call(stranger, `carer/${grant.id}/task`)).status).toBe(403);
    expect((await call(owner, `carer/${grant.id}/task`)).status).toBe(403);
    expect((await call(null, `carer/${grant.id}/task`)).status).toBe(401);
  });
});

describe("H36 · yes, picked up, and access that ends", () => {
  it("yes → theirs; Picked up → done with the time; then access ends", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    const yes = await call(savta, `carer/${grant.id}/answer`, { answer: "yes", version: 1 });
    expect(yes.status).toBe(200);
    expect(yes.body.status).toBe("accepted");
    expect(rows.get("pickup")!.holder?.uid).toBe(carerUid(grant.id));
    const done = await call(savta, `carer/${grant.id}/picked-up`, {});
    expect(done.status).toBe(200);
    expect(done.body.status).toBe("done");
    expect(done.body.doneAt).toBeTruthy();
    expect(rows.get("pickup")!.status).toBe("done");
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(403);
  });
  it("Picked up before a yes is refused (not theirs); a changed date asks again (409)", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    expect((await call(savta, `carer/${grant.id}/picked-up`, {})).status).toBe(409);
    expect((await call(savta, `carer/${grant.id}/answer`, { answer: "yes", version: 2 })).status).toBe(409);
  });
  it("Can't this time, or Hand it back → Nobody yet again, and access ends", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    const no = await call(savta, `carer/${grant.id}/answer`, { answer: "no", version: 1 });
    expect(no.status).toBe(200);
    expect(no.body.status).toBe("declined");
    expect(rows.get("pickup")!.holder ?? null).toBeNull();
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(403);
  });
  it("Hand it back after a yes returns it to Nobody yet", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    await call(savta, `carer/${grant.id}/answer`, { answer: "yes", version: 1 });
    const back = await call(savta, `carer/${grant.id}/hand-back`, {});
    expect(back.status).toBe(200);
    expect(back.body.status).toBe("handed_back");
    expect(rows.get("pickup")!.holder).toBeNull();
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(403);
  });
  it("an expired grant ends access", () => {
    expect(carerAuthorized({ ...grant, recipientUid: savta.uid, expiresAt: "2026-01-01T00:00:00.000Z" }, savta)).toBe(false);
  });
});
