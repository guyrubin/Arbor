/**
 * Arbor 3.0 V15 wave 2 lane KB — fail-closed knowledge by DIRECT id and from
 * cached/persisted lists (KN-03 / KB-02), the Talking area's rendered items
 * (KB-01), programs / onboarding / library at the expiry instant and on a bad
 * clock (KB-03), and program week items that fail review (KB-05).
 * Learn closed at 22:00 UTC on Dec 2. Hard moments, practices and programs closed two hours later.
 * Pure-function tests; synthetic fixtures only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LEARN_CARDS, learnCardById, liveLearnCards } from "../learn/learnCards";
import { LEARN_PILOT, isLearnPilotCard, isLearnPilotPublishable } from "../learn/learnPilotRelease";
import { programWeekLesson } from "../lib/programs/weekLesson";
import { scriptCard } from "../components/behaviors/hardMomentLastTime";
import { acceptHardMomentStep } from "../components/overview/hardMomentStep";
import { availableHardMomentCards } from "./selectCards";
import { hardMomentCatalogue } from "./hardMomentCards";
import { HARD_MOMENT_PILOT } from "./pilotRelease";
import { publicGuideCards, readPublicGuideQuery } from "./publicHardMoments";
import { PRACTICES, isPracticePublishable, type Practice } from "./practices";
import { PRACTICE_PILOT_UNTIL, practicePilotOpen, practiceRenderable, programRenderable } from "./pilotRenderable";
import { PILOT_BETA_UNTIL } from "./pilotWindow";
import { PROGRAMS, programById, programWeek } from "./programs";
import { programPageModel, startablePrograms } from "../lib/programPage";
import { activeProgramWeek, enrolInProgram, pauseEnrolment, resumeEnrolmentSet, validEnrolments, type ProgramEnrolment } from "../lib/programs/enrolment";
import { programRunFacts } from "../components/program/ProgramRunNow";
import { areaLanes, type AreaLaneInput } from "../lib/areas/lanes";
import { ALL_MILESTONES } from "../lib/milestoneData";
import { canComposePlan, PATTERN_IDS } from "../lib/library/plans/planVisibility";

// Load the catalogue while batch 4 is still eligible, then check expiry at call time.
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 1) }); });
vi.useRealTimers();

const EXPIRY_UTC = Date.UTC(2026, 11, 3);
const LAST = new Date(EXPIRY_UTC - 1);
const AT = new Date(EXPIRY_UTC);
const BAD = new Date(Number.NaN);
const LEARN_AT = new Date(Date.UTC(2026, 11, 2, 22));
const LEARN_LAST = new Date(LEARN_AT.getTime() - 1);
const MAR_1_2027 = new Date("2027-03-01T12:00:00+02:00");
const PILOT_LEARN_ID = Object.keys(LEARN_PILOT.entries)[0];
const CORE_LEARN_ID = LEARN_CARDS.find((c) => !isLearnPilotCard(c.id))!.id;
afterEach(() => { vi.useRealTimers(); });

/** Temporarily patch a shipped (unfrozen) record, always restoring it. */
function patched<T extends object, R>(record: T, patch: Partial<T>, run: () => R): R {
  const was = { ...record };
  Object.assign(record, patch);
  try { return run(); } finally { Object.assign(record, was); for (const k of Object.keys(patch)) if (!(k in was)) delete (record as Record<string, unknown>)[k]; }
}

