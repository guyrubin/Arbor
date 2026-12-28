/**
 * B-PLAY-24 guard — the parent-side Practice page offers what fits the child.
 * Parity 9 Oct: #/practice is Together (components/companion/TogetherView.tsx).
 * v10.1: #/practice is Together › Routines; the together ideas, the games and
 * the hand-over moved to Together › Play (#/daily-play, DailyPlayTab rendering
 * components/together/PlayStudio.tsx), so the by-band offer is measured there.
 * Routines keeps the band gate on its doors (the games doors only from 3).
 * Leni (22 months): three parent-led "together" ideas, no games, no Kid Mode
 * hand-over ("From 3, Leni can play on her own"). Dylan (5 years): the games
 * whose band tags fit (read from the Kids sessions' registry) and the labelled
 * hand-over. Tonight offers a story only when one fits the band.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate, type UiLang } from "../../lib/i18n";
import type { ChildProfile } from "../../types";

vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ firebaseEnabled: false, loading: false, user: null }) }));

const ISO = new Date().toISOString().slice(0, 10);
const LENI = { id: "leni", name: "Leni", age: 1, ageMonths: 22, ageMonthsAsOf: ISO, gender: "girl", languages: ["Hebrew"], schoolContext: "", strengths: [], challenges: [] } as unknown as ChildProfile;
const DYLAN = { id: "dylan", name: "Dylan", age: 5, ageMonths: 62, ageMonthsAsOf: ISO, gender: "boy", languages: ["Hebrew"], schoolContext: "", strengths: [], challenges: [] } as unknown as ChildProfile;

const ui = vi.hoisted(() => ({ lang: "en" as "en" | "he", child: null as unknown }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(ui.lang as UiLang, k, v), uiLang: ui.lang }),
}));
vi.mock("../../context/ArborContext", () => {
  const value = () => ({
    childProfile: ui.child, setActiveTab: () => undefined, saveMoment: async () => null, activeFamilyTopic: null,
    behaviorLogs: [], actionLoop: [], actionPlans: [], playLogs: [],
    logPlayCompletion: () => ({ id: "x", created: true }), undoPlayCompletion: () => undefined, seedCoach: () => undefined,
  });
  return { useArbor: value, useArborOptional: value };
});
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: () => undefined, step: null }) }));
vi.mock("../kidmode/parentGate", () => ({ markPinNudgeShown: () => undefined, readParentPin: () => "", shouldNudgeForPin: () => false }));
vi.mock("../../practice/usePracticeData", () => ({
  usePracticeData: () => ({ speech: { items: [] }, mimic: { items: [] }, adventures: { items: [] }, events: { items: [] }, missions: { items: [] } }),
}));
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, upsert: async () => undefined }) }));
// TOGETHER-01: the ideas and the games render in Play's "More games and courses" sheet (an open dialog's children).
vi.mock("../ui/Modal", () => ({ Modal: ({ open, children }: { open: boolean; children?: React.ReactNode }) => (open ? children : null) }));

import TogetherView from "../companion/TogetherView";
import DailyPlayTab from "../tabs/DailyPlayTab";
import { STUDIO_WORLDS, studioWorldsForChild } from "./studioWorlds";
import { offersForChild, storyFitsChild, kidModeOpenFor, TOGETHER_CARDS } from "../../lib/age/playGate";
import { HERO_STORIES } from "../../lib/heroJourneys";

const renderWith = (Component: React.ComponentType, child: ChildProfile, lang: UiLang) => {
  ui.child = child;
  ui.lang = lang;
  return renderToStaticMarkup(React.createElement(Component));
};
/** Together › Play (#/daily-play): the together ideas and the games render in its "More games and courses"
 *  sheet (TOGETHER-01), which the address #/daily-play?section=games opens. */
