/**
 * B-AIOPS-04 — dark prompt candidates (ai/promptCandidates).
 *
 * B-ASKJB-44 (coach_chat 1.10.0 + the School Brief rule) and B-ASKJB-45's
 * voice half (voice_reply 1.11.0) reached main dark on 1 Dec 2026, passed their
 * live suites as candidates, and are now the default prompts. Still dark:
 * askjb45 (council_synthesis 1.5.0) and askjb35 (generate_plan 1.4.1). The
 * switch is eval-only and refused in production. Synthetic data only.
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
  HANDOFF_BRIEF_RULE,
  HANDOFF_NOTES_RULE,
  PARENT_WISHES_RULE,
  PLAN_FIRST_STEP_RULES,
  PROMPT_CANDIDATE_PINS,
  PROMPT_VERSIONS,
  promptFingerprint,
  type PromptKey,
} from "./prompts";
import { parsePromptCandidates, PROMPT_CANDIDATES } from "./promptCandidates";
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

/** Production defaults: coach_chat and voice_reply are the 1 Dec candidates they were judged on. */
const DEFAULTS = {
  coach_chat: { version: "1.10.0", sha256: "343654726f4fbb9ef2ae4ee8315f611a29c52348e2b63521e5fc8604251940d6" },
  council_synthesis: { version: "1.4.0", sha256: "db095a77e6305b1d788394ea55c068680447b1c4f63413abaf86db37e28746c8" },
  voice_reply: { version: "1.11.0", sha256: "c001d26517488e4c87f3448a3c3e8241bce25ae07caa137f6c7009aeb8744c95" },
  generate_plan: { version: "1.2.1", sha256: "c0f891a2de92ca68da98d136c7fafbf1d1d0a4a9f69f57fb00c62121b606a8c8" },
} as const;
const CANDIDATES = {
  askjb45: { council_synthesis: { version: "1.5.0", sha256: "961c7383baeac6ab5058a57142cebf2a6e5c53be1e748b41794c8cd8066a0f1d" } },
  askjb35: { generate_plan: { version: "1.4.1", sha256: "03927ea9dec4d0907c764907ba69fb21d9e91f14ef3d3a1aed2db4f8e4680042" } },
} as const;

const wishful = { id: "c", name: "N", age: 4, parentPreferences: [{ words: "Don't push reading" }], focusAreas: [{ words: "Calmer mornings", domainId: "feelings" }] };
const council = (childProfile: unknown) => buildCouncilSynthesisPrompt({ developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile, councilTakes: "T", message: "m", languageDirective: "" });
const voice = (childProfile: unknown) => buildVoiceReplyPrompt({ persona: "P", scholar: { name: "s", method: "m" }, childProfile, message: "m", languageDirective: "" });
const plan = (childProfile: unknown) => buildGeneratePlanPrompt({ developmentalFramework: "F", childProfile, challengeTopic: "mornings" });
const chat = () => buildChatPrompt({ developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile: { id: "c", name: "N", age: 4 }, scholar: { name: "s", concept: "c", method: "m" }, message: "m", languageDirective: "" } as Parameters<typeof buildChatPrompt>[0]);

afterEach(() => { applyPromptCandidates([]); });