describe("KN-03 / KB-02 · Learn cards by direct id and from the cached catalogue", () => {
  it("a pilot card opens by id through the last millisecond, never at the instant or on a bad clock", () => {
    expect(LEARN_CARDS.some((c) => c.id === PILOT_LEARN_ID)).toBe(true); // module loaded before expiry: it is cached
    expect(learnCardById(PILOT_LEARN_ID, LEARN_LAST)?.id).toBe(PILOT_LEARN_ID);
    expect(learnCardById(PILOT_LEARN_ID, LEARN_AT)).toBeUndefined();
    expect(learnCardById(PILOT_LEARN_ID, BAD)).toBeUndefined();
    // A non-pilot card is not clock-bound.
    expect(learnCardById(CORE_LEARN_ID, LEARN_AT)?.id).toBe(CORE_LEARN_ID);
  });
  it("the default clock closes deep links, saved bookmarks and a program week's lesson at the instant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(LEARN_AT);
    expect(learnCardById(PILOT_LEARN_ID)).toBeUndefined();
    // ChildMemory's saved reads (persisted ids) resolve through learnCardById.
    expect([PILOT_LEARN_ID, CORE_LEARN_ID].map((id) => learnCardById(id)).filter(Boolean).map((c) => c!.id)).toEqual([CORE_LEARN_ID]);
    expect(programWeekLesson({ lesson: PILOT_LEARN_ID })).toBeNull();
  });
  it("the cached catalogue drops every pilot card at the instant and on a bad clock, keeping the rest", () => {
    const pilotCount = LEARN_CARDS.filter((c) => isLearnPilotCard(c.id)).length;
    expect(pilotCount).toBeGreaterThan(0);
    expect(liveLearnCards(LEARN_LAST)).toHaveLength(LEARN_CARDS.length);
    for (const now of [LEARN_AT, BAD]) {
      const live = liveLearnCards(now);
      expect(live.some((c) => isLearnPilotCard(c.id))).toBe(false);
      expect(live).toHaveLength(LEARN_CARDS.length - pilotCount);
    }
  });
  it("a withdrawn pilot card is refused by the gate every by-id lookup runs", () => {
    const card = LEARN_CARDS.find((c) => c.id === PILOT_LEARN_ID)!;
    expect(isLearnPilotPublishable(card, LEARN_LAST, { ...LEARN_PILOT, withdrawnIds: [PILOT_LEARN_ID] })).toBe(false);
    expect(isLearnPilotPublishable(card, LEARN_LAST, { ...LEARN_PILOT, status: "withdrawn" })).toBe(false);
  });
});

describe("KN-03 / KB-02 · hard-moment guides by stored id, by tap and by public deep link", () => {
  it("a stored coRegulationScript id names its guide only while the release is live", () => {
    expect(scriptCard("hitting", LAST)?.id).toBe("hitting");
    expect(scriptCard("hitting", AT)).toBeUndefined();
    expect(scriptCard("hitting", BAD)).toBeUndefined();
    vi.useFakeTimers();
    vi.setSystemTime(AT);
    expect(scriptCard("hitting")).toBeUndefined();
  });
  it("a retired guide names nothing by stored id, even inside the window", () => {
    const card = hardMomentCatalogue.find((c) => c.id === "tantrum")!;
    patched(card, { reviewStatus: "retired" }, () => expect(scriptCard("tantrum", LAST)).toBeUndefined());
    expect(scriptCard("tantrum", LAST)?.id).toBe("tantrum");
  });
  it("accepting a guide by id re-checks the release at the tap", () => {
    const accept = vi.fn();
    const ctx = { locale: "en" as const, ageMonths: 36 };
    expect(acceptHardMomentStep("hitting", { ...ctx, now: LAST }, "tiny", accept)).toBe(true);
    expect(acceptHardMomentStep("hitting", { ...ctx, now: AT }, "tiny", accept)).toBe(false);
    expect(acceptHardMomentStep("hitting", { ...ctx, now: BAD }, "tiny", accept)).toBe(false);
    expect(acceptHardMomentStep("hitting", { ...ctx, now: LAST, release: { ...HARD_MOMENT_PILOT, withdrawnIds: ["hitting"] } }, "tiny", accept)).toBe(false);
    expect(accept).toHaveBeenCalledTimes(1);
  });
  it("/guides/<id> resolves through the gated list: nothing at the instant, on a bad clock or once withdrawn", () => {
    const query = readPublicGuideQuery("/guides/hitting", "?lang=en", "en");
    const byId = (now: Date, release = HARD_MOMENT_PILOT) => publicGuideCards(query, now, release).find((c) => c.id === query.id);
    expect(byId(LAST)?.id).toBe("hitting");
    expect(byId(AT)).toBeUndefined();
    expect(byId(BAD)).toBeUndefined();
    expect(byId(LAST, { ...HARD_MOMENT_PILOT, withdrawnIds: ["hitting"] })).toBeUndefined();
  });
});

const practice = (id: string) => PRACTICES.find((p) => p.id === id)!;
const stamp = (reviewDueAt: string) => ({ reviewStatus: "approved" as const, review: { reviewedBy: "Synthetic Reviewer", reviewedAt: "2026-11-01T00:00:00Z", reviewDueAt } });

