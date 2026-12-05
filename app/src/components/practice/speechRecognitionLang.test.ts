import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { recognitionLangFor, autoListenSupported } from "../../lib/speechScorer";
import { en, he } from "../../lib/i18n";

/**
 * AIX-S2 — the speech scorer must never render an en-US mis-transcript verdict
 * about a Hebrew child's speech.
 *
 * SpeechCoachTab hardcoded recog.lang = "en-US" while the app standard is
 * bilingual (CoachTab: aiLang === "he" ? "he-IL" : "en-US"). For an HE
 * household the child's real utterance was transcribed as English noise and
 * the card confidently showed "sounds different" — a machine verdict about a
 * child that it provably could not hear. The fix derives the recognition
 * language exactly as CoachTab does AND suppresses the whole auto-verdict
 * path (on-device recognition + cloud scoring) for non-EN sessions, falling
 * to the parent-scoring floor with honest copy.
 *
 * Component assertions are SOURCE-BASED structural guards in the house
 * pattern (hardMomentSurfaces.test.ts / clinicalFirewall.wave3.test.ts).
 */

const TAB_PATH = path.resolve(__dirname, "SpeechCoachTab.tsx");
const code = fs.readFileSync(TAB_PATH, "utf8");
const stripped = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("AIX-S2 — recognition language derivation (unit)", () => {
  it("derives he-IL / en-US exactly as the CoachTab dictation seam", () => {
    expect(recognitionLangFor("he")).toBe("he-IL");
    expect(recognitionLangFor("en")).toBe("en-US");
  });

  it("auto-listen verdicts are supported ONLY for English sessions (EN targets)", () => {
    expect(autoListenSupported("en")).toBe(true);
    expect(autoListenSupported("he")).toBe(false);
  });
});

/* CARE-03 / A2-06: the recognizer and the cloud score call are gone from
   SpeechCoachTab, so an en-US mis-transcript verdict about a Hebrew child is
   now impossible in every session, not only suppressed for HE. The guard pins
   that stronger state; the unit derivation above stays for any future caller. */
describe("AIX-S2 → CARE-03 — SpeechCoachTab can render no transcript verdict in any language", () => {
  it("no recognition language, recognizer or en-US literal is left in the tab", () => {
    expect(stripped).not.toContain("recognitionLangFor");
    expect(stripped).not.toMatch(/lang\s*=\s*["']en-US["']/);
    expect(stripped).not.toMatch(/SpeechRecognition|getRecognitionCtor/);
  });

  it("no verdict state exists to write (autoResult / heard are gone)", () => {
    expect(stripped).not.toMatch(/setAutoResult|setHeard|autoVerdictOk/);
    expect(stripped).not.toMatch(/prac\.speech\.heard/);
  });

  it("the honest line now says what the recording is for, in EN and HE", () => {
    expect(stripped).toContain('t("prac.speech.recordLocal")');
    for (const dict of [en, he]) {
      const s = dict["prac.speech.recordLocal"];
      expect(s).toBeTruthy();
      expect(s.trim()).not.toBe("");
    }
    expect(/[\u0590-\u05FF]/.test(he["prac.speech.recordLocal"])).toBe(true);
    expect(en["prac.speech.recordLocal"]).not.toMatch(/\b(score|fail|wrong|error|unable)\b/i);
    // The old "parent-judged" notice is gone with the path it explained.
    expect(en["prac.speech.parentJudged"]).toBeUndefined();
    expect(he["prac.speech.parentJudged"]).toBeUndefined();
  });

  // CARE-03: the universal floor is the neutral "said it together" turn (no rating).
  it("parent practice (the universal floor) is untouched", () => {
    expect(stripped).toContain('onClick={saidTogether} data-testid="speech-said-together"');
  });
});
