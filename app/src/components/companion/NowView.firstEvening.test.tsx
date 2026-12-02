/* H11 (Arbor 2.0): the first evening's close renders on Now under the real
   lifecycle and offer hooks — at 21:30 (inside the default quiet hours, when
   the proactive slot is empty) and after a card keep (when a pending follow-up
   holds the slot) — and an open is never what uses it up unseen. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { readLifecycleLedger } from "../../lib/lifecycleState";
import { decideOffer } from "../../lib/companionOffer";

const state = vi.hoisted(() => ({
  childProfile: {} as Record<string, unknown>,
  actionLoop: [] as ActionLoopEntry[],
  actionPlans: [] as { id: string; title: string }[],
}));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  ...state, actionLoopReady: true, approvedMemoryItems: [], behaviorLogs: [], playLogs: [], checkedMilestones: [], milestones: [],
  milestonesLoaded: true, milestonesConfirmed: true, appointments: [], pendingMemoryItems: [], learnReadIds: [], pendingCaptureMode: null,
  activeTodayAction: null, updateChild: vi.fn(async () => {}), consumeCaptureRequest: vi.fn(), openCaptureSheet: vi.fn(), seedCoach: vi.fn(),
  setActiveTab: vi.fn(), saveTodayOutcome: vi.fn(async () => {}), saveTodayObservation: vi.fn(async () => {}), requestJournalFocus: vi.fn(),
  addMoment: vi.fn(async () => null), requestLearnRead: vi.fn(), recordPracticeDose: vi.fn(), acceptTodayAction: vi.fn(async () => {}),
  openHardMomentNow: vi.fn(), recordFromRecordAnswer: vi.fn(async () => {}), setMilestoneObservation: vi.fn(), restoreMilestone: vi.fn(), removeTodayAction: vi.fn(),
}) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "local-sandbox" } }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: "en", t: (key: string, vars?: Record<string, string | number>) => translate("en", key, vars) }) };
});
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, isCurrent: () => true, upsert: vi.fn() }) }));
vi.mock("../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../hooks/useLastVisit", () => ({ useLastVisit: () => ({ previousVisitAt: null, isReturning: false }) }));
vi.mock("./NowTodayLines", () => ({ NowAgendaExtras: () => null, NowNoticeExtras: () => null, NowWhatChangedLines: () => null }));
vi.mock("./NowGuideReader", () => ({ default: () => null }));
vi.mock("../../hooks/useTodaysFocus", () => ({ useTodaysFocus: () => ({ focus: null, loading: false, error: false, regenerate: vi.fn() }) }));
vi.mock("../trust/TrustLink", () => ({ TrustLink: () => null }));
import NowView from "./NowView";
import { useLifecycleMoment } from "../overview/useLifecycleMoment";

const mem = new Map<string, string>();
const storage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};
const SIGNED_UP = new Date(2026, 9, 12, 21, 5);
const AT = new Date(2026, 9, 12, 21, 30);

beforeEach(() => {
  mem.clear();
  vi.stubGlobal("localStorage", storage);
  vi.useFakeTimers(); vi.setSystemTime(AT);
  state.childProfile = { id: "child-a", name: "Noa", age: 4, interests: [], activeGoals: [], onboardingCompletedAt: SIGNED_UP.toISOString() };
  state.actionLoop = []; state.actionPlans = [];
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** The onboarding card keep's ledger row: a chosen observation, accepted at sign-up. */
const CARD_KEEP: ActionLoopEntry = {
  id: "onboarding.child-a.words", acceptanceKey: "onboarding-v1.child-a.words", observation: true, source: "onboarding",
  recommendation: "Notice which new words come out at bath time.", capacity: "tiny", status: "accepted", acceptedAt: SIGNED_UP.toISOString(),
};

describe("H11: the first evening's close does not wait on the proactive slot", () => {
  it("at 21:30 on day 0 after a routine keep: the slot is empty (quiet hours) and the close still renders", () => {
    state.actionPlans = [{ id: `plan-routine-morning-${SIGNED_UP.getTime()}`, title: "Calm morning" }];
    // Negative control: the coordinator really has nothing to show at this hour.
    expect(decideOffer({ nowMs: AT.getTime(), surface: "today", pendingFollowUp: null, tomorrowReason: null, whatChanged: { id: "first-evening" },
      appointment: null, screeningRecheckDue: false, nudge: null, groundedStep: null,
      prefs: { quietStart: 21, quietEnd: 8 } as never, shownToday: [], ledger: {} }).offer).toBeNull();
    const html = renderToStaticMarkup(<NowView />).replace(/&#x27;/g, "'");
    expect(html).toContain('data-testid="now-first-evening"');
    expect(html).toContain("Calm morning");
    // The render alone uses nothing up: first-evening is marked seen by its own mount.
    expect(readLifecycleLedger("child-a").seen).not.toContain("first-evening");
  });
  it("at 21:30 on day 0 after a card keep (a pending follow-up holds the slot) the close still renders", () => {
    state.actionLoop = [CARD_KEEP];
    const html = renderToStaticMarkup(<NowView />);
    expect(html).toContain('data-testid="now-first-evening"');
    expect(readLifecycleLedger("child-a").seen).not.toContain("first-evening");
  });
  it("markShown records it for the NEXT open, without hiding it on this one", () => {
    let got: ReturnType<typeof useLifecycleMoment> | null = null;
    function Probe() { got = useLifecycleMoment({ previousVisitAt: null, now: AT.getTime() }); return null; }
    renderToStaticMarkup(<Probe />);
    expect(got!.moment?.kind).toBe("first-evening");
    expect(readLifecycleLedger("child-a").seen).not.toContain("first-evening");
    got!.markShown();
    expect(readLifecycleLedger("child-a").seen).toContain("first-evening");
    // The next open has nothing lifecycle-shaped left for day 0.
    renderToStaticMarkup(<Probe />);
    expect(got!.moment).toBeNull();
  });
  it("integration review: on the urgent-setup day nothing is drawn beside the help lines (B-TODAY-38)", () => {
    state.actionPlans = [{ id: `plan-routine-morning-${SIGNED_UP.getTime()}`, title: "Calm morning" }];
    state.childProfile = { ...state.childProfile, onboardingUrgentNoticeAt: SIGNED_UP.toISOString() };
    const html = renderToStaticMarkup(<NowView />).replace(/&#x27;/g, "'");
    expect(html).toContain('data-module="now-urgent"');
    expect(html).not.toContain('data-testid="now-first-evening"');
    expect(html).not.toContain("Two minutes in"); // the H11 close's opening line (the hour list keeps its own end word)
    // Held, not spent: the moment is still there for a later open.
    expect(readLifecycleLedger("child-a").seen).not.toContain("first-evening");
    // Negative control: the same evening without the urgent notice draws the close.
    state.childProfile = { ...state.childProfile, onboardingUrgentNoticeAt: undefined };
    expect(renderToStaticMarkup(<NowView />)).toContain('data-testid="now-first-evening"');
  });
});