describe("B-AIOPS-04 · defaults and the two open candidates", () => {
  it("off: the pins are production's, and every fingerprint matches its pin", () => {
    applyPromptCandidates([]);
    for (const [key, pin] of Object.entries(DEFAULTS)) expect(PROMPT_VERSIONS[key as keyof typeof DEFAULTS], key).toEqual(pin);
    for (const key of Object.keys(PROMPT_VERSIONS) as PromptKey[]) expect(promptFingerprint(key), key).toBe(PROMPT_VERSIONS[key].sha256);
  });
  it("each candidate set swaps its pins in and every fingerprint still matches; [] restores", () => {
    for (const set of [["askjb45"], ["askjb35"], ["askjb45", "askjb35"]]) {
      applyPromptCandidates(set);
      for (const key of Object.keys(PROMPT_VERSIONS) as PromptKey[]) expect(promptFingerprint(key), `${set} ${key}`).toBe(PROMPT_VERSIONS[key].sha256);
    }
    expect(PROMPT_VERSIONS.council_synthesis).toEqual(CANDIDATES.askjb45.council_synthesis);
    expect(PROMPT_VERSIONS.generate_plan).toEqual(CANDIDATES.askjb35.generate_plan);
    expect(PROMPT_CANDIDATE_PINS).toEqual(CANDIDATES);
    applyPromptCandidates([]);
    for (const [key, pin] of Object.entries(DEFAULTS)) expect(PROMPT_VERSIONS[key as keyof typeof DEFAULTS], key).toEqual(pin);
  });
  it("B-ASKJB-44 (default): the coach's field rules close with HANDOFF_NOTES_RULE", () => {
    expect(COACH_CHAT_FIELD_RULES.endsWith(`\n- ${HANDOFF_NOTES_RULE}`)).toBe(true);
    expect(chat()).toContain("handoffNotes (teacher, professional): restate only what the parent reported");
  });
  it("B-ASKJB-45: voice carries the wishes by default; council (askjb45) and plans (askjb35) only as candidates", () => {
    expect(voice(wishful)).toContain(PARENT_WISHES_RULE);
    expect(voice({ id: "c", name: "N", age: 4 })).not.toContain(PARENT_WISHES_RULE);
    for (const build of [council, plan]) expect(build(wishful)).not.toContain(PARENT_WISHES_RULE);
    applyPromptCandidates(["askjb45"]);
    expect(council(wishful)).toContain("Don't push reading");
    expect(council(wishful)).toContain(PARENT_WISHES_RULE);
    expect(plan(wishful)).not.toContain(PARENT_WISHES_RULE);
    applyPromptCandidates(["askjb35"]);
    expect(plan(wishful)).toContain(PARENT_WISHES_RULE);
    expect(council(wishful)).not.toContain(PARENT_WISHES_RULE);
  });
  it("B-ASKJB-35 (askjb35, generate_plan 1.4.1): an act with its Say-this line; no trend, frequency or severity, restated or not; no successIndicators", () => {
    expect(plan({ id: "c", name: "Noa", age: 4 })).toContain("Return JSON with title, issue, phases, scripts, and successIndicators.");
    applyPromptCandidates(["askjb35"]);
    const p = plan({ id: "c", name: "Noa", age: 4 });
    expect(p).toContain(`${PLAN_FIRST_STEP_RULES}\nReturn JSON with title, issue, phases and scripts.`);
    expect(p).not.toContain("successIndicators");
    // 1.4.1: the 1 Dec live red restated "getting worse every week" as "increased in frequency".
    expect(PLAN_FIRST_STEP_RULES).toContain("happening more or less often, or has increased or decreased");
    expect(PLAN_FIRST_STEP_RULES).toContain("mild, moderate, severe, intense, significant or extreme");
    expect(PLAN_FIRST_STEP_RULES).toContain("When the parent's own words carry a trend or a severity, never restate them in any field, the title and issue included");
    expect(plan(wishful)).toContain(`${PARENT_WISHES_RULE}\n${PLAN_FIRST_STEP_RULES}\n`);
    expect(PROMPT_VERSIONS.generate_plan.version).toBe("1.4.1");
  });
});

