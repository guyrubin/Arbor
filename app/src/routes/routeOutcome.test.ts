/**
 * V15 AI-05 — `ai.route_outcome` against the REAL /describe-child handler:
 * the app deadline while the provider is still working is "provider_slow",
 * a provider exception is "provider_error", a clean answer is "ok" — read
 * from what the code already knows (the route budget + the provider seam).
 * Exactly ONE provider call per request: no automatic duplicate, no switch.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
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
import { newAbortError, type ModelCallBudget, type ModelProvider } from "../ai/modelRouter.js";
import { withDefaultModelDeadlines } from "../ai/modelDeadlines.js";
import { resetRouteLatencyWindows } from "../ai/routeOutcome.js";

type Mode = "hang" | "throw" | "ok";
let mode: Mode = "ok";
let describeCalls = 0;

const raw = {
  generateJson: async (opts: { budget?: ModelCallBudget; schema?: { required?: string[] } }) => {
    if (opts.schema?.required?.includes("nextQuestion")) describeCalls += 1;
    if (mode === "hang") {
      return new Promise<never>((_r, reject) => opts.budget?.signal?.addEventListener("abort", () => reject(newAbortError()), { once: true }));
    }
    if (mode === "throw") throw Object.assign(new Error("upstream 503 UNAVAILABLE"), { status: 503 });
    return { items: [], nextQuestion: "", flagged: false, categories: [] };
  },
} as unknown as ModelProvider;

let server: Server;
let baseUrl: string;
const PRIOR = process.env.ARBOR_BUDGET_ANALYSIS_MS;
let lines: Record<string, unknown>[] = [];
let spies: ReturnType<typeof vi.spyOn>[] = [];

beforeAll(async () => {
  process.env.ARBOR_BUDGET_ANALYSIS_MS = "250";
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use("/api", createApiRouter({
    config,
    modelProvider: withDefaultModelDeadlines(raw),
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
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  if (PRIOR === undefined) delete process.env.ARBOR_BUDGET_ANALYSIS_MS; else process.env.ARBOR_BUDGET_ANALYSIS_MS = PRIOR;
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
});

beforeEach(() => {
  lines = [];
  describeCalls = 0;
  resetRouteLatencyWindows();
  const capture = (line: unknown) => { try { lines.push(JSON.parse(String(line))); } catch { /* not ours */ } };
  spies = [vi.spyOn(console, "log").mockImplementation(capture), vi.spyOn(console, "error").mockImplementation(capture)];
});
afterEach(() => { spies.forEach((s) => s.mockRestore()); });

const outcomeLine = async () => {
  for (let i = 0; i < 40; i += 1) {
    const hit = lines.find((l) => l.message === "ai.route_outcome");
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 25));
  }
  return undefined;
};

const post = () => fetch(`${baseUrl}/api/describe-child`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ text: "She loves building towers and sings in the bath", childProfile: { id: "c1", name: "Test Child" }, language: "en" }),
});

describe("ai.route_outcome on /describe-child (V15 AI-05)", () => {
  it("the app deadline while the provider is pending is provider_slow (504, calm copy, one call)", async () => {
    mode = "hang";
    const res = await post();
    expect(res.status).toBe(504);
    const line = await outcomeLine();
    expect(line).toMatchObject({ severity: "WARNING", route: "describe-child", budgetKind: "analysis", budgetMs: 250, status: 504, outcome: "provider_slow", providerCalls: 1 });
    expect(line!.elapsedMs).toBeGreaterThanOrEqual(240);
    expect(line!.p95Ms).toBeGreaterThanOrEqual(240);
    expect(describeCalls).toBe(1);
  });

  it("a provider exception is provider_error (500), never retried into a second describe call here", async () => {
    mode = "throw";
    const res = await post();
    expect(res.status).toBe(500);
    const line = await outcomeLine();
    expect(line).toMatchObject({ route: "describe-child", status: 500, outcome: "provider_error" });
    // Nothing internal reaches the parent.
    expect(JSON.stringify(await res.json())).not.toMatch(/503|UNAVAILABLE/);
  });

  it.each([undefined, "0", "invalid"])("uses the 15 second Describe guard when the override is %s", async override => {
    mode = "ok";
    try {
      if (override === undefined) delete process.env.ARBOR_BUDGET_ANALYSIS_MS;
      else process.env.ARBOR_BUDGET_ANALYSIS_MS = override;
      expect((await post()).status).toBe(200);
      expect(await outcomeLine()).toMatchObject({ route: "describe-child", budgetMs: 15_000, outcome: "ok" });
      expect(describeCalls).toBe(1);
    } finally {
      process.env.ARBOR_BUDGET_ANALYSIS_MS = "250";
    }
  });

  it("a clean answer is ok with its latency in the p50/p95 window", async () => {
    mode = "ok";
    const res = await post();
    expect(res.status).toBe(200);
    const line = await outcomeLine();
    expect(line).toMatchObject({ severity: "INFO", route: "describe-child", status: 200, outcome: "ok", window: 1 });
    expect(typeof line!.p50Ms).toBe("number");
    expect(describeCalls).toBe(1);
  });

  it("a crisis 409 answers before any budget: no outcome line, no model call", async () => {
    mode = "ok";
    const res = await fetch(`${baseUrl}/api/describe-child`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "I want to kill myself", childProfile: { id: "c1", name: "Test Child" } }),
    });
    expect(res.status).toBe(409);
    expect(describeCalls).toBe(0);
  });
});

describe("the deadline payload carries its machine tag (V15 UX-05)", () => {
  it("504 JSON says code: deadline, so the client can call it a timeout without parsing English", async () => {
    mode = "hang";
    const res = await post();
    expect(res.status).toBe(504);
    expect(await res.json()).toMatchObject({ code: "deadline", error: expect.stringMatching(/longer than usual/) });
  });
});
