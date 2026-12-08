/**
 * H05 S3 (i) — DELETE /api/shares/:id through the REAL router: when the owner revokes the
 * LAST live grant a co-parent holds from them, the household plan forgets that adult
 * (HouseholdPlanLifecycle.removeAdult); revoking one of two grants (two children) clears
 * nothing; a failing household rewrite is queued and never fails the revoke. Synthetic only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import { loadFramework } from "../services/framework.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore, type ShareGrant } from "../sharing/shares.js";
import { LocalConsentStore } from "../sharing/consent.js";
import { createCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore } from "../server/entitlements.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import type { DepartingAdult } from "../lib/familyPlan/model.js";

const OWNER = "synthetic-owner";
const CO = "synthetic-co";
let server: Server;
let baseUrl = "";
let shareStore = new LocalShareStore();
const removed: Array<{ owner: string; adult: DepartingAdult }> = [];
const queued: Array<{ owner: string; adult: DepartingAdult }> = [];
const cleared: string[] = [];
let failRemove = false;
let failQueue = false;
let failList = false;
let failRevoke = false;
/** Runs inside the store's revoke, before it commits (a parallel request landing in between). */
let duringRevoke: (() => Promise<void>) | null = null;

const grant = (id: string, childId: string): ShareGrant => ({
  id, ownerUid: OWNER, ownerEmail: null, childId, childName: null, recipientEmail: "co@example.test", role: "co_parent", scopes: [],
  createdAt: "2026-12-01T09:00:00.000Z", expiresAt: null, revokedAt: null, accessMode: "family_workspace", recipientUid: CO, acceptedAt: "2026-12-01T09:00:00.000Z",
});

beforeAll(async () => {
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as any).user = { uid: req.header("x-test-uid") || OWNER, email: null, emailVerified: false }; next(); });
  app.use("/api", createApiRouter({
    config,
    modelProvider: {} as unknown as ModelProvider,
    memoryStore: new LocalMemoryStore(),
    shareStore: new Proxy({}, { get: (_t, k) => { if (k === "listByOwner" && failList) return async () => { throw new Error("synthetic read failure"); }; if (k === "revoke") return async (id: string, owner: string) => { if (failRevoke) throw new Error("synthetic revoke failure"); if (duringRevoke) { const f = duringRevoke; duringRevoke = null; await f(); } return shareStore.revoke(id, owner); }; const v = (shareStore as any)[k]; return typeof v === "function" ? v.bind(shareStore) : v; } }) as LocalShareStore,
    consentStore: new LocalConsentStore(),
    framework: loadFramework(),
    entitlementStore,
    referralStore: createReferralStore(config, entitlementStore),
    counters: createCounterStore(config),
    consultStore: createConsultStore(config),
    adminMetrics: createAdminMetricsStore(config),
    waitlistStore: createWaitlistStore(config),
    householdPlanLifecycle: {
      recordChildErase: async () => undefined,
      eraseChild: async () => ({ householdPlanDates: 0, legacyPlanDates: 0 }),
      removeAdult: async (owner, adult) => { if (failRemove) throw new Error("synthetic"); removed.push({ owner, adult }); return 1; },
      queueAdultSweep: async (owner, adult) => { if (failQueue) throw new Error("synthetic queue failure"); queued.push({ owner, adult }); return `sweep-${queued.length}`; },
      clearSweep: async (id) => { cleared.push(id); },
      readmitAdult: async () => undefined,
      runQueuedSweeps: async () => ({ done: 0, failed: 0 }),
      sweepExpiredGrants: async () => ({ grants: 0, adults: 0, queued: 0 }),
      reconcileOwner: async () => ({ adults: 0, rewritten: 0 }),
    },
  }));
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>((r) => server.close(() => r())); });
beforeEach(async () => {
  shareStore = new LocalShareStore();
  removed.length = 0; queued.length = 0; cleared.length = 0; failRemove = false; failQueue = false; failList = false; failRevoke = false; duringRevoke = null;
  await shareStore.create(grant("g-a", "kid-a"));
  await shareStore.create(grant("g-b", "kid-b"));
});

const revoke = (id: string, uid = OWNER) => fetch(`${baseUrl}/api/shares/${id}`, { method: "DELETE", headers: { "x-test-uid": uid } });

describe("H05 S3 · revoke and the household plan", () => {
  it("revoking one of two grants clears nothing; revoking the last takes the adult off (every grant id they joined on)", async () => {
    expect((await revoke("g-a")).status).toBe(200);
    expect(removed).toEqual([]);
    expect((await revoke("g-b")).status).toBe(200);
    expect(removed).toEqual([{ owner: OWNER, adult: { uids: [CO], grantIds: ["g-b", "g-a"] } }]);
    // Queued before the revoke, cleared once the removal ran.
    expect(queued).toHaveLength(1);
    expect(cleared).toEqual(["sweep-1"]);
  });

  it("a failing household rewrite stays queued (not cleared) and the revoke still answers 200", async () => {
    await revoke("g-a");
    failRemove = true;
    const res = await revoke("g-b");
    expect(res.status).toBe(200);
    expect(queued).toHaveLength(1);
    expect(cleared).toEqual([]);
  });

  it("a grant list or queue that cannot be read or written fails the revoke BEFORE anything is revoked (503, retryable)", async () => {
    await revoke("g-a");
    failList = true;
    expect((await revoke("g-b")).status).toBe(503);
    failList = false;
    failQueue = true;
    expect((await revoke("g-b")).status).toBe(503);
    expect((await shareStore.get("g-b"))?.revokedAt).toBeFalsy();
    failQueue = false;
    expect((await revoke("g-b")).status).toBe(200);
    expect(removed).toHaveLength(1);
  });

  it("a revoke that fails after the removal was queued drops the queued removal (the grant is still live)", async () => {
    await revoke("g-a");
    failRevoke = true;
    expect((await revoke("g-b")).status).toBe(500);
    expect(queued).toHaveLength(1);
    expect(cleared).toEqual(["sweep-1"]);
    expect(removed).toEqual([]);
    expect((await shareStore.get("g-b"))?.revokedAt).toBeFalsy();
  });

  it("two revokes at once: the one that saw the other grant live decides again after it commits and takes the adult off", async () => {
    // g-a's revoke lands between this request's grant read and its own revoke.
    duringRevoke = async () => { await shareStore.revoke("g-a", OWNER); };
    expect((await revoke("g-b")).status).toBe(200);
    expect(removed).toEqual([{ owner: OWNER, adult: { uids: [CO], grantIds: ["g-b", "g-a"] } }]);
    expect(cleared).toEqual(["sweep-1"]);
  });

  it("another parent cannot revoke, and nothing is cleared", async () => {
    expect((await revoke("g-b", "synthetic-stranger")).status).toBe(404);
    expect(removed).toEqual([]);
  });
});
