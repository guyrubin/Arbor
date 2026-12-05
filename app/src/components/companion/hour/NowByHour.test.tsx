import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionLoopEntry } from "../../../actionLoop/model";
import { NOW_HOUR_COPY } from "./nowHourCopy";
import { NOW_BY_HOUR_FLAG } from "./flag";
import { routineDayKey, routineTemplatesForAge, routineToPlan, toggleRoutineStep } from "../../../lib/routineTemplates";
import type { PlanBookDoc } from "../../../lib/library/plans/planBookDoc";
import { verdictTextTokens } from "../../../../scripts/capture/verdict-tokens.mjs";

/* H04 — Now by the hour, rendered through the real NowView (the NowView.test
   harness: synthetic child, mocked app context, no model call). */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  childProfile: { id: "child-a", name: "Noa", age: 4, interests: [], activeGoals: [] } as Record<string, unknown>,
  actionLoop: [] as ActionLoopEntry[], actionLoopReady: true,
  actionPlans: [] as unknown[], approvedMemoryItems: [] as unknown[], behaviorLogs: [] as unknown[],
  appointments: [] as unknown[], books: [] as unknown[], evening: false, familyDates: [] as unknown[],
  openCaptureSheet: vi.fn(), seedCoach: vi.fn(), setActiveTab: vi.fn(), openHardMomentNow: vi.fn(), saveTodayOutcome: vi.fn(async () => {}),
  acceptTodayAction: vi.fn(async () => {}), recordPracticeDose: vi.fn(), requestLearnRead: vi.fn(),
}));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({
  ...state, learnReadIds: [], playLogs: [], milestones: [], pendingCaptureMode: null, consumeCaptureRequest: vi.fn(),
  milestonesLoaded: true, milestonesConfirmed: true, plansConfirmed: true, setRoutineRun: vi.fn(), setRoutineRunStep: vi.fn(),
  activeTodayAction: null, setMilestoneObservation: vi.fn(), restoreMilestone: vi.fn(), removeTodayAction: vi.fn(), addMoment: vi.fn(async () => null),
}) }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "local-sandbox" } }) }));
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../../hooks/useChildCollection", () => ({ useChildCollection: (_id: string, collection: string) => ({
  items: collection === "appointments" ? state.appointments : collection === "books" ? state.books : collection === "behaviorLogs" ? state.behaviorLogs : [],
  loaded: true, confirmed: true, error: false, isCurrent: () => true, upsert: vi.fn(),
}) }));
vi.mock("../../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../../hooks/useLastVisit", () => ({ useLastVisit: () => ({ previousVisitAt: null, isReturning: false }) }));
vi.mock("../../overview/useLifecycleMoment", () => ({ useLifecycleMoment: () => ({ moment: null }) }));
vi.mock("../../overview/useCompanionOffer", () => ({ useCompanionOffer: () => ({ offer: null, appointment: state.appointments[0] ?? null, ledger: {}, snooze: vi.fn() }) }));
vi.mock("../now10/familyPlanSlot", async (original) => {
  const real = await original<typeof import("../now10/familyPlanSlot")>();
  return { ...real, useFamilyPlanDatesForNow: () => state.familyDates };
});
vi.mock("../NowTodayLines", () => ({ NowAgendaExtras: () => null, NowNoticeExtras: () => null, NowWhatChangedLines: () => null }));
vi.mock("../NowGuideReader", () => ({ default: () => null }));
vi.mock("../../../lib/timeOfDay", () => ({ bedtimeDoorOpen: () => state.evening }));
vi.mock("../../../hooks/useTodaysFocus", () => ({ useTodaysFocus: () => ({ focus: null, loading: false, error: false, regenerate: vi.fn() }) }));
vi.mock("../../trust/TrustLink", () => ({ TrustLink: () => null }));
// The lease window (a run finished from the Focus) cannot be reached by one static render; this switch
// makes useRoutineFocus return today's complete card, as it does during ROUTINE_LEASE_MS.
const leaseOverride = vi.hoisted(() => ({ on: false }));
vi.mock("./useRoutineNow", async (original) => {
  const real = await original<typeof import("./useRoutineNow")>();
  const { todaysRhythm } = await import("../togetherRhythm");
  const { routineTemplatesForAge: forAge, routineDayKey: dayKey, routineIdOfPlan } = await import("../../../lib/routineTemplates");
  return { ...real, useRoutineFocus: (now: Date, lang: "en" | "he") => {
    const open = real.useRoutineFocus(now, lang);
    if (open || !leaseOverride.on) return open;
    const plan = (state.actionPlans as { id: string }[])[0] as never;
    const routine = forAge(48).find((r) => r.id === routineIdOfPlan(plan));
    return routine ? todaysRhythm([routine], () => plan, dayKey(now), lang)[0] ?? null : null;
  } };
});
// Likewise the plan-night hold (a night recorded from the Focus during this mount; usePlanNightFocus.test
// covers the hook): this switch makes it hold for a static render.
const nightHold = vi.hoisted(() => ({ on: false }));
vi.mock("./usePlanNightFocus", async (original) => {
  const real = await original<typeof import("./usePlanNightFocus")>();
  return { usePlanNightFocus: (plan: { review: boolean } | null, now: Date) => real.usePlanNightFocus(plan as never, now) || (nightHold.on && !!plan && !plan.review) };
});
import NowView from "../NowView";

