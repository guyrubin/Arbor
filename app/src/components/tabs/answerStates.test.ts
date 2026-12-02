import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { translate } from "../../lib/i18n";

/**
 * H01 (Arbor 2.0) — the answer's states on the Ask surface, pinned
 * structurally (house source-guard pattern, coachLiveGate.test.ts; the vitest
 * env is node-only):
 *
 *  Arriving      the three buttons are absent while an answer is still
 *                streaming (chatLive / voiceLive): nothing moves under a thumb.
 *  Couldn't      the failure card says the parent's question is kept and that
 *  answer /      nothing was sent, and offers "Keep my words": the capture
 *  offline       sheet with the parent's OWN words (never Arbor's).
 *  Tell me more  at most two of the answer's own follow-ups.
 */
const SRC_ROOT = path.resolve(__dirname, "..", "..");
const coach = fs.readFileSync(path.join(SRC_ROOT, "components/tabs/CoachTab.tsx"), "utf8");

describe("H01 · the answer's states on the Ask surface", () => {
  it("Arriving: a live answer gets no host, so no buttons render until it settles", () => {
    const at = coach.indexOf("const answerHostFor = ");
    expect(at).toBeGreaterThan(-1);
    expect(coach.slice(at, at + 200)).toMatch(/if \(msg\.chatLive \|\| msg\.voiceLive\) return undefined;/);
    expect(coach).toContain("host={answerHostFor(idx, msg)}");
  });

  it("Couldn't answer: the question is kept, nothing sent, and Keep my words opens the capture sheet with the parent's words", () => {
    expect(coach).toContain('data-testid="coach-failure-kept"');
    const at = coach.indexOf('data-testid="coach-failure-keep-words"');
    expect(at).toBeGreaterThan(-1);
    expect(coach.slice(at, at + 200)).toContain("openCaptureSheet({ initialText: lastUserText.trim(), initialTextParentWritten: true })");
    for (const lang of ["en", "he"] as const) {
      for (const key of ["answer.failed.kept", "answer.failed.keepWords"]) expect(translate(lang, key), `${lang} ${key}`).not.toBe(key);
    }
    expect(translate("en", "answer.failed.kept")).toMatch(/Nothing was sent to anyone/);
  });

  it("Tell me more: at most two of the answer's own follow-ups", () => {
    expect(coach).toMatch(/contract\?\.followUps\?\.filter\(\(q\) => q\.trim\(\)\) \?\? \[\]\)\.slice\(0, 2\)/);
  });

  it("the structured answer's plan door that left the screen is retired (prose turns keep their More menu)", () => {
    expect(coach).not.toMatch(/onSaveToPlan=/);
    const card = coach.slice(coach.indexOf("<CoachAnswerCards"), coach.indexOf("/>", coach.indexOf("onRead={(cardId)")));
    expect(card).not.toContain('setActiveTab("plans")');
    expect(card).not.toContain("toast(");
  });
});
