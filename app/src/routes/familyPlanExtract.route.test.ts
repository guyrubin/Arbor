/**
 * H05 S7: /api/family-plan/extract redacts EVERY household child's first name
 * (read on the server from the signed-in owner's children), not only the
 * childName the client sends; each comes back exactly in the draft. The prompt
 * version is unchanged, and the route's logger never sees the message.
 * Synthetic names and messages only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
import { logger } from "../server/logger.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { PROMPT_VERSIONS } from "../ai/prompts.js";
import { createHouseholdRedaction } from "../server/redaction.js";
import { dayKey, addDays } from "../lib/familyPlan/model.js";

let prompts: { prompt: string; promptVersion?: string }[] = [];
let reply: unknown = { familyPlanItems: [] };
const stub = {
  generateJson: async (req: { prompt: string; promptVersion?: string }) => { prompts.push(req); if (reply instanceof Error) throw reply; return reply; },
  async *streamText() { yield ""; },
  async *generateJsonStream() { yield "{}"; },
} as unknown as ModelProvider;

let householdCalls: string[] = [];
let household: () => Promise<string[]> = async () => ["Maya Example", "Maya", "Eitan", "נועה"];
const servers: Server[] = [];
let baseUrl = "";
let anonUrl = "";
const start = async (uid: string | null) => {
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  if (uid) app.use((req, _res, next) => { (req as unknown as { user: { uid: string } }).user = { uid }; next(); });
  app.use("/api", createApiRouter({
    config, modelProvider: stub, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(),
    consentStore: new LocalConsentStore(), framework: loadFramework(), entitlementStore,
    referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config),
    consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
    householdNames: async (u) => { householdCalls.push(u); return household(); },
  }));
  const server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
beforeAll(async () => { baseUrl = await start("owner-1"); anonUrl = await start(null); });
afterAll(async () => { await Promise.all(servers.map((s) => new Promise<void>((resolve) => s.close(() => resolve())))); });
beforeEach(() => { prompts = []; householdCalls = []; reply = { familyPlanItems: [] }; household = async () => ["Maya Example", "Maya", "Eitan", "נועה"]; });

const TODAY = dayKey(new Date());
const post = (url: string, body: Record<string, unknown>) => fetch(`${url}/api/family-plan/extract`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("family-plan extract: every household child's name is redacted (H05 S7)", () => {
  it("redacts the named child and every sibling, in English and Hebrew, and restores them in the draft", async () => {
    const trip = addDays(TODAY, 3);
    reply = { familyPlanItems: [{ line: 2, quote: "[Child 2] brings a hat", kind: "event", title: "[Child 2]'s trip", date: trip, time: "08:15" }] };
    const text = `Maya's class meets at the gate.\nEitan brings a hat on ${trip} at 08:15.\nולנועה יש חזרה בשעה 17:00`;
    const res = await post(baseUrl, { text, language: "en", today: TODAY, childName: "Maya" });
    expect(res.status).toBe(200);
    expect(householdCalls).toEqual(["owner-1"]);
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Maya|Eitan|נועה/);
    expect(sent).toContain("[Child]'s class meets");
    expect(sent).toContain("[Child 2] brings a hat");
    expect(sent).toMatch(/ול\[Child \d\] יש חזרה/);
    const body = await res.json() as { items: { title: string }[] };
    expect(body.items[0].title).toBe("Eitan's trip");
  });

  it("never sends the named child's surname, and the same child keeps [Child] in every form", async () => {
    household = async () => ["Maya Example", "Eitan Example"];
    const res = await post(baseUrl, { text: "Maya Example and Maya: sports day Friday 09:00.\nEitan Example brings Eitan's hat", language: "en", today: TODAY, childName: "Maya Example" });
    expect(res.status).toBe(200);
    const sent = prompts[0].prompt;
    expect(sent).not.toMatch(/Example|Maya|Eitan/);
    expect(sent).toContain("[Child] and [Child]: sports day");
    expect(sent).toContain("[Child 2] brings [Child 2]'s hat");
    expect(sent).not.toContain("[Child 3]");
  });

  it("never sends a surname when the client names no child", async () => {
    household = async () => ["Maya Example", "Eitan Example"];
    await post(baseUrl, { text: "Maya Example, Maya and Eitan Example: sports day Friday 09:00", language: "en", today: TODAY });
    expect(prompts[0].prompt).not.toMatch(/Example|Maya|Eitan/);
  });

  it("redacts the household's names even when the client names no child (the H09 opening)", async () => {
    const res = await post(baseUrl, { text: "Eitan and Maya: sports day Friday 09:00", language: "en", today: TODAY });
    expect(res.status).toBe(200);
    expect(prompts[0].prompt).not.toMatch(/Eitan|Maya/);
  });

  it("keeps the prompt version and still runs when the household names can't be read", async () => {
    household = async () => { throw new Error("firestore down"); };
    const res = await post(baseUrl, { text: "Maya: sports day Friday 09:00", language: "en", today: TODAY, childName: "Maya" });
    expect(res.status).toBe(200);
    expect(prompts[0].prompt).not.toContain("Maya");
    expect(prompts[0].promptVersion).toBe(PROMPT_VERSIONS.family_plan_extract.version);
  });

  it("does not look anyone up without a signed-in owner", async () => {
    await post(anonUrl, { text: "Maya: sports day Friday 09:00", language: "en", today: TODAY, childName: "Maya" });
    expect(householdCalls).toEqual([]);
    expect(prompts[0].prompt).not.toContain("Maya");
  });

  it("never hands the message to the route's logger", async () => {
    const spies = (["info", "warn", "error", "debug"] as const).filter((k) => typeof (logger as Record<string, unknown>)[k] === "function").map((k) => vi.spyOn(logger as unknown as Record<string, (...a: unknown[]) => void>, k));
    household = async () => { throw new Error("down"); };
    const secret = "Unique synthetic line 7f3a about Eitan";
    reply = new Error("model failed");
    await post(baseUrl, { text: secret, language: "en", today: TODAY });
    reply = { familyPlanItems: [] };
    for (const spy of spies) {
      for (const call of spy.mock.calls) expect(JSON.stringify(call, (_k, v) => (v instanceof Error ? v.message : v))).not.toContain("7f3a");
      spy.mockRestore();
    }
  });
});

describe("createHouseholdRedaction", () => {
  it("gives each child its own alias and restores each exactly", () => {
    const p = createHouseholdRedaction("Maya", ["Eitan", "Maya", "Ann", "Anna"]);
    const red = p.redact("Maya, Eitan, Ann and Anna; Mayan stays. Call 054-123-4567");
    expect(red).not.toMatch(/\bMaya\b|Eitan|\bAnn\b|Anna/);
    expect(red).toContain("Mayan stays");
    expect(red).toContain("[phone]");
    expect(p.restore(red.replace(/\[phone\]/, "054-123-4567"))).toBe("Maya, Eitan, Ann and Anna; Mayan stays. Call 054-123-4567");
  });
  it("gives one alias per child for the whole name and its first word", () => {
    const p = createHouseholdRedaction("Maya Example", ["Maya Example", "Eitan Example"]);
    const red = p.redact("Maya Example and Maya; Eitan Example and Eitan");
    expect(red).toBe("[Child] and [Child]; [Child 2] and [Child 2]");
    expect(p.restore("[Child 2] with [Child]")).toBe("Eitan with Maya Example");
  });
  it("is the single-child redaction when there is one name", () => {
    expect(createHouseholdRedaction("Maya").redact("Maya's day")).toBe("[Child]'s day");
    expect(createHouseholdRedaction(undefined, []).redact("no names")).toBe("no names");
  });
});
