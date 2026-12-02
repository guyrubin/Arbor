import { GoogleAuth } from "google-auth-library";
import type { ArborConfig } from "../config/env.js";
import type { ModelProvider } from "../ai/modelRouter.js";
import { providerRegion, routePolicyFor, selectProvider, type ProviderCandidate } from "../ai/capabilities/policy.js";
import type { AiDataClass, CapabilityAdapter, CapabilityRequest } from "../ai/capabilities/contracts.js";
import type { CapabilityRegistry } from "../ai/capabilities/registry.js";
import { screenModelOutput, screenModelOutputLexical, type OutputScreenVerdict } from "../safety/outputScreen.js";
import { logger } from "./logger.js";
import { recordTtsUsage } from "../ai/ttsUsage.js";
import { chirpVoiceFor } from "../lib/arborVoices.js";

/**
 * Neural text-to-speech seam (Epic A) — synthesizes screened app text (story /
 * coach narration) into natural speech. A pluggable
 * provider seam mirroring `server/childAsr.ts`, default-OFF so the browser
 * `SpeechSynthesis` floor (lib/voice.ts) remains the shipped default until this is
 * deliberately enabled:
 *   - "google": Google Cloud Text-to-Speech on the SAME GCP project via ADC — no
 *               new vendor, secret, or DPA (reuses google-auth-library + the
 *               cloud-platform scope the runtime already has).
 *   - "none":   not configured → callers use the on-device browser voice.
 *
 * `synthesizeSpeech` is the provider-only primitive. The public API is a safety
 * boundary because authenticated clients can submit arbitrary text, so callers
 * must use `screenAndSynthesizeSpeech` to screen immediately before synthesis.
 *
 * COPPA: TTS is OUTPUT-only and transient — no audio is persisted. The text
 * can name the child (a coach reply or a kid read-aloud line), so the
 * eligibility request declares `account` and `child_profile`. It adds no new
 * consent purpose. `voice_processing` continues to gate inbound CHILD voice only.
 */

export type TtsLang = "en" | "he";
export interface TtsInput {
  text: string;
  lang: TtsLang;
  /** H32: the parent's voice (Settings › On your phone), allow-listed in
   *  lib/arborVoices.ts; absent or unknown = the configured voice (Sulafat). */
  voice?: string;
}
export interface TtsResult {
  audio: string; // base64, no `data:` prefix
  mimeType: string;
}

export class NotConfiguredError extends Error {
  constructor(message = "Neural TTS provider is not configured") {
    super(message);
    this.name = "NotConfiguredError";
  }
}

export class UnsafeTtsOutputError extends Error {
  constructor(public readonly verdict: OutputScreenVerdict) { super("Text-to-speech output was blocked by Arbor's safety policy."); this.name = "UnsafeTtsOutputError"; }
}

/** True when neural TTS is enabled (and not hard-killed). */
export const ttsConfigured = (config: ArborConfig): boolean =>
  !config.ttsDisabled && config.ttsProvider === "google";

const LANGUAGE_CODE: Record<TtsLang, string> = { en: "en-US", he: "he-IL" };

// Cached ADC client; google-auth-library refreshes the access token internally.
let auth: GoogleAuth | null = null;
const getAuth = (): GoogleAuth => {
  if (!auth) auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
  return auth;
};

/**
 * The Cloud TTS host the read-aloud call goes to, and the region it declares.
 * 15 Nov 2026 (caller-inventory gap 6): with an EU Vertex location the call
 * goes to the EU regional endpoint, so the words (coach replies and kid
 * read-aloud can name the child) are processed where the policy says. Both
 * pinned Chirp 3 HD Sulafat voices (en-US, he-IL) were synthesized on it that
 * day, at the latency of the global endpoint. An unset or "global" location
 * calls the global endpoint and declares "global". Any other location (us,
 * other) keeps its own declared region, which the route policy denies before
 * a call is made (COACH-3, unchanged).
 */
export const ttsEndpointFor = (config: Pick<ArborConfig, "vertexLocation">): { host: string; region: string } => {
  const region = providerRegion(config.vertexLocation);
  return region === "eu"
    ? { host: "https://eu-texttospeech.googleapis.com", region }
    : { host: "https://texttospeech.googleapis.com", region };
};