describe("KN-03 / KB-02 · practices and programs by id", () => {
  it("a draft practice renders in the pilot window only; retired never; approved only inside its review window", () => {
    const p = PRACTICES[0];
    expect(p.reviewStatus).toBe("draft");
    expect(practiceRenderable(p, LAST)).toBe(true);
    expect(practiceRenderable(p, AT)).toBe(false);
    expect(practiceRenderable(p, MAR_1_2027)).toBe(false);
    expect(practiceRenderable(p, LAST)).toBe(true);
    expect(practiceRenderable(p, AT)).toBe(false);
    expect(practiceRenderable(p, BAD)).toBe(false);
    expect(practiceRenderable({ ...p, reviewStatus: "retired" }, LAST)).toBe(false);
    const signed: Practice = { ...p, ...stamp("2027-10-01T00:00:00Z") };
    expect(isPracticePublishable(signed, AT)).toBe(true);
    expect(practiceRenderable(signed, AT)).toBe(true); // a signed practice outlives the pilot
    expect(practiceRenderable(signed, BAD)).toBe(false);
    const lapsed: Practice = { ...p, ...stamp("2026-12-01T00:00:00Z") };
    expect(practiceRenderable(lapsed, new Date("2026-12-06T12:00:00Z"))).toBe(false); // past due never falls back to the pilot
  });
  it("a program by id renders while draft in the window; retired never; signed past the pilot", () => {
    for (const program of PROGRAMS) {
      expect(programRenderable(program, LAST)).toBe(true);
      expect(programRenderable(program, AT)).toBe(false);
      expect(programRenderable(program, MAR_1_2027)).toBe(false);
      expect(programRenderable(program, LAST)).toBe(true);
      expect(programRenderable(program, AT)).toBe(false);
      expect(programRenderable(program, BAD)).toBe(false);
      expect(programRenderable({ reviewStatus: "retired" }, LAST)).toBe(false);
      expect(programRenderable({ reviewStatus: "approved" }, AT)).toBe(true);
    }
  });
  it("the original absolute expiry instants survive the calendar transition", () => {
    expect(PRACTICE_PILOT_UNTIL).toBe("2026-12-03T00:00:00.000Z");
    expect(Date.parse(PRACTICE_PILOT_UNTIL)).toBe(EXPIRY_UTC);
    expect(Date.parse(PILOT_BETA_UNTIL)).toBe(EXPIRY_UTC);
    expect(Date.parse(LEARN_PILOT.expiresAt)).toBe(LEARN_AT.getTime());
    expect(HARD_MOMENT_PILOT.expiresAt).toBe(PILOT_BETA_UNTIL);
  });
  it("the superseded March deadline cannot reopen any drafts", () => {
    expect(practicePilotOpen(MAR_1_2027)).toBe(false);
    expect(practiceRenderable(PRACTICES[0], MAR_1_2027)).toBe(false);
    for (const program of PROGRAMS) expect(programRenderable(program, MAR_1_2027)).toBe(false);
    expect(learnCardById(PILOT_LEARN_ID, MAR_1_2027)).toBeUndefined();
    expect(liveLearnCards(MAR_1_2027).some((c) => isLearnPilotCard(c.id))).toBe(false);
    expect(publicGuideCards({ locale: "en", age: null }, MAR_1_2027)).toEqual([]);
  });
  it("the default wall clock and a bad clock: open one millisecond before the practice instant, closed at it", () => {
    vi.useFakeTimers();
    vi.setSystemTime(LAST);
    expect(practicePilotOpen()).toBe(true);
    expect(practiceRenderable(PRACTICES[0])).toBe(true);
    vi.setSystemTime(AT);
    expect(practicePilotOpen()).toBe(false);
    expect(practiceRenderable(PRACTICES[0])).toBe(false);
    for (const program of PROGRAMS) expect(programRenderable(program)).toBe(false);
    vi.useRealTimers();
    expect(practicePilotOpen(BAD)).toBe(false);
  });
});

