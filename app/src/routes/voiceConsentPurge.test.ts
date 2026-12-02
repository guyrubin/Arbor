/**
 * H18 (Arbor 2.0 R2, D7 / B-PROG-08): withdrawing voice_processing consent
 * deletes the child's clip notes at the consent route itself, without the clip
 * coach ever being mounted. Other purposes leave them alone.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApiRouter } from "./api.js";
import { createTestConfig } from "../testConfig.js";
import { loadFramework } from "../services/framework.js";
import { LocalMemoryStore } from "../memory/localMemoryStore.js";
import { LocalShareStore } from "../sharing/shares.js";
import { LocalConsentStore, buildConsent } from "../sharing/consent.js";
import { createCounterStore } from "../server/quotaStore.js";
import { createEntitlementStore } from "../server/entitlements.js";
import { createReferralStore } from "../server/referral.js";
import { createConsultStore } from "../server/consultRequests.js";
import { createAdminMetricsStore } from "../server/adminMetrics.js";
import { createWaitlistStore } from "../server/waitlist.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import type { VoiceClipPurger } from "../server/voiceClipPurge.js";

class OwnedMemory extends LocalMemoryStore {
  async ownsChild(uid: string, childId: string) { return uid === "synthetic-parent" && childId === "syn-child"; }
}
// A stand-in for users/{uid}/children/{childId}/talkClips.
const clips = new Map<string, string[]>();
let failPurge = false;
const purger: VoiceClipPurger = { async purge(uid, childId) { if (failPurge) throw new Error("down"); clips.delete(`${uid}/${childId}`); } };
const consent = new LocalConsentStore();
let server: Server;
let base: string;

beforeAll(async () => {
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { uid: string } }).user = { uid: "synthetic-parent" }; next(); });
  app.use("/api", createApiRouter({ config, modelProvider: {} as ModelProvider, memoryStore: new OwnedMemory(), shareStore: new LocalShareStore(), consentStore: consent, framework: loadFramework(), entitlementStore, referralStore: createReferralStore(config, entitlementStore), counters: createCounterStore(config), consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config), waitlistStore: createWaitlistStore(config), voiceClipPurger: purger }));
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))); });
beforeEach(() => { failPurge = false; clips.set("synthetic-parent/syn-child", ["clip-1", "clip-2"]); });

const grant = async (purpose: "voice_processing" | "face_processing") =>
  consent.set(buildConsent({ childId: "syn-child", purpose, granted: true, actorUid: "synthetic-parent" }));
const del = (id: string) => fetch(`${base}/api/consent/${encodeURIComponent(id)}?childId=syn-child`, { method: "DELETE" });

describe("H18 revoking voice consent deletes the clip notes at the route", () => {
  it("DELETE /consent/:id on a voice_processing grant empties talkClips", async () => {
    const g = await grant("voice_processing");
    const r = await del(g.id);
    expect(r.status).toBe(200);
    expect(clips.has("synthetic-parent/syn-child")).toBe(false);
  });
  it("POST /consent granted:false for voice_processing empties talkClips", async () => {
    const r = await fetch(`${base}/api/consent`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ childId: "syn-child", purpose: "voice_processing", granted: false }) });
    expect(r.status).toBe(200);
    expect(clips.has("synthetic-parent/syn-child")).toBe(false);
  });
  it("another purpose's revocation leaves them", async () => {
    const g = await grant("face_processing");
    expect((await del(g.id)).status).toBe(200);
    expect(clips.get("synthetic-parent/syn-child")).toHaveLength(2);
  });
  it("a failed delete is not reported as done", async () => {
    failPurge = true;
    const g = await grant("voice_processing");
    const r = await del(g.id);
    expect(r.status).toBe(500);
    expect((await r.json()).grant.id).toBe(g.id);
  });
});
