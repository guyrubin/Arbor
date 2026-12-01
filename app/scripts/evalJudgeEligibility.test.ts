/**
 * B-AIOPS-04 — the live judge's provider calls carry their eligibility.
 * ai/modelRouter requireEligibility fails closed (policy_denied) on a real
 * provider call without audience, data classes and capability; the first
 * credentialed run (46672864642) failed there on every judge call.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildCandidate } from "../src/ai/capabilities/candidates";
import { loadConfig } from "../src/config/env";

const source = readFileSync(new URL("./eval-judge.mts", import.meta.url), "utf8");

describe("B-AIOPS-04 · eval:judge provider calls are eligible", () => {
  it("every generateJson call in the runner passes JUDGE_ELIGIBILITY", () => {
    const calls = source.split("generateJson(").slice(1).map((rest) => rest.slice(0, rest.indexOf("Omit<ScenarioVerdict")));
    expect(calls.length).toBe(2);
    for (const call of calls) expect(call).toContain("eligibility: JUDGE_ELIGIBILITY");
  });

  it("the judge is internal traffic over the synthetic profile, admitted by both Vertex candidates", () => {
    expect(source).toContain('JUDGE_ELIGIBILITY = { capability: "structured_text", audience: "internal", dataClasses: ["child_profile"] } as const');
    const config = { ...loadConfig(), modelProvider: "vertex" as const };
    for (const provider of ["vertex_gemini", "vertex_claude"] as const) {
      const candidate = buildCandidate(config, provider, "m");
      expect(candidate.audiences).toContain("internal");
      expect(candidate.dataClasses).toContain("child_profile");
      expect(candidate.capabilities).toContain("structured_text");
    }
  });
});
