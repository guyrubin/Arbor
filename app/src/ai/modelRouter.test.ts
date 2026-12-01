import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { createTestConfig } from "../testConfig.js";
import { AiProviderError } from "./capabilities/contracts.js";
import { GeminiDevProvider, VertexGeminiProvider, VertexModelProvider, modelForGeminiRequest, modelForRoute, routeDecisionFor, structuredTextCandidateFor, thinkingConfigForRoute, toAnthropicVertexModelId, type ModelRoute } from "./modelRouter.js";

describe("model route decisions", () => {
  it("routes high-stakes coach calls to Claude on Vertex and other routes to Gemini on Vertex", () => {
    const config = createTestConfig();
    const expected: Record<ModelRoute, { provider: string; model: string }> = {
      coach_high_stakes: { provider: "vertex_claude", model: "claude-sonnet-5@anthropic" },
      creative_low_risk: { provider: "vertex_gemini", model: "gemini-2.5-flash" },
      analysis_structured: { provider: "vertex_gemini", model: "gemini-2.5-pro" },
      handoff_structured: { provider: "vertex_gemini", model: "gemini-2.5-flash" }
    };

    for (const route of Object.keys(expected) as ModelRoute[]) {
      expect(routeDecisionFor(config, route)).toMatchObject(expected[route]);
    }
  });

  it("routes every local development route to the Gemini dev provider", () => {
    const config = createTestConfig({ modelProvider: "gemini_dev" });
    expect(routeDecisionFor(config, "coach_high_stakes")).toMatchObject({
      provider: "gemini_dev",
      model: "gemini-2.5-flash"
    });
  });

  it("normalizes the Claude shorthand to the Vertex Anthropic model id", () => {
    // Legacy pin keeps resolving envs that still carry the 2024 shorthand.
    expect(toAnthropicVertexModelId("claude-3-5-sonnet@anthropic")).toBe("claude-3-5-sonnet-v2@20241022");
  });

  // AIR-4: alias→resolved-id assertion for the current coach model — the id
  // pinned in evals/pinned-models.json must match what the provider calls.
  it("resolves the current Claude Sonnet alias to the bare Vertex publisher id", () => {
    expect(toAnthropicVertexModelId("claude-sonnet-5@anthropic")).toBe("claude-sonnet-5");
  });

  // EVAL-8: the pin file IS the eval-to-prod identity contract — assert the
  // alias→snapshot resolution recorded there matches the live resolver, so a
  // resolver change can never silently diverge from what the evals validated.
  it("evals/pinned-models.json alias→resolved pairs match toAnthropicVertexModelId", () => {
    const pinned = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "..", "..", "..", "evals", "pinned-models.json"), "utf8"),
    ) as { routes: Record<string, { alias: string; resolved: string }>; legacy?: Record<string, string> };
    for (const [route, pin] of Object.entries(pinned.routes)) {
      expect(toAnthropicVertexModelId(pin.alias), `route ${route}`).toBe(pin.resolved);
    }
    for (const [alias, resolved] of Object.entries(pinned.legacy ?? {})) {
      expect(toAnthropicVertexModelId(alias)).toBe(resolved);
    }
  });

  // COACH-3: every route decision now executes selectProvider — provider
  // eligibility (region / no-training / retention) is enforced fail-closed.
  it("fails closed with policy_denied when the configured Vertex region violates the EU route policy", () => {
    // B-PROV-03: a Claude route's region comes from VERTEX_CLAUDE_LOCATION,
    // a Gemini route's from VERTEX_LOCATION — both set non-EU here.
    const config = createTestConfig({ vertexLocation: "us-central1", vertexClaudeLocation: "us-east5" });
    for (const route of ["coach_high_stakes", "analysis_structured"] as ModelRoute[]) {
      expect(() => routeDecisionFor(config, route)).toThrow(AiProviderError);
      try {
        routeDecisionFor(config, route);
      } catch (error) {
        expect((error as AiProviderError).code).toBe("policy_denied");
      }
      expect(() => modelForRoute(config, route)).toThrow(/No eligible provider/i);
    }
  });

  // B-PROV-03: the Claude candidate declares the region its calls go to.
  it("a Claude route's candidate region is the Claude location (`eu` by default) and passes the prod policy", () => {
    const prod = createTestConfig({ arborEnv: "prod" });
    expect(structuredTextCandidateFor(prod, "coach_high_stakes").ref).toMatchObject({ provider: "vertex_claude", region: "eu" });
    expect(routeDecisionFor(prod, "coach_high_stakes")).toMatchObject({ provider: "vertex_claude", model: "claude-sonnet-5@anthropic" });
    // Gemini routes keep VERTEX_LOCATION: a non-EU VERTEX_LOCATION denies them, never the Claude route.
    const split = createTestConfig({ arborEnv: "prod", vertexLocation: "us-central1" });
    expect(structuredTextCandidateFor(split, "coach_high_stakes").ref.region).toBe("eu");
    expect(structuredTextCandidateFor(split, "analysis_structured").ref.region).toBe("us");
    expect(() => routeDecisionFor(split, "analysis_structured")).toThrow(AiProviderError);
    expect(routeDecisionFor(split, "coach_high_stakes").provider).toBe("vertex_claude");
    // A regional EU Claude location also passes.
    expect(structuredTextCandidateFor(createTestConfig({ arborEnv: "prod", vertexClaudeLocation: "europe-west4" }), "coach_high_stakes").ref.region).toBe("eu");
  });

  it("keeps the EU Vertex config and the local gemini_dev config eligible (behavior unchanged)", () => {
    expect(modelForRoute(createTestConfig(), "coach_high_stakes")).toBe("claude-sonnet-5@anthropic");
    expect(modelForRoute(createTestConfig({ modelProvider: "gemini_dev" }), "coach_high_stakes")).toBe("gemini-2.5-flash");
  });

  it("denies the region-less gemini_dev provider in prod (EU-only policy)", () => {
    const config = createTestConfig({ modelProvider: "gemini_dev", arborEnv: "prod" });
    expect(() => routeDecisionFor(config, "creative_low_risk")).toThrow(AiProviderError);
  });

  it("uses a Gemini model for image requests even when the route normally maps to Claude", () => {
    const config = createTestConfig({
      vertexModelChat: "claude-sonnet-5@anthropic",
      vertexModelAnalysis: "gemini-2.5-pro",
    });

    expect(modelForGeminiRequest(config, "coach_high_stakes", [{ data: "QUJD", mimeType: "image/png" }]))
      .toBe("gemini-2.5-pro");
  });

  it("the Claude-to-Gemini image fallback is a new eligibility decision (B-AIOPS-08 gap 5)", () => {
    const image = [{ data: "QUJD", mimeType: "image/png" }];
    const eu = createTestConfig({
      arborEnv: "prod",
      vertexModelChat: "claude-sonnet-5@anthropic",
      vertexModelAnalysis: "gemini-2.5-pro",
      vertexLocation: "europe-west3",
    });
    expect(modelForGeminiRequest(eu, "coach_high_stakes", image)).toBe("gemini-2.5-pro");
    // No image: the route model, and no second decision.
    expect(modelForGeminiRequest(eu, "coach_high_stakes")).toBe("claude-sonnet-5@anthropic");
    // Claude stays in EU; the Gemini model follows VERTEX_LOCATION and is denied.
    const us = createTestConfig({
      arborEnv: "prod",
      vertexModelChat: "claude-sonnet-5@anthropic",
      vertexModelAnalysis: "gemini-2.5-pro",
      vertexLocation: "us-central1",
    });
    expect(() => modelForGeminiRequest(us, "coach_high_stakes", image)).toThrow(AiProviderError);
    try {
      modelForGeminiRequest(us, "coach_high_stakes", image);
    } catch (error) {
      expect((error as AiProviderError).code).toBe("policy_denied");
    }
  });
});

