/**
 * B-SHELL-40 — the server half of "the spoken describe question", for the
 * release smoke (scripts/ai-production-smoke.mts) against a disposable
 * synthetic account. Per language (EN, HE):
 *  1. POST /api/describe-child with a synthetic opening answer, exactly as the
 *     "Tell Arbor about {name}" conversation sends it, and require the one
 *     follow-up question with its language and screened-sentence token;
 *  2. POST /api/tts with that exact question, language and token — the call
 *     the client makes once after a mic answer — and require real MP3 audio
 *     from the server voice (the device voice is client-side and never
 *     reaches this route).
 * One /api/tts call per question, as the client makes. Synthetic text only.
 *
 * Dry run (no production, no account): against a local server, e.g.
 *   MODEL_PROVIDER=mock PORT=4871 npx tsx server.ts
 *   npx tsx scripts/describe-voice-smoke.mts --base http://localhost:4871
 * A mock server has no neural voice, so its TTS rows fail with 503: that is
 * the check reporting honestly, not a fault in it.
 */
import { pathToFileURL } from "node:url";

type Call = (route: string, body?: unknown) => Promise<{ status: number; ms: number; data: any }>;
type Check = (name: string, ok: boolean, details?: Record<string, unknown>) => void;

/** Synthetic opening answers (no real family): long enough to invite one follow-up. */
export const DESCRIBE_OPENINGS = {
  en: "Noa loves building tall towers with blocks and gets upset when it is time to leave the playground.",
  he: "נועה אוהבת לבנות מגדלים גבוהים מקוביות, וקשה לה כשצריך לעזוב את גן השעשועים.",
} as const;

const TOKEN_SHAPE = /^\d{13}\.[a-f0-9]{64}$/;
/** At Cloud TTS's default MP3 rate (32 kbit/s) 4 KB is ~1 s: a spoken question, not a stub. */
export const MIN_QUESTION_AUDIO_BYTES = 4096;

/** The voice route releases one screened sentence per delta. Metadata,
 * diagnostics and failed streams must not count as remembered context. */
export function screenedVoiceContinuity(stream: string): boolean {
  let text = "";
  let done = false;
  try {
    for (const block of stream.split(/\r?\n\r?\n/)) {
      if (!block.trim() || block.startsWith(":")) continue;
      const event = /^event: *([^\r\n]+)/m.exec(block)?.[1];
      const data = JSON.parse(/^data: *(.+)$/m.exec(block)?.[1] ?? "");
      if (done || event === "error") return false;
      if (event === "done") {
        // /voice reports a crisis as done.escalation. A previous screened
        // sentence must never turn a stopped reply into a continuity pass.
        if (!data || typeof data !== "object" || Array.isArray(data)
            || data.outputBlocked || data.escalation || data.escalationRequired) return false;
        done = true;
      }
      if (event === "delta") {
        if (typeof data.text !== "string" || data.tts?.text !== data.text.trim() || !TOKEN_SHAPE.test(data.tts.token)) return false;
        text += data.text;
      }
    }
    return done && /\bshoes?\b/i.test(text);
  } catch { return false; }
}

/** MP3: an ID3 tag or an MPEG audio frame sync at the start. */
export function looksLikeMp3(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}

export async function describeVoiceRows(call: Call, check: Check, childProfile: Record<string, unknown>): Promise<void> {
  for (const language of ["en", "he"] as const) {
    const draft = await call("describe-child", { text: DESCRIBE_OPENINGS[language], childProfile, language, keptItems: [] });
    const question = typeof draft.data?.nextQuestion === "string" ? draft.data.nextQuestion.trim() : "";
    const token = draft.data?.nextQuestionToken;
    const valid = draft.status === 200 && draft.ms < 25000 && !!question && draft.data.nextQuestionLang === language
      && typeof token === "string" && TOKEN_SHAPE.test(token);
    check(`Describe follow-up question ${language}`, valid,
      { status: draft.status, ms: draft.ms, chars: question.length, lang: draft.data?.nextQuestionLang, token: typeof token === "string" && TOKEN_SHAPE.test(token) });
    if (!valid) continue;
    // Exactly the client's call (lib/naturalVoice primeNaturalAudio → requestTtsAudio).
    const speech = await call("tts", { text: question, language, screenedToken: token });
    const b64 = typeof speech.data?.audio === "string" ? speech.data.audio : "";
    const bytes = b64 ? Buffer.from(b64, "base64") : Buffer.alloc(0);
    check(`Describe question read aloud ${language}`, speech.status === 200 && speech.data?.mimeType === "audio/mpeg" && bytes.length >= MIN_QUESTION_AUDIO_BYTES && looksLikeMp3(bytes),
      { status: speech.status, ms: speech.ms, mimeType: speech.data?.mimeType, bytes: bytes.length, mp3: looksLikeMp3(bytes) });
  }
}

// Dry run: `npx tsx scripts/describe-voice-smoke.mts --base <origin>` (local servers only; no auth).
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const at = process.argv.indexOf("--base");
  const base = (at > 0 && process.argv[at + 1]) || "http://localhost:4871";
  if (/arborparentingapp\.com|\.web\.app|run\.app/.test(base)) throw new Error("The dry run is for local servers; production runs inside ai-production-smoke.mts.");
  const rows: Array<Record<string, unknown>> = [];
  const call: Call = async (route, body) => {
    const start = Date.now();
    const response = await fetch(`${base}/api/${route}`, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000) });
    const text = await response.text();
    let data: unknown = null; try { data = JSON.parse(text); } catch { /* non-JSON */ }
    return { status: response.status, ms: Date.now() - start, data };
  };
  const check: Check = (name, ok, details = {}) => { const row = { name, ok, ...details }; rows.push(row); console.log(JSON.stringify(row)); };
  await describeVoiceRows(call, check, { id: "release-smoke-dry-run", name: "Noa", age: 4 });
  if (rows.some((row) => !row.ok)) process.exitCode = 1;
}
