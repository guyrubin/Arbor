import { describe, expect, it } from "vitest";
import { PILOT_BETA_UNTIL, pilotBetaOpen, pilotFlagOn } from "./pilotWindow";
import { HARD_MOMENT_PILOT, hardMomentPublication } from "./pilotRelease";
import { hardMomentCards } from "./hardMomentCards";
import { isLearnPilotPublishable, LEARN_PILOT } from "../learn/learnPilotRelease";
import { LEARN_CARDS_BATCH4A } from "../learn/learnCardsBatch4a";
import { learnCardById } from "../learn/learnCards";
import { practicePilotOpen } from "./pilotRenderable";
import { availableSourceActivities } from "./sourceActivities";
import { guidedTierOn } from "../lib/entitlementsGuided";
import { canComposePlan, readReviewFlags } from "../lib/library/plans/planVisibility";

const cutoff = Date.UTC(2026, 11, 3);
const learnCutoff = Date.UTC(2026, 11, 2, 22);
const hitting = hardMomentCards.find(card => card.id === "hitting")!;
const learn = LEARN_CARDS_BATCH4A[0];
const ctx = { locale: "he", ageMonths: 36 } as const;

describe("clinical grants and independent product pilot access", () => {
  it("retains both original absolute instants across local time zones", () => {
    expect(PILOT_BETA_UNTIL).toBe("2026-12-03T00:00:00.000Z");
    expect(Date.parse(HARD_MOMENT_PILOT.expiresAt)).toBe(cutoff);
    expect(Date.parse(LEARN_PILOT.expiresAt)).toBe(learnCutoff);
    expect(Date.parse("2026-12-02T16:00:00-08:00")).toBe(cutoff);
    expect(Date.parse("2026-12-02T14:00:00-08:00")).toBe(learnCutoff);
    for (const r of [HARD_MOMENT_PILOT, LEARN_PILOT]) {
      expect(r.status).toBe("active");
      expect(Array.isArray(r.withdrawnIds)).toBe(true);
    }
  });

  it.each([-1, 0, 1])("checks the final millisecond and both sides of expiry (%i)", offset => {
    const now = new Date(cutoff + offset);
    const open = offset < 0;
    expect(pilotBetaOpen(now)).toBe(open);
    expect(practicePilotOpen(now)).toBe(open);
    expect(availableSourceActivities(36, now).length > 0).toBe(open);
    expect(hardMomentPublication(hitting, { ...ctx, now })).toBe(open ? "editorial-pilot" : null);
    expect(isLearnPilotPublishable(learn, new Date(learnCutoff + offset))).toBe(open);
  });

  it.each([undefined, null, "", "garbage", "2026-12-03", "2027-03-01T00:00:00.000+02:00", "2027-09-01T00:00:00.000+03:00"])(
    "rejects missing, malformed or conflicting release metadata (%s)", expiresAt => {
      for (const now of [new Date(learnCutoff - 1), new Date(cutoff), new Date(cutoff + 1)]) {
        expect(hardMomentPublication(hitting, { ...ctx, now, release: { ...HARD_MOMENT_PILOT, expiresAt: expiresAt as string } })).toBeNull();
        expect(isLearnPilotPublishable(learn, now, { ...LEARN_PILOT, expiresAt: expiresAt as string })).toBe(false);
      }
    });

  it("rejects incomplete manifests without throwing or falling back to another release", () => {
    const now = new Date(learnCutoff - 1);
    for (const malformed of [null, {}, { withdrawnIds: [] }, { entries: {}, withdrawnIds: "no" }]) {
      expect(hardMomentPublication(hitting, { ...ctx, now, release: malformed as typeof HARD_MOMENT_PILOT })).toBeNull();
      expect(isLearnPilotPublishable(learn, now, malformed as typeof LEARN_PILOT)).toBe(false);
    }
  });

  it("does not confuse independent pilot access, device preferences or invalid review flags with renewal", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    expect(guidedTierOn({ storage: { getItem: () => "1" } })).toBe(true);
    expect(learnCardById("reading-aloud", now)?.id).toBe("reading-aloud");
    expect(learnCardById(learn.id, now)).toBeUndefined();
    for (const value of [null, undefined, "0", "1", "true", "", "bad"]) {
      expect(pilotFlagOn(value, now)).toBe(false);
      expect(pilotFlagOn(value, new Date(NaN))).toBe(false);
    }
    for (const raw of [undefined, null, "bad", { "plan-poo-sit": { en: true, he: "true" } }]) {
      expect(canComposePlan({ patternId: "plan-poo-sit", lang: "he", flags: readReviewFlags(raw),
        viewer: { uid: "synthetic", email: null, sandbox: false }, owners: { uids: [], emails: [] }, now })).toEqual({ ok: false, reason: "unsigned" });
    }
  });
});
