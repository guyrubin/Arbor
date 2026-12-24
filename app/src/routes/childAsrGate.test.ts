// B-GA-07. Synthetic inputs only. All provider calls are intercepted, including
// direct scorer calls outside the public route (the narration check).
import express from "express";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig, type ArborConfig } from "../config/env.js";
import { childAsrConfigured, NotConfiguredError, scoreChildUtterance } from "../server/childAsr.js";
import { buildConsent, LocalConsentStore } from "../sharing/consent.js";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import { loadFramework } from "../services/framework.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore } from "../sharing/shares.js";
import { createCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore } from "../server/entitlements.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import type { ModelProvider } from "../ai/modelRouter.js";

const providers = ["gemini", "whisper", "soapbox"] as const;
const childId = "fictional-child";
const owner = "fictional-parent";
const clip = { target: "sun", sound: "s", level: "word", audio: { data: "AA==", mimeType: "audio/webm" } };
const loopback = globalThis.fetch;
const servers: Server[] = [];

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
});

function fixture(provider: ArborConfig["childAsrProvider"], prod = true) {
  const config = createTestConfig({
    arborEnv: prod ? "prod" : "local", childAsrProvider: provider,
    whisperApiUrl: "https://fixture.invalid/asr", soapboxApiUrl: "https://fixture.invalid/asr", soapboxApiKey: "fixture-only",
  });
  const generateJson = vi.fn(async () => ({ result: "got", heard: clip.target }));
  const vendor = vi.fn(async () => Response.json({ text: clip.target, score: 1 }));
  vi.stubGlobal("fetch", vendor);
  return { config, modelProvider: { generateJson } as unknown as ModelProvider, generateJson, vendor };
}

async function serve({ config, modelProvider }: ReturnType<typeof fixture>, consent = true) {
  const memoryStore = Object.assign(new LocalMemoryStore(), {
    ownsChild: async (uid: string, id: string) => uid === owner && id === childId,
  });
  const consentStore = new LocalConsentStore();
  if (consent) await consentStore.set(buildConsent({ actorUid: owner, childId, purpose: "voice_processing", granted: true }));
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { Object.assign(req, { user: { uid: owner } }); next(); });
  app.use("/api", createApiRouter({
    config, modelProvider, memoryStore, consentStore, shareStore: new LocalShareStore(), framework: loadFramework(),
    entitlementStore, referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config),
    consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config),
  }));
  const server = await new Promise<Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  servers.push(server);
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/score-utterance`;
  return {
    status: async () => (await loopback(url)).json(),
    post: (id = childId) => loopback(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...clip, childId: id, audio: { dataUrl: "data:audio/webm;base64,AA==" } }),
    }),
  };
}

describe("B-GA-07 · production child speech provider stays closed", () => {
  it("pins the production build declaration, ignoring comments", () => {
    const yaml = readFileSync(new URL("../../../cloudbuild.prod.yaml", import.meta.url), "utf8");
    const assignments = yaml.replace(/#.*/g, "").match(/CHILD_ASR_PROVIDER=[^|\s]+/g);
    expect(assignments).toEqual(["CHILD_ASR_PROVIDER=none"]);
  });

  it.each(providers)("a %s environment override cannot opt production in", provider => {
    for (const [key, value] of Object.entries({
      ARBOR_ENV: "prod", MODEL_PROVIDER: "vertex", MEMORY_ADAPTER: "firestore", ENABLE_LOCAL_MEMORY_ADAPTER: "false",
      GCP_PROJECT_ID: "arbor-test", FIREBASE_PROJECT_ID: "arbor-test", CHILD_ASR_PROVIDER: provider.toUpperCase(),
    })) vi.stubEnv(key, value);
    expect(loadConfig().childAsrProvider).toBe("none");
  });

  it.each(providers)("a supplied %s config cannot advertise or send a consented utterance", async provider => {
    const f = fixture(provider);
    const route = await serve(f);
    const status = await route.status();
    const post = await route.post();
    expect(post.status).toBe(200);
    expect(f.vendor).not.toHaveBeenCalled();
    expect(f.generateJson).not.toHaveBeenCalled();
    expect(status).toEqual({ configured: false, provider: "none" });
    expect(await post.json()).toEqual({ configured: false });
    expect((await route.post("different-child")).status).toBe(403);
  });

  it.each(providers)("a direct %s call cannot skip the production gate", async provider => {
    const f = fixture(provider);
    await expect(scoreChildUtterance(f.config, f.modelProvider, clip)).rejects.toBeInstanceOf(NotConfiguredError);
    expect(childAsrConfigured(f.config)).toBe(false);
    expect(f.vendor).not.toHaveBeenCalled();
    expect(f.generateJson).not.toHaveBeenCalled();
  });

  it.each(providers)("mock mode never calls a supplied %s adapter", async provider => {
    const f = fixture(provider, false);
    f.config.modelProvider = "mock";
    await expect(scoreChildUtterance(f.config, f.modelProvider, clip)).rejects.toBeInstanceOf(NotConfiguredError);
    expect(f.vendor).not.toHaveBeenCalled();
    expect(f.generateJson).not.toHaveBeenCalled();
  });

  it("still enforces consent in an isolated nonproduction fixture", async () => {
    const f = fixture("gemini", false);
    const route = await serve(f, false);
    expect(await route.status()).toEqual({ configured: true, provider: "gemini" });
    expect((await route.post()).status).toBe(451);
    expect(f.generateJson).not.toHaveBeenCalled();
  });
});