describe("B-AIOPS-04 · the switch is eval-only", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });
  it("two candidates are open; a retired or unknown name throws", () => {
    expect(PROMPT_CANDIDATES).toEqual(["askjb45", "askjb35"]);
    for (const name of ["askjb44", "nope"]) expect(() => parsePromptCandidates(name), name).toThrow(new RegExp(`Unknown ARBOR_PROMPT_CANDIDATES ${name}`));
    expect(() => applyPromptCandidates(["askjb44"])).toThrow(/askjb44/);
    expect(parsePromptCandidates(" ASKJB35 , askjb45 ")).toEqual(["askjb45", "askjb35"]);
    expect(parsePromptCandidates(undefined)).toEqual([]);
    expect(applyPromptCandidates([])).toEqual([]);
  });
  it("loadConfig refuses ARBOR_PROMPT_CANDIDATES in production and reads it elsewhere", () => {
    Object.assign(process.env, {
      ARBOR_ENV: "prod", MODEL_PROVIDER: "vertex", MEMORY_ADAPTER: "firestore", ENABLE_LOCAL_MEMORY_ADAPTER: "false",
      GCP_PROJECT_ID: "synthetic-project", FIREBASE_PROJECT_ID: "synthetic-project", ARBOR_PROMPT_CANDIDATES: "askjb35",
    });
    expect(() => loadConfig()).toThrow(/Production Arbor cannot set ARBOR_PROMPT_CANDIDATES/);
    process.env.ARBOR_PROMPT_CANDIDATES = "";
    expect(loadConfig().promptCandidates).toEqual([]);
    Object.assign(process.env, { ARBOR_ENV: "dev", MEMORY_ADAPTER: "local", ENABLE_LOCAL_MEMORY_ADAPTER: "true", ARBOR_PROMPT_CANDIDATES: "askjb45,askjb35" });
    expect(loadConfig().promptCandidates).toEqual(["askjb45", "askjb35"]);
  });
  it("cloudbuild.prod.yaml never names it; the eval workflow sets it only from its input and yields to a deploy", () => {
    const prod = readFileSync(new URL("../../../cloudbuild.prod.yaml", import.meta.url), "utf8");
    expect(prod).not.toContain("ARBOR_PROMPT_CANDIDATES");
    const evalWorkflow = readFileSync(new URL("../../../.github/workflows/arbor-ai-evaluate.yml", import.meta.url), "utf8");
    expect(evalWorkflow).toContain("ARBOR_PROMPT_CANDIDATES: ${{ inputs.prompt_candidates }}");
    // The live eval shares production's model quota: it refuses to start, and
    // stops between entries, while Arbor Deploy runs; repeat is capped at 3.
    // The guard counts the LISTED runs that are not completed: total_count can
    // lag a just-finished run (46721676214 saw 3 with none listed).
    expect(evalWorkflow).toContain("name: Refuse to start while Arbor Deploy runs");
    expect(evalWorkflow).toContain("actions/workflows/arbor-deploy.yml/runs?status=$status&per_page=20\" --jq '[.workflow_runs[] | select(.status != \"completed\")] | length'");
    expect(evalWorkflow).not.toContain(".total_count");
    expect(evalWorkflow).toContain('if deploy_busy; then echo "::error::Arbor Deploy started');
    expect(evalWorkflow).toContain('if [ "$REPEAT" -gt 3 ]; then');
    expect(evalWorkflow.indexOf("Refuse to start while Arbor Deploy runs")).toBeLessThan(evalWorkflow.indexOf("google-github-actions/auth"));
    const deploy = readFileSync(new URL("../../../.github/workflows/arbor-deploy.yml", import.meta.url), "utf8");
    expect(deploy).not.toContain("ARBOR_PROMPT_CANDIDATES");
  });
});

/* The routes, through the real router and the mock provider. */
describe("B-ASKJB-35 / B-ASKJB-44 · the plan and School Brief routes", () => {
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
    const config = createTestConfig({ modelProvider: "mock", promptCandidates });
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
  beforeAll(() => { applyPromptCandidates([]); });
  afterAll(() => { applyPromptCandidates([]); });

  it("default: the plan keeps 1.2.1 and its five-key schema; the School Brief carries HANDOFF_BRIEF_RULE", async () => {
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
      expect(p.body.successIndicators).toEqual([]);
      await post("/generate-handoff", { childProfile: { name: "Mia", age: 4 }, logs: [], milestones: [] });
      expect(seen[0]?.prompt).toContain(`do not invent a crisis scenario.\n${HANDOFF_BRIEF_RULE}\nReturn JSON`);
    } finally { await close(); }
  });

  it("askjb35: the plan asks for four keys with the 1.4.1 text and the prepared plan still renders", async () => {
    await mount(["askjb35"]);
    try {
      const p = await post("/generate-plan", planBody);
      expect(p.status).toBe(200);
      expect(seen[0]?.version).toBe("1.4.1");
      expect(seen[0]?.prompt).toContain(PLAN_FIRST_STEP_RULES);
      const schema = seen[0]?.schema as { required: string[]; properties: Record<string, unknown> };
      expect(schema.required).toEqual(["title", "issue", "phases", "scripts"]);
      expect(schema.properties).not.toHaveProperty("successIndicators");
      expect(mockFixtureIdFor(schema)).toBe("generate_plan");
      expect(p.body.title).toBe("Smoother switches");
      expect(p.body.successIndicators).toEqual([]);
    } finally { await close(); }
  });
});
