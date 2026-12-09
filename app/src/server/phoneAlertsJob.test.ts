/**
 * H29 — the phone-alerts job end to end over the local store, a fake plan
 * source and a recording sender. Synthetic family only.
 */
import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { askAdult, createDate, type FamilyPlanAdult } from "../lib/familyPlan/model.js";
import type { PlanDateRef } from "../lib/phoneAlerts.js";
import { noopPhoneAlertSender, type PhoneAlertMessage, type PhoneAlertSender } from "./phoneAlertSender.js";
import { runPhoneAlertsJob, type PlanDateSource } from "./phoneAlertsJob.js";
import { LocalPushTokenStore, alertKey } from "./pushTokens.js";
import { createApiRouter } from "../routes/api.js";
import { createTestConfig } from "../testConfig.js";
import { loadFramework } from "../services/framework.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore } from "../sharing/shares.js";
import { LocalConsentStore } from "../sharing/consent.js";
import { createCounterStore } from "./quotaStore.js";
import { createEntitlementStore } from "./entitlements.js";
import { createReferralStore } from "./referral.js";
import { createConsultStore } from "./consultRequests.js";
import { createAdminMetricsStore } from "./adminMetrics.js";
import { createWaitlistStore } from "./waitlist.js";

const TZ = "Asia/Jerusalem";
const OWNER: FamilyPlanAdult = { uid: "owner-1", role: "owner" };
const CO: FamilyPlanAdult = { uid: "co-1", role: "co_parent" };
const TOKEN_CO = "fcm-token-co-parent-0000000000";
const TOKEN_OWNER = "fcm-token-owner-11111111111111";

const plan = (): PlanDateRef[] => {
  const d = createDate({ id: "d1", kind: "join", title: "Dylan’s group visit", date: "2026-11-19", time: "10:00", origin: "manual" }, OWNER.uid, "2026-11-15T10:00:00.000Z");
  return [{ ownerUid: OWNER.uid, childId: "child-1", item: askAdult(d, OWNER.uid, CO, "for Dylan", "2026-11-16T07:00:00.000Z") }];
};
const source = (rows: PlanDateRef[]): PlanDateSource => ({ async listPlanDates() { return rows; } });
/** CO is a live co-parent of child-1 (the job reaches no one else but the owner). */
const familyAdults = async (ownerUid: string): Promise<ReadonlyMap<string, readonly string[]>> => new Map(ownerUid === OWNER.uid ? [[CO.uid, ["child-1"]]] : []);

function recordingSender(): PhoneAlertSender & { sent: Array<{ tokens: string[]; msg: PhoneAlertMessage }> } {
  const sent: Array<{ tokens: string[]; msg: PhoneAlertMessage }> = [];
  return {
    enabled: true, kind: "fcm", sent,
    async send(devices, msg) {
      sent.push({ tokens: devices.map((d) => d.token), msg });
      return { delivered: devices.length, failed: 0, deadTokens: [] };
    },
  };
}

async function setup() {
  const store = new LocalPushTokenStore();
  await store.register(CO.uid, TOKEN_CO, "web", { timeZone: TZ, locale: "en", quietFrom: "21:00", quietTo: "08:00" });
  await store.register(OWNER.uid, TOKEN_OWNER, "android", { timeZone: TZ, locale: "he", quietFrom: "21:00", quietTo: "08:00" });
  return store;
}

