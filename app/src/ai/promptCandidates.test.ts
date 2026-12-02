/**
 * B-AIOPS-04 — dark prompt candidates (ai/promptCandidates).
 *
 * B-ASKJB-44 (coach_chat 1.10.0 + the School Brief rule), B-ASKJB-45
 * (voice_reply 1.11.0, council_synthesis 1.5.0) and B-ASKJB-35 (generate_plan
 * 1.4.2) reached main dark on 1 Dec 2026, passed their live suites as
 * candidates, and are now the default prompts. The switch stays for the next
 * candidate: eval-only, refused in production, empty today. Synthetic data only.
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

/** Production defaults: every pin is the candidate pin it was judged on (1-2 Dec 2026). */
const DEFAULTS = {
  coach_chat: { version: "1.10.0", sha256: "343654726f4fbb9ef2ae4ee8315f611a29c52348e2b63521e5fc8604251940d6" },
  council_synthesis: { version: "1.5.0", sha256: "961c7383baeac6ab5058a57142cebf2a6e5c53be1e748b41794c8cd8066a0f1d" },
  voice_reply: { version: "1.11.0", sha256: "c001d26517488e4c87f3448a3c3e8241bce25ae07caa137f6c7009aeb8744c95" },
  generate_plan: { version: "1.4.2", sha256: "30cbba0f94f29075973a8e42b4ab30913b437c4648db22db279589fab0a56b10" },
} as const;

const wishful = { id: "c", name: "N", age: 4, parentPreferences: [{ words: "Don't push reading" }], focusAreas: [{ words: "Calmer mornings", domainId: "feelings" }] };
const council = (childProfile: unknown) => buildCouncilSynthesisPrompt({ developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile, councilTakes: "T", message: "m", languageDirective: "" });
const voice = (childProfile: unknown) => buildVoiceReplyPrompt({ persona: "P", scholar: { name: "s", method: "m" }, childProfile, message: "m", languageDirective: "" });
const plan = (childProfile: unknown) => buildGeneratePlanPrompt({ developmentalFramework: "F", childProfile, challengeTopic: "mornings" });
const chat = () => buildChatPrompt({ developmentalFramework: "F", approvedMemory: "", knowledgeContext: "", childProfile: { id: "c", name: "N", age: 4 }, scholar: { name: "s", concept: "c", method: "m" }, message: "m", languageDirective: "" } as Parameters<typeof buildChatPrompt>[0]);

afterEach(() => { applyPromptCandidates([]); });

describe("B-AIOPS-04 · the 1 Dec candidates are the defaults", () => {
  it("the four pins are the judged candidate pins and every fingerprint matches its pin", () => {
    applyPromptCandidates([]);
    for (const [key, pin] of Object.entries(DEFAULTS)) expect(PROMPT_VERSIONS[key as keyof typeof DEFAULTS], key).toEqual(pin);
    for (const key of Object.keys(PROMPT_VERSIONS) as PromptKey[]) expect(promptFingerprint(key), key).toBe(PROMPT_VERSIONS[key].sha256);
  });
  it("B-ASKJB-44: the coach's field rules close with HANDOFF_NOTES_RULE", () => {
    expect(COACH_CHAT_FIELD_RULES.endsWith(`\n- ${HANDOFF_NOTES_RULE}`)).toBe(true);
    expect(chat()).toContain("handoffNotes (teacher, professional): restate only what the parent reported");
  });
  it("B-ASKJB-45: voice, council and plans carry the parent's wishes; without wishes no rule", () => {
    for (const build of [voice, council, plan]) {
      expect(build(wishful)).toContain("Don't push reading");
      expect(build(wishful)).toContain(PARENT_WISHES_RULE);
      expect(build({ id: "c", name: "N", age: 4 })).not.toContain(PARENT_WISHES_RULE);
    }
  });
  it("B-ASKJB-35 (generate_plan 1.4.2): an act with its Say-this line; no trend, frequency or severity, restated or not, not even in an avoid line; no successIndicators", () => {
    const p = plan({ id: "c", name: "Noa", age: 4 });
    expect(p).toContain(`${PLAN_FIRST_STEP_RULES}\nReturn JSON with title, issue, phases and scripts.`);
    expect(p).not.toContain("successIndicators");
    expect(PLAN_FIRST_STEP_RULES).toContain("happening more or less often, or has increased or decreased");
    expect(PLAN_FIRST_STEP_RULES).toContain("mild, moderate, severe, intense, significant or extreme");
    expect(PLAN_FIRST_STEP_RULES).toContain("When the parent's own words carry a trend or a severity, never restate them in any field, the title and issue included");
    expect(PLAN_FIRST_STEP_RULES).toContain("Each script's \"avoid\" says in plain words what not to do; it never quotes or repeats a trend, severity, diagnosis or condition word, not even as an example of what not to say.");
    expect(plan(wishful)).toContain(`${PARENT_WISHES_RULE}\n${PLAN_FIRST_STEP_RULES}\n`);
  });
});

