/** B-SHELL-40: the release smoke's describe-voice rows, against a stub API (no network). */
import { describe, expect, it } from "vitest";
import { describeVoiceRows, looksLikeMp3, MIN_QUESTION_AUDIO_BYTES } from "./describe-voice-smoke.mts";

const mp3 = (bytes: number) => { const b = Buffer.alloc(bytes); b[0] = 0xff; b[1] = 0xf3; return b.toString("base64"); };
const TOKEN = `${Date.now() + 60000}.${"a".repeat(64)}`;

function run(tts: (body: any) => { status: number; data: unknown }, draft: (lang: string) => { status: number; data: unknown } = (lang) => ({ status: 200, data: { items: [], nextQuestion: lang === "he" ? "מה עוזר?" : "What helps?", nextQuestionLang: lang, nextQuestionToken: TOKEN } })) {
  const calls: Array<{ route: string; body: any }> = [];
  const rows: Array<{ name: string; ok: boolean }> = [];
  return describeVoiceRows(async (route, body: any) => {
    calls.push({ route, body });
    return { ms: 1, ...(route === "tts" ? tts(body) : draft(body.language)) };
  }, (name, ok) => { rows.push({ name, ok }); }, { id: "synthetic", name: "Noa", age: 4 }).then(() => ({ calls, rows }));
}

describe("B-SHELL-40 · describe question read aloud (release smoke rows)", () => {
  it("speaks each language's follow-up once, with its exact text, language and token", async () => {
    const { calls, rows } = await run(() => ({ status: 200, data: { audio: mp3(MIN_QUESTION_AUDIO_BYTES), mimeType: "audio/mpeg" } }));
    expect(rows.map((r) => r.ok)).toEqual([true, true, true, true]);
    const tts = calls.filter((c) => c.route === "tts");
    expect(tts.map((c) => c.body)).toEqual([
      { text: "What helps?", language: "en", screenedToken: TOKEN },
      { text: "מה עוזר?", language: "he", screenedToken: TOKEN },
    ]);
  });

  it("fails on the device-voice answer (503), a stub-sized clip, or no question", async () => {
    expect((await run(() => ({ status: 503, data: { configured: false } }))).rows.filter((r) => r.name.includes("read aloud")).every((r) => !r.ok)).toBe(true);
    expect((await run(() => ({ status: 200, data: { audio: mp3(200), mimeType: "audio/mpeg" } }))).rows.filter((r) => r.name.includes("read aloud")).every((r) => !r.ok)).toBe(true);
    const silent = await run(() => ({ status: 200, data: {} }), () => ({ status: 200, data: { items: [], nextQuestion: null } }));
    expect(silent.rows.map((r) => r.ok)).toEqual([false, false]);
    expect(silent.calls.some((c) => c.route === "tts")).toBe(false);
  });

  it("recognises MP3 by its ID3 tag or frame sync only", () => {
    expect(looksLikeMp3(Buffer.from("ID3\u0004"))).toBe(true);
    expect(looksLikeMp3(Buffer.from([0xff, 0xfb, 0x90, 0x00]))).toBe(true);
    expect(looksLikeMp3(Buffer.from("RIFF"))).toBe(false);
  });
});

describe("B-SHELL-40 · the browser check waits as long as the app does, no longer", () => {
  it("uses the app's own describe client bound", async () => {
    const { DESCRIBE_CLIENT_TIMEOUT_MS: harness } = await import("./describe-voice-browser.mjs");
    const { DESCRIBE_CLIENT_TIMEOUT_MS: app } = await import("../src/lib/describeChildClient");
    expect(harness).toBe(app);
  });
});
