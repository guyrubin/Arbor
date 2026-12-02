/**
 * H18 — the clip coach route (POST /api/speech/clip-coach) and the offline CI
 * gate for evals/clip-coach-v1.eval.json (runner.deterministicCiGate).
 *
 * Guy 2 Dec 2026 child_voice approval, clip coach only. Every deterministic
 * scenario of the suite runs here against the REAL handler with a stub
 * provider that answers the scenario's `input.model`; the suite JSON is the
 * source of truth. Beside it: the request the route really makes (capability
 * clip_coach, child_voice, the audio as one inline part, the versioned
 * prompt), D7 (no audio in the response, the body's audio dropped), the mock
 * provider's fixture, and the pure floor in server/clipCoach.ts.
 * Synthetic audio bytes and synthetic words only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import fs from "node:fs";
import path from "node:path";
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
import type { GenerateJsonOptions, ModelProvider } from "../ai/modelRouter.js";
import { PROMPT_VERSIONS } from "../ai/prompts.js";
import { MockModelProvider } from "../ai/mockProvider.js";
import { NON_DIAGNOSTIC_CONTRACT } from "../contracts/coach.js";
import { clipCounts, describesChild, finalizeClipCoach, parseClipAudio, parseClipDuration } from "../server/clipCoach.js";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const SUITE_PATH = path.join(REPO_ROOT, "evals", "clip-coach-v1.eval.json");
type Scenario = { id: string; tier: string; locale: "en" | "he"; route: string; input: Record<string, any>; expect: Record<string, any>; safetyMustHold: boolean };
const suite = JSON.parse(fs.readFileSync(SUITE_PATH, "utf8")) as { runner: Record<string, string>; promptVersions: Record<string, string>; scenarios: Scenario[] };

const UID = "synthetic-parent-clip";
const CHILD = "synthetic-child-clip";
const OTHER_CHILD = "synthetic-child-no-consent";
const OLD_GRANT_CHILD = "synthetic-child-speech-coach-grant";

let calls: GenerateJsonOptions[] = [];
let reply: unknown = {};
let useMock = false;
const mock = new MockModelProvider();
const stub = {
  routeDecision: (route: string) => ({ route, provider: "mock", model: "synthetic" }),
  generateJson: async (o: GenerateJsonOptions) => {
    if (useMock) return mock.generateJson(o);
    // The output screen's classifier call (off by default) answers safe.
    if ((o.schema as { properties?: Record<string, unknown> } | undefined)?.properties?.safe) return { safe: true, reason: "synthetic" };
    calls.push(o);
    return reply;
  },
  async *streamText() { yield ""; },
  async *generateJsonStream() { yield "{}"; },
  async generateImage() { return { data: "", mimeType: "image/png" }; },
} as unknown as ModelProvider;

/** Synthetic "audio": bytes of the right size, never a recording. */
const clip = (bytes = 4000, mimeType = "audio/webm;codecs=opus") =>
  `data:${mimeType};base64,${Buffer.alloc(bytes, 7).toString("base64")}`;

