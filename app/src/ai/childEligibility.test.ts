/**
 * B-AIOPS-08 gaps 1 and 2, closed 24 Nov 2026.
 * Guy approved the existing EU Vertex Gemini processor (no training, retention 0)
 * for child-audience text, child images (including /chat and /vision) and
 * image generation. Every route production serves on that processor stays
 * eligible. A non-EU location, Claude, AI Studio, and child voice fail closed.
 * Whisper and Soapbox stay undeclared.
 *
 * Guy 2 Dec 2026 child_voice approval, clip coach only: the same EU Vertex
 * Gemini processor admits `child_voice` for the single capability
 * "clip_coach" (POST /api/speech/clip-coach, the parent's 2-minute play clip).
 * Every other capability that carries child voice still fails closed; the
 * negative controls below prove it.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createTestConfig } from "../testConfig.js";
import { AiProviderError, type AiAudience, type AiCapability, type AiDataClass } from "./capabilities/contracts.js";
import { buildCandidate, imageCandidateFor } from "./capabilities/candidates.js";
import { routePolicyFor, selectProvider } from "./capabilities/policy.js";
import { GeminiDevProvider, VertexGeminiProvider, routeDecisionFor, type CallEligibility, type ModelRoute } from "./modelRouter.js";

const PINNED = JSON.parse(readFileSync(new URL("../../../evals/pinned-models.json", import.meta.url), "utf8"));

const prod = createTestConfig({
  arborEnv: "prod",
  modelProvider: "vertex",
  vertexLocation: PINNED.production.VERTEX_LOCATION,
  vertexModelChat: PINNED.production.VERTEX_MODEL_CHAT,
  vertexModelStory: PINNED.routes.creative_low_risk.resolved,
  vertexModelAnalysis: PINNED.routes.analysis_structured.resolved,
  vertexModelHandoff: PINNED.routes.handoff_structured.resolved,
  vertexModelImage: PINNED.routes.image_generation.resolved,
  vertexImageRegions: ["europe-west4", "europe-west1", "europe-west3"],
});

const ask = (capability: AiCapability, audience: AiAudience, dataClasses: readonly AiDataClass[]): CallEligibility =>
  ({ capability, audience, dataClasses });

const servedText: { name: string; route: ModelRoute; eligibility: CallEligibility }[] = [
  { name: "POST /chat", route: "coach_high_stakes", eligibility: ask("text_stream", "parent", ["account", "child_profile", "child_image"]) },
  { name: "POST /council", route: "coach_high_stakes", eligibility: ask("text_stream", "parent", ["account", "child_profile"]) },
  { name: "POST /voice", route: "analysis_structured", eligibility: ask("text_stream", "parent", ["account", "child_profile"]) },
  { name: "POST /extract-log", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["account", "child_profile"]) },
  { name: "POST /describe-child", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
  { name: "POST /family-plan/extract", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
  { name: "POST /conversation/proposals", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["account", "child_profile"]) },
  { name: "POST /todays-focus", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
  { name: "POST /explain", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
  { name: "POST /vision", route: "analysis_structured", eligibility: ask("vision_understanding", "parent", ["child_image"]) },
  { name: "POST /generate-plan", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
  { name: "POST /analyze-behavior", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["account", "child_profile"]) },
  { name: "POST /generate-handoff", route: "handoff_structured", eligibility: ask("structured_text", "professional", ["child_profile"]) },
  { name: "POST /digest", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
  { name: "POST /generate-adventure", route: "creative_low_risk", eligibility: ask("structured_text", "child", ["child_profile"]) },
  { name: "POST /generate-hero-journey", route: "creative_low_risk", eligibility: ask("structured_text", "child", ["child_profile"]) },
  { name: "POST /generate-bedtime-story", route: "creative_low_risk", eligibility: ask("structured_text", "child", ["child_profile"]) },
  { name: "services/council.ts", route: "creative_low_risk", eligibility: ask("structured_text", "parent", ["account", "child_profile"]) },
  { name: "safety/outputScreen.ts", route: "analysis_structured", eligibility: ask("structured_text", "internal", ["account", "child_profile"]) },
  { name: "server/plans.ts", route: "analysis_structured", eligibility: ask("structured_text", "parent", ["child_profile"]) },
];

const servedImages: { name: string; eligibility: CallEligibility }[] = [
  { name: "POST /generate-scene", eligibility: ask("image_generation", "child", ["child_profile"]) },
  { name: "POST /generate-comic", eligibility: ask("image_generation", "child", ["child_profile"]) },
  { name: "POST /generate-avatar", eligibility: ask("image_generation", "child", ["child_image"]) },
  { name: "POST /hero-pose", eligibility: ask("image_generation", "child", ["child_profile", "child_image"]) },
  { name: "plan plates", eligibility: ask("image_generation", "internal", ["public"]) },
];

const childStory = ask("structured_text", "child", ["child_profile"]);
const childVoice = ask("speech_recognition", "child", ["child_voice"]);
// Guy 2 Dec 2026 child_voice approval, clip coach only: the clip coach's true request.
const clipCoach = ask("clip_coach", "parent", ["child_voice", "child_profile"]);

describe("B-AIOPS-08 — production routes stay eligible on EU Vertex Gemini", () => {
  it("every text and vision route production serves selects vertex_gemini", () => {
    for (const row of servedText) {
      expect(routeDecisionFor(prod, row.route, row.eligibility), row.name).toMatchObject({
        provider: "vertex_gemini",
        model: row.route === "coach_high_stakes" ? PINNED.production.VERTEX_MODEL_CHAT : PINNED.routes[row.route].resolved,
      });
    }
  });

  it("every image route production serves selects the EU image model", () => {
    for (const row of servedImages) {
      const decision = selectProvider(
        { capability: "image_generation", route: "creative_low_risk", audience: row.eligibility.audience, locale: "en", dataClasses: row.eligibility.dataClasses, risk: "low" },
        routePolicyFor(prod),
        [imageCandidateFor(prod, "europe-west4")],
      );
      expect(decision.selected.ref, row.name).toMatchObject({ provider: "vertex_gemini", model: PINNED.routes.image_generation.resolved, region: "eu" });
    }
  });

  it("a real Gemini call with the child story request reaches the client, and a call with no request does not", async () => {
    const factory = vi.fn(async () => ({
      getGenerativeModel: () => ({
        generateContent: async () => ({ response: { candidates: [{ content: { parts: [{ text: "{\"ok\":true}" }] } }] } }),
      }),
    }));
    const provider = new VertexGeminiProvider(prod, factory);
    await expect(provider.generateJson({ route: "creative_low_risk", prompt: "synthetic", eligibility: childStory })).resolves.toEqual({ ok: true });
    expect(factory).toHaveBeenCalled();
    factory.mockClear();
    await expect(provider.generateJson({ route: "creative_low_risk", prompt: "synthetic" })).rejects.toMatchObject({ code: "policy_denied" });
    expect(factory).not.toHaveBeenCalled();
  });
});

describe("B-AIOPS-08 — undeclared processors and child voice fail closed", () => {
  it("a non-EU Vertex location denies child text and image generation before a client is built", async () => {
    const us = createTestConfig({ ...prod, vertexLocation: "us-central1", vertexImageRegions: ["us-central1"] });
    expect(() => routeDecisionFor(us, "creative_low_risk", childStory)).toThrow(AiProviderError);
    expect(() => selectProvider(
      { capability: "image_generation", route: "creative_low_risk", audience: "child", locale: "en", dataClasses: ["child_profile"], risk: "low" },
      routePolicyFor(us),
      [imageCandidateFor(us, "us-central1")],
    )).toThrow(AiProviderError);
    const factory = vi.fn();
    const provider = new VertexGeminiProvider(us, factory);
    await expect(provider.generateImage({
      prompt: "synthetic",
      eligibility: ask("image_generation", "child", ["child_profile"]),
    })).rejects.toMatchObject({ code: "policy_denied" });
    expect(factory).not.toHaveBeenCalled();
  });

  it("Claude and AI Studio are not the approved child or image processor", async () => {
    const claude = createTestConfig({ ...prod, vertexModelChat: "claude-sonnet-5@anthropic", vertexModelStory: "claude-sonnet-5@anthropic" });
    expect(routeDecisionFor(claude, "coach_high_stakes", ask("structured_text", "parent", ["child_profile"])).provider).toBe("vertex_claude");
    expect(() => routeDecisionFor(claude, "creative_low_risk", childStory)).toThrow(AiProviderError);
    expect(() => routeDecisionFor(claude, "coach_high_stakes", ask("text_stream", "parent", ["account", "child_profile", "child_image"]))).toThrow(AiProviderError);
    expect(() => routeDecisionFor(claude, "coach_high_stakes", ask("vision_understanding", "parent", ["child_image"]))).toThrow(AiProviderError);

    const studio = createTestConfig({ modelProvider: "gemini_dev", geminiApiKey: "synthetic" });
    expect(() => routeDecisionFor(studio, "creative_low_risk", childStory)).toThrow(AiProviderError);
    await expect(new GeminiDevProvider(studio).generateImage({
      prompt: "synthetic",
      eligibility: ask("image_generation", "child", ["child_profile"]),
    })).rejects.toMatchObject({ code: "policy_denied" });
    expect(buildCandidate(studio, "gemini_dev", studio.geminiImageModel).capabilities).not.toContain("image_generation");
  });

  it("child voice is not approved outside the clip coach, and Whisper and Soapbox stay without a decision", () => {
    // Guy 2 Dec 2026 child_voice approval, clip coach only: speech_recognition
    // (the child ASR path) keeps failing closed.
    expect(() => routeDecisionFor(prod, "analysis_structured", childVoice)).toThrow(AiProviderError);
    try {
      routeDecisionFor(prod, "analysis_structured", childVoice);
    } catch (error) {
      expect((error as AiProviderError).code).toBe("policy_denied");
    }
    const asr = readFileSync(new URL("../server/childAsr.ts", import.meta.url), "utf8");
    const whisper = asr.slice(asr.indexOf("async function scoreWhisper"), asr.indexOf("async function scoreSoapbox"));
    const soapbox = asr.slice(asr.indexOf("async function scoreSoapbox"), asr.indexOf("async function scoreGemini"));
    expect(whisper).not.toContain("selectProvider");
    expect(soapbox).not.toContain("selectProvider");
    expect(asr).toContain('capability: "speech_recognition"');
    expect(asr).toContain('dataClasses: ["child_voice"]');
  });
});

describe("H18 — Guy 2 Dec 2026 child_voice approval, clip coach only", () => {
  it("the clip coach's true request selects the EU Vertex Gemini analysis model", () => {
    expect(routeDecisionFor(prod, "analysis_structured", clipCoach)).toMatchObject({ provider: "vertex_gemini", model: PINNED.routes.analysis_structured.resolved });
    expect(buildCandidate(prod, "vertex_gemini", "gemini-3.5-flash").dataClassScopes).toEqual({ child_voice: ["clip_coach"] });
  });

  it("negative control: child_voice under every other capability is policy_denied on the same processor", () => {
    const others: AiCapability[] = ["structured_text", "text_stream", "realtime_audio", "speech_recognition", "speech_synthesis", "vision_understanding", "image_generation"];
    for (const capability of others) {
      for (const audience of ["parent", "child"] as const) {
        let code: string | undefined;
        try { routeDecisionFor(prod, "analysis_structured", ask(capability, audience, ["child_voice"])); } catch (error) { code = (error as AiProviderError).code; }
        expect(code, `${capability}/${audience}`).toBe("policy_denied");
      }
    }
    // The image candidate never admits child voice either.
    expect(() => selectProvider(
      { capability: "image_generation", route: "creative_low_risk", audience: "child", locale: "en", dataClasses: ["child_voice"], risk: "low" },
      routePolicyFor(prod), [imageCandidateFor(prod, "europe-west4")],
    )).toThrow(AiProviderError);
  });

  it("negative control: the scope is what holds — strip it and structured_text with child_voice would pass", () => {
    const candidate = buildCandidate(prod, "vertex_gemini", PINNED.routes.analysis_structured.resolved);
    const request = { capability: "structured_text" as const, route: "analysis_structured" as const, audience: "parent" as const, locale: "en" as const, dataClasses: ["child_voice"] as const, risk: "moderate" as const };
    expect(() => selectProvider(request, routePolicyFor(prod), [candidate])).toThrow(AiProviderError);
    const unscoped = { ...candidate, dataClassScopes: undefined };
    expect(selectProvider(request, routePolicyFor(prod), [unscoped]).selected.ref.provider).toBe("vertex_gemini");
  });

  it("Claude, AI Studio, the fixtures and a non-EU location are not the clip coach's processor", async () => {
    const claude = createTestConfig({ ...prod, vertexModelAnalysis: "claude-sonnet-5@anthropic" });
    expect(() => routeDecisionFor(claude, "analysis_structured", clipCoach)).toThrow(AiProviderError);
    const studio = createTestConfig({ modelProvider: "gemini_dev", geminiApiKey: "synthetic" });
    expect(() => routeDecisionFor(studio, "analysis_structured", clipCoach)).toThrow(AiProviderError);
    expect(buildCandidate(studio, "gemini_dev", studio.geminiModel).capabilities).not.toContain("clip_coach");
    expect(buildCandidate(createTestConfig({ modelProvider: "mock" }), "mock", "mock-fixtures").dataClasses).not.toContain("child_voice");
    const us = createTestConfig({ ...prod, vertexLocation: "us-central1" });
    expect(() => routeDecisionFor(us, "analysis_structured", clipCoach)).toThrow(AiProviderError);
    // A real Gemini call carrying the clip on a non-EU location never builds a client.
    const factory = vi.fn();
    await expect(new VertexGeminiProvider(us, factory).generateJson({ route: "analysis_structured", prompt: "synthetic", eligibility: clipCoach, images: [{ data: "AAAA", mimeType: "audio/webm" }] })).rejects.toMatchObject({ code: "policy_denied" });
    expect(factory).not.toHaveBeenCalled();
  });
});
