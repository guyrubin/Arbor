/**
 * H05: a photographed note's text (read on the device, ADR 0008) reaches
 * /api/family-plan/extract as the same text a parent pastes today, and the
 * route redacts it exactly as main does: the childName the client sends
 * becomes [Child] and comes back in the draft, emails and long phone numbers
 * are masked, and other names in the note are sent as written. The prompt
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
import { LINE_MAX, MESSAGE_MAX } from "../server/familyPlanExtract.js";
import { logger } from "../server/logger.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { PROMPT_VERSIONS } from "../ai/prompts.js";
import { dayKey, addDays } from "../lib/familyPlan/model.js";

let prompts: { prompt: string; promptVersion?: string }[] = [];
let reply: unknown = { familyPlanItems: [] };
const stub = {
  generateJson: async (req: { prompt: string; promptVersion?: string }) => { prompts.push(req); if (reply instanceof Error) throw reply; return reply; },
  async *streamText() { yield ""; },
  async *generateJsonStream() { yield "{}"; },
} as unknown as ModelProvider;

let server: Server;
let baseUrl = "";
beforeAll(async () => {
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { uid: string } }).user = { uid: "owner-1" }; next(); });
  app.use("/api", createApiRouter({
    config, modelProvider: stub, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(),
    consentStore: new LocalConsentStore(), framework: loadFramework(), entitlementStore,
    referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config),
    consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
  }));
  server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });
beforeEach(() => { prompts = []; reply = { familyPlanItems: [] }; });

const TODAY = dayKey(new Date());
const post = (body: Record<string, unknown>) => fetch(`${baseUrl}/api/family-plan/extract`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("family-plan extract: a note's text is redacted as main does (H05)", () => {
  it("redacts the named child the client sends and restores it in the draft", async () => {
    const trip = addDays(TODAY, 3);
    reply = { familyPlanItems: [{ line: 1, quote: "[Child] brings a hat", kind: "event", title: "[Child]'s trip", date: trip, time: "08:15" }] };
    const res = await post({ text: `Maya brings a hat on ${trip} at 08:15.`, language: "en", today: TODAY, childName: "Maya" });
    expect(res.status).toBe(200);
    const sent = prompts[0].prompt;
    expect(sent).not.toContain("Maya");
    expect(sent).toContain("[Child] brings a hat");
    expect(prompts[0].promptVersion).toBe(PROMPT_VERSIONS.family_plan_extract.version);
    const body = await res.json() as { items: { title: string }[] };
    expect(body.items[0].title).toBe("Maya's trip");
  });

  it("redacts a Hebrew named child", async () => {
    await post({ text: "לנועה יש חזרה בשעה 17:00", language: "he", today: TODAY, childName: "נועה" });
    expect(prompts[0].prompt).not.toContain("נועה");
  });

  it("masks emails and long phone numbers, and sends other names as a pasted note would", async () => {
    await post({ text: "Ask Eitan's teacher at teacher@example.com or +31 6 1234 5678.", language: "en", today: TODAY, childName: "Maya" });
    const sent = prompts[0].prompt;
    expect(sent).not.toContain("teacher@example.com");
    expect(sent).not.toContain("1234 5678");
    expect(sent).toContain("[email]");
    expect(sent).toContain("[phone]");
    expect(sent).toContain("Eitan");
  });

  it("never hands the message to the route's logger", async () => {
    const spies = (["info", "warn", "error", "debug"] as const).filter((k) => typeof (logger as Record<string, unknown>)[k] === "function").map((k) => vi.spyOn(logger as unknown as Record<string, (...a: unknown[]) => void>, k));
    reply = new Error("model failed");
    await post({ text: "Unique synthetic line 7f3a about Eitan", language: "en", today: TODAY });
    for (const spy of spies) {
      for (const call of spy.mock.calls) expect(JSON.stringify(call, (_k, v) => (v instanceof Error ? v.message : v))).not.toContain("7f3a");
      spy.mockRestore();
    }
  });

  it.each([
    ["en", "Alexandra", "Alexa", "ndra brings a hat", "[Child]"],
    ["he", "אביגיל", "ולאבי", "גיל יש חוג", "ול[Child]"],
    ["en", "Amira", "secret777", "@example.invalid", "[email]"],
    ["en", "Tali", "split987", "@" + "e".repeat(55) + ".invalid", "[email]"],
    ["he", "טליה", "050-765", "-4321", "[phone]"],
  ])("%s masks a split name or contact for %s before provider use", async (language, childName, part, tail, token) => {
    const text = "z".repeat(LINE_MAX - 1 - part.length) + " " + part + tail + " afterCUT";
    const res = await post({ text, childName, language, today: TODAY });
    expect(res.status).toBe(200);
    expect(prompts).toHaveLength(1);
    expect(prompts[0].prompt).not.toContain(part);
    expect(prompts[0].prompt).not.toContain("afterCUT");
    expect(prompts[0].prompt).toContain(token);
  });

  it("rejects a request past the review limit rather than sending a clipped contact", async () => {
    const text = "x ".repeat((MESSAGE_MAX - 10) / 2) + "split-note@example.invalid";
    const res = await post({ text, language: "en" });
    expect(res.status).toBe(400);
    expect(prompts).toHaveLength(0);
    expect(await res.text()).not.toContain("split-note");
  });

  it("hides a single Latin name with Hebrew prefixes before model use", async () => {
    const res = await post({ text: "מחר יש טיול ולLiora יש חזרה", childName: "Liora", language: "he" });
    expect(res.status).toBe(200);
    expect(prompts[0].prompt).not.toContain("Liora");
    expect(prompts[0].prompt).toContain("ול[Child]");
  });

  it.each([["en", "synthetic-note-774"], ["he", "דוגמה-פרטית-774"]])("keeps %s provider echoes out of logs and the reply", async (language, marker) => {
    const out = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      reply = new Error("Provider echoed " + marker);
      const res = await post({ text: marker, language });
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "Could not read the message" });
      expect(out).toHaveBeenCalled();
      const logs = JSON.stringify(out.mock.calls);
      expect(logs).toContain("requestId");
      expect(logs).not.toContain(marker);
    } finally { out.mockRestore(); }
  });
});
