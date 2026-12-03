/**
 * H12 · D3 (1 Dec 2026): after the trial, the gates defer their 402 on the
 * screened routes, so a crisis turn gets the helplines — never the 402
 * paywall — and every other turn gets the handler's 402, both BEFORE any
 * model call. A governed Right-now seed reaches the model through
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

  it("ordinary words on every deferred route answer the handler's 402 trial_ended, with no model call", async () => {
    const ordinary = "He wakes at 5 every morning this week. What can we try?";
    for (const [route, body] of [
      ["/api/chat", { message: ordinary }], ["/api/council", { message: ordinary }], ["/api/voice", { message: ordinary }],
      ["/api/extract-log", { message: ordinary }], ["/api/describe-child", { text: ordinary }], ["/api/family-plan/extract", { text: ordinary }],
    ] as const) {
      const before = modelCalls;
      const res = await post(route, body);
      expect(res.status, route).toBe(402);
      expect(((await res.json()) as { upgrade?: { feature?: string } }).upgrade?.feature, route).toBe("trial_ended");
      expect(modelCalls, route).toBe(before);
    }
  });

  it("a route that is not deferred keeps the gate's own 402", async () => {
    const res = await post("/api/vision", { message: CRISIS });
    expect(res.status).toBe(402);
  });

  it("a governed Right-now seed reaches the handler and is marked right_now", async () => {
    // H01 (Release 2): the exemption is on by default (RIGHT_NOW_FREE_AFTER_TRIAL=false is the kill switch); set explicitly here.
    process.env.RIGHT_NOW_FREE_AFTER_TRIAL = "true";
    try {
    const res = await post("/api/chat", { message: `I want to talk through a hard moment: "${hardMomentCards[0].title.en}".`, recentTurns: [] });
    expect(res.status).not.toBe(402);
    expect(res.headers.get(ANSWER_KIND_HEADER)).toBe("right_now");
    } finally { delete process.env.RIGHT_NOW_FREE_AFTER_TRIAL; }
  });
});

describe("H12 · D3: each deferred handler screens crisis before it answers the 402 (source order)", () => {
  it("in every deferred route, the crisis screen precedes sendDeferredTrialEnded", async () => {
    const { readFileSync } = await import("node:fs");
    const path = await import("node:path");
    const { DEFERRED_TRIAL_ROUTES } = await import("../safety/gatePassThrough.js");
    const src = readFileSync(path.join(__dirname, "api.ts"), "utf8");
    for (const route of DEFERRED_TRIAL_ROUTES) {
      const sub = route.replace(/^\/api/, "");
      const start = src.indexOf(`router.post("${sub}"`);
      expect(start, route).toBeGreaterThan(-1);
      const next = src.indexOf("router.", start + 10);
      const body = src.slice(start, next > -1 ? next : undefined);
      const screen = body.indexOf("screenForImmediateEscalation(");
      const deferred = body.indexOf("sendDeferredTrialEnded(req, res)");
      expect(screen, route).toBeGreaterThan(-1);
      expect(deferred, route).toBeGreaterThan(screen);
      // …and before the first model call in the handler.
      const model = body.search(/modelProvider\.|createRouteBudget\(|liveBudget\.reserveTurn/);
      if (model > -1) expect(deferred, route).toBeLessThan(model);
    }
  });
});
