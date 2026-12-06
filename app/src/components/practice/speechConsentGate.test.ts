import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { clipConsentState, isGrantActive, platformAsrAllowed, speechScoringAllowed, voiceConsentState, VOICE_CLIP_CONSENT_POLICY_VERSION, VOICE_CONSENT_PURPOSE } from "./speechConsentGate";
import { VOICE_CLIP_CONSENT_POLICY_VERSION as SERVER_VOICE_CLIP_VERSION } from "../../sharing/consent";
import { en as kidEn, he as kidHe } from "../../lib/i18nElevation/kidRegister";
import type { ConsentGrant } from "../../types";
import { en, he } from "../../lib/i18n";

/**
 * STORE-K2 (WS-4.0 SDK audit, finding 2) — the platform speech recognizer must
 * not start outside the app's own voice_processing consent gate.
 *
 * The cloud child-ASR path was already gated 451 fail-closed on the server
 * (`/api/score-utterance` under requireConsent), but SpeechCoachTab ALSO started
 * a browser SpeechRecognition session on `autoVerdictOk` alone. That API is not
 * on-device: on Android WebView it hands the child's utterance to Google's
 * platform speech service — child audio leaving the device with no parental
 * grant recorded anywhere.
 *
 * Component assertions are SOURCE-BASED structural guards in the house pattern
 * (speechRecognitionLang.test.ts / hardMomentSurfaces.test.ts).
 */

const TAB_PATH = path.resolve(__dirname, "SpeechCoachTab.tsx");
const code = fs.readFileSync(TAB_PATH, "utf8");
const stripped = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const grant = (over: Partial<ConsentGrant> = {}): ConsentGrant => ({
  id: "c1",
  childId: "kid-1",
  purpose: "voice_processing",
  granted: true,
  policyVersion: "2026-06-coppa-1",
  actorUid: "parent-1",
  grantedAt: "2026-08-01T10:00:00.000Z",
  expiresAt: null,
  revokedAt: null,
  ...over,
});

describe("H18 — the clip coach needs a grant given under its own disclosure", () => {
  it("a Speech Coach voice grant reads absent for the clip coach (the disclosure and tick show again)", () => {
    expect(clipConsentState([grant()])).toBe("absent");
    expect(voiceConsentState([grant()])).toBe("granted");
  });
  it("a grant given from the clip coach's consent block reads granted; revoked or unread does not", () => {
    expect(clipConsentState([grant({ policyVersion: VOICE_CLIP_CONSENT_POLICY_VERSION })])).toBe("granted");
    expect(clipConsentState([grant({ policyVersion: VOICE_CLIP_CONSENT_POLICY_VERSION, revokedAt: "2026-08-02T00:00:00.000Z" })])).toBe("absent");
    expect(clipConsentState(null)).toBe("unknown");
  });
  it("the client and server versions match", () => {
    expect(VOICE_CLIP_CONSENT_POLICY_VERSION).toBe(SERVER_VOICE_CLIP_VERSION);
  });
});

describe("STORE-K2 — voice consent reduction (unit)", () => {
  it("an active, unrevoked, unexpired voice grant reads as granted", () => {
    expect(voiceConsentState([grant()])).toBe("granted");
  });

  it("no grants at all → absent (never granted)", () => {
    expect(voiceConsentState([])).toBe("absent");
  });

  it("grants not read yet (null/undefined) → unknown, and unknown never allows a start", () => {
    expect(voiceConsentState(null)).toBe("unknown");
    expect(voiceConsentState(undefined)).toBe("unknown");
    expect(platformAsrAllowed(voiceConsentState(null))).toBe(false);
  });

  it("a revoked grant does not count", () => {
    expect(voiceConsentState([grant({ revokedAt: "2026-08-02T10:00:00.000Z" })])).toBe("absent");
  });

  it("an expired grant does not count", () => {
    const expired = grant({ expiresAt: "2026-08-02T10:00:00.000Z" });
    expect(voiceConsentState([expired], Date.parse("2026-08-26T10:00:00.000Z"))).toBe("absent");
    expect(voiceConsentState([expired], Date.parse("2026-08-01T10:00:00.000Z"))).toBe("granted");
  });

  it("granted:false does not count", () => {
    expect(voiceConsentState([grant({ granted: false })])).toBe("absent");
  });

  it("the LATEST grant for the purpose wins — a later revocation beats an older grant", () => {
    const older = grant({ id: "old", grantedAt: "2026-07-01T10:00:00.000Z" });
    const newer = grant({ id: "new", grantedAt: "2026-08-20T10:00:00.000Z", granted: false, revokedAt: "2026-08-20T10:00:00.000Z" });
    expect(voiceConsentState([older, newer])).toBe("absent");
    expect(voiceConsentState([newer, older])).toBe("absent");
  });

  it("a face_processing grant NEVER unlocks voice (purpose-scoped)", () => {
    expect(voiceConsentState([grant({ purpose: "face_processing" })])).toBe("absent");
    expect(voiceConsentState([grant({ purpose: "ai_training" })])).toBe("absent");
  });

  it("platformAsrAllowed is true for granted only", () => {
    expect(platformAsrAllowed("granted")).toBe(true);
    expect(platformAsrAllowed("absent")).toBe(false);
    expect(platformAsrAllowed("unknown")).toBe(false);
  });

  it("isGrantActive mirrors the server rule for a missing grant", () => {
    expect(isGrantActive(undefined)).toBe(false);
    expect(isGrantActive(null)).toBe(false);
  });

  it("the gated purpose is the same one the server enforces (451 fail-closed)", () => {
    expect(VOICE_CONSENT_PURPOSE).toBe("voice_processing");
  });
});