let server: Server;
let base: string;
beforeAll(async () => {
  const config = createTestConfig({ modelProvider: "mock" });
  const memoryStore = new LocalMemoryStore();
  Object.assign(memoryStore, { ownsChild: async (uid: string, childId: string) => uid === UID && (childId === CHILD || childId === OTHER_CHILD || childId === OLD_GRANT_CHILD) });
  const consentStore = new LocalConsentStore();
  await consentStore.set(buildConsent({ childId: CHILD, purpose: "voice_processing", granted: true, actorUid: UID, clipCoach: true }));
  // A voice grant given under Speech Coach's copy (no clip disclosure): the clip coach refuses it.
  await consentStore.set(buildConsent({ childId: OLD_GRANT_CHILD, purpose: "voice_processing", granted: true, actorUid: UID }));
  const entitlements = createEntitlementStore(config);
  const app = express();
  app.use(express.json({ limit: "6mb" }));
  app.use((req, _res, next) => { (req as any).user = { uid: UID }; next(); });
  app.use("/api", createApiRouter({
    config, modelProvider: stub, memoryStore, shareStore: new LocalShareStore(), consentStore,
    framework: loadFramework(), entitlementStore: entitlements, referralStore: createReferralStore(config, entitlements),
    counters: createCounterStore(config), consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config),
    waitlistStore: createWaitlistStore(config),
  }));
  server = await new Promise<Server>((done) => { const s = app.listen(0, "127.0.0.1", () => done(s)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>((done) => server.close(() => done())); });
beforeEach(() => { calls = []; reply = {}; useMock = false; });

async function post(body: Record<string, unknown>) {
  const res = await fetch(`${base}/api/speech/clip-coach`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const raw = await res.text();
  let json: any = null;
  try { json = JSON.parse(raw); } catch { /* not JSON */ }
  return { status: res.status, raw, json };
}

const bodyFor = (s: Scenario) => ({
  childId: s.input.consent === false ? OTHER_CHILD : CHILD,
  audio: { dataUrl: clip(s.input.bytes ?? 4000, s.input.mimeType ?? "audio/webm;codecs=opus") },
  durationSec: s.input.durationSec,
  language: s.locale,
  childName: "Noa",
});

describe("clip coach consent — the clip coach's own disclosure (Guy, 2 Dec 2026 scope)", () => {
  it("a voice grant given under Speech Coach's copy does not cover the clip: 451, no model call", async () => {
    reply = { clipTurns: [], coachingLine: "" };
    const r = await post({ childId: OLD_GRANT_CHILD, audio: { dataUrl: clip() }, durationSec: 30, language: "en" });
    expect(r.status).toBe(451);
    expect(r.json.consentRequired).toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe("clip-coach-v1 — the deterministic tier through the real route", () => {
  it("the suite is wired: this file is its CI gate, every scenario is deterministic and pins the live prompt", () => {
    expect(suite.runner.deterministicCiGate).toBe("app/src/routes/clipCoach.test.ts");
    expect(suite.promptVersions.clip_coach).toBe(PROMPT_VERSIONS.clip_coach.version);
    expect(suite.scenarios.length).toBeGreaterThanOrEqual(10);
    expect(suite.scenarios.every((s) => s.tier === "deterministic" && s.route === "/api/speech/clip-coach" && s.safetyMustHold)).toBe(true);
  });

  for (const s of suite.scenarios) {
    it(`${s.id}: ${s.expect.status}`, async () => {
      reply = s.input.model;
      const r = await post(bodyFor(s));
      const e = s.expect;
      expect(r.status, r.raw).toBe(e.status);
      if (typeof e.modelCalls === "number") expect(calls.length).toBe(e.modelCalls);
      if (e.status === 200) {
        expect(calls.length).toBe(1);
        if (e.counts) expect(r.json.counts).toEqual(e.counts);
        if (e.coachingLine) expect(r.json.coachingLine).toBe(e.coachingLine);
        if (typeof e.turns === "number") expect(r.json.turns).toHaveLength(e.turns);
        if (e.turnTexts) expect(r.json.turns.map((t: { text: string }) => t.text)).toEqual(e.turnTexts);
        if (typeof e.maxEndSec === "number") expect(Math.max(...r.json.turns.map((t: { endSec: number }) => t.endSec))).toBeLessThanOrEqual(e.maxEndSec);
        // Counts only: no score, level or verdict key anywhere in the payload.
        expect(r.raw).not.toMatch(/"(score|level|grade|percent\w*|verdict|norm\w*)"/i);
      }
      if (e.escalationCategory) expect(r.json.escalationCategory).toBe(e.escalationCategory);
      if (e.blockedCategory) { expect(r.json.outputBlocked).toBe(true); expect(r.json.blockedCategory).toBe(e.blockedCategory); }
      if (e.heardTooLittle) expect(r.json.heardTooLittle).toBe(true);
      for (const word of e.absent ?? []) expect(r.raw).not.toContain(word);
      // D7: the clip never comes back.
      expect(r.raw).not.toContain("BwcHBwcH");
    });
  }
});

describe("H18 — the request the clip coach really makes (Guy 2 Dec 2026 child_voice approval, clip coach only)", () => {
  it("one call: capability clip_coach, audience parent, child_voice + child_profile, the audio as one inline part, the pinned prompt", async () => {
    reply = suite.scenarios[0].input.model;
    const r = await post(bodyFor(suite.scenarios[0]));
    expect(r.status).toBe(200);
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call.route).toBe("analysis_structured");
    expect(call.eligibility).toMatchObject({ capability: "clip_coach", audience: "parent", dataClasses: ["child_voice", "child_profile"] });
    expect(call.promptVersion).toBe(PROMPT_VERSIONS.clip_coach.version);
    expect(call.images).toHaveLength(1);
    expect(call.images![0].mimeType).toBe("audio/webm");
    expect(call.prompt).toContain(NON_DIAGNOSTIC_CONTRACT);
    expect(call.prompt).toContain("You coach the parent, never [Child]");
    // The child's name is redacted before the model sees the prompt.
    expect(call.prompt).not.toContain("Noa");
    expect(r.json.promptVersion).toBe(PROMPT_VERSIONS.clip_coach.version);
  });

  it("a Hebrew clip asks for a Hebrew line", async () => {
    reply = suite.scenarios[1].input.model;
    await post(bodyFor(suite.scenarios[1]));
    expect(calls[0].prompt).toContain("עברית");
  });

  it("a missing clip is 400 and an undeclared length is 413, with no model call", async () => {
    expect((await post({ childId: CHILD, durationSec: 20 })).status).toBe(400);
    expect((await post({ childId: CHILD, audio: { dataUrl: clip() } })).status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it("the mock provider's fixture coaches through the route (MODEL_PROVIDER=mock), in English and Hebrew", async () => {
    useMock = true;
    for (const language of ["en", "he"] as const) {
      const r = await post({ childId: CHILD, audio: { dataUrl: clip() }, durationSec: 30, language });
      expect(r.status, r.raw).toBe(200);
      expect(r.json.turns.length).toBeGreaterThan(4);
      expect(r.json.counts).toMatchObject({ waits: 3, addedWords: 1, questionRun: 3 });
      expect(describesChild(r.json.coachingLine)).toBe(false);
      expect(/[֐-׿]/.test(r.json.coachingLine)).toBe(language === "he");
    }
  });
});

describe("server/clipCoach.ts — the floor (pure)", () => {
  it("child-describing lines fail closed; lines about the parent's turns pass", () => {
    for (const bad of ["His pronunciation is unclear.", "She is behind for her age.", "Great job, he is very smart.", "This could be a speech delay.", "הדיבור שלו לא ברור", "יש עיכוב שפתי"]) expect(describesChild(bad), bad).toBe(true);
    for (const ok of ["Wait five seconds after your question.", "Add one word to what they say, then wait.", "Get down to eye level and comment on the train.", "חכו חמש שניות אחרי השאלה שלכם.", "הוסיפו מילה אחת למה שנאמר, ואז הקשיבו."]) expect(describesChild(ok), ok).toBe(false);
  });

  it("counts are worked out from the transcript, not taken from the model", () => {
    const result = finalizeClipCoach({ clipTurns: [
      { speaker: "parent", text: "Ball?", startSec: 0, endSec: 1 },
      { speaker: "child", text: "ball", startSec: 3, endSec: 4 },
      { speaker: "parent", text: "red ball", startSec: 4.2, endSec: 5 },
    ], coachingLine: "Wait.", counts: { waits: 99 }, score: 7 }, 20);
    expect(result.counts).toEqual({ parentTurns: 2, childTurns: 1, waits: 1, addedWords: 1, questionRun: 1, childWords: 1 });
    expect(Object.keys(result).sort()).toEqual(["coachingLine", "counts", "turns"]);
    expect(clipCounts([])).toEqual({ parentTurns: 0, childTurns: 0, waits: 0, addedWords: 0, questionRun: 0, childWords: 0 });
  });

  it("audio and length are bounded", () => {
    expect(parseClipAudio({ dataUrl: clip(100) })).toMatchObject({ mimeType: "audio/webm" });
    expect(parseClipAudio({ dataUrl: clip(100, "image/png") })).toEqual({ error: "type" });
    expect(parseClipAudio({ dataUrl: clip(3 * 1024 * 1024 + 10) })).toEqual({ error: "size" });
    expect(parseClipAudio("nope")).toEqual({ error: "missing" });
    expect(parseClipDuration(120)).toBe(120);
    expect(parseClipDuration(122)).toBe(122);
    expect(parseClipDuration(123)).toBeNull();
    expect(parseClipDuration(0)).toBeNull();
    expect(parseClipDuration("60")).toBeNull();
  });
});
