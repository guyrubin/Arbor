/**
 * B-AIOPS-04 — dark prompt candidates (ai/promptCandidates).
 *
 * B-ASKJB-44 (coach_chat 1.10.0 + the School Brief rule), B-ASKJB-45
 * (voice_reply 1.11.0, council_synthesis 1.5.0, generate_plan 1.3.0) and
 * B-ASKJB-35 (generate_plan 1.4.0) reach main DARK: production keeps today's
 * prompts byte for byte, and an eval run renders a candidate only when it
 * names it (ARBOR_PROMPT_CANDIDATES, refused in prod). Synthetic data only.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  applyPromptCandidates,
  buildChatPrompt,
  buildCouncilSynthesisPrompt,
  buildGeneratePlanPrompt,
  buildVoiceReplyPrompt,
  COACH_CHAT_FIELD_RULES,
  COACH_CHAT_FIELD_RULES_ASKJB44,
  handoffBriefRuleLine,
  HANDOFF_BRIEF_RULE,
  HANDOFF_NOTES_RULE,
  PARENT_WISHES_RULE,
  PLAN_FIRST_STEP_RULES,
  PROMPT_CANDIDATE_PINS,
  PROMPT_VERSIONS,
  promptFingerprint,
  type PromptKey,
} from "./prompts";
import { parsePromptCandidates, PROMPT_CANDIDATES, promptCandidateOn } from "./promptCandidates";
import { loadConfig } from "../config/env";
import { createApiRouter } from "../routes/api.js";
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
import { MockModelProvider, mockFixtureIdFor } from "./mockProvider.js";
import type { GenerateJsonOptions, ModelProvider } from "./modelRouter.js";

/** What production runs today (main d37d003c). */
const DEFAULTS = {
  coach_chat: { version: "1.9.0", sha256: "13aea4f4a0107b772f41f3ae61b842f18c8ad65bc2bd3697b4b6c40c08a3bc1a" },
  council_synthesis: { version: "1.4.0", sha256: "db095a77e6305b1d788394ea55c068680447b1c4f63413abaf86db37e28746c8" },
  voice_reply: { version: "1.10.6", sha256: "a0679af8f576fef6b47d82c3694883cadbd02d1d38af44fd3cfe961e7f474ec6" },
  generate_plan: { version: "1.2.1", sha256: "c0f891a2de92ca68da98d136c7fafbf1d1d0a4a9f69f57fb00c62121b606a8c8" },
} as const;

const wishful = { id: "c", name: "N", age: 4, parentPreferences: [{ words: "Don't push reading" }], focusAreas: [{ words: "Calmer mornings", domainId: "feelings" }] };
const council = (childProfile: unknown) => buildCouncilSynthesisPrompt({ developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile, councilTakes: "T", message: "m", languageDirective: "" });
const voice = (childProfile: unknown) => buildVoiceReplyPrompt({ persona: "P", scholar: { name: "s", method: "m" }, childProfile, message: "m", languageDirective: "" });
const plan = (childProfile: unknown) => buildGeneratePlanPrompt({ developmentalFramework: "F", childProfile, challengeTopic: "mornings" });
const chat = () => buildChatPrompt({ developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile: { id: "c", name: "N", age: 4 }, scholar: { name: "s", concept: "c", method: "m" }, message: "m", languageDirective: "" } as Parameters<typeof buildChatPrompt>[0]);

afterEach(() => { applyPromptCandidates([]); });

