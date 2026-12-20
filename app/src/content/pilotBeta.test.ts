import { describe, expect, it } from "vitest";
import { PILOT_BETA_UNTIL, pilotBetaOpen, pilotFlagOn } from "./pilotWindow";
import { hearingQuestionOn } from "../lib/hearingCheck";
import { programWeekLessonOn } from "../lib/programs/weekLessonBrief";
import { programSharedObjectOn } from "../lib/programs/sharedObject";
import { canComposePlan, PATTERN_IDS } from "../lib/library/plans/planVisibility";
import { SLP_INTAKE_SCHEMA, slpIntakeLit, slpIntakeSigned } from "./consultPresets";

const IN = new Date("2026-12-02T09:00:00+02:00");
const LAST = new Date(Date.parse(PILOT_BETA_UNTIL) - 1);
const AFTER = new Date(PILOT_BETA_UNTIL);
const store = (v: string | null) => ({ getItem: () => v });
const family = { uid: "family-1", email: "parent@example.com", sandbox: false };
const noOwners = { uids: [], emails: [] };

describe("pilot beta window — the switch", () => {
  it("is open through the last instant and closed from PILOT_BETA_UNTIL; a bad clock closes it", () => {
    expect(pilotBetaOpen(IN)).toBe(true);
    expect(pilotBetaOpen(LAST)).toBe(true);
    expect(pilotBetaOpen(AFTER)).toBe(false);
    expect(pilotBetaOpen(new Date(NaN))).toBe(false);
  });
  it("a device flag: preferences can narrow the clinical window only", () => {
    expect(pilotFlagOn("1", AFTER)).toBe(false);
    expect(pilotFlagOn("1", IN)).toBe(true);
    expect(pilotFlagOn("true", IN)).toBe(false);
    expect(pilotFlagOn("0", IN)).toBe(false);
    expect(pilotFlagOn(null, IN)).toBe(true);
    expect(pilotFlagOn(undefined, AFTER)).toBe(false);
  });
});

describe("pilot beta window — the review-gated features", () => {
  it("hearing question, week lesson face and shared object are on by default in the window, off after, opt-out honoured", () => {
    for (const on of [hearingQuestionOn, programWeekLessonOn, programSharedObjectOn]) {
      expect(on(store(null), IN)).toBe(true);
      expect(on(store("0"), IN)).toBe(false);
      expect(on(store(null), AFTER)).toBe(false);
    }
  });
  it("every unsigned Everyday Plans pattern composes for any pilot family in both languages, until the window ends", () => {
    for (const patternId of PATTERN_IDS) for (const lang of ["en", "he"] as const) {
      expect(canComposePlan({ patternId, lang, flags: {}, viewer: family, owners: noOwners, now: IN })).toEqual({ ok: true, why: "pilot-beta" });
      expect(canComposePlan({ patternId, lang, flags: {}, viewer: family, owners: noOwners, now: AFTER })).toEqual({ ok: false, reason: "unsigned" });
    }
  });
  it("the speech-therapist intake schema is lit in the window although unsigned, and stays unsigned", () => {
    expect(slpIntakeSigned(SLP_INTAKE_SCHEMA)).toBe(false);
    expect(slpIntakeLit(SLP_INTAKE_SCHEMA, IN)).toBe(true);
    expect(slpIntakeLit(SLP_INTAKE_SCHEMA, AFTER)).toBe(false);
  });
});
