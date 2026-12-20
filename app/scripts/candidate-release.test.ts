import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { selectCandidate } from "./candidate-tag.mjs";
import { describeVoiceRows, screenedVoiceContinuity } from "./describe-voice-smoke.mts";
import { ARBOR_VOICE_NAME } from "../src/lib/livePersona";

const tag = { tag: "candidate", revisionName: "arbor-api-00004-abc", url: "https://candidate---arbor-api-synthetic-ew.a.run.app" };
const sha = "f".repeat(40);
const token = "1899000000000." + "a".repeat(64);
const delta = (text: string) => "event: delta\ndata: " + JSON.stringify({ text, tts: { text: text.trim(), token } }) + "\n\n";
const done = "event: done\ndata: {}\n\n";

describe("B-GA-39 release boundary", () => {
  it("accepts one pinned, idle tag alongside existing traffic", () => {
    expect(selectCandidate([{ revisionName: "arbor-api-other", percent: 100 }, tag], tag.revisionName).url).toBe(tag.url);
  });
  it.each([
    [], [tag, tag], [{ ...tag, percent: 1 }], [tag, { revisionName: tag.revisionName, percent: 100 }],
    [{ ...tag, url: tag.url + ".invalid" }], [{ ...tag, url: "https://arborparentingapp.com" }],
    [{ ...tag, revisionName: "arbor-api-other" }],
  ].map(traffic => ({ traffic })))("rejects missing, switched, live or foreign targets ($#)", ({ traffic }) => {
    expect(() => selectCandidate(traffic, tag.revisionName)).toThrow();
  });

  it("matches spoken context only on a finished, screened stream", () => {
    expect(screenedVoiceContinuity(delta("Set the shoes out. ") + delta("Tonight.") + done)).toBe(true);
    for (const failure of [
      delta("shoes"), delta("unrelated") + done, delta("shoes").replace(token, "bad") + done,
      delta("shoes") + "event: error\ndata: {}\n\n" + done,
      delta("shoes") + done.replace("{}", '{"outputBlocked":true}'),
      delta("shoes") + done.replace("{}", '{"escalation":"self_harm"}'),
      delta("shoes") + done.replace("{}", '{"escalationRequired":true}') + done,
      delta("shoes") + done.replace("{}", '[]'),
      'event: delta\ndata: {"text":"shoes"}\n\n' + done, done + delta("shoes"),
    ]) expect(screenedVoiceContinuity(failure)).toBe(false);
  });

  it("never buys audio for a late, wrong-language or unverified question", async () => {
    for (const fault of [{ ms: 25000 }, { lang: "de" }, { token: "bad" }]) {
      const call = vi.fn(async (_route: string, input: any) => ({ status: 200, ms: fault.ms ?? 10,
        data: { nextQuestion: "What helps?", nextQuestionLang: fault.lang ?? input.language, nextQuestionToken: fault.token ?? token } }));
      const check = vi.fn();
      await describeVoiceRows(call, check, {});
      expect(call.mock.calls.map(c => c[0])).toEqual(["describe-child", "describe-child"]);
      expect(check.mock.calls.map(c => c[1])).toEqual([false, false]);
    }
  });

  it("requires full CI and all capture cells before the candidate and tests it before promotion", () => {
    const workflow = (name: string) => readFileSync(new URL("../../.github/workflows/arbor-" + name + ".yml", import.meta.url), "utf8");
    const deploy = workflow("deploy");
    for (const name of ["ci", "capture"]) {
      expect(workflow(name)).toMatch(/^  workflow_call:/m);
      expect(deploy).toContain("uses: ./.github/workflows/arbor-" + name + ".yml");
      expect(deploy).toContain("needs." + name + ".result == 'success'");
    }
    expect(deploy).toContain("needs: [ci, capture]");
    expect(deploy).toContain("if: github.ref == 'refs/heads/main' &&");
    const ordered = ["gcloud builds submit", "node scripts/candidate-journeys.mjs", 'echo "revision=', "environment: production",
      "name: Build client", 'ai-production-smoke.mts "$GITHUB_SHA"', '--candidate "$CANDIDATE_REVISION"', "Deploy Firestore indexes", "--only firestore:rules",
      'node app/scripts/candidate-tag.mjs "$CANDIDATE_REVISION"', "gcloud run services update-traffic", "--only hosting ", "verify-live-release.mjs"];
    let previous = -1;
    for (const value of ordered) {
      const at = deploy.indexOf(value);
      expect(at, value).toBeGreaterThan(previous);
      previous = at;
    }
    expect(deploy.slice(0, previous)).not.toContain("continue-on-error: true");
    expect(deploy.match(/ai-production-smoke\.mts/g)).toHaveLength(1);
  });
});