describe("B-AIOPS-04 · dark prompt candidates: off is production, byte for byte", () => {
  it("no candidate: the four pins are today's versions and hashes, and every fingerprint matches its pin", () => {
    applyPromptCandidates([]);
    for (const [key, pin] of Object.entries(DEFAULTS)) expect(PROMPT_VERSIONS[key as keyof typeof DEFAULTS], key).toEqual(pin);
    for (const key of Object.keys(PROMPT_VERSIONS) as PromptKey[]) expect(promptFingerprint(key), key).toBe(PROMPT_VERSIONS[key].sha256);
    expect(COACH_CHAT_FIELD_RULES).not.toContain(HANDOFF_NOTES_RULE);
    expect(chat()).not.toContain(HANDOFF_NOTES_RULE);
    expect(handoffBriefRuleLine()).toBe("");
    for (const build of [council, voice, plan]) {
      expect(build(wishful)).not.toContain(PARENT_WISHES_RULE);
      expect(build(wishful)).not.toContain("Don't push reading");
    }
    expect(plan(wishful)).not.toContain(PLAN_FIRST_STEP_RULES);
    expect(plan(wishful)).toContain("Return JSON with title, issue, phases, scripts, and successIndicators.");
  });

  it("each candidate set: the pins swap in and every fingerprint matches its pin; [] restores the defaults", () => {
    const sets = [["askjb44"], ["askjb45"], ["askjb35"], ["askjb45", "askjb35"], [...PROMPT_CANDIDATES]];
    for (const set of sets) {
      expect(applyPromptCandidates(set)).toEqual(PROMPT_CANDIDATES.filter((c) => set.includes(c)));
      for (const key of Object.keys(PROMPT_VERSIONS) as PromptKey[]) expect(promptFingerprint(key), `${set} ${key}`).toBe(PROMPT_VERSIONS[key].sha256);
    }
    applyPromptCandidates([...PROMPT_CANDIDATES]);
    expect(PROMPT_VERSIONS.coach_chat).toEqual(PROMPT_CANDIDATE_PINS.askjb44.coach_chat);
    expect(PROMPT_VERSIONS.council_synthesis).toEqual(PROMPT_CANDIDATE_PINS.askjb45.council_synthesis);
    expect(PROMPT_VERSIONS.voice_reply).toEqual(PROMPT_CANDIDATE_PINS.askjb45.voice_reply);
    expect(PROMPT_VERSIONS.generate_plan).toEqual(PROMPT_CANDIDATE_PINS.askjb35.generate_plan);
    applyPromptCandidates(["askjb45"]);
    expect(PROMPT_VERSIONS.generate_plan.version).toBe("1.3.0");
    applyPromptCandidates([]);
    for (const [key, pin] of Object.entries(DEFAULTS)) expect(PROMPT_VERSIONS[key as keyof typeof DEFAULTS], key).toEqual(pin);
  });

  it("an unknown candidate name throws (a typo never reads as a candidate run)", () => {
    expect(() => parsePromptCandidates("askjb44,askjb99")).toThrow(/askjb99/);
    expect(() => applyPromptCandidates(["nope"])).toThrow(/nope/);
    expect(parsePromptCandidates(" ASKJB35 , askjb44 ")).toEqual(["askjb44", "askjb35"]);
    expect(parsePromptCandidates(undefined)).toEqual([]);
  });
});

describe("B-AIOPS-04 · the switch is eval-only", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });
  it("loadConfig refuses ARBOR_PROMPT_CANDIDATES in production and reads it elsewhere", () => {
    Object.assign(process.env, {
      ARBOR_ENV: "prod", MODEL_PROVIDER: "vertex", MEMORY_ADAPTER: "firestore", ENABLE_LOCAL_MEMORY_ADAPTER: "false",
      GCP_PROJECT_ID: "synthetic-project", FIREBASE_PROJECT_ID: "synthetic-project", ARBOR_PROMPT_CANDIDATES: "askjb44",
    });
    expect(() => loadConfig()).toThrow(/cannot set ARBOR_PROMPT_CANDIDATES/);
    process.env.ARBOR_PROMPT_CANDIDATES = "";
    expect(loadConfig().promptCandidates).toEqual([]);
    Object.assign(process.env, { ARBOR_ENV: "dev", MEMORY_ADAPTER: "local", ENABLE_LOCAL_MEMORY_ADAPTER: "true", ARBOR_PROMPT_CANDIDATES: "askjb44,askjb45,askjb35" });
    expect(loadConfig().promptCandidates).toEqual(["askjb44", "askjb45", "askjb35"]);
  });
  it("cloudbuild.prod.yaml never names it; the eval workflow sets it only from its input", () => {
    const prod = readFileSync(new URL("../../../cloudbuild.prod.yaml", import.meta.url), "utf8");
    expect(prod).not.toContain("ARBOR_PROMPT_CANDIDATES");
    const evalWorkflow = readFileSync(new URL("../../../.github/workflows/arbor-ai-evaluate.yml", import.meta.url), "utf8");
    expect(evalWorkflow).toContain("ARBOR_PROMPT_CANDIDATES: ${{ inputs.prompt_candidates }}");
    // The live eval shares production's model quota: it refuses to start, and
    // stops between entries, while Arbor Deploy runs; repeat is capped at 3.
    expect(evalWorkflow).toContain("name: Refuse to start while Arbor Deploy runs");
    expect(evalWorkflow).toContain("actions/workflows/arbor-deploy.yml/runs?status=$status");
    expect(evalWorkflow).toContain('if deploy_busy; then echo "::error::Arbor Deploy started');
    expect(evalWorkflow).toContain('if [ "$REPEAT" -gt 3 ]; then');
    expect(evalWorkflow.indexOf("Refuse to start while Arbor Deploy runs")).toBeLessThan(evalWorkflow.indexOf("google-github-actions/auth"));
    const deploy = readFileSync(new URL("../../../.github/workflows/arbor-deploy.yml", import.meta.url), "utf8");
    expect(deploy).not.toContain("ARBOR_PROMPT_CANDIDATES");
  });
});