const INPUTS = { childId: "child-1", actionLoops: [], observations: [], sleepLogs: [] };
const enrol = (at: Date, programId = "talk-together"): ProgramEnrolment => {
  const r = enrolInProgram([], programId, at);
  if ("reason" in r) throw new Error(r.reason);
  return r.enrolment;
};
const STARTED = new Date(EXPIRY_UTC - 10 * 86_400_000);

it("blocks starts, resumes and cached weekly guidance at expiry without deleting the row", () => {
  for (const { id } of PROGRAMS) {
    const result = enrolInProgram([], id, LAST);
    if ("reason" in result) throw new Error(result.reason);
    const row = result.enrolment;
    const paused = pauseEnrolment(row, LAST);
    expect(activeProgramWeek([row], LAST)?.program.id).toBe(id);
    expect(resumeEnrolmentSet([paused], paused, LAST).ok).toBe(true);
    for (const now of [AT, new Date(EXPIRY_UTC + 1), BAD]) {
      expect(enrolInProgram([], id, now).ok).toBe(false);
      expect(resumeEnrolmentSet([paused], paused, now).ok).toBe(false);
      expect(activeProgramWeek([row], now)).toBeNull();
      expect(validEnrolments([row])).toEqual([row]);
    }
  }
});

describe("KB-03 · programs, onboarding and the library at the instant and on a bad clock", () => {
  it("programs: the page model and the chooser stay open only through the two-hour gap after Learn closes", () => {
    const e = enrol(STARTED);
    expect(programPageModel([e], INPUTS, LAST, "en")).not.toBeNull();
    expect(programPageModel([e], INPUTS, LEARN_AT, "en")).not.toBeNull();
    for (const now of [LEARN_LAST, LEARN_AT, LAST]) {
      expect(startablePrograms(36, "en", now).map((p) => p.id).sort()).toEqual(PROGRAMS.map((p) => p.id).sort());
    }
  });
  it("programs: the page model and the chooser close at the practice/program instant", () => {
    const e = enrol(STARTED);
    expect(programPageModel([e], INPUTS, LAST, "en")).not.toBeNull();
    expect(startablePrograms(36, "en", LAST).map((p) => p.id).sort()).toEqual(PROGRAMS.map((p) => p.id).sort());
    expect(programPageModel([e], INPUTS, AT, "en")).toBeNull();
    expect(startablePrograms(36, "en", AT)).toEqual([]);
  });
  it("programs: the page model and the chooser close on a bad clock", () => {
    const e = enrol(STARTED);
    expect(programPageModel([e], INPUTS, BAD, "en")).toBeNull();
    expect(startablePrograms(36, "en", BAD)).toEqual([]);
  });
  it("onboarding: the first-run guide list (default clock) is empty at the instant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(LAST);
    expect(availableHardMomentCards({ ageMonths: 36, locale: "en" }).length).toBeGreaterThan(0);
    vi.setSystemTime(AT);
    expect(availableHardMomentCards({ ageMonths: 36, locale: "en" })).toEqual([]);
  });
  it("onboarding: the first-run guide list is empty on a bad clock", () => {
    expect(availableHardMomentCards({ ageMonths: 36, locale: "he", now: BAD })).toEqual([]);
  });
  it("library: Learn and unsigned plan books close at the instant", () => {
    expect(liveLearnCards(AT).some((c) => isLearnPilotCard(c.id))).toBe(false);
    const viewer = { uid: "synthetic-family", email: "family@example.com", sandbox: false };
    for (const patternId of PATTERN_IDS) {
      expect(canComposePlan({ patternId, lang: "en", flags: {}, viewer, owners: { uids: [], emails: [] }, now: AT }).ok).toBe(false);
    }
  });
  it("library: Learn and unsigned plan books close on a bad clock", () => {
    expect(learnCardById(PILOT_LEARN_ID, BAD)).toBeUndefined();
    const viewer = { uid: "synthetic-family", email: "family@example.com", sandbox: false };
    for (const patternId of PATTERN_IDS) {
      expect(canComposePlan({ patternId, lang: "en", flags: {}, viewer, owners: { uids: [], emails: [] }, now: BAD }).ok).toBe(false);
    }
  });
});

