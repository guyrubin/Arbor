/**
 * H01 / D3 reachability guard (critic r1).
 *
 * The Right-now answer (Say this first; Read it to me · Calm timer · Keep the
 * moment) and the D3 free-after-trial exemption both key on the governed
 * hard-moment seed: the server stamps `governedEscalation` (and the coach gate
 * recognises a Right-now turn) only when a parent turn carries
 * `I want to talk through a hard moment: "<governed title>".`. B-ASKJB-31's
 * clinical veto retired every door that wrote a card into the conversation,
 * so today NO production caller can produce a right_now contract.
 *
 * This test ties the stated status to the source tree:
 *  - while no production file (outside tests, the eval harness and the two
 *    files that define the seed) sends the seed, RIGHT_NOW_ENTRY_POINT must be
 *    "none" and the D3 exemption must default OFF;
 *  - the moment a production caller appears, this fails until the status is
 *    updated to "governed-seed" (and the clinical review that allows it is
 *    recorded) — so "Right-now is shipped" can never be claimed on paper only.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { RIGHT_NOW_ENTRY_POINT, answerKindOf } from "./answerModel";
import { rightNowFreeEnabled } from "../../server/aiQuota";

const SRC = path.resolve(__dirname, "..", "..");
const DEFINES_SEED = new Set(["content/hardMomentSurface.ts", "safety/seededEscalation.ts"]);
const SEED_SENDERS = [/buildHardMomentSeedPrompt\s*\(/, /HARD_MOMENT_SEED_OPENING/, /I want to talk through a hard moment/];

function productionFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(SRC, full).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (rel === "eval" || entry.name === "__snapshots__" || entry.name === "node_modules") continue;
      productionFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !DEFINES_SEED.has(rel)) {
      out.push(rel);
    }
  }
  return out;
}

const callers = productionFiles(SRC).filter((rel) => {
  const src = fs.readFileSync(path.join(SRC, rel), "utf8");
  return SEED_SENDERS.some((re) => re.test(src));
});

afterEach(() => { delete process.env.RIGHT_NOW_FREE_AFTER_TRIAL; });

describe("H01 / D3 · Right-now reachability is stated honestly", () => {
  it("the stated entry point matches the source tree (fails when a production caller appears or disappears)", () => {
    if (callers.length === 0) {
      expect(RIGHT_NOW_ENTRY_POINT, "no production caller sends the governed seed").toBe("none");
    } else {
      expect(RIGHT_NOW_ENTRY_POINT, `production callers send the seed: ${callers.join(", ")}`).toBe("governed-seed");
    }
  });

  it("with no entry point, the D3 exemption defaults OFF (no hand-typed seed rides free)", () => {
    delete process.env.RIGHT_NOW_FREE_AFTER_TRIAL;
    if (RIGHT_NOW_ENTRY_POINT === "none") expect(rightNowFreeEnabled()).toBe(false);
  });

  it("the hard-moment doors keep the clinical veto: a reference card, never the seed (so the guard above stays meaningful)", () => {
    const sheet = fs.readFileSync(path.join(SRC, "components/behaviors/HardMomentNowSheet.tsx"), "utf8");
    expect(sheet).toContain("setAskHardMomentRef(card.id);");
    for (const re of SEED_SENDERS) expect(re.test(sheet)).toBe(false);
  });

  it("NEGATIVE CONTROL: the scanner does find a caller when one is written", () => {
    const planted = 'const msg = buildHardMomentSeedPrompt(card, "en", name, ctx);';
    expect(SEED_SENDERS.some((re) => re.test(planted))).toBe(true);
  });

  it("right_now is decided only by the server-stamped governed line (a free-typed answer is never right_now)", () => {
    const base = { text: "", riskLevel: "high", ageBand: "", domains: [], nonDiagnosticHypotheses: [], todayPlan: ["Step."], parentScript: "Words.", observe: [], avoid: [], escalateIf: ["x"], memoryProposals: [], frameRouting: { aim: "", twoAxes: "", story: "", shadow: "", marriage: "", shepherd: "" }, handoffNotes: { teacher: "", professional: "" } } as any;
    expect(answerKindOf(base)).toBe("try");
    expect(answerKindOf({ ...base, governedEscalation: "Governed line." })).toBe("right_now");
  });
});