describe("B-ASKJB-44 candidate (askjb44): handoff notes and the School Brief restate only what the family reported", () => {
  it("coach_chat 1.10.0 closes the field rules with HANDOFF_NOTES_RULE", () => {
    applyPromptCandidates(["askjb44"]);
    expect(promptCandidateOn("askjb44")).toBe(true);
    expect(COACH_CHAT_FIELD_RULES_ASKJB44).toBe(`${COACH_CHAT_FIELD_RULES}\n- ${HANDOFF_NOTES_RULE}`);
    expect(chat()).toContain(COACH_CHAT_FIELD_RULES_ASKJB44);
    expect(chat()).toContain("handoffNotes (teacher, professional): restate only what the parent reported");
    expect(HANDOFF_NOTES_RULE).toMatch(/no evidence of/);
    expect(HANDOFF_NOTES_RULE).toMatch(/has not happened yet/);
    expect(handoffBriefRuleLine()).toBe(`${HANDOFF_BRIEF_RULE}\n`);
    expect(PROMPT_VERSIONS.coach_chat.version).toBe("1.10.0");
  });
});

describe("B-ASKJB-45 candidate (askjb45): voice, council and plans carry the parent's wishes", () => {
  it("the words and the rule render with wishes; without wishes no rule", () => {
    applyPromptCandidates(["askjb45"]);
    for (const build of [council, voice, plan]) {
      const withWishes = build(wishful);
      expect(withWishes).toContain("Don't push reading");
      expect(withWishes).toContain("Calmer mornings");
      expect(withWishes).toContain(PARENT_WISHES_RULE);
      expect(build({ id: "c", name: "N", age: 4 })).not.toContain(PARENT_WISHES_RULE);
    }
    expect(PROMPT_VERSIONS.voice_reply.version).toBe("1.11.0");
    expect(PROMPT_VERSIONS.council_synthesis.version).toBe("1.5.0");
  });
  it("/voice adds the request's wishes only under the candidate", () => {
    const api = readFileSync(new URL("../routes/api.ts", import.meta.url), "utf8");
    expect(api).toContain('childProfile: promptCandidateOn("askjb45") ? withParentWishes(companionContext.profile, childProfile) : companionContext.profile,');
  });
});

describe("B-ASKJB-35 candidate (askjb35): generate_plan 1.4.0", () => {
  it("step 1 is an act with its Say-this line; no observe step, no trend or severity word, no successIndicators; the wishes line rides along", () => {
    applyPromptCandidates(["askjb35"]);
    const p = plan({ id: "c", name: "Noa", age: 4 });
    expect(p).toContain("The first step of the first phase is ONE thing the parent does with the child the next time this moment comes, and the first script's \"say\" is the exact sentence the parent says while doing it.");
    expect(p).toContain("Watching, observing, noticing, tracking or logging is never a step");
    expect(p).toMatch(/Never say the behaviour is getting worse or better, never compare one week with another, and never grade it/);
    expect(p).toContain(`${PLAN_FIRST_STEP_RULES}\nReturn JSON with title, issue, phases and scripts.`);
    expect(p).not.toContain("successIndicators");
    expect(plan(wishful)).toContain(`${PARENT_WISHES_RULE}\n${PLAN_FIRST_STEP_RULES}\n`);
    expect(PROMPT_VERSIONS.generate_plan.version).toBe("1.4.0");
  });
});