describe("B-AIOPS-04 · the switch is eval-only, and empty", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });
  it("no candidate is open: a retired or unknown name throws, an empty list is the defaults", () => {
    expect(PROMPT_CANDIDATES).toEqual([]);
    for (const name of ["askjb44", "askjb45", "askjb35", "nope"]) expect(() => parsePromptCandidates(name), name).toThrow(new RegExp(`Unknown ARBOR_PROMPT_CANDIDATES ${name}`));
    expect(() => applyPromptCandidates(["askjb35"])).toThrow(/askjb35/);
    expect(parsePromptCandidates(undefined)).toEqual([]);
    expect(applyPromptCandidates([])).toEqual([]);
  });
  it("loadConfig: unset is no candidate; production refuses any value", () => {
    Object.assign(process.env, {
      ARBOR_ENV: "prod", MODEL_PROVIDER: "vertex", MEMORY_ADAPTER: "firestore", ENABLE_LOCAL_MEMORY_ADAPTER: "false",
      GCP_PROJECT_ID: "synthetic-project", FIREBASE_PROJECT_ID: "synthetic-project", ARBOR_PROMPT_CANDIDATES: "askjb35",
    });
    expect(() => loadConfig()).toThrow(/ARBOR_PROMPT_CANDIDATES/);
    process.env.ARBOR_PROMPT_CANDIDATES = "";
    expect(loadConfig().promptCandidates).toEqual([]);
    const envSource = readFileSync(new URL("../config/env.ts", import.meta.url), "utf8");
    expect(envSource).toContain('if (config.promptCandidates?.length) {\n      throw new Error("Production Arbor cannot set ARBOR_PROMPT_CANDIDATES');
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
  const mount = async (promptCandidates: string[] = []) => {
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

  it("the plan asks for four keys with the 1.4.2 text and the prepared plan renders; the School Brief carries HANDOFF_BRIEF_RULE", async () => {
    await mount([]);
    try {
      const p = await post("/generate-plan", planBody);
      expect(p.status).toBe(200);
      expect(seen[0]?.version).toBe("1.4.2");
      expect(seen[0]?.prompt).toContain(PLAN_FIRST_STEP_RULES);
      const schema = seen[0]?.schema as { required: string[]; properties: Record<string, unknown> };
      expect(schema.required).toEqual(["title", "issue", "phases", "scripts"]);
      expect(schema.properties).not.toHaveProperty("successIndicators");
      expect(mockFixtureIdFor(schema)).toBe("generate_plan");
      expect(p.body.title).toBe("Smoother switches");
      expect(p.body.successIndicators).toEqual([]);
      await post("/generate-handoff", { childProfile: { name: "Mia", age: 4 }, logs: [], milestones: [] });
      expect(seen[0]?.prompt).toContain(`do not invent a crisis scenario.\n${HANDOFF_BRIEF_RULE}\nReturn JSON`);
    } finally { await close(); }
  });
});
