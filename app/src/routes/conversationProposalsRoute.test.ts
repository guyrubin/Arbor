/* V15 wave 2 AI-01 — /api/conversation/proposals validates model output on
 * the SERVER: known fields only, a milestone id only from this request's own
 * list, capped at 8, non-array → none. Real router, scripted provider,
 * synthetic data, no network. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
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
import type { ModelProvider } from "../ai/modelRouter.js";

let modelAnswer: unknown = { proposals: [] };
const provider = {
  routeDecision: (route: string) => ({ route, provider: "mock", model: "synthetic" }),
  async generateJson(o: { schema?: { properties?: Record<string, unknown> } }) {
    if (o.schema?.properties?.safe) return { safe: true, reason: "synthetic" };
    return modelAnswer;
  },
} as unknown as ModelProvider;

let server: Server;
let base = "";
beforeAll(async () => {
  const config = createTestConfig({ modelProvider: "mock" });
  const entitlements = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as any).user = { uid: "synthetic-parent-ai01" }; next(); });
  app.use("/api", createApiRouter({
    config, modelProvider: provider, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(), consentStore: new LocalConsentStore(),
    framework: loadFramework(), entitlementStore: entitlements, referralStore: createReferralStore(config, entitlements),
    counters: createCounterStore(config), consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config),
    waitlistStore: createWaitlistStore(config),
  }));
  server = await new Promise<Server>((done) => { const s = app.listen(0, "127.0.0.1", () => done(s)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>((done) => server.close(() => done())); });

const body = {
  transcript: "She hopped on one foot in the garden today and put her shoes on after one reminder.",
  childProfile: { id: "synthetic-child-ai01", name: "Noa", age: 4 },
  milestones: [{ id: "m-hop", title: "Hops on one foot", checked: false }],
  language: "en",
};
async function propose(answer: unknown) {
  modelAnswer = answer;
  const res = await fetch(`${base}/api/conversation/proposals`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json() as { proposals: Record<string, unknown>[] } };
}
const ok = { target: "observation", summary: "Put shoes on after one reminder.", sourceExcerpt: "put her shoes on after one reminder", confidence: 0.7 };
const ms = { target: "milestone", summary: "Hopped on one foot.", sourceExcerpt: "hopped on one foot", confidence: 0.8, milestoneId: "m-hop", milestoneStatus: "yes" };

describe("AI-01 /api/conversation/proposals — server-side validation", () => {
  it("keeps clean proposals in the shape the client reads", async () => {
    const { status, json } = await propose({ proposals: [ok, ms] });
    expect(status).toBe(200);
    expect(json).toEqual({ proposals: [ok, ms] });
  });

  it("strips extra fields and injected href / action objects", async () => {
    const { json } = await propose({ proposals: [{ ...ok, href: "#/admin", action: { type: "navigate", url: "javascript:alert(1)" }, payload: { all: true }, status: "committed" }] });
    expect(json.proposals).toEqual([ok]);
    expect(JSON.stringify(json)).not.toMatch(/admin|javascript|navigate|committed/);
  });

  it("drops a proposal whose milestoneId was not supplied for this request", async () => {
    const { json } = await propose({ proposals: [{ ...ms, milestoneId: "m-foreign" }, { ...ok, milestoneId: "m-other-child" }, ok] });
    expect(json.proposals).toEqual([ok]);
  });

  it("caps an oversized list at 8", async () => {
    const { json } = await propose({ proposals: Array.from({ length: 40 }, (_, i) => ({ ...ok, summary: `Moment ${i}` })) });
    expect(json.proposals.length).toBe(8);
  });

  it("answers no proposals for a non-array model answer", async () => {
    for (const answer of [{ proposals: "[{}]" }, { proposals: { 0: ok } }, {}, null]) {
      const { status, json } = await propose(answer);
      expect(status).toBe(200);
      expect(json).toEqual({ proposals: [] });
    }
  });
});
