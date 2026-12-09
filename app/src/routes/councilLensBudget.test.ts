/**
 * B-AIOPS-07 — /api/council fits its route budget when a scholar lens is slow.
 *
 * Production evidence (live eval run 46741732603, gemini-3.5-flash): lens calls
 * of 13.4 s, 29.5 s and 30.0 s shared the whole 45 s coach budget, so the
 * council hit "Arbor Council deadline exceeded" (504) before council_synthesis
 * started. Here the coach budget is shrunk to 1 s (ARBOR_BUDGET_COACH_MS) so the
 * same proportions run in milliseconds: lens window ≈ 490 ms, synthesis keeps
 * ≥ 440 ms.
 *
 * Asserted: a slow lens is dropped and reported in `councilCoverage` while the
 * synthesis still answers inside the budget; every lens slow → the existing
 * calm deadline error; escalation and the output screen behave exactly as
 * before (no lens call on crisis input, flagged takes and flagged synthesis
 * never ship).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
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
import { screenForImmediateEscalation, renderEscalationMarkdown } from "../safety/escalation.js";
import { renderBlockedOutputMarkdown } from "../safety/outputScreen.js";
import type { ModelProvider } from "../ai/modelRouter.js";

const contractFor = (text: string) => ({
  text,
  riskLevel: "Low",
  ageBand: "3-4",
  domains: ["social_emotional"],
  nonDiagnosticHypotheses: [{ label: "Big feelings at transitions", confidence: "one possibility", rationale: "Common at this age." }],
  todayPlan: ["Name the feeling and offer two choices."],
  parentScript: "I can see this is hard. Let's take one breath together.",
  avoid: ["Long lectures in the moment."],
  observe: ["When it starts and how long it lasts."],
  escalateIf: ["The pattern intensifies for two weeks."],
  frameRouting: { aim: "a", twoAxes: "b", story: "c", shadow: "d", marriage: "e", shepherd: "f" },
  memoryProposals: [],
  handoffNotes: { teacher: "t", professional: "p" },
  sourceCardsUsed: [],
});

const PROSE = "Mornings are a very common battleground. Try laying out two choices tonight.";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Default council for an un-lensed request with no domain signal.
const BOWLBY = "John Bowlby";
const VYGOTSKY = "Lev Vygotsky";
const BRONFENBRENNER = "Urie Bronfenbrenner";

let lensDelayMs: Record<string, number> = {};
let lensTakeaway: Record<string, string> = {};
let synthesisDocument = "";
let lensCalls: string[] = [];
let synthesisPrompts: string[] = [];

/** Signal-IGNORING stub: the route/lens seams must bound it, not its manners. */
const stubModelProvider = {
  async *generateJsonStream(options: any) {
    synthesisPrompts.push(options.prompt);
    await sleep(20);
    yield synthesisDocument;
  },
  async generateJson(options: any) {
    if (options?.route === "creative_low_risk") {
      const name = /You are (.+?), one voice/.exec(options.prompt)?.[1] ?? "?";
      lensCalls.push(name);
      await sleep(lensDelayMs[name] ?? 30);
      return { takeaway: lensTakeaway[name] ?? `${name} sees a possibility.`, suggestion: "Offer two choices at the door." };
    }
    return { safe: true, reason: "" };
  },
  async *streamText() { yield ""; },
} as unknown as ModelProvider;

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const config = createTestConfig();
  const entitlementStore = createEntitlementStore(config);
  const app = express();
  app.use(express.json());
  app.use("/api", createApiRouter({
    config,
    modelProvider: stubModelProvider,
    memoryStore: new LocalMemoryStore(),
    shareStore: new LocalShareStore(),
    consentStore: new LocalConsentStore(),
    framework: loadFramework(),
    entitlementStore,
    referralStore: createReferralStore(config, entitlementStore),
    counters: createCounterStore(config),
    consultStore: createConsultStore(config),
    adminMetrics: createAdminMetricsStore(config),
    waitlistStore: createWaitlistStore(config),
  }));
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
});

const COACH_BUDGET_MS = 1_000;
let savedBudget: string | undefined;
beforeEach(() => {
  savedBudget = process.env.ARBOR_BUDGET_COACH_MS;
  process.env.ARBOR_BUDGET_COACH_MS = String(COACH_BUDGET_MS);
  lensDelayMs = {};
  lensTakeaway = {};
  synthesisDocument = JSON.stringify(contractFor(PROSE));
  lensCalls = [];
  synthesisPrompts = [];
});
afterEach(() => {
  if (savedBudget === undefined) delete process.env.ARBOR_BUDGET_COACH_MS;
  else process.env.ARBOR_BUDGET_COACH_MS = savedBudget;
});