// B-PROV-07: the candidate list + entitlement weights never move production:
// with the env defaults (no AI_CANDIDATES_*), every route's prod selection IS
// the resolved id pinned in evals/pinned-models.json — for every entitlement.
describe("B-PROV-07 · prod default selection equals evals/pinned-models.json", () => {
  const KEYS = [
    "ARBOR_ENV", "MODEL_PROVIDER", "MEMORY_ADAPTER", "ENABLE_LOCAL_MEMORY_ADAPTER", "GCP_PROJECT_ID", "FIREBASE_PROJECT_ID",
    "GCP_REGION", "VERTEX_LOCATION", "VERTEX_CLAUDE_LOCATION", "VERTEX_MODEL_CHAT", "VERTEX_MODEL_STORY", "VERTEX_MODEL_ANALYSIS", "VERTEX_MODEL_HANDOFF",
    "AI_CANDIDATES_COACH_HIGH_STAKES", "AI_CANDIDATES_CREATIVE_LOW_RISK", "AI_CANDIDATES_ANALYSIS_STRUCTURED", "AI_CANDIDATES_HANDOFF_STRUCTURED",
  ];
  let saved: Record<string, string | undefined> = {};
  beforeEach(() => {
    saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
    for (const k of KEYS) delete process.env[k];
    process.env.ARBOR_ENV = "prod";
    process.env.MEMORY_ADAPTER = "firestore";
    process.env.ENABLE_LOCAL_MEMORY_ADAPTER = "false";
    process.env.GCP_PROJECT_ID = "arbor-test";
    process.env.FIREBASE_PROJECT_ID = "arbor-test";
  });
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("every ModelRoute: provider + resolved id match the pin, unweighted, free and paid", async () => {
    const { loadConfig } = await import("../config/env.js");
    const pinned = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "..", "..", "..", "evals", "pinned-models.json"), "utf8"),
    ) as { routes: Record<string, { provider: string; alias: string; resolved: string }> };
    const config = loadConfig();
    const routes: ModelRoute[] = ["coach_high_stakes", "creative_low_risk", "analysis_structured", "handoff_structured"];
    for (const route of routes) {
      const pin = pinned.routes[route];
      expect(pin, `pin for ${route}`).toBeDefined();
      for (const entitlement of [undefined, "free", "paid"] as const) {
        const decision = routeDecisionFor(config, route, entitlement);
        expect(decision.provider, `${route} ${entitlement ?? "none"}`).toBe(pin.provider);
        expect(decision.model, `${route} ${entitlement ?? "none"}`).toBe(pin.alias);
        expect(toAnthropicVertexModelId(decision.model), `${route} ${entitlement ?? "none"}`).toBe(pin.resolved);
      }
    }
  });
});