const render = (child: ChildProfile, lang: UiLang) => {
  vi.stubGlobal("window", { location: { hash: "#/daily-play?section=games" }, addEventListener: () => {}, removeEventListener: () => {}, setTimeout, clearTimeout });
  try { return renderWith(DailyPlayTab, child, lang); } finally { vi.unstubAllGlobals(); }
};
const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/[‎‏⁦-⁩]/g, "").replace(/\s+/g, " ");

describe("B-PLAY-24 · Together by band", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: Leni (22 m) gets the three together ideas, no games, no Start playing`, () => {
      const html = render(LENI, lang);
      expect(TOGETHER_CARDS).toHaveLength(3);
      for (const id of TOGETHER_CARDS) expect(plain(html)).toContain(translate(lang, `elev.ages.together.${id}.title`));
      expect(html).toContain('data-module="play-together-ideas"');
      expect(html).not.toContain('data-module="play-games"');
      expect(html).not.toContain('data-testid="together-start-playing"');
      // TOGETHER-01 re-pin: the second hand-over and its gate card left Play (the Kids Studio sheet,
      // from the rail or the button top right, is the one door); Leni still gets no games.
      expect(html).not.toContain('data-testid="together-gate"');
      // Play's one move is log-play, on the first game card (choose-together left with the old Together page).
      expect(html.match(/data-primary-move="[^"]*"/g)).toEqual(['data-primary-move="log-play"']);
      // H19: Routines has no doors at any age (Play and Stories are the shell's pills).
      const routines = renderWith(TogetherView, LENI, lang);
      expect(routines).not.toContain('data-testid="together-door-');
    });

    it(`${lang}: Dylan (5 y) gets the fitting games; the way in is the rail's Kids Studio card`, () => {
      const html = render(DYLAN, lang);
      expect(html).toContain('data-module="play-games"');
      // TOGETHER-01 re-pin: no second hand-over on Play; the rail's Kids Studio card opens the one sheet.
      expect(html).not.toContain('data-testid="together-start-playing"');
      expect(html).toContain('data-testid="together-kids-start"');
      expect(html.match(/data-primary-move="[^"]*"/g)).toEqual(['data-primary-move="log-play"']);
      const { worlds } = studioWorldsForChild(lang, DYLAN);
      expect(worlds.length).toBeGreaterThan(2);
      // v4 re-pin: the "All" three-world preview is gone; Play lists every fitting world once,
      // by the kid name the child will see.
      for (const w of worlds) expect(plain(html)).toContain(translate(lang, w.kidNameKey));
      // painted home, 28 Dec 2026: one row class on both compositions.
      expect(html.match(/class="pl-gm"/g)).toHaveLength(worlds.length);
      // H19: Routines has no doors at any age; the Kids Studio door is the frame's rail.
      const routines = renderWith(TogetherView, DYLAN, lang);
      expect(routines).not.toContain('data-testid="together-door-');
      expect(routines).toContain('data-testid="together-kids-start"');
    });
  }

  it("the gate reads the Kids sessions' tags: nothing tagged fits 22 months; a world without tags is hidden under 36 m", () => {
    expect(offersForChild(STUDIO_WORLDS, LENI)).toEqual([]);
    const words = STUDIO_WORLDS.find((w) => w.id === "word-world")!;
    expect(words.ageBands).toBeUndefined();
    expect(offersForChild([words], DYLAN)).toHaveLength(1);
    for (const w of STUDIO_WORLDS.filter((x) => x.id !== "word-world")) expect(w.ageBands?.length, w.id).toBeGreaterThan(0);
    expect(kidModeOpenFor(LENI)).toBe(false);
    expect(kidModeOpenFor(DYLAN)).toBe(true);
  });

  it("Tonight differs: no story on the shelf fits a toddler; several fit Dylan", () => {
    expect(HERO_STORIES.some((s) => storyFitsChild(s, LENI))).toBe(false);
    expect(HERO_STORIES.filter((s) => storyFitsChild(s, DYLAN)).length).toBeGreaterThan(3);
  });
});