/** Google Cloud Text-to-Speech `text:synthesize` (stable v1). Returns base64 MP3. */
async function synthesizeGoogle(config: ArborConfig, input: TtsInput): Promise<TtsResult> {
  const client = await getAuth().getClient();
  const accessToken = await client.getAccessToken();
  const token = typeof accessToken === "string" ? accessToken : accessToken?.token;
  if (!token) throw new Error("Could not obtain an ADC access token for Cloud Text-to-Speech.");

  const languageCode = LANGUAGE_CODE[input.lang] ?? LANGUAGE_CODE.en;
  const voiceName = chirpVoiceFor(input.lang === "he" ? config.ttsVoiceHe : config.ttsVoiceEn, input.voice);

  const startedAt = Date.now();
  const res = await fetch(`${ttsEndpointFor(config).host}/v1/text:synthesize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(config.gcpProjectId ? { "x-goog-user-project": config.gcpProjectId } : {}) },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      input: { text: input.text },
      voice: { languageCode, ...(voiceName ? { name: voiceName } : {}) },
      audioConfig: { audioEncoding: "MP3" },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Cloud TTS synthesize failed (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const json = (await res.json()) as { audioContent?: string };
  const audio = String(json.audioContent ?? "");
  if (!audio) throw new Error("Cloud TTS returned no audioContent.");

  // Unicode code points, including whitespace; never treat UTF-8 bytes as chars.
  const characters = Array.from(input.text).length;
  recordTtsUsage(voiceName, input.lang, characters, Date.now() - startedAt);
  // Keep the existing synthesis audit event as well as the shared cost rollup.
  try {
    logger.info("tts.synthesis", { provider: "google", lang: input.lang, voice: voiceName || languageCode, chars: characters });
  } catch {
    /* telemetry must never break synthesis */
  }
  return { audio, mimeType: "audio/mpeg" };
}

/** What read-aloud can carry. Coach replies and kid lines can name the child,
 *  so every synthesis is checked as account + child_profile, not as public. */
export const ttsDataClasses = ["account", "child_profile"] as const satisfies readonly AiDataClass[];

/** COACH-3: the speech_synthesis provider candidate the current config yields.
 *  Its declared residency is the region of the endpoint the call really uses.
 *  It admits the classes the call really carries. Omitting child_profile makes
 *  selectProvider deny the request (fail closed) before any audio call. */
export const ttsCandidateFor = (config: ArborConfig): ProviderCandidate => ({
  ref: { provider: "google", model: "cloud-tts-v1", region: ttsEndpointFor(config).region },
  capabilities: ["speech_synthesis"],
  audiences: ["parent", "child"],
  dataClasses: ["public", ...ttsDataClasses],
  trainsOnCustomerData: false,
  retentionDays: 0,
  score: { quality: 3, safety: 3, reliability: 3, latencyFitness: 3, costFitness: 3 },
});

/** The capability request every speech_synthesis dispatch carries. */
export const ttsCapabilityRequest = (lang: TtsLang): CapabilityRequest<"speech_synthesis"> => ({
  capability: "speech_synthesis",
  route: "creative_low_risk",
  audience: "parent",
  locale: lang,
  dataClasses: [...ttsDataClasses],
  risk: "low",
});

/** Synthesize already-screened text. Throws NotConfiguredError when disabled/off,
 *  and AiProviderError("policy_denied") when the configured provider violates
 *  the route policy (COACH-3 — fail closed: a non-EU region in prod, or a
 *  candidate that does not admit account and child_profile). */
export async function synthesizeSpeech(config: ArborConfig, input: TtsInput): Promise<TtsResult> {
  if (!ttsConfigured(config)) throw new NotConfiguredError();
  const decision = selectProvider(ttsCapabilityRequest(input.lang), routePolicyFor(config), [ttsCandidateFor(config)]);
  switch (decision.selected.ref.provider) {
    case "google":
      return synthesizeGoogle(config, input);
    default:
      throw new NotConfiguredError();
  }
}

/**
 * AIR-8: the speech_synthesis adapter registered into the boot-time
 * CapabilityRegistry (createApp.buildCapabilityRegistry). The adapter is NOT
 * an unscreened synthesizeSpeech handle: its execute runs the synchronous
 * lexical safety floor unconditionally before any provider call, so no route
 * that resolves the registry can synthesize lexically-unsafe text. The full
 * model re-screen remains in `screenAndSynthesizeSpeech` (the public trust
 * boundary); the only caller allowed to reach the adapter without it is the
 * /api/tts HMAC-token path, whose 'already-screened' provenance is proven
 * cryptographically (server/ttsToken.ts), never client-asserted.
 */
export const createTtsCapabilityAdapter = (config: ArborConfig): CapabilityAdapter<"speech_synthesis", TtsInput, TtsResult> => ({
  capability: "speech_synthesis",
  provider: ttsCandidateFor(config).ref,
  execute: async (input, request) => {
    const lexical = screenModelOutputLexical(input.text);
    if (lexical.flagged) throw new UnsafeTtsOutputError(lexical);
    const declared = ttsCapabilityRequest(input.lang);
    // A caller that names fewer classes still carries the declared ones.
    // A caller that names an extra class is denied unless the candidate admits it.
    selectProvider(
      { ...declared, dataClasses: [...new Set<AiDataClass>([...declared.dataClasses, ...request.dataClasses])] },
      routePolicyFor(config),
      [ttsCandidateFor(config)],
    );
    return synthesizeSpeech(config, input);
  },
});

/**
 * AIR-8: registry dispatch — the production /api/tts path resolves synthesis
 * through `registry.get("speech_synthesis", provider).execute(...)` instead of
 * calling the provider function directly. Fails closed: a registry without the
 * adapter throws AiProviderError("not_configured") from `registry.get`, and a
 * disabled/killed TTS config throws NotConfiguredError before any lookup.
 */
export async function dispatchSpeechSynthesis(registry: CapabilityRegistry, config: ArborConfig, input: TtsInput): Promise<TtsResult> {
  if (!ttsConfigured(config)) throw new NotConfiguredError();
  const candidate = ttsCandidateFor(config);
  const adapter = registry.get<"speech_synthesis", TtsInput, TtsResult>("speech_synthesis", candidate.ref.provider);
  return adapter.execute(input, ttsCapabilityRequest(input.lang));
}

/** Public TTS trust boundary: caller-provided text is screened immediately
 *  before synthesis. When a CapabilityRegistry is supplied (production), the
 *  post-screen synthesis resolves through the registry dispatch seam (AIR-8). */
export async function screenAndSynthesizeSpeech(config: ArborConfig, modelProvider: ModelProvider, input: TtsInput, registry?: CapabilityRegistry): Promise<TtsResult> {
  const verdict = await screenModelOutput(modelProvider, input.text);
  if (verdict.flagged) throw new UnsafeTtsOutputError(verdict);
  return registry ? dispatchSpeechSynthesis(registry, config, input) : synthesizeSpeech(config, input);
}