// AIR-3: fast-path routes stop paying default dynamic-thinking latency.
describe("per-route Gemini thinking budget (AIR-3)", () => {
  it("turns thinking OFF for analysis_structured on 2.5 Flash (covers /extract-log, /voice streamText, /digest, Today's Focus)", () => {
    expect(thinkingConfigForRoute("analysis_structured", "gemini-2.5-flash")).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfigForRoute("analysis_structured", "gemini-2.5-flash-lite")).toEqual({ thinkingBudget: 0 });
    // B-GA-27: the 3.x Flash line is switched by thinkingLevel — 3.5 Flash rejects a
    // budget with a document + responseSchema (400); 3.8 Flash rejects MINIMAL.
    expect(thinkingConfigForRoute("analysis_structured", "gemini-3.5-flash")).toEqual({ thinkingLevel: "MINIMAL" });
    expect(thinkingConfigForRoute("analysis_structured", "gemini-3.8-flash")).toEqual({ thinkingLevel: "LOW" });
    expect(thinkingConfigForRoute("coach_high_stakes", "gemini-3.5-flash")).toBeUndefined();
  });

  it("keeps the model default (dynamic thinking) for coach and creative routes", () => {
    expect(thinkingConfigForRoute("coach_high_stakes", "gemini-2.5-flash")).toBeUndefined();
    expect(thinkingConfigForRoute("creative_low_risk", "gemini-2.5-flash")).toBeUndefined();
    expect(thinkingConfigForRoute("handoff_structured", "gemini-2.5-flash")).toBeUndefined();
  });

  it("never sends a zero budget to models that reject it (2.5 Pro min 128; non-2.5 models reject the field)", () => {
    expect(thinkingConfigForRoute("analysis_structured", "gemini-2.5-pro")).toBeUndefined();
    expect(thinkingConfigForRoute("analysis_structured", "gemini-2.0-flash")).toBeUndefined();
    expect(thinkingConfigForRoute("analysis_structured", "claude-sonnet-5@anthropic")).toBeUndefined();
    expect(thinkingConfigForRoute("analysis_structured", "gemini-2.5-flash-image")).toBeUndefined();
  });
});


describe("production provider identity", () => {
  it("reports the actual Gemini coach provider when the production model is Gemini", () => {
    expect(routeDecisionFor(createTestConfig({ vertexModelChat: "gemini-2.5-flash" }), "coach_high_stakes").provider).toBe("vertex_gemini");
  });
  it("keeps image generation on regional Vertex even when a Live API key exists", async () => {
    const image = { data: "c3ludGhldGlj", mimeType: "image/png" };
    const vertex = vi.spyOn(VertexGeminiProvider.prototype, "generateImage").mockResolvedValue(image);
    const developer = vi.spyOn(GeminiDevProvider.prototype, "generateImage").mockRejectedValue(new Error("quota exhausted"));
    try {
      const options = { prompt: "A synthetic fox illustration", eligibility: { capability: "image_generation" as const, audience: "child" as const, dataClasses: ["child_profile"] as const } };
      await expect(new VertexModelProvider(createTestConfig()).generateImage(options)).resolves.toEqual(image);
      expect(vertex).toHaveBeenCalledWith(options);
      expect(developer).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); }
  });
});
