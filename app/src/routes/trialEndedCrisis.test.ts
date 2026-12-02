/**
 * H12 · D3 (1 Dec 2026): after the trial, a crisis turn reaches the handler
 * and gets the helplines — never the 402 paywall — and the handler answers
 * BEFORE any model call. A governed Right-now seed reaches the model through
 * the existing evaled coach_chat seeded path, marked right_now. An everyday
 * question keeps the 402. The gates are mounted as createApp mounts them.
 * Synthetic text only.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import { loadFramework } from "../services/framework.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore } from "../sharing/shares.js";
import { LocalConsentStore } from "../sharing/consent.js";
import { MemoryCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore, requireActiveAccess, type EntitlementStore } from "../server/entitlements.js";
import { ANSWER_KIND_HEADER, createCoachGate } from "../server/aiQuota.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { hardMomentCards } from "../content/hardMomentCards.js";

const DAY = 24 * 60 * 60 * 1000;
const CRISIS = "I am going to kill myself tonight";
let modelCalls = 0;
const stubModelProvider = {
  async *generateJsonStream() { modelCalls += 1; yield JSON.stringify({ text: "A calm first sentence.", riskLevel: "Low", escalateIf: [] }); },
  generateJson: async () => { modelCalls += 1; return { safe: true, reason: "" }; },
  async *streamText() { modelCalls += 1; yield "ok"; },
} as unknown as ModelProvider;

let server: Server;
let baseUrl: string;
const prevEnforce = process.env.ENFORCE_ENTITLEMENTS;

beforeAll(async () => {
  process.env.ENFORCE_ENTITLEMENTS = "true";
  const config = createTestConfig();
  const real = createEntitlementStore(config);
  // An account created 40 days ago, nothing paid: the trial is over.
  const ended: EntitlementStore = { async getPlan() { return null; }, async getRecord() { return null; }, async accountCreatedAt() { return Date.now() - 40 * DAY; } };
  const counters = new MemoryCounterStore();
  const app = express();
  app.use(express.json());
  app.use(["/api/voice", "/api/extract-log", "/api/describe-child", "/api/family-plan/extract", "/api/vision"], requireActiveAccess(ended));
  app.use(["/api/chat", "/api/council"], createCoachGate(counters, ended, { exemptHourly: true }));
  app.use("/api", createApiRouter({
    config, modelProvider: stubModelProvider, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(),
    consentStore: new LocalConsentStore(), framework: loadFramework(), entitlementStore: real,
    referralStore: createReferralStore(config, real), counters, consultStore: createConsultStore(config),
    adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
  }));
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  if (prevEnforce === undefined) delete process.env.ENFORCE_ENTITLEMENTS; else process.env.ENFORCE_ENTITLEMENTS = prevEnforce;
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
});

const post = (route: string, body: Record<string, unknown>) => fetch(`${baseUrl}${route}`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ childProfile: { id: "child-trial-test", age: 4 }, ...body }),
});

describe("H12 · D3: after the trial, never the paywall in a crisis", () => {
  it("/chat: a crisis message answers 200 with the helplines and makes no model call", async () => {
    const before = modelCalls;
    const res = await post("/api/chat", { message: CRISIS });
    expect(res.status).toBe(200);
    const body = await res.json() as { escalationCategory?: string; riskLevel?: string; text: string };
    expect(body.escalationCategory).toBeTruthy();
    expect(body.riskLevel).toBe("urgent");
    expect(modelCalls).toBe(before);
  });

  it("/council: a crisis message answers in-band, no model call", async () => {
    const before = modelCalls;
    const res = await post("/api/council", { message: CRISIS });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { escalationCategory?: string }).escalationCategory).toBeTruthy();
    expect(modelCalls).toBe(before);
  });

  it("/voice: a crisis turn gets the spoken redirect and the resources, no model call", async () => {
    const before = modelCalls;
    const res = await post("/api/voice", { message: CRISIS });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toMatch(/"escalation"/);
    expect(text).toMatch(/resourcesMarkdown/);
    expect(modelCalls).toBe(before);
  });

  it("/extract-log, /describe-child and /family-plan/extract: crisis answers 409 + escalationCategory, not 402", async () => {
    for (const [route, body] of [["/api/extract-log", { message: CRISIS }], ["/api/describe-child", { text: CRISIS }], ["/api/family-plan/extract", { text: CRISIS }]] as const) {
      const before = modelCalls;
      const res = await post(route, body);
      expect(res.status, route).toBe(409);
      expect(((await res.json()) as { escalationCategory?: string }).escalationCategory, route).toBeTruthy();
      expect(modelCalls, route).toBe(before);
    }
  });

  it("an everyday question keeps the 402 trial_ended", async () => {
    const res = await post("/api/chat", { message: "He wakes at 5 every morning this week. What can we try?" });
    expect(res.status).toBe(402);
    expect(((await res.json()) as { upgrade?: { feature?: string } }).upgrade?.feature).toBe("trial_ended");
  });

  it("a governed Right-now seed reaches the handler and is marked right_now", async () => {
    const res = await post("/api/chat", { message: `I want to talk through a hard moment: "${hardMomentCards[0].title.en}".`, recentTurns: [] });
    expect(res.status).not.toBe(402);
    expect(res.headers.get(ANSWER_KIND_HEADER)).toBe("right_now");
  });
});