describe("H29 phone-alerts job", () => {
  it("the ask reaches the asked adult once, in their language, with no name", async () => {
    const store = await setup();
    const sender = recordingSender();
    const now = Date.parse("2026-11-16T07:05:00Z"); // 09:05 local
    const r1 = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender, now });
    expect(r1.sent).toBe(1);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0].tokens).toEqual([TOKEN_CO]);
    expect(sender.sent[0].msg.body).toBe("You’ve been asked to take something on Thu 19 Nov at 10:00. Open Arbor to answer.");
    expect(JSON.stringify(sender.sent)).not.toMatch(/Dylan|visit/);
    const r2 = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender, now: now + 15 * 60_000 });
    expect(r2.sent).toBe(0);
    expect(r2.decisions.already).toBe(1);
    expect((await store.get(CO.uid))?.sentCount["2026-11-16"]).toBe(1);
    // The sent log keeps hashes only: no path to the child.
    expect(JSON.stringify((await store.get(CO.uid))?.sent)).not.toContain("child-1");
  });

  it("A2-03: a date moving from its old per-child row to the household copy is not alerted again", async () => {
    const store = await setup();
    const sender = recordingSender();
    const now = Date.parse("2026-11-16T07:05:00Z");
    // The first run reads the old row (child-1); the parent's app then carries the date forward.
    const r1 = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender, now });
    expect(r1.sent).toBe(1);
    const household = plan().map((r) => ({ ...r, childId: "", item: { ...r.item, childIds: ["child-1"] } }));
    const r2 = await runPhoneAlertsJob({ store, familyAdults, source: source(household), sender, now: now + 15 * 60_000 });
    expect(r2.sent).toBe(0);
    expect(r2.decisions.already).toBe(1);
    expect(sender.sent).toHaveLength(1);
  });

  it("A2-03 rollout: an alert sent under the per-child key before the household is not sent again", async () => {
    const store = await setup();
    const sender = recordingSender();
    const now = Date.parse("2026-11-16T07:05:00Z");
    const [ref] = plan();
    const req = ref.item.request!;
    // What the job before A2-03 wrote to the sent log for this ask: owner/child/date.
    await store.markSent(CO.uid, [alertKey(`ask:${OWNER.uid}/child-1/${ref.item.id}@v${req.forVersion}@${req.askedAt}`)], "2026-11-16", 1, now - 15 * 60_000);
    const household = [{ ...ref, childId: "", item: { ...ref.item, childIds: ["child-1"] } }];
    const r = await runPhoneAlertsJob({ store, familyAdults, source: source(household), sender, now });
    expect(r.sent).toBe(0);
    expect(r.decisions.already).toBe(1);
    // And from the old row itself, as before.
    const old = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender, now });
    expect(old.sent).toBe(0);
    expect(sender.sent).toHaveLength(0);
  });

  it("an ask made in quiet hours waits for the morning", async () => {
    const store = await setup();
    const sender = recordingSender();
    const d = createDate({ id: "d2", kind: "event", title: "Pickup", date: "2026-11-19", time: "13:00", origin: "manual" }, OWNER.uid, "2026-11-15T10:00:00.000Z");
    const rows = [{ ownerUid: OWNER.uid, childId: "child-1", item: askAdult(d, OWNER.uid, CO, "", "2026-11-16T20:30:00.000Z") }]; // 22:30 local
    const night = await runPhoneAlertsJob({ store, familyAdults, source: source(rows), sender, now: Date.parse("2026-11-16T20:35:00Z") });
    expect(night.sent).toBe(0);
    expect(night.decisions.quiet).toBe(1);
    const morning = await runPhoneAlertsJob({ store, familyAdults, source: source(rows), sender, now: Date.parse("2026-11-17T06:05:00Z") }); // 08:05 local
    expect(morning.sent).toBe(1);
  });

  it("dry run and an unconfigured sender send and write nothing", async () => {
    const store = await setup();
    const now = Date.parse("2026-11-16T07:05:00Z");
    const dry = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender: recordingSender(), now, dryRun: true });
    expect(dry.decisions.send).toBe(1);
    expect(dry.sent).toBe(0);
    const off = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender: noopPhoneAlertSender, now });
    expect(off.senderEnabled).toBe(false);
    expect(off.sent).toBe(0);
    expect((await store.get(CO.uid))?.sent).toEqual({});
  });

  it("an ask addressed to a uid that is not a live co-parent reaches nobody", async () => {
    const store = await setup();
    const sender = recordingSender();
    const now = Date.parse("2026-11-16T07:05:00Z");
    // Without the family check (no grants), the owner-written toUid is only a claim.
    const r = await runPhoneAlertsJob({ store, source: source(plan()), sender, now });
    expect(r.sent).toBe(0);
    expect(r.unauthorized).toBe(1);
    expect(sender.sent).toHaveLength(0);
    // Not a co-parent of this owner at all.
    const none = await runPhoneAlertsJob({ store, source: source(plan()), sender, now, familyAdults: async () => new Map() });
    expect(none.sent).toBe(0);
    // A2-03: a grant for another child does not count either, for the old row (read from child-1)
    // and for its household copy (which names child-1).
    const sibling = async () => new Map([[CO.uid, ["child-2"]]]);
    const other = await runPhoneAlertsJob({ store, source: source(plan()), sender, now, familyAdults: sibling });
    expect(other.sent).toBe(0);
    expect(other.unauthorized).toBe(1);
    const household = plan().map((r) => ({ ...r, childId: "", item: { ...r.item, childIds: ["child-1"] } }));
    const otherHome = await runPhoneAlertsJob({ store, source: source(household), sender, now, familyAdults: sibling });
    expect(otherHome.sent).toBe(0);
    expect(otherHome.unauthorized).toBe(1);
    expect(sender.sent).toHaveLength(0);
  });

  it("one adult's failure never stops the others", async () => {
    const store = await setup();
    const sender = recordingSender();
    const d = createDate({ id: "d3", kind: "event", title: "Swim", date: "2026-11-17", time: "10:00", origin: "manual" }, OWNER.uid, "2026-11-10T10:00:00.000Z");
    const markSent = store.markSent.bind(store);
    store.markSent = async (uid, ...rest) => { if (uid === CO.uid) throw new Error("boom"); return markSent(uid, ...rest); };
    // 19:05 local: the owner's evening reminder for d3 is due, and so is CO's ask.
    const r = await runPhoneAlertsJob({ store, familyAdults, source: source([...plan(), { ownerUid: OWNER.uid, childId: "child-1", item: d }]), sender, now: Date.parse("2026-11-16T17:05:00Z") });
    expect(r.errors).toBe(1);
    expect(sender.sent.map((x) => x.tokens[0]).sort()).toEqual([TOKEN_CO, TOKEN_OWNER].sort());
    expect((await store.get(OWNER.uid))?.sentCount["2026-11-16"]).toBe(1);
  });

  it("dead tokens are dropped from the account", async () => {
    const store = await setup();
    const sender: PhoneAlertSender = { enabled: true, kind: "fcm", async send(devices) { return { delivered: 0, failed: devices.length, deadTokens: devices.map((d) => d.token) }; } };
    const r = await runPhoneAlertsJob({ store, familyAdults, source: source(plan()), sender, now: Date.parse("2026-11-16T07:05:00Z") });
    expect(r.deadTokens).toBe(1);
    expect(await store.get(CO.uid)).toBeNull();
  });
});