const CHILD = { id: "c1", name: "Mia" };
const postCouncil = async (message: string) => {
  const started = Date.now();
  const res = await fetch(`${baseUrl}/api/council`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, childProfile: CHILD }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, any>, ms: Date.now() - started };
};

describe("/api/council lens sub-deadline (B-AIOPS-07)", () => {
  it("NEGATIVE CONTROL: all lenses fast → full council, honest full coverage", async () => {
    const { status, body } = await postCouncil("Mornings are war");
    expect(status).toBe(200);
    expect(body.council.map((t: any) => t.name)).toEqual([BOWLBY, VYGOTSKY, BRONFENBRENNER]);
    expect(body.councilCoverage).toEqual({ convened: 3, answered: 3, missing: [] });
    expect(body.contract).toBeDefined();
  });

  it("(b) one slow lens (the 30 s production shape) is dropped; synthesis answers from the others inside the budget and says so", async () => {
    lensDelayMs[BRONFENBRENNER] = 30 * COACH_BUDGET_MS; // would have eaten the whole route budget
    const { status, body, ms } = await postCouncil("Mornings are war");
    expect(status).toBe(200);
    expect(ms).toBeLessThan(COACH_BUDGET_MS);
    expect(body.text).toContain("battleground");
    // Honest metadata: convened 3, answered 2, the dropped lens named with its reason.
    expect(body.councilCoverage).toEqual({
      convened: 3,
      answered: 2,
      missing: [{ scholarId: "bronfenbrenner", name: BRONFENBRENNER, reason: "timeout" }],
    });
    // Never fabricated: the dropped lens is in neither the takes nor the synthesis input.
    expect(body.council.map((t: any) => t.name)).toEqual([BOWLBY, VYGOTSKY]);
    expect(synthesisPrompts).toHaveLength(1);
    expect(synthesisPrompts[0]).toContain(`${BOWLBY} (`);
    expect(synthesisPrompts[0]).not.toContain(`${BRONFENBRENNER} (`);
  });

  it("(c) every lens slow → the existing calm deadline error (504), synthesis never called", async () => {
    for (const n of [BOWLBY, VYGOTSKY, BRONFENBRENNER]) lensDelayMs[n] = 30 * COACH_BUDGET_MS;
    const { status, body, ms } = await postCouncil("Mornings are war");
    expect(status).toBe(504);
    expect(body).toEqual({
      error: "Arbor is taking longer than usual",
      code: "deadline",
      details: "Nothing is wrong with your question — the answer just took too long to prepare. Please try again in a moment.",
    });
    expect(ms).toBeLessThan(COACH_BUDGET_MS);
    expect(synthesisPrompts).toHaveLength(0);
  });

  it("(d) escalation unchanged: crisis input → immediate resources, no lens or synthesis call, no coverage field", async () => {
    const message = "Sometimes I am afraid I will hurt my child when it gets this bad.";
    const match = screenForImmediateEscalation({ message });
    expect(match).toBeTruthy();
    const { status, body } = await postCouncil(message);
    expect(status).toBe(200);
    expect(body).toEqual({ text: renderEscalationMarkdown(match!), riskLevel: "urgent", escalationCategory: match!.category, council: [] });
    expect(lensCalls).toEqual([]);
    expect(synthesisPrompts).toEqual([]);
  });

  it("(d) output screen unchanged: a diagnostic lens take never ships or reaches synthesis; a flagged synthesis returns the blocked payload", async () => {
    lensTakeaway[VYGOTSKY] = "Mia has autism and that explains it.";
    const first = await postCouncil("Why does she keep doing this?");
    expect(first.status).toBe(200);
    expect(JSON.stringify(first.body.council)).not.toContain("autism");
    expect(synthesisPrompts[0]).not.toContain("has autism");
    expect(synthesisPrompts[0]).not.toContain(`${VYGOTSKY} (`);
    expect(synthesisPrompts[0]).toContain(`${BOWLBY} (`);

    synthesisPrompts = [];
    synthesisDocument = JSON.stringify(contractFor("Mia has autism and that explains it."));
    const second = await postCouncil("Why does she keep doing this?");
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ text: renderBlockedOutputMarkdown(), outputBlocked: true, blockedCategory: "diagnosis", council: [] });
  });
});
