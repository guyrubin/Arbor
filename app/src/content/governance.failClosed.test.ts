/**
 * Arbor 3.0 V15 E02 (lane C) — fail-closed negatives for every runtime consumer of
 * pilotWindow / pilotRelease / governance that lacked one: the exact pilot expiry
 * instant (2027-03-01T00:00:00+02:00 = 2027-02-28T22:00:00Z, no DST on that date),
 * the default wall-clock path (fixed with vi.setSystemTime), an unreadable clock,
 * draft/withdrawn/retired records, wrong locale, unknown or out-of-range age and
 * missing rights. Pure-function tests; synthetic fixtures only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublishableContent, isRenderableMilestoneMedia, type GovernedContentRecord, type ContentLocale } from "./governance";
import { PILOT_BETA_UNTIL, pilotBetaOpen, pilotFlagOn } from "./pilotWindow";
import { PRACTICE_PILOT_UNTIL, practiceRenderable, programRenderable } from "./pilotRenderable";
import { PRACTICES } from "./practices";
import { PROGRAMS } from "./programs";
import { HARD_MOMENT_PILOT, hardMomentPublication } from "./pilotRelease";
import { hardMomentCards } from "./hardMomentCards";
import { availableSourceActivities, SOURCE_ACTIVITIES } from "./sourceActivities";
import { publicGuideCards } from "./publicHardMoments";
import { hardMomentAgeFit } from "./hardMomentAgeFit";
import { SLP_INTAKE_SCHEMA, slpIntakeLit } from "./consultPresets";
import { hearingQuestionOn } from "../lib/hearingCheck";
import { programWeekLessonOn } from "../lib/programs/weekLessonBrief";
import { programSharedObjectOn } from "../lib/programs/sharedObject";
import { canComposePlan, PATTERN_IDS } from "../lib/library/plans/planVisibility";
import type { MilestoneExampleMedia } from "../types";

const EXPIRY_UTC = Date.UTC(2027, 1, 28, 22, 0, 0, 0);
const LAST = new Date(EXPIRY_UTC - 1);
const AT = new Date(EXPIRY_UTC);
const BAD = new Date(Number.NaN);
const hitting = () => hardMomentCards.find((card) => card.id === "hitting")!;
const store = (v: string | null) => ({ getItem: () => v });
afterEach(() => { vi.useRealTimers(); });

describe("pilot expiry instant (+02:00, DST-free)", () => {
  it("PILOT_BETA_UNTIL is exactly 2027-02-28T22:00:00.000Z, and every pilot release uses it", () => {
    expect(Date.parse(PILOT_BETA_UNTIL)).toBe(EXPIRY_UTC);
    expect(Date.parse(HARD_MOMENT_PILOT.expiresAt)).toBe(EXPIRY_UTC);
  });
  it("the default wall clock is open one millisecond before and closed at the instant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(LAST);
    expect(pilotBetaOpen()).toBe(true);
    expect(pilotFlagOn(null)).toBe(true);
    vi.setSystemTime(AT);
    expect(pilotBetaOpen()).toBe(false);
    expect(pilotFlagOn(null)).toBe(false);
    expect(pilotFlagOn(undefined)).toBe(false);
    expect(pilotFlagOn("yes")).toBe(false); // only the literal "1" overrides the window
  });
  it("an unreadable clock keeps every unset device flag dark", () => {
    expect(pilotFlagOn(null, BAD)).toBe(false);
    for (const on of [hearingQuestionOn, programWeekLessonOn, programSharedObjectOn]) {
      expect(on(store(null), LAST)).toBe(true);
      expect(on(store(null), AT)).toBe(false);
      expect(on(store(null), BAD)).toBe(false);
    }
  });
  it("unsigned plans and the SLP intake close at the instant and on a bad clock", () => {
    const viewer = { uid: "synthetic-family", email: "family@example.com", sandbox: false };
    const owners = { uids: [], emails: [] };
    for (const now of [AT, BAD]) {
      expect(slpIntakeLit(SLP_INTAKE_SCHEMA, now)).toBe(false);
      for (const patternId of PATTERN_IDS) {
        expect(canComposePlan({ patternId, lang: "he", flags: {}, viewer, owners, now })).toEqual({ ok: false, reason: "unsigned" });
      }
    }
    expect(slpIntakeLit(SLP_INTAKE_SCHEMA, LAST)).toBe(true);
  });
});

describe("draft practices and programs have their own window (owner decision, Guy, 6 Dec 2026)", () => {
  const P_EXPIRY_UTC = Date.UTC(2027, 7, 31, 21, 0, 0, 0); // 2027-09-01T00:00:00+03:00 (IDT)
  it("PRACTICE_PILOT_UNTIL is exactly 2027-08-31T21:00:00.000Z, later than PILOT_BETA_UNTIL", () => {
    expect(Date.parse(PRACTICE_PILOT_UNTIL)).toBe(P_EXPIRY_UTC);
    expect(Date.parse(PRACTICE_PILOT_UNTIL)).toBeGreaterThan(Date.parse(PILOT_BETA_UNTIL));
  });
  it("at the Learn/hard-moment instant drafts stay open; at their own instant and on a bad clock they close", () => {
    const draft = PRACTICES.find((p) => p.reviewStatus === "draft")!;
    expect(practiceRenderable(draft, AT)).toBe(true);
    expect(practiceRenderable(draft, new Date(P_EXPIRY_UTC - 1))).toBe(true);
    expect(practiceRenderable(draft, new Date(P_EXPIRY_UTC))).toBe(false);
    expect(practiceRenderable(draft, BAD)).toBe(false);
    for (const program of PROGRAMS.filter((p) => p.reviewStatus === "draft")) {
      expect(programRenderable(program, AT)).toBe(true);
      expect(programRenderable(program, new Date(P_EXPIRY_UTC - 1))).toBe(true);
      expect(programRenderable(program, new Date(P_EXPIRY_UTC))).toBe(false);
      expect(programRenderable(program, BAD)).toBe(false);
    }
  });
});

describe("hard-moment pilot release on the default clock", () => {
  it("publishes as editorial-pilot through the last millisecond, null from the instant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(LAST);
    expect(hardMomentPublication(hitting(), { locale: "he", ageMonths: 36 })).toBe("editorial-pilot");
    expect(publicGuideCards({ locale: "en", age: null }).length).toBeGreaterThan(0);
    vi.setSystemTime(AT);
    expect(hardMomentPublication(hitting(), { locale: "he", ageMonths: 36 })).toBeNull();
    expect(publicGuideCards({ locale: "en", age: null })).toEqual([]);
    expect(publicGuideCards({ locale: "he", age: "2-5" })).toEqual([]);
  });
  it("public guides close on a bad clock, an unsupported locale and a withdrawn card", () => {
    expect(publicGuideCards({ locale: "en", age: null }, BAD)).toEqual([]);
    expect(publicGuideCards({ locale: "fr" as ContentLocale, age: null }, LAST)).toEqual([]);
    const ids = publicGuideCards({ locale: "he", age: null }, LAST, { ...HARD_MOMENT_PILOT, withdrawnIds: ["hitting"] }).map((c) => c.id);
    expect(ids).not.toContain("hitting");
  });
  it("the age-gap notice promises nothing when expired, clock-less, wrong-locale or withdrawn", () => {
    const ctx = { locale: "en" as ContentLocale, ageMonths: 9 };
    expect(hardMomentAgeFit({ ...ctx, now: LAST }).fit).toBe("younger");
    for (const context of [
      { ...ctx, now: AT },
      { ...ctx, now: BAD },
      { ...ctx, now: LAST, locale: "fr" as ContentLocale },
      { ...ctx, now: LAST, release: { ...HARD_MOMENT_PILOT, status: "withdrawn" as const } },
    ]) {
      expect(hardMomentAgeFit(context)).toEqual({ fit: "none", coverage: null });
    }
  });
});

describe("source-activity pilot (sourceActivities.ts)", () => {
  it("is open at the last millisecond, closed at the instant, before release, and on a bad clock", () => {
    expect(availableSourceActivities(36, LAST)).toHaveLength(7);
    expect(availableSourceActivities(36, AT)).toEqual([]);
    expect(availableSourceActivities(36, new Date("2026-10-07T23:59:59.999Z"))).toEqual([]);
    // Fail-open fixed in this lane: an Invalid Date used to pass both comparisons.
    expect(availableSourceActivities(36, BAD)).toEqual([]);
  });
  it("refuses unknown and out-of-range ages on the default clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(LAST);
    expect(availableSourceActivities(36)).toHaveLength(7);
    for (const m of [null, NaN, Infinity, -Infinity, -1, 0, 23, 60, 1e9]) expect(availableSourceActivities(m)).toEqual([]);
  });
  it("a withdrawn activity never surfaces", () => {
    const card = SOURCE_ACTIVITIES.find((a) => a.minMonths <= 36 && a.maxMonths >= 36)!;
    const was = card.reviewStatus;
    try {
      (card as { reviewStatus: string }).reviewStatus = "withdrawn";
      expect(availableSourceActivities(36, LAST).map((a) => a.id)).not.toContain(card.id);
    } finally {
      (card as { reviewStatus: string }).reviewStatus = was;
    }
  });
});

describe("governance publication gate — remaining negatives", () => {
  const NOW = new Date("2026-12-06T12:00:00Z");
  const base: GovernedContentRecord = {
    id: "synthetic", version: "1.0.0", ageBands: ["3-6"], domains: ["regulation"], concerns: ["regulation"],
    locales: ["en", "he"], safetyClass: "general-parenting", reviewStatus: "approved",
    reviewerRole: "clinical-content-reviewer", reviewedBy: "Synthetic reviewer fixture",
    reviewedAt: "2026-11-01T00:00:00Z", reviewDueAt: "2027-11-01T00:00:00Z", evidenceRefs: ["internal:fixture"],
  };
  it("the control publishes", () => { expect(isPublishableContent(base, NOW)).toBe(true); });
  it("an unreadable clock never publishes", () => {
    expect(isPublishableContent(base, BAD)).toBe(false);
  });
  it("closes the instant after the review window ends, and on an unreadable due date", () => {
    const due = "2026-12-06T12:00:00.000Z";
    expect(isPublishableContent({ ...base, reviewDueAt: due }, new Date(due))).toBe(true);
    expect(isPublishableContent({ ...base, reviewDueAt: due }, new Date(Date.parse(due) + 1))).toBe(false);
    for (const reviewDueAt of ["", "TBD", "never"]) expect(isPublishableContent({ ...base, reviewDueAt }, NOW)).toBe(false);
  });
  it("Hebrew-only, empty locales and a blank reviewer role never publish", () => {
    expect(isPublishableContent({ ...base, locales: ["he"] }, NOW)).toBe(false);
    expect(isPublishableContent({ ...base, locales: [] }, NOW)).toBe(false);
    expect(isPublishableContent({ ...base, reviewerRole: "  " }, NOW)).toBe(false);
  });
  it("a practice citing a non-positive or fractional year never publishes", () => {
    const practice = { ...base, concerns: [], contentKind: "practice" as const };
    expect(isPublishableContent({ ...practice, citedSource: { title: "Synthetic source", year: 2022 } }, NOW)).toBe(true);
    for (const year of [0, -1, 2022.5, NaN]) {
      expect(isPublishableContent({ ...practice, citedSource: { title: "Synthetic source", year } }, NOW)).toBe(false);
    }
  });
  it("milestone media: non-object or rights-less persisted data never renders", () => {
    const media: MilestoneExampleMedia = {
      kind: "illustration", src: "/media/milestones/synthetic.svg", alt: "Synthetic", credit: "Synthetic",
      rightsRef: "rights:synthetic", reviewer: "clinical-content-reviewer", reviewedAt: "2026-07-01", locale: "he",
    };
    expect(isRenderableMilestoneMedia(media)).toBe(true);
    for (const bad of ["media", 1, true, [], { ...media, rightsRef: 7 }, { ...media, locale: "EN" }, { ...media, locale: undefined }]) {
      expect(isRenderableMilestoneMedia(bad as unknown as MilestoneExampleMedia)).toBe(false);
    }
    const { rightsRef: _omit, ...withoutRights } = media;
    expect(isRenderableMilestoneMedia(withoutRights as MilestoneExampleMedia)).toBe(false);
  });
});
