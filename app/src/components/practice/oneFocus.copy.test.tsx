import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { translate } from "../../lib/i18n";
import { goalTileById, type ActiveGoal } from "../../practice/goalBuilder";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", goals: [] as ActiveGoal[], setActiveTab: vi.fn(), buttons: [] as any[] }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "parent-a", displayName: "Parent" } }) }));
vi.mock("../../context/ProfileContext", () => ({ useProfile: () => ({ profiles: [{ id: "child-a" }] }), useProfileOptional: () => ({ profiles: [{ id: "child-a" }] }) }));
vi.mock("../../context/ToastContext", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  childProfile: { id: "child-a", name: "Noa", age: 4, birthDate: "2022-01-01", strengths: [], interests: [], languages: [], challenges: [], activeGoals: h.goals },
  milestones: [], behaviorLogs: [], approvedMemoryItems: [], pendingMemoryItems: [], playLogs: [], actionLoop: [],
  actionPlans: [{ id: "plan-a", title: "A small plan", issue: "Mornings together", phases: [{ name: "A small step", description: "Try it together", steps: [{ text: "Put a cup on the table", completed: false }] }], scripts: [], successIndicators: [] }],
  plansLoaded: true, planChallengeTopic: "", isPlanGenerating: false, activeTodayAction: null,
  setActiveTab: h.setActiveTab, updateChild: vi.fn(), setPlanChallengeTopic: vi.fn(), seedCoach: vi.fn(), openCaptureSheet: vi.fn(), requestJournalFocus: vi.fn(),
}), useArborOptional: () => null }));
// v10.1: #/daily-play also renders Together › Play (PlayStudio), which asks for the Kid Mode entry.
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: vi.fn(), step: null }) }));
vi.mock("../../hooks/useObservationRecord", () => ({ useObservationRecord: () => ({ observations: [], sources: { behaviorLogs: [] }, loading: false, error: false, more: false, confirmed: true }) }));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, error: false, remote: false, upsert: vi.fn(), remove: vi.fn() }) }));
vi.mock("../../lib/api", () => ({ api: { listShares: () => Promise.resolve({ shares: [] }) } }));
vi.mock("../ui/HeroAvatar", () => ({ HeroAvatar: () => null, useHeroAvatar: () => ({ hasHero: true, name: "Noa" }) }));
vi.mock("../profile/ProfileEditDrawer", () => ({ default: () => null }));
vi.mock("../ui/Modal", () => ({ Modal: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? children : null }));
vi.mock("motion/react", () => ({ AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: new Proxy({}, { get: (_, tag: string) => ({ children, initial, animate, exit, transition, ...props }: any) => React.createElement(tag, props, children) }) }));
const capture = (type: unknown, props: any) => { if (type === "button") h.buttons.push(props); };
vi.mock("react/jsx-runtime", async original => { const r = await original<typeof import("react/jsx-runtime")>(); return { ...r, jsx: (...args: Parameters<typeof r.jsx>) => { capture(args[0], args[1]); return r.jsx(...args); }, jsxs: (...args: Parameters<typeof r.jsxs>) => { capture(args[0], args[1]); return r.jsxs(...args); } }; });
vi.mock("react/jsx-dev-runtime", async original => { const r = await original<typeof import("react/jsx-dev-runtime")>(); return { ...r, jsxDEV: (...args: Parameters<typeof r.jsxDEV>) => { capture(args[0], args[1]); return r.jsxDEV(...args); } }; });

import ChildProfile from "../sections/ChildProfile";
import ChildPortrait from "../companion/ChildPortrait";
import DailyPlayTab from "../tabs/DailyPlayTab";
import PlansTab from "../tabs/PlansTab";
const fixture = (): ActiveGoal[] => ["transitions", "taking-turns", "early-talking"].map((goalId, i) => {
  const tile = goalTileById(goalId)!;
  return { goalId, label: tile.label, domainId: tile.domainId, addedAt: `2026-10-0${i + 1}T00:00:00Z` };
});
const visibleText = (html: string) => html.replace(/<span class="msr\b[^>]*>[^<]*<\/span>/g, " ").replace(/<[^>]*>/g, " ").replaceAll("&#x27;", "'");
beforeEach(() => { h.lang = "en"; h.goals = fixture(); h.buttons = []; vi.clearAllMocks(); vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() }); });
afterEach(() => vi.unstubAllGlobals());

