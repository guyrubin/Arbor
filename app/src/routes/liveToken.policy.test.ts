/**
 * B-PROV-01 — the realtime path goes through the provider policy.
 *
 * Production pins every AI route to region "eu". Live minted on the GLOBAL AI
 * Studio endpoint without asking. Now the current path is an honest
 * `region: "global"` candidate that production admits only under the dated
 * exception (LIVE_GLOBAL_EXCEPTION_UNTIL), and the Vertex `eu` attempt sits
 * behind LIVE_VERTEX_EU. Driven against the REAL router with a stubbed SDK.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

const sdk = vi.hoisted(() => ({
  ctor: vi.fn(),
  create: vi.fn(async (_opts: unknown) => ({ name: "ephemeral-token-name" })),
}));
vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      authTokens = { create: sdk.create };
      constructor(opts: unknown) {
        sdk.ctor(opts);
      }
    },
  };
});

import { MemoryLiveBudgetStore, type LiveBudgetStore } from "../server/liveBudget.js";
import { LocalMonthlyLedger, MonthlyFamilyBudget } from "../server/monthlyFamilyBudget.js";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import type { ArborConfig } from "../config/env.js";
import { loadFramework } from "../services/framework.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore } from "../sharing/shares.js";
import { LocalConsentStore } from "../sharing/consent.js";
import { createCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore } from "../server/entitlements.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import { logger } from "../server/logger.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { LIVE_GLOBAL_EXCEPTION_UNTIL, liveExceptionFromEnv } from "../ai/liveResidency.js";

const servers: Server[] = [];
afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise<void>((res, rej) => s.close((e) => (e ? rej(e) : res())))));
});
afterEach(() => { vi.useRealTimers(); });
beforeEach(() => {
  // Pin the existing relative-day cases inside the approved window, even after it closes.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T12:00:00.000Z"));
  sdk.ctor.mockClear();
  sdk.create.mockClear();
  sdk.create.mockImplementation(async () => ({ name: "ephemeral-token-name" }));
});

const DAY = 86_400_000;
const isoDay = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);

async function serve(over: Partial<ArborConfig>, liveBudgetStore?: LiveBudgetStore): Promise<string> {
  const config = createTestConfig({ arborEnv: "prod", liveEnabled: true, geminiApiKey: "test-key", ...over });
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use("/api", createApiRouter({
    config, liveBudgetStore,
    modelProvider: { generateJson: async () => ({}) } as unknown as ModelProvider,
    memoryStore: new LocalMemoryStore(),
    shareStore: new LocalShareStore(),
    consentStore: new LocalConsentStore(),
    framework: loadFramework(),
    entitlementStore,
    referralStore: createReferralStore(config, entitlementStore),
    counters: createCounterStore(config),
    consultStore: createConsultStore(config),
    adminMetrics: createAdminMetricsStore(config),
    waitlistStore: createWaitlistStore(config),
  }));
  const server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const availability = async (base: string) => (await fetch(`${base}/api/live/availability`)).json() as Promise<Record<string, unknown>>;
// B-PROV-12: the client acknowledges the notice the availability probe names.
const token = async (base: string, renewOf?: string) => {
  const notice = (await availability(base)).notice as { id?: string } | undefined;
  const res = await fetch(`${base}/api/live/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ noticeAck: notice?.id, renewOf }) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

describe("B-PROV-01 · production Live under the dated residency exception", () => {
  it("prod with no exception → /live/availability false, /live/token 503, nothing minted", async () => {
    const base = await serve({ liveGlobalExceptionUntil: undefined });
    expect(await availability(base)).toEqual({ available: false });
    const { status, body } = await token(base);
    expect(status).toBe(503);
    expect(body).toMatchObject({ available: false, code: "live_residency_denied" });
    expect(sdk.ctor).not.toHaveBeenCalled();
    expect(sdk.create).not.toHaveBeenCalled();
  });

  it("prod with a future exception → mints on the global key, availability carries exceptionUntil, the decision is logged", async () => {
    const until = isoDay(30);
    const base = await serve({ liveGlobalExceptionUntil: until });
    expect(await availability(base)).toEqual({ available: true, exceptionUntil: until, notice: { id: "google-global-realtime-v1" } });
    const info = vi.spyOn(logger, "info");
    const { status, body } = await token(base);
    expect(status).toBe(200);
    expect(body.available).toBe(true);
    expect(body.token).toBe("ephemeral-token-name");
    expect(sdk.ctor).toHaveBeenCalledWith({ apiKey: "test-key" });
    const logged = info.mock.calls.find(([msg]) => msg === "Live provider decision");
    expect(logged?.[1]).toMatchObject({ region: "global", exception_until: until });
    info.mockRestore();
  });

  it("after the date (clock fixture: exception ended yesterday) → denied and exceptionUntil absent", async () => {
    const base = await serve({ liveGlobalExceptionUntil: isoDay(-1) });
    const avail = await availability(base);
    expect(avail).toEqual({ available: false });
    expect(avail).not.toHaveProperty("exceptionUntil");
    expect((await token(base)).status).toBe(503);
    expect(sdk.create).not.toHaveBeenCalled();
  });

  it("the exception's last day still admits (end of day, UTC)", async () => {
    const base = await serve({ liveGlobalExceptionUntil: isoDay(0) });
    expect((await availability(base)).available).toBe(true);
  });
});

describe("B-GA-06 · the global voice exception covers the entire token", () => {
  const end = Date.parse("2027-04-01T00:00:00.000Z");
  const global = { liveGlobalExceptionUntil: LIVE_GLOBAL_EXCEPTION_UNTIL };

  it.each(["2027-02-29", "2027-02-31", "2027-04-01", "2099-12-31"])("refuses invalid or unauthorized dates (%s)", async until => {
    const base = await serve({ liveGlobalExceptionUntil: until });
    expect(await availability(base)).toEqual({ available: false });
    expect((await token(base)).status).toBe(503);
    expect(sdk.create).not.toHaveBeenCalled();
    expect(liveExceptionFromEnv(until)).toBeUndefined();
  });

  it("admits the last full minute and bounds both provider timestamps", async () => {
    vi.setSystemTime(end - 60_000);
    sdk.ctor.mockImplementationOnce(() => { vi.setSystemTime(end - 59_000); });
    const base = await serve(global);
    const { status, body } = await token(base);
    expect(status).toBe(200);
    const limit = new Date(end).toISOString();
    expect(body.expiresAt).toBe(limit);
    expect(sdk.create).toHaveBeenCalledWith(expect.objectContaining({
      config: expect.objectContaining({ expireTime: limit, newSessionExpireTime: limit }),
    }));
  });

  it.each(["2027-03-31", "2027-01-31"])("refuses a slice that would straddle %s and unwinds the unminted hold", async until => {
    vi.setSystemTime(Date.parse(until + "T23:59:59.000Z"));
    const budget = new MemoryLiveBudgetStore();
    const base = await serve({ liveGlobalExceptionUntil: until }, budget);
    const { status, body } = await token(base);
    expect(status).toBe(503);
    expect(body).toMatchObject({ available: false, code: "live_residency_denied" });
    expect(sdk.ctor).not.toHaveBeenCalled();
    expect(sdk.create).not.toHaveBeenCalled();
    for (const doc of budget.days.values()) expect(Object.keys(doc.reservations)).toHaveLength(0);
  });

  it("retains the open parent session but releases its overlapping renewal before dispatch", async () => {
    vi.setSystemTime(end - 90_000);
    const budget = new MemoryLiveBudgetStore();
    const base = await serve(global, budget);
    const first = await token(base);
    const sessionId = first.body.usageSessionId as string;
    expect(sessionId).toBeTruthy();
    const opened = await fetch(`${base}/api/live/usage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, event: "opened" }),
    });
    expect(opened.status).toBe(200);
    vi.setSystemTime(end - 60_000);
    expect((await token(base, sessionId)).status).toBe(503);
    expect(sdk.create).toHaveBeenCalledOnce();
    const holds = [...budget.days.values()].flatMap(doc => Object.values(doc.reservations));
    expect(holds).toHaveLength(1);
    expect(holds[0].renewedBy).toBeUndefined();
    expect(holds[0].expiresAt).toBe(end - 30_000);
  });

  it("rechecks before dispatch if preparing the session spans the cutoff", async () => {
    vi.setSystemTime(end - 60_000);
    sdk.ctor.mockImplementationOnce(() => { vi.setSystemTime(end); });
    const base = await serve(global);
    expect((await token(base)).status).toBe(503);
    expect(sdk.ctor).toHaveBeenCalledOnce();
    expect(sdk.create).not.toHaveBeenCalled();
  });

  it("does not deliver a provider response after the exception closes", async () => {
    vi.setSystemTime(end - 60_000);
    sdk.create.mockImplementationOnce(async () => {
      vi.setSystemTime(end);
      return { name: "late-fixture" };
    });
    const base = await serve(global);
    const { status, body } = await token(base);
    expect(status).toBe(503);
    expect(body).not.toHaveProperty("token");
    expect(sdk.create).toHaveBeenCalledOnce();
  });

  it("denies at midnight while EU still mints without a global notice", async () => {
    vi.setSystemTime(end);
    const base = await serve(global);
    expect(await availability(base)).toEqual({ available: false });
    expect((await token(base)).status).toBe(503);
    expect(sdk.create).not.toHaveBeenCalled();
    const eu = await serve({ ...global, liveVertexEu: true, liveVertexLocation: "europe-west4", gcpProjectId: "fixture" });
    expect(await availability(eu)).toEqual({ available: true, notice: { id: "google-eu-realtime-v1" } });
    expect((await token(eu)).status).toBe(200);
    expect(sdk.ctor).toHaveBeenCalledExactlyOnceWith({ vertexai: true, location: "europe-west4", project: "fixture" });
  });
});

describe("B-PROV-01 · the Vertex `eu` attempt (LIVE_VERTEX_EU)", () => {
  it("EU path on: available after the exception, no exceptionUntil, mints on Vertex europe-west4 — never the global key", async () => {
    const base = await serve({ liveGlobalExceptionUntil: isoDay(-1), liveVertexEu: true, liveVertexLocation: "europe-west4", gcpProjectId: "arbor-prod" });
    expect(await availability(base)).toEqual({ available: true, notice: { id: "google-eu-realtime-v1" } });
    const { status } = await token(base);
    expect(status).toBe(200);
    expect(sdk.ctor).toHaveBeenCalledWith({ vertexai: true, project: "arbor-prod", location: "europe-west4" });
    expect(sdk.ctor).not.toHaveBeenCalledWith({ apiKey: "test-key" });
  });

  it("EU path outranks the global one even while the exception runs", async () => {
    const base = await serve({ liveGlobalExceptionUntil: isoDay(30), liveVertexEu: true, gcpProjectId: "arbor-prod" });
    expect(await availability(base)).toEqual({ available: true, notice: { id: "google-eu-realtime-v1" } });
    await token(base);
    expect(sdk.ctor).toHaveBeenCalledWith(expect.objectContaining({ vertexai: true }));
  });

  it("a failed EU mint is a 503 (browser fallback), never a silent hop to global", async () => {
    sdk.create.mockImplementation(async () => { throw new Error("Ephemeral auth tokens is only supported in the Gemini Developer API."); });
    const base = await serve({ liveGlobalExceptionUntil: isoDay(30), liveVertexEu: true, gcpProjectId: "arbor-prod" });
    const { status, body } = await token(base);
    expect(status).toBe(503);
    expect(body).toMatchObject({ available: false, code: "live_eu_unavailable" });
    expect(sdk.ctor).toHaveBeenCalledTimes(1);
  });
});

describe("B-PROV-01 · the env contract", () => {
  it("unset → the program's dated default; off → none; garbage → none (fail closed)", () => {
    // B-GA-06 / G-V1: the program default is Gate A, 31 Mar 2027.
    expect(LIVE_GLOBAL_EXCEPTION_UNTIL).toBe("2027-03-31");
    expect(liveExceptionFromEnv(undefined)).toBe("2027-03-31");
    expect(liveExceptionFromEnv("2026-11-15")).toBe("2026-11-15");
    expect(liveExceptionFromEnv("off")).toBeUndefined();
    expect(liveExceptionFromEnv("")).toBeUndefined();
    expect(liveExceptionFromEnv("next month")).toBeUndefined();
  });

  it("non-prod still answers available without an exception date (dev key is global by policy)", async () => {
    const base = await serve({ arborEnv: "local", liveGlobalExceptionUntil: undefined });
    expect(await availability(base)).toEqual({ available: true, notice: { id: "google-global-realtime-v1" } });
  });
});

describe("B-GA-06 with the optional monthly budget", () => {
  // Use an earlier valid policy day to isolate the voice boundary from month rollover.
  const end = Date.parse("2027-03-16T00:00:00Z");
  const policy = { liveGlobalExceptionUntil: "2027-03-15" };
  async function fixture() {
    let family = "";
    const budget = new MonthlyFamilyBudget(new LocalMonthlyLedger(() => Date.now()), id => {
      family = id;
      return { plan: "plus", ceilingMicros: 500, liveMicrosPerMinute: 10, fallbackMaxMicros: 10, fallbackMaxMs: 30_000, trial: null };
    });
    const base = await serve(policy, budget);
    return { base, peek: () => budget.peek(family, "plus") };
  }
  it("residency refusal before dispatch does not consume voice time or monthly spend", async () => {
    vi.setSystemTime(end - 59_000);
    const {base, peek} = await fixture();
    const result = await token(base);
    expect(result.status).toBe(503);
    expect(result.body.code).toBe("live_residency_denied");
    expect(sdk.create).not.toHaveBeenCalled();
    expect(await peek()).toMatchObject({ committedMicros: 0, committedMs: 0 });
  });
  it("keeps only the first slice on a denied overlapping renewal", async () => {
    vi.setSystemTime(end - 90_000);
    const {base, peek} = await fixture();
    const first = await token(base);
    expect(first.status).toBe(200);
    const sessionId = first.body.usageSessionId as string;
    const opened = await fetch(`${base}/api/live/usage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, event: "opened" }),
    });
    expect(opened.status).toBe(200);
    vi.setSystemTime(end - 60_000);
    expect((await token(base, sessionId)).status).toBe(503);
    expect(sdk.create).toHaveBeenCalledOnce();
    expect(await peek()).toMatchObject({ committedMicros: 10, committedMs: 60_000 });
  });
  it("releases the hold when setup itself crosses the boundary", async () => {
    vi.setSystemTime(end - 60_000);
    const {base, peek} = await fixture();
    sdk.ctor.mockImplementationOnce(() => { vi.setSystemTime(end); });
    expect((await token(base)).status).toBe(503);
    expect(sdk.create).not.toHaveBeenCalled();
    expect(await peek()).toMatchObject({ committedMicros: 0, committedMs: 0 });
  });
  it("does not free a potentially minted token on a late reply", async () => {
    vi.setSystemTime(end - 60_000);
    const {base, peek} = await fixture();
    sdk.create.mockImplementationOnce(async () => {
      vi.setSystemTime(end);
      return { name: "late-fixture" };
    });
    expect((await token(base)).status).toBe(503);
    expect(sdk.create).toHaveBeenCalledOnce();
    expect(await peek()).toMatchObject({ committedMicros: 10, committedMs: 60_000 });
  });
});