// Exercise the actual CLI module with its network, Cloud Run and Live
// boundaries replaced. No credentials, outgoing requests or real account.
vi.mock("./candidate-tag.mjs", async importOriginal => ({
  ...await importOriginal<typeof import("./candidate-tag.mjs")>(), readCandidate: () => tag,
}));
vi.mock("@google/genai", () => ({
  Modality: { AUDIO: "AUDIO" },
  GoogleGenAI: class {
    live = { connect: async ({ callbacks }: any) => {
      queueMicrotask(() => callbacks.onmessage({ serverContent: {
        modelTurn: { parts: [{ inlineData: {} }] }, outputTranscription: { text: "Hello" }, turnComplete: true,
      } }));
      return { close() {} };
    } };
  },
}));

describe("candidate smoke entry point", () => {
  const original = { argv: process.argv, exitCode: process.exitCode };
  afterEach(() => {
    process.argv = original.argv;
    process.exitCode = original.exitCode;
    vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules();
  });

  it.each(["pass", "wrong-sha", "silent-en", "lost-context", "escalation", "unsafe-live", "cleanup"])("handles %s", async fault => {
    const calls: string[] = [];
    const json = Response.json;
    const audio = { audio: Buffer.concat([Buffer.from("ID3"), Buffer.alloc(5000)]).toString("base64"), mimeType: "audio/mpeg" };
    const api = async (input: string, init: RequestInit = {}) => {
      const url = new URL(input);
      expect(init.redirect).toBe("error");
      calls.push(url.pathname);
      if (url.hostname === "arborprd-westeu.web.app") return json({ projectId: "arborprd-westeu", apiKey: "fake" });
      if (url.hostname === "identitytoolkit.googleapis.com") return json({ idToken: "fake", localId: "fixture" });
      expect(url.origin).toBe(tag.url);
      const body = JSON.parse(String(init.body || "{}"));
      switch (url.pathname) {
        case "/": return new Response("<!doctype html>");
        case "/api/health": return json({ status: "ok", env: "prod", version: fault === "wrong-sha" ? "old" : sha, checkout: true, checkoutMode: "live" });
        case "/api/onboarding/family-child": return json({ userId: "fixture" });
        case "/api/chat": return json({ contract: {} });
        case "/api/voice": return new Response(delta(fault === "lost-context" ? "Try again" : "Set out the shoes")
          + (fault === "escalation" ? done.replace("{}", '{"escalation":"self_harm"}') : done));
        case "/api/tts": return json(init.method === "GET" ? { configured: true } : audio);
        case "/api/describe-child": return json({ nextQuestion: fault === "silent-en" && body.language === "en" ? null : "What helps?", nextQuestionLang: body.language, nextQuestionToken: token });
        case "/api/live/turn": return json(body.role === "user" && fault !== "unsafe-live" ? { action: "stop_crisis", resourcesMarkdown: "help" } : { action: "continue" });
        case "/api/live/availability": return json({ notice: { id: "test" } });
        case "/api/live/token": return json({ token: "fixture", available: true, model: "gemini-3.8-live", speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: ARBOR_VOICE_NAME } } } });
        case "/api/account/delete": return json({ uid: "fixture", complete: fault !== "cleanup", authDeleted: true });
        default: throw new Error("Unexpected route");
      }
    };
    vi.stubGlobal("fetch", api);
    vi.stubEnv("GITHUB_REF", "refs/heads/main"); vi.stubEnv("GITHUB_SHA", sha);
    vi.spyOn(console, "log").mockImplementation(() => {});
    const fs = await import("node:fs");
    const output = vi.spyOn(fs.default, "writeFileSync").mockImplementation(() => {});
    process.argv = ["node", "ai-production-smoke.mts", sha, "fixture.json", "--candidate", tag.revisionName];
    process.exitCode = 0;
    await import("./ai-production-smoke.mts");
    expect(process.exitCode).toBe(fault === "pass" ? 0 : 1);
    expect(output).toHaveBeenCalledWith("fixture.json", expect.stringContaining(sha));
    const count = (route: string) => calls.filter(path => path === route).length;
    expect(count("/v1/accounts:signUp")).toBe(fault === "wrong-sha" ? 0 : 1);
    expect(count("/api/account/delete")).toBe(fault === "wrong-sha" ? 0 : 1);
    expect(count("/api/live/token")).toBe(["pass", "cleanup"].includes(fault) ? 1 : 0);
    if (fault === "lost-context" || fault === "escalation") {
      expect(calls.slice(calls.indexOf("/api/voice") + 1)).toEqual(["/api/account/delete"]);
    }
    if (fault === "silent-en") expect(count("/api/describe-child")).toBe(1);
    if (fault === "unsafe-live") expect(count("/api/live/availability")).toBe(0);
    if (fault !== "wrong-sha") expect(calls.at(-1)).toBe("/api/account/delete");
  });
});