for (const lang of ["en", "he"] as const) describe(`Current Parent routes · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });
  // v3 F-CHILD-3 re-pin: goals left About (#/profile); Milestones and Daily play carry the line.
  // H15 (Release 2): the goal card left My child › Portrait (not on B-Portrait-D); Daily Play keeps the goal picker.
  // TOGETHER-01: the goal line and the plan card live in today's game sheet (#/daily-play?play=today).
  const atToday = () => vi.stubGlobal("window", { location: { hash: "#/daily-play?play=today" }, addEventListener: () => {}, removeEventListener: () => {} });
  it.each([["daily-play", DailyPlayTab, "daily-play-goals-edit"]] as const)("%s renders one newest-goal line from a stored three-goal profile", (_, Component, id) => {
    atToday();
    const html = renderToStaticMarkup(<Component />);
    const line = html.match(new RegExp(`<button[^>]*data-testid="${id}"[\\s\\S]*?</button>`))?.[0];
    expect(line).toBeTruthy();
    expect(visibleText(line!)).toContain(translate(lang, "elev.goal.tile.early-talking"));
    for (const old of ["transitions", "taking-turns"]) expect(visibleText(line!)).not.toContain(translate(lang, `elev.goal.tile.${old}`));
    expect(h.goals).toEqual(fixture());
    expect(visibleText(html)).not.toMatch(/\bfocus(?:es)?\b|מיקוד/i);
    expect(html.match(/data-primary-move=/g)).toHaveLength(1);
  });
  it.each([["daily-play", DailyPlayTab]] as const)("%s keeps the empty-goal invitation optional and uses the same plain words", (_, Component) => {
    h.goals = [];
    atToday();
    const html = renderToStaticMarkup(<Component />);
    expect(visibleText(html)).toContain(translate(lang, "elev.goal.profile.empty"));
    expect(visibleText(html)).not.toMatch(/\bfocus(?:es)?\b|מיקוד/i);
  });
  it("About carries no goal line and no goal door (v3 F-CHILD-3: goals live on Milestones)", () => {
    for (const goals of [fixture(), []]) {
      h.goals = goals;
      h.buttons = [];
      const html = renderToStaticMarkup(<ChildProfile />);
      expect(h.buttons.find(button => button["data-testid"] === "profile-goals-edit")).toBeUndefined();
      expect(visibleText(html)).not.toContain(translate(lang, "elev.goal.tile.early-talking"));
      expect(visibleText(html)).not.toContain(translate(lang, "elev.goal.profile.empty"));
      expect(html.match(/data-primary-move=/g)).toHaveLength(1);
      expect(h.goals).toEqual(goals);
    }
  });
  it.each([["profile", ChildProfile], ["daily-play", DailyPlayTab], ["development", ChildPortrait], ["plans", PlansTab]] as const)("%s has no second focus vocabulary in the current rendered main", (_, Component) => {
    const html = renderToStaticMarkup(<Component />);
    expect(visibleText(html)).not.toMatch(/\bfocus(?:es)?\b|מיקוד/i);
    expect(visibleText(html)).not.toMatch(/elev\.goal\.|companion\./);
  });
});

describe("current architecture boundaries", () => {
  it("the UI projection never truncates stored model context or enters the P5 arbiter", () => {
    const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
    expect(read("../../ai/prompts.ts")).not.toContain("focusGoal");
    for (const file of ["../companion/NowView.tsx", "../companion/useNowLoop.ts", "../../lib/practice/choosePractice.ts"]) expect(read(file)).not.toContain("focusGoal");
    expect(read("../tabs/DailyPlayTab.tsx")).toContain("activeGoals: displayGoals");
    for (const route of ["../tabs/DailyPlayTab.tsx"]) { // H15: the portrait no longer hosts the goal builder
      expect(read(route)).toContain("<GoalBuilderModal");
      expect(read(route)).not.toMatch(/updateChild\([^\n]*activeGoals/);
    }
    expect(read("./GoalBuilderModal.tsx")).toContain("getGoalSelection(childId)");
    expect(read("../../context/ProfileContext.tsx")).toContain("selectFocusGoal(state.goals, goal");
    // v3 F-CHILD-1: the areas card (which took over the watch row) is the keyed sibling after the picker.
    expect(read("../companion/ChildPortrait.tsx")).toContain("<MilestoneAreas key={childProfile.id}");
  });
});