const HOURS = {
  morning: new Date(2026, 10, 16, 7, 41),
  day: new Date(2026, 10, 16, 13, 10),
  evening: new Date(2026, 10, 16, 19, 40),
  // Sunday evening. H04 Phase B (Release 2): the look-back leads once the week has something in it;
  // the empty week of this preset keeps Sunday an ordinary evening (nothing is invented).
  sunday: new Date(2026, 10, 22, 19, 40),
} as const;
/** The hour each preset renders as (an empty week has no look-back to draw). */
const SHOWN = { morning: "morning", day: "day", evening: "evening", sunday: "evening" } as const;

const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/** The visible own-text strings of the page (each element's text run). */
const texts = (html: string) => html.split(/<[^>]+>/).map((s) => s.trim()).filter(Boolean);
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

function morningRoutine(startedMs: number) {
  const routine = routineTemplatesForAge(48).find((r) => r.id === "morning")!;
  return routineToPlan(routine, "en", "Noa", startedMs);
}
const planDoc = (over: Partial<PlanBookDoc> = {}): PlanBookDoc => ({
  id: "plan-dropoff.c1", bookId: "plan-dropoff.c1", kind: "plan", pattern: "plan-dropoff", lang: "en",
  stepMenuIds: ["goodbye-ritual", "thing-from-home", "door-opens-again"], minutes: 5, time: "evening", boxItemIds: ["book"], durationDays: 14,
  approvedAt: new Date(2026, 10, 8, 18).toISOString(), approvedBy: "p", createdAt: new Date(2026, 10, 8, 18).toISOString(), updatedAt: "t", status: "active", ...over,
} as PlanBookDoc);