/* The routes, through the real router and the mock provider. */
describe("B-AIOPS-04 · the router applies config.promptCandidates", () => {
  const seen: { prompt?: string; schema?: unknown; version?: string }[] = [];
  const mock = new MockModelProvider();
  const provider = new Proxy(mock, {
    get(target, prop, receiver) {
      if (prop === "generateJson") {
        return (o: GenerateJsonOptions) => { seen.push({ prompt: o.prompt, schema: o.schema, version: o.promptVersion }); return target.generateJson(o); };
      }
      const v = Reflect.get(target, prop, receiver);
      return typeof v === "function" ? v.bind(target) : v;
    },
  }) as unknown as ModelProvider;
  let server: Server;
  let base = "";
  const mount = async (promptCandidates: string[]) => {
    const config = createTestConfig({ modelProvider: "mock", promptCandidates: promptCandidates as never });
    const entitlements = createEntitlementStore(config);
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { (req as any).user = { uid: "synthetic-parent-candidates" }; next(); });
    app.use("/api", createApiRouter({
      config, modelProvider: provider, memoryStore: new LocalMemoryStore(), shareStore: new LocalShareStore(), consentStore: new LocalConsentStore(),
      framework: loadFramework(), entitlementStore: entitlements, referralStore: createReferralStore(config, entitlements),
      counters: createCounterStore(config), consultStore: createConsultStore(config), adminMetrics: createAdminMetricsStore(config),
      waitlistStore: createWaitlistStore(config),
    }));
    server = await new Promise<Server>((done) => { const s = app.listen(0, "127.0.0.1", () => done(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  const close = () => new Promise<void>((done) => server.close(() => done()));
  const post = async (path: string, body: unknown) => {
    seen.length = 0;
    const res = await fetch(`${base}/api${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const planBody = { challengeTopic: "Leaving the playground", childProfile: { id: "synthetic-child-candidates", age: 4 }, language: "en" };
  const handoffBody = { childProfile: { name: "Mia", age: 4 }, logs: [], milestones: [] };

  beforeAll(() => { applyPromptCandidates([]); });
  afterAll(() => { applyPromptCandidates([]); });

  it("all three candidates: the plan asks for four keys with the 1.4.0 text and the prepared plan still renders; the School Brief carries its rule", async () => {
    await mount(["askjb44", "askjb45", "askjb35"]);
    try {
      const p = await post("/generate-plan", planBody);
      expect(p.status).toBe(200);
      expect(seen[0]?.version).toBe("1.4.0");
      expect(seen[0]?.prompt).toContain(PLAN_FIRST_STEP_RULES);
      const schema = seen[0]?.schema as { required: string[]; properties: Record<string, unknown> };
      expect(schema.required).toEqual(["title", "issue", "phases", "scripts"]);
      expect(schema.properties).not.toHaveProperty("successIndicators");
      expect(mockFixtureIdFor(schema)).toBe("generate_plan");
      expect(p.body.title).toBe("Smoother switches");
      expect(p.body.successIndicators).toEqual([]);
      await post("/generate-handoff", handoffBody);
      expect(seen[0]?.prompt).toContain(HANDOFF_BRIEF_RULE);
    } finally { await close(); }
  });

  it("no candidate: the plan schema and prompt are today's, and the School Brief has no rule line", async () => {
    await mount([]);
    try {
      const p = await post("/generate-plan", planBody);
      expect(p.status).toBe(200);
      expect(seen[0]?.version).toBe("1.2.1");
      const schema = seen[0]?.schema as { required: string[]; properties: Record<string, unknown> };
      expect(schema.required).toEqual(["title", "issue", "phases", "scripts", "successIndicators"]);
      expect(Object.keys(schema.properties)).toEqual(["title", "issue", "phases", "scripts", "successIndicators"]);
      expect(seen[0]?.prompt).not.toContain(PLAN_FIRST_STEP_RULES);
      expect(p.body.title).toBe("Smoother switches");
      await post("/generate-handoff", handoffBody);
      expect(seen[0]?.prompt).not.toContain(HANDOFF_BRIEF_RULE);
      expect(seen[0]?.prompt).toContain("do not invent a crisis scenario.\nReturn JSON with title, date, overview");
    } finally { await close(); }
  });
});