/* CARE-03 / A2-06 (Guy, 5 Dec 2026): #/speech keeps its route and practice
   flow but no longer scores a child. STORE-K2's reason for a consent gate here
   was the platform recognizer and the cloud score call; both are gone from
   SpeechCoachTab, so the strongest form of the old guard is that the file can
   no longer reach either at all — in any register, with any grant. */
describe("STORE-K2 → CARE-03 — SpeechCoachTab has no recognizer and no egress path", () => {
  it("no platform recognizer can be constructed or started from the tab", () => {
    expect(stripped).not.toMatch(/getRecognitionCtor|SpeechRecognition|webkitSpeechRecognition/);
    expect(stripped).not.toMatch(/new\s+Ctor\(/);
    expect(stripped).not.toMatch(/recog(Ref)?\.(start|stop|abort)\(/);
  });

  it("no cloud score call and no client-side match verdict", () => {
    expect(stripped).not.toMatch(/scoreUtterance|score-utterance|speechScorer|matchResult/);
    expect(stripped).not.toMatch(/setAutoResult|autoResult|autoVerdictOk/);
  });

  it("with nothing leaving the device, no consent read or grant is made from this surface", () => {
    expect(stripped).not.toContain("api.grantConsent(");
    expect(stripped).not.toContain("api.listConsent(");
    expect(stripped).not.toContain("speech-consent-door");
  });

  it("the local recording stays (listen back), and the parent's said-together turn is the primary move", () => {
    expect(stripped).toContain("navigator.mediaDevices.getUserMedia({ audio: true })");
    expect(stripped).toContain('t("prac.speech.recordLocal")');
    expect(stripped).toContain('onClick={saidTogether} data-testid="speech-said-together"');
  });

  it("kid mode is still read from the one store (registers never mix)", () => {
    expect(stripped).toContain("useSyncExternalStore(subscribeKidMode, isKidModeActive)");
  });
});

describe("STORE-K2 — the consent copy still in use exists in both languages", () => {
  // Speech Coach's own disclosure keys (title/body/uses/stores/controls/cta)
  // were removed with the recognizer (CARE-03). Care's clip coach keeps its
  // own disclosure (careR2Copy.clip) and reuses these two keys.
  const KEYS = [
    "prac.speech.voiceConsent.checkbox",
    "prac.speech.voiceConsent.error",
  ];

  it("every consent key in use is present and non-empty in EN and HE", () => {
    for (const dict of [en, he]) {
      for (const k of KEYS) {
        expect(dict[k], `${k} missing`).toBeTruthy();
        expect(dict[k].trim()).not.toBe("");
      }
    }
  });

  it("the tick names the parent, and the error line never mentions scoring (EN + HE)", () => {
    expect(en["prac.speech.voiceConsent.checkbox"]).toMatch(/parent or guardian/i);
    expect(en["prac.speech.voiceConsent.error"]).not.toMatch(/scor/i);
    expect(he["prac.speech.voiceConsent.error"]).not.toMatch(/דירוג|ציון/);
  });

  it("the removed Speech Coach disclosure keys are gone (no stale scoring copy)", () => {
    for (const dict of [en, he]) {
      for (const k of ["title", "body", "uses", "stores", "controls", "cta"]) {
        expect(dict[`prac.speech.voiceConsent.${k}`], k).toBeUndefined();
      }
    }
  });
});


describe("B-KID-03 · no recogniser and no score call inside the kid register", () => {
  const kidBranch = stripped.slice(stripped.indexOf("const kidSounds ="));

  it("kid case: a GRANTED voice consent still never starts the recogniser or a score call in Kid Mode", () => {
    expect(platformAsrAllowed("granted", true)).toBe(false);
    expect(platformAsrAllowed("granted", false)).toBe(true);
    expect(speechScoringAllowed(true)).toBe(false);
    expect(speechScoringAllowed(false)).toBe(true);
  });

  it("no score call exists anywhere in the tab (CARE-03: neither register scores)", () => {
    expect([...stripped.matchAll(/scoreUtterance\(/g)]).toHaveLength(0);
  });

  it("the kid branch has no scoring tiles, no saveAttempt, and a 'Hear it' control that speaks the target word", () => {
    expect(kidBranch.length).toBeGreaterThan(500);
    expect(kidBranch).not.toContain("saveAttempt(");
    expect(kidBranch).not.toContain("RESULT_BTN");
    expect(kidBranch).not.toContain("howDidItSound");
    expect(kidBranch).toMatch(/<SpeakButton\s+text=\{target\}/);
    expect(kidBranch).toContain('t("elev.play.soundlab.hearIt")');
  });

  it("the parent door: the parent's said-it-together turn, and no consent invite (nothing leaves the device)", () => {
    const parentBranch = stripped.slice(0, stripped.indexOf("const kidSounds ="));
    expect(parentBranch).toContain('onClick={saidTogether} data-testid="speech-said-together"');
    expect(parentBranch).not.toMatch(/voiceConsent\s*===\s*"absent"/);
  });

  it("kid copy (EN + HE) no longer asks the child to 'tap how it went'", () => {
    expect(kidEn["elev.play.soundlab.hearIt"]).toBe("Hear it");
    expect(kidHe["elev.play.soundlab.hearIt"]).toMatch(/[֐-׿]/);
    expect(kidEn["elev.play.soundlab.micOff"]).not.toMatch(/how it went/i);
    expect(kidHe["elev.play.soundlab.micOff"]).not.toContain("איך זה הלך");
  });
});