beforeEach(() => {
  vi.useFakeTimers();
  state.lang = "en"; state.actionLoop = []; state.actionPlans = []; state.behaviorLogs = []; state.appointments = []; state.books = []; state.evening = false; state.familyDates = [];
  state.childProfile = { id: "child-a", name: "Noa", age: 4, interests: [], activeGoals: [] };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("H04 · Now by the hour, every hour, EN + HE", () => {
  for (const lang of ["en", "he"] as const) {
    for (const [hour, at] of Object.entries(HOURS) as [keyof typeof HOURS, Date][]) {
      it(`${lang} ${hour}: one focus, at most two items, the end line last, one primary, no verdict`, () => {
        state.lang = lang; vi.setSystemTime(at);
        const shown = SHOWN[hour];
        const html = renderToStaticMarkup(<NowView />);
        const copy = NOW_HOUR_COPY[lang];
        expect(count(html, /data-hour-focus=/g)).toBe(1);
        expect(count(html, /data-hour-item=/g)).toBeLessThanOrEqual(2);
        const end = html.indexOf('data-testid="now-hour-end"');
        expect(end).toBeGreaterThan(-1);
        expect(end).toBeGreaterThan(html.lastIndexOf("data-hour-item="));
        expect(end).toBeGreaterThan(html.indexOf("data-hour-focus="));
        expect(words(html)).toContain(copy.end(copy.endWord[shown]));
        expect(count(html, /data-primary-move=/g)).toBe(1);
        expect(verdictTextTokens(texts(html))).toBe(0);
        // The h1 is the hour's greeting (the guide's first stop carries the hour's reason on desktop).
        expect(count(html, /<h1/g)).toBe(1);
        expect(html).toMatch(new RegExp(`data-testid="now-kicker" data-hour="${shown}"`));
        expect(words(html)).toContain(copy.hello[shown][0]);
        // NOW-01 (AB-Now-D): Today ends at the end line; only the children's rail follows it
        // (no "rest of the week" heading, no question row, no Coming up / Worth knowing sections).
        expect(html).not.toContain('data-testid="now-hour-kept"');
        expect(words(html)).not.toContain(copy.keptSection);
        const after = html.slice(end);
        expect(after).not.toMatch(/data-hour-item=|data-testid="now-question-row"|data-module="now-route|class="now-route/);
        // Right now's standalone line is folded into the hour list.
        expect(html).not.toContain('class="now-right-now ');
        // Each item's line carries its direction on the text span, never on an icon's row.
        for (const m of html.matchAll(/<li class="nh-item"[\s\S]*?<\/li>/g)) {
          expect(m[0]).not.toMatch(/<span class="nh-tile[^"]*"[^>]*dir=/);
          if (/nh-item-title/.test(m[0])) expect(m[0]).toMatch(/class="nh-item-title[^"]*"><span dir="auto">/);
        }
        // The child's line under the list.
        expect(html).toContain('data-testid="now-child-line"');
        expect(html.indexOf('data-testid="now-child-lines"')).toBeGreaterThan(end);
        if (lang === "he") expect(html).toContain('dir="rtl"');
      });
    }
  }
});

describe("H04 · what leads at each hour", () => {
  it("morning: the started morning routine leads; its first open step is the one primary; the say line follows", () => {
    vi.setSystemTime(HOURS.morning);
    state.actionPlans = [morningRoutine(new Date(2026, 10, 2, 7, 30).getTime())];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="routine"');
    expect(html).toContain('data-module="now-routine"');
    // JOURNEY-11: the routine lead is violet — "<routine> · step n of N", the current step in the
    // display face, ONE Done (it ticks the current step) as the primary.
    expect(html).toMatch(/data-testid="routine-run-done"[^>]*data-primary-move="choose-next-step"|data-primary-move="choose-next-step"[^>]*data-testid="routine-run-done"/);
    expect(html).toContain('class="nh-rf-title"');
    expect(count(html, /data-primary-move=/g)).toBe(1);
    // "step 1 of n" is a position, never an achievement ratio.
    expect(words(html)).toMatch(/· step 1 of \d+/);
    expect(verdictTextTokens(texts(html))).toBe(0);
    // The source line names the routine's own start day.
    expect(words(html)).toContain(NOW_HOUR_COPY.en.fromRoutine("Nov 2, 2026"));
    expect(html).toContain('data-hour-item="sayAtDoor"');
    expect(html).toContain('data-testid="now-routine-open"');
  });

  it("day: notice or practice leads, a moment to keep follows", () => {
    vi.setSystemTime(HOURS.day);
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toMatch(/data-hour-focus="(notice|practice)"/);
    expect(html).toContain('data-hour-item="keepMoment"');
    expect(html).not.toContain('data-hour-item="sayAtDoor"');
  });

  it("evening: the plan book leads with the night trail, Open the book the one primary; Waiting does not repeat it", () => {
    vi.setSystemTime(HOURS.evening); state.evening = true;
    state.books = [planDoc()];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="planNight"');
    expect(html).toContain('data-module="now-plan-night"');
    expect(html).toMatch(/data-plan-open=""[^>]*data-primary-move="choose-next-step"/);
    expect(count(html, /data-primary-move=/g)).toBe(1);
    // NOW-02: the book focus card is drawn once — no Yes/Not tonight, no "How Arbor decides" foot.
    expect(count(html, /data-testid="now-book-focus"/g)).toBe(1);
    expect(html).not.toContain('class="now-plan-foot"');
    expect(html).toContain('data-plan-trail=""');
    expect(words(html)).toContain(NOW_HOUR_COPY.en.nightOf(9, 14));
    expect(verdictTextTokens(texts(html))).toBe(0);
    // A night already kept when Now opens (answered earlier or on the plan's page): the book leaves the Focus
    // (done things leave the list); its Undo lives on the plan's own page, not drawn again on Now.
    state.books = [{ ...planDoc(), nights: ["2026-11-16"] }];
    const kept = renderToStaticMarkup(<NowView />);
    expect(kept).not.toContain('data-hour-focus="planNight"');
    expect(count(kept, /data-plan-night-done/g)).toBeLessThanOrEqual(1);
  });

  it("evening: a night recorded from the Focus keeps the Focus — receipt, Undo and journal in place, not redrawn in Waiting (critic r2)", () => {
    vi.setSystemTime(HOURS.evening); state.evening = true;
    state.books = [{ ...planDoc(), nights: ["2026-11-16"] }];
    nightHold.on = true;
    try {
      const html = renderToStaticMarkup(<NowView />);
      expect(html).toContain('data-hour-focus="planNight"');
      const focus = html.slice(html.indexOf('data-module="now-plan-night"'));
      const focusEnd = focus.indexOf("</section></section>");
      const inFocus = focusEnd > 0 ? focus.slice(0, focusEnd) : focus;
      expect(inFocus).toContain("data-plan-night-done");
      // NOW-02: the receipt carries its Undo in place.
      expect(inFocus).toContain('data-testid="now-book-night-kept"');
      // One home: the book card is drawn once, its receipt once, one primary.
      expect(count(html, /data-testid="now-book-focus"/g)).toBe(1);
      expect(count(html, /data-plan-night-done/g)).toBe(1);
      expect(count(html, /data-primary-move=/g)).toBe(1);
    } finally { nightHold.on = false; }
  });

  it("evening without a plan book: the record question leads, the parent's own words only", () => {
    vi.setSystemTime(HOURS.evening);
    state.behaviorLogs = [{ id: "parent-note", timestamp: "2026-07-09T08:10:00", behaviorType: "Moment", trigger: "Calmed and put shoes on within eight minutes.", notes: "", response: "Never quote this generated response." }];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="record"');
    expect(html).toContain('data-module="now-record"');
    expect(html).not.toContain("Never quote this generated response.");
  });

  it("Sunday evening with an empty week (no look-back to draw): bedtime keeps the Focus, the hour is an ordinary evening", () => {
    vi.setSystemTime(HOURS.sunday);
    state.books = [planDoc({ approvedAt: new Date(2026, 10, 18, 18).toISOString(), createdAt: new Date(2026, 10, 18, 18).toISOString() })];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="planNight"');
    expect(html).toContain('data-hour="evening"');
    expect(html).not.toContain('data-hour="sunday"');
    expect(words(html)).not.toContain(NOW_HOUR_COPY.en.hello.sunday[0]);
    expect(words(html)).not.toContain(NOW_HOUR_COPY.en.why.sunday);
    expect(words(html)).not.toContain(NOW_HOUR_COPY.en.end(NOW_HOUR_COPY.en.endWord.sunday));
    expect(count(html, /data-primary-move=/g)).toBe(1);
  });

  // H04 Phase B (Release 2): the Sunday look-back is built and leads Sunday from 16:00.
  for (const lang of ["en", "he"] as const) {
    it(`${lang} Sunday look-back: the week leads, three answers, counts with units, one primary, no verdict`, async () => {
      const { LOOK_BACK_COPY } = await import("./lookBackModel");
      state.lang = lang; vi.setSystemTime(HOURS.sunday);
      state.behaviorLogs = [{ id: "m1", timestamp: new Date(2026, 10, 20, 8).toISOString(), behaviorType: "Moment", trigger: "Put shoes on.", notes: "", response: "" },
        { id: "m2", timestamp: new Date(2026, 10, 21, 8).toISOString(), behaviorType: "Moment", trigger: "Sang.", notes: "", response: "" }];
      const html = renderToStaticMarkup(<NowView />);
      const c = LOOK_BACK_COPY[lang], copy = NOW_HOUR_COPY[lang];
      expect(html).toContain('data-hour-focus="lookBack"');
      expect(html).toContain('data-hour="sunday"');
      expect(html).toContain('data-module="now-look-back"');
      expect(words(html)).toContain(c.eyebrow);
      expect(words(html)).toContain(c.weekTitle);
      expect(words(html)).toContain(`2 ${c.kept(2)}`);
      expect(words(html)).toContain(c.feel.easier);
      expect(words(html)).toContain(c.sameOrHarder);
      expect(words(html)).toContain(copy.end(copy.endWord.sunday));
      expect(count(html, /data-primary-move=/g)).toBe(1);
      expect(verdictTextTokens(texts(html))).toBe(0);
      expect(words(html)).not.toMatch(/%|\bscore\b/i);
    });
  }

  it("an upcoming visit is never drawn twice (the focus or an item, never again in Coming up)", () => {
    vi.setSystemTime(HOURS.day);
    state.appointments = [{ id: "visit-a", who: "", role: "Speech therapist", profession: "slp", when: "", whenIso: "2026-11-17T10:00:00", mode: "In person", status: "confirmed" }];
    const html = renderToStaticMarkup(<NowView />);
    // The day hour has no visit item: the visit leads, or (NOW-01: no Coming up on Today) it waits on Week. Never twice.
    expect(count(html, /Speech therapist/g)).toBeLessThanOrEqual(1);
  });

  it("midday: a started nap routine stays on Now (an item after the hour's own notice or practice)", () => {
    vi.setSystemTime(HOURS.day);
    const nap = routineTemplatesForAge(24).find((r) => r.id === "nap")!;
    state.childProfile = { ...state.childProfile, age: 2 };
    state.actionPlans = [routineToPlan(nap, "en", "Noa", new Date(2026, 10, 2, 13).getTime())];
    const html = renderToStaticMarkup(<NowView />);
    // The day's own notice or practice leads; the nap is the first item, a glance that opens its board.
    expect(html).toMatch(/data-hour-focus="(notice|practice)"/);
    expect(html).toContain('data-hour-item="routine"');
    expect(html).toContain('data-testid="now-hour-action-routine"');
    expect(html).not.toContain('data-module="now-routine"');
    expect(count(html, /data-primary-move=/g)).toBe(1);
  });

  it("evening: a started bedtime routine leads when no plan book is open; the plan book outranks it", () => {
    vi.setSystemTime(HOURS.evening);
    const bedtime = routineTemplatesForAge(48).find((r) => r.id === "bedtime")!;
    state.actionPlans = [routineToPlan(bedtime, "en", "Noa", new Date(2026, 10, 2, 19).getTime())];
    let html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="routine"');
    expect(html).toContain('data-module="now-routine"');
    expect(count(html, /data-primary-move=/g)).toBe(1);
    state.books = [planDoc()];
    html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="planNight"');
    // NOW-03: the bedtime routine is the first stop of the evening strip beside the book (phone: the chips).
    expect(html).not.toContain('data-hour-item="routine"');
    const strip = html.slice(html.indexOf('data-testid="now-evening-strip"'));
    expect(html).toContain('data-testid="now-evening-strip"');
    expect(strip).toContain(bedtime.title.en);
    expect(count(html, /data-primary-move=/g)).toBe(1);
  });

  it("Family plan dates: one drawn as an hour item is not listed again in Coming up", () => {
    const line = (id: string, date: string, day: number, title: string) => ({ id, weekday: "Tue", day, nobody: false, title, date, onOpen: () => {} });
    // Morning: the first date is the familyDate item.
    vi.setSystemTime(HOURS.morning);
    state.familyDates = [line("fd-tomorrow", "2026-11-17", 17, "Swim bag to school"), line("fd-later", "2026-11-19", 19, "Grandma picks up")];
    let html = renderToStaticMarkup(<NowView />);
    if (html.includes('data-hour-item="familyDate"')) expect(count(html, /Swim bag to school/g)).toBe(1);
    // NOW-01: Today has no Coming up list; a later date waits on Week (#/weekly), never drawn twice.
    expect(count(html, /Grandma picks up/g)).toBeLessThanOrEqual(1);
    // Evening: tomorrow's date is a Before tomorrow row, the later one stays in Coming up, each once.
    vi.setSystemTime(HOURS.evening);
    html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-item="beforeTomorrow"');
    expect(count(html, /Swim bag to school/g)).toBe(1);
    expect(count(html, /Grandma picks up/g)).toBeLessThanOrEqual(1);
    // NOW-07: Before tomorrow is a count headline over owned, timed rows, and it links to the week.
    expect(html).toContain('data-testid="now-before-tomorrow-head"');
  });

  it("morning: a visit item is not drawn again in Coming up", () => {
    vi.setSystemTime(HOURS.morning);
    state.actionPlans = [morningRoutine(new Date(2026, 10, 2, 7, 30).getTime())];
    state.appointments = [{ id: "visit-a", who: "", role: "Speech therapist", profession: "slp", when: "", whenIso: "2026-11-17T10:00:00", mode: "In person", status: "confirmed" }];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="routine"');
    expect(html).toContain('data-hour-item="visit"');
    expect(html).not.toContain("now-glance-visit");
  });

  it("a routine just finished from the Focus (the lease) still has exactly one primary: the routine's door", () => {
    vi.setSystemTime(HOURS.morning);
    const plan = morningRoutine(new Date(2026, 10, 2, 7, 30).getTime());
    state.actionPlans = [plan];
    expect(renderToStaticMarkup(<NowView />)).toContain('data-hour-focus="routine"');
    const day = routineDayKey(HOURS.morning);
    const steps = routineTemplatesForAge(48).find((r) => r.id === "morning")!.steps;
    state.actionPlans = [steps.reduce((p, _s, i) => toggleRoutineStep(p as never, day, i), plan)];
    // A fresh static render has no lease (that is useRoutineFocus.test's); hold it by mocking the hook's open card as complete.
    leaseOverride.on = true;
    try {
      const html = renderToStaticMarkup(<NowView />);
      expect(html).toContain('data-hour-focus="routine"');
      expect(count(html, /data-primary-move=/g)).toBe(1);
      expect(html).toMatch(/data-testid="now-routine-open"[^>]*data-primary-move="choose-next-step"/);
    } finally { leaseOverride.on = false; }
  });

  it("urgent: the help lines and the end line stand alone", () => {
    vi.setSystemTime(HOURS.day);
    state.childProfile = { ...state.childProfile, onboardingUrgentNoticeAt: HOURS.day.toISOString() };
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="urgent"');
    expect(html).not.toContain("data-hour-item=");
    expect(html).toContain('data-testid="now-hour-end"');
    expect(html).not.toContain('data-testid="now-child-lines"');
  });

  it("a chosen step outranks the evening's plan book (safety precedence)", () => {
    vi.setSystemTime(HOURS.evening); state.books = [planDoc()];
    state.actionLoop = [{ id: "step-a", recommendation: "Sit together for one page.", source: "coach", status: "accepted", acceptedAt: "2026-11-15T20:00:00", capacity: "tiny" } as ActionLoopEntry];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-hour-focus="step"');
    expect(count(html, /data-primary-move=/g)).toBe(1);
  });
});

describe("H04 · a fresh child (no age, nothing kept)", () => {
  for (const [hour, at] of Object.entries(HOURS) as [keyof typeof HOURS, Date][]) {
    it(`${hour}: the existing recommendation (or tonight) leads, the list still ends, and no empty count is said`, () => {
      vi.setSystemTime(at);
      state.childProfile = { id: "child-new", name: "Mia", interests: [], activeGoals: [] };
      const html = renderToStaticMarkup(<NowView />);
      expect(count(html, /data-hour-focus=/g)).toBe(1);
      expect(html).toContain('data-testid="now-hour-end"');
      const list = html.slice(html.indexOf('<div class="nh"'), html.indexOf("</section>", html.indexOf('data-testid="now-child-lines"')));
      expect(words(list)).not.toMatch(/(?<![\d:])0(?![\d:])/);
      expect(count(html, /data-primary-move=/g)).toBe(1);
    });
  }
});

describe("H04 · the flag", () => {
  it("arbor.flags.nowByHour = 0 brings back the v10.1 Now on this device", () => {
    vi.setSystemTime(HOURS.evening);
    vi.stubGlobal("localStorage", { getItem: (key: string) => (key === NOW_BY_HOUR_FLAG ? "0" : null), setItem: () => {}, removeItem: () => {} });
    const html = renderToStaticMarkup(<NowView />);
    expect(html).not.toContain("data-hour-focus=");
    expect(html).not.toContain('data-testid="now-hour-end"');
    expect(html).toContain('class="kicker" data-testid="now-kicker"');
  });
});
