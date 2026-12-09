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
import { CarerFailure, carerAuthorized, createCarerRouter, liveEndOf, type CarerSource } from "./carer.js";
import { createFamilyPlanCoParentRouter } from "./familyPlanCoParent.js";
import { createCoParentRouter } from "./coParent.js";
import { buildGrant, canAcceptCoParent, LocalShareStore, type ShareGrant } from "../sharing/shares.js";
import { resolveSharedPacket } from "./sharedPacket.js";
import { createTestConfig } from "../testConfig.js";
import { addDays, addPrep, applyChange, askAdult, createDate, dayKey, type FamilyPlanDate } from "../lib/familyPlan/model.js";
import { carerEndsAt, carerTaskView, carerUid } from "../lib/familyPlan/carerView.js";
import { afterEach, vi } from "vitest";

const owner = { uid: "owner-1", email: "parent.one@example.test", emailVerified: true };
const savta = { uid: "carer-1", email: "grandparent@example.test", emailVerified: true };
const stranger = { uid: "x-1", email: "someone@example.test", emailVerified: true };
const NOW = new Date().toISOString();
/** Dates relative to today: a carer is never asked for a past date. */
const TODAY = dayKey(new Date());
const PICKUP = addDays(TODAY, 5);
const PARTY = addDays(TODAY, 10);
/** Noon UTC on a day key, as an epoch (for the faked clock). */
const noonOf = (day: string) => Date.parse(`${day}T12:00:00.000Z`);
const store = new LocalShareStore();
/** H05 S3: what the carer routes asked the household plan to forget (queued first, then run). */
const planLog: string[] = [];
const householdPlan = {
  recordChildErase: async () => undefined,
  eraseChild: async () => ({ householdPlanDates: 0, legacyPlanDates: 0 }),
  removeAdult: async (o: string, a: { uids: readonly string[] }) => { planLog.push(`remove:${o}:${a.uids.join(",")}`); return 1; },
  queueAdultSweep: async (o: string) => { planLog.push(`queue:${o}`); return "sweep-1"; },
  clearSweep: async (id: string) => { planLog.push(`clear:${id}`); },
  readmitAdult: async () => undefined,
  queueReadmit: async () => undefined,
  runQueuedSweeps: async () => ({ done: 0, failed: 0 }),
  sweepExpiredGrants: async () => ({ grants: 0, adults: 0, queued: 0, deferred: 0, partial: false }),
  reconcileOwner: async () => ({ adults: 0, rewritten: 0 }),
};
const rows = new Map<string, FamilyPlanDate>();
/** The child's record, which must never reach the carer. */
const CHILD = { name: "Synthetic Child", challenges: ["SECRET-CHALLENGE"], notes: "SECRET-NOTE" };

const source: CarerSource = {
  date: async (_o, _c, id) => rows.get(id) ?? null,
  task: async (g) => carerTaskView(rows.get(g.taskId ?? "") ?? null, g, CHILD.name),
  mutate: async (g, actor, change) => {
    // As the Firestore source: the end follows the LIVE row; the stored expiry follows it in the same write.
    const live = await store.get(g.id);
    const row = live?.taskId ? rows.get(live.taskId) ?? null : null;
    if (!live || !live.taskId || !carerAuthorized(live, actor, liveEndOf(live, row))) throw new CarerFailure("access_ended");
    const result = change(row);
    if ("error" in result) throw new CarerFailure(result.error);
    if (result.changed) rows.set(live.taskId, result.item);
    let ended: ShareGrant = { ...live, expiresAt: liveEndOf(live, result.item) ?? live.expiresAt };
    (store as unknown as { grants: Map<string, ShareGrant> }).grants.set(live.id, ended);
    if (result.ends) ended = (await store.revoke(live.id, live.ownerUid)) ?? ended;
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
  app.use("/api", createCarerRouter({ config, shareStore: store, requireOwnership, source, householdPlan }));
  app.use("/api", createFamilyPlanCoParentRouter({ config, shareStore: store, source: { list: async () => ({ childName: CHILD.name, ownerEmail: null, dates: [] }), mutate: async () => { throw new Error("never"); } } }));
  app.use("/api", createCoParentRouter({ config, shareStore: store, requireOwnership, source: { childExists: async () => true, activities: async () => null, chooseActivity: async () => {}, completeOwnedActivity: async () => {}, load: async () => ({ childId: "child-1", childName: CHILD.name, ownerEmail: null, activity: null, moments: [{ id: "m", text: "SECRET-NOTE", at: NOW, addedByYou: false }] }), addMoment: async () => {}, completeActivity: async () => {} } }));
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });

let grant: ShareGrant;
beforeEach(async () => {
  rows.clear();
  planLog.length = 0;
  const pickup = addPrep(createDate({ id: "pickup", kind: "join", title: "Early pickup", date: PICKUP, time: "13:00", origin: "message", sourceLine: "We close at 13:00" }, owner.uid, NOW), "Sunflower group, gate B", "p1", owner.uid, NOW);
  rows.set("pickup", pickup);
  rows.set("party", createDate({ id: "party", kind: "event", title: "Noa's party", date: PARTY, origin: "manual" }, owner.uid, NOW));
  const res = await call(owner, "carer/invitations", { childId: "child-1", dateId: "pickup", recipientEmail: savta.email });
  expect(res.status).toBe(200);
  grant = res.body;
  // The owner's client writes the ask to the carer's plan identity (useFamilyPlan.ask).
  rows.set("pickup", askAdult(rows.get("pickup")!, owner.uid, { uid: carerUid(grant.id), role: "carer", email: savta.email, grantId: grant.id }, "Can you pick him up? He eats lunch there.", NOW));
});