describe("KB-05 · a program week item that fails review is hidden", () => {
  const e = enrol(STARTED);
  const model = () => programPageModel([e], INPUTS, LAST, "en")!;
  const weekIds = () => programWeek(programById("talk-together")!, model().week)!.practices;

  it("control: this week's practices are the week's own ids inside the window", () => {
    expect(programRunFacts(model(), LAST, "en").practices.map((p) => p.id)).toEqual(weekIds());
  });
  it("a retired practice is dropped from this week's practices", () => {
    const [first, ...rest] = weekIds();
    patched(practice(first) as Practice, { reviewStatus: "retired" }, () => {
      expect(programRunFacts(model(), LAST, "en").practices.map((p) => p.id)).toEqual(rest);
    });
  });
  it("an approved practice past its review due date is dropped (no pilot fallback)", () => {
    const [first, ...rest] = weekIds();
    patched(practice(first) as Practice, stamp(new Date(EXPIRY_UTC - 86_400_000).toISOString()), () => {
      expect(programRunFacts(model(), LAST, "en").practices.map((p) => p.id)).toEqual(rest);
    });
  });
  it("draft practices stay past the Learn instant, go once the practice pilot closes, and the page model itself is gone", () => {
    expect(programRunFacts(model(), LEARN_AT, "en").practices.map((p) => p.id)).toEqual(weekIds());
    const late = enrol(STARTED);
    const lateModel = programPageModel([late], INPUTS, LAST, "en")!;
    expect(lateModel).not.toBeNull();
    expect(programRunFacts(lateModel, LAST, "en").practices.length).toBeGreaterThan(0);
    expect(programRunFacts(lateModel, AT, "en").practices).toEqual([]);
    expect(programRunFacts(model(), BAD, "en").practices).toEqual([]);
    expect(programPageModel([late], INPUTS, AT, "en")).toBeNull();
  });
  it("a retired program has no page model even inside the window", () => {
    patched(programById("talk-together")!, { reviewStatus: "retired" }, () => {
      expect(programPageModel([e], INPUTS, LAST, "en")).toBeNull();
    });
  });
});

describe("KB-01 · every item the Talking area page renders passes its gate and cites a source", () => {
  const NOW = new Date(2026, 11, 1, 10, 30);
  const input = (months: number, now = NOW, extra: Partial<AreaLaneInput> = {}): AreaLaneInput => ({
    domain: "talking", lang: "en", childId: "child-a", childName: "Sam", gender: null,
    comparisonMonths: months, ageMonths: months, milestones: ALL_MILESTONES.map((m) => ({ ...m, checked: false })), now, ...extra,
  });

  it("Do today, Play and Program at several ages", () => {
    for (const months of [3, 9, 14, 20, 30, 40, 52, 64]) {
      const at = `talking@${months}`;
      const lanes = areaLanes(input(months));
      const items = [lanes.doToday, lanes.play.kind === "activity" ? lanes.play.activity : null].filter((a) => a !== null);
      expect(items.length, at).toBeGreaterThan(0);
      for (const item of items) {
        if (item!.kind === "practice") expect(practiceRenderable(practice(item!.id), NOW), `${at} ${item!.id}`).toBe(true);
        expect(item!.source?.label, `${at} ${item!.kind} ${item!.id} source`).toBeTruthy();
      }
      if (lanes.program.kind === "start" || lanes.program.kind === "running") {
        const program = programById(lanes.program.programId)!;
        expect(programRenderable(program, NOW), at).toBe(true);
        expect(program.evidence.sources.length, at).toBeGreaterThan(0);
      }
    }
  });
  it("with an enrolment running, the Program lane is the gated page model", () => {
    const rows = [enrol(new Date(2026, 10, 20, 9))];
    const lanes = areaLanes(input(30, NOW, { programRows: rows }));
    expect(lanes.program.kind).toBe("running");
    const closed = areaLanes(input(30, AT, { programRows: rows }));
    expect(closed.program.kind).not.toBe("running");
    expect(closed.program.kind).not.toBe("start");
  });
  it("at the practice/program instant and on a bad clock no draft practice or draft program renders", () => {
    for (const now of [AT, BAD]) for (const months of [14, 30, 52]) {
      const lanes = areaLanes(input(months, now));
      expect(lanes.doToday?.kind, `${months}`).not.toBe("practice");
      expect(["start", "running"]).not.toContain(lanes.program.kind);
      if (lanes.program.kind === "none") expect(lanes.program.practices).toBe(0);
    }
  });
});