describe("H29 /push routes and /jobs/phone-alerts", () => {
  it("status, register with prefs, prefs update, export, job auth", async () => {
    const config = createTestConfig();
    const entitlementStore = createEntitlementStore(config);
    const store = new LocalPushTokenStore();
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { (req as unknown as { user: { uid: string } }).user = { uid: "u-route" }; next(); });
    app.use("/api", createApiRouter({
      config, modelProvider: {} as ModelProvider, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(),
      consentStore: new LocalConsentStore(), framework: loadFramework(), entitlementStore,
      referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config),
      consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
      pushTokenStore: store, phoneAlertSender: noopPhoneAlertSender, planDateSource: source([]),
      phoneAlertsJobVerifier: async (auth) => auth === "Bearer ok",
    }));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    try {
      const status = await (await fetch(`${base}/push/status`)).json();
      expect(status).toMatchObject({ sender: "none", enabled: false, devices: 0 });
      expect((await fetch(`${base}/push/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: "x" }) })).status).toBe(400);
      const reg = await fetch(`${base}/push/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN_CO, platform: "web", prefs: { timeZone: TZ, locale: "he", quietFrom: "22:00", quietTo: "07:00" } }) });
      expect(await reg.json()).toMatchObject({ ok: true, enabled: false, devices: 1 });
      await fetch(`${base}/push/prefs`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefs: { quietFrom: "20:00" } }) });
      expect(await store.get("u-route")).toMatchObject({ quietFrom: "20:00", quietTo: "07:00", locale: "he" });
      expect((await fetch(`${base}/push/test-send`, { method: "POST" })).status).toBe(503);
      expect((await fetch(`${base}/jobs/phone-alerts`, { method: "POST" })).status).toBe(401);
      const job = await fetch(`${base}/jobs/phone-alerts`, { method: "POST", headers: { Authorization: "Bearer ok" } });
      expect(await job.json()).toMatchObject({ recipients: 1, senderEnabled: false });
      await fetch(`${base}/push/register`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN_CO }) });
      expect(await store.get("u-route")).toBeNull();
    } finally {
      server.close();
    }
  });

  it("H05 S3: the household sweeps run AFTER the alerts, a failing sweep never fails the run, and a dry run skips them", async () => {
    const config = createTestConfig();
    const entitlementStore = createEntitlementStore(config);
    const order: string[] = [];
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { (req as unknown as { user: { uid: string } }).user = { uid: "u-route" }; next(); });
    app.use("/api", createApiRouter({
      config, modelProvider: {} as ModelProvider, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(),
      consentStore: new LocalConsentStore(), framework: loadFramework(), entitlementStore,
      referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config),
      consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
      pushTokenStore: new LocalPushTokenStore(), phoneAlertSender: noopPhoneAlertSender,
      planDateSource: { async listPlanDates() { order.push("alerts"); return []; } },
      householdPlanLifecycle: {
        recordChildErase: async () => undefined,
        eraseChild: async () => ({ householdPlanDates: 0, legacyPlanDates: 0 }),
        removeAdult: async () => 0,
        queueAdultSweep: async () => "q",
        clearSweep: async () => undefined,
        readmitAdult: async () => undefined,
        queueReadmit: async () => undefined,
        runQueuedSweeps: async (_n, _now, deadline) => { order.push(`queue:${Number.isFinite(deadline)}`); return { done: 0, failed: 0 }; },
        sweepExpiredGrants: async (_now, _n, deadline) => { order.push(`expiry:${Number.isFinite(deadline)}`); throw new Error("synthetic sweep failure"); },
        reconcileOwner: async () => ({ adults: 0, rewritten: 0 }),
      },
      phoneAlertsJobVerifier: async (auth) => auth === "Bearer ok",
    }));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    try {
      await fetch(`${base}/push/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN_CO, platform: "web", prefs: { timeZone: TZ, locale: "en" } }) });
      const job = await fetch(`${base}/jobs/phone-alerts`, { method: "POST", headers: { Authorization: "Bearer ok" } });
      expect(job.status).toBe(200);
      expect(await job.json()).toMatchObject({ recipients: 1 });
      expect(order).toEqual(["alerts", "expiry:true", "queue:true"]);
      order.length = 0;
      expect((await fetch(`${base}/jobs/phone-alerts?dryRun=1`, { method: "POST", headers: { Authorization: "Bearer ok" } })).status).toBe(200);
      expect(order).toEqual(["alerts"]);
    } finally {
      server.close();
    }
  });
});