describe("H36 · the carer grant", () => {
  it("is a carer grant for ONE date: no scope, no domain, ends two days after the date", () => {
    expect(grant).toMatchObject({ role: "carer", taskId: "pickup", scopes: [], domains: [], recipientEmail: savta.email });
    expect(grant.expiresAt).toBe(carerEndsAt(PICKUP, grant.createdAt));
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
    expect(body).toMatchObject({ grantId: grant.id, childFirstName: "Synthetic", title: "Early pickup", date: PICKUP, time: "13:00", status: "asked",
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
    // H05 S3: the yes kept the grant (nothing removed); Picked up ended it: queued, removed, cleared.
    await vi.waitFor(() => expect(planLog).toEqual(["queue:owner-1", `remove:owner-1:${carerUid(grant.id)}`, "clear:sweep-1"]));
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
    await vi.waitFor(() => expect(planLog).toContain(`remove:owner-1:${carerUid(grant.id)}`));
  });
  it("Hand it back after a yes returns it to Nobody yet", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    await call(savta, `carer/${grant.id}/answer`, { answer: "yes", version: 1 });
    const back = await call(savta, `carer/${grant.id}/hand-back`, {});
    expect(back.status).toBe(200);
    expect(back.body.status).toBe("handed_back");
    expect(rows.get("pickup")!.holder).toBeNull();
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(403);
    await vi.waitFor(() => expect(planLog).toContain(`remove:owner-1:${carerUid(grant.id)}`));
  });
  it("an expired grant ends access", () => {
    expect(carerAuthorized({ ...grant, recipientUid: savta.uid, expiresAt: "2026-01-01T00:00:00.000Z" }, savta)).toBe(false);
  });
});

describe("H36 · the carer's access follows the LIVE date (security critic, MAJOR)", () => {
  afterEach(() => { vi.useRealTimers(); });
  const move = (to: string) => rows.set("pickup", applyChange(rows.get("pickup")!, { date: to, time: "13:00" }, owner.uid, new Date().toISOString(), "Moved, can you still?"));

  it("a date moved 5 days later re-asks the carer as a carer; after the OLD end, task and answer still work", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    const later = addDays(PICKUP, 5);
    move(later);
    // The re-ask keeps the carer's identity and role (minor 3).
    expect(rows.get("pickup")!.request).toMatchObject({ toUid: carerUid(grant.id), status: "asked", forVersion: 2 });
    // Past the end the invite day would have given (PICKUP + 2 days), before the new one.
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(noonOf(addDays(PICKUP, 3)));
    const task = await call(savta, `carer/${grant.id}/task`);
    expect(task.status).toBe(200);
    expect(task.body).toMatchObject({ date: later, status: "asked", version: 2, endsAt: carerEndsAt(later, grant.createdAt) });
    const yes = await call(savta, `carer/${grant.id}/answer`, { answer: "yes", version: 2 });
    expect(yes.status).toBe(200);
    expect(rows.get("pickup")!.holder).toMatchObject({ uid: carerUid(grant.id), role: "carer" });
    // The stored expiry was extended with the write.
    expect((await store.get(grant.id))!.expiresAt).toBe(carerEndsAt(later, grant.createdAt));
  });

  it("a date moved earlier ends access 2 days after the NEW date", async () => {
    await call(savta, `carer/${grant.id}/accept`, {});
    const earlier = addDays(TODAY, 1);
    move(earlier);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(noonOf(addDays(earlier, 1)));
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(200);
    vi.setSystemTime(noonOf(addDays(earlier, 2)));
    expect((await call(savta, `carer/${grant.id}/task`)).status).toBe(403);
    expect((await call(savta, `carer/${grant.id}/answer`, { answer: "yes", version: 2 })).status).toBe(403);
  });

  it("however far the date moves, access never lasts past 30 days from the ask", () => {
    const created = "2026-12-02T08:00:00.000Z";
    expect(carerEndsAt("2027-06-01", created)).toBe("2027-01-01T08:00:00.000Z");
    expect(liveEndOf({ createdAt: created }, null)).toBeUndefined();
  });

  it("a date already past is never asked for (400)", async () => {
    rows.set("old", createDate({ id: "old", kind: "join", title: "Last week's pickup", date: addDays(TODAY, -3), origin: "manual" }, owner.uid, NOW));
    expect((await call(owner, "carer/invitations", { childId: "child-1", dateId: "old", recipientEmail: savta.email })).status).toBe(400);
  });

  it("GET /shared-with-me never lists a carer's ask (minor 4)", async () => {
    const { readFileSync } = await import("node:fs");
    const api = readFileSync(new URL("../routes/api.ts", import.meta.url), "utf8");
    expect(api).toMatch(/shareStore\.listByRecipient\(email\)\)\.filter\(\(g\) => g\.role !== "carer"\)/);
  });
});
