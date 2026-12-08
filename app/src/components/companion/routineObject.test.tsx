import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionPlan } from "../../types";

/* V15 lane B2 — the routine object at its address: the selected step comes back
   from #/practice?routine=<id>&step=<n> (or the return marker's step), and the
   connected reads are the live, approved catalogue only. */

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", withdrawn: false }));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ setRoutineRun: vi.fn(), setRoutineRunStep: vi.fn(), setRoutineStep: vi.fn(), plansConfirmed: true, childProfile: { id: "child-a", name: "Noa", birthday: "2023-06-01" }, requestLearnRead: vi.fn(), seedCoach: vi.fn() }),
}));
vi.mock("../../learn/learnCards", async (original) => {
  const actual = await original<typeof import("../../learn/learnCards")>();
  return { ...actual, learnCardById: (id: string, now?: Date) => (h.withdrawn ? undefined : actual.learnCardById(id, now)), liveLearnCards: (now?: Date) => (h.withdrawn ? [] : actual.liveLearnCards(now)) };
});
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) };
});
vi.mock("../ui/Modal", () => ({ Modal: ({ children }: { children?: React.ReactNode }) => <div data-surface="modal">{children}</div> }));
vi.mock("../ui/Sheet", () => ({ Sheet: ({ children }: { children?: React.ReactNode }) => <div data-surface="sheet">{children}</div>, useCompactSurface: () => false }));

import RoutineRunSheet from "./RoutineRunSheet";
import { routineById } from "../../lib/routines";
import { routineDayKey, routineToPlan, toggleRoutineStep } from "../../lib/routineTemplates";
import { liveLearnCards } from "../../learn/learnCards";
import { routineKnowledgeCards } from "./routineKnowledge";
import { ROUTINE_WHY_CARD } from "./routineWhy";

const NOW = new Date(2026, 9, 12, 19, 30).getTime();
const DAY = routineDayKey(NOW);
const plan = (): ActionPlan => toggleRoutineStep(routineToPlan(routineById("bedtime"), h.lang, "Noa", NOW - 3 * 86_400_000), DAY, 0);
const open = (p: ActionPlan, returnStep: number | null = null) =>
  renderToStaticMarkup(<RoutineRunSheet routine={routineById("bedtime")} plan={p} start={null} childName="Noa" onStart={() => {}} onClose={() => {}} returnStep={returnStep} />);
const inspector = (html: string) => html.match(/data-testid="routine-seq-inspector-text"[^>]*>([^<]+)</)?.[1];

const address = (hash: string) => vi.stubGlobal("window", { location: { hash }, history: { state: null, replaceState: vi.fn() } });
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); h.withdrawn = false; address(""); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

for (const lang of ["en", "he"] as const) describe(`V15 lane B2 · the routine object at its address · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });

  it("the address's step is the selected step, the same on every open (leave and come back)", () => {
    address("#/practice?routine=bedtime&step=3");
    const p = plan();
    const words = p.phases[0].steps.map((s) => s.text);
    const first = open(p);
    expect(inspector(first)).toBe(words[3]);
    expect(open(p)).toBe(first);
  });

  it("no step in the address: the return marker's step is selected; neither: the step now (shipped current block)", () => {
    const p = plan();
    expect(inspector(open(p, 2))).toBe(p.phases[0].steps[2].text);
    const html = open(p);
    expect(html).toContain('data-testid="routine-run-current"');
    expect(html).not.toContain('data-testid="routine-seq-inspector"');
  });

  it("a step off the board or a day the record does not reach falls back to today and the step now", () => {
    address("#/practice?routine=bedtime&step=9&day=2020-01-01");
    expect(open(plan())).toContain('data-testid="routine-run-current"');
  });

  it("the header names part of day, template time and steps, today's date and who (not assigned: no record)", () => {
    const html = open(plan());
    expect(html).toContain('data-testid="routine-seq-head"');
    expect(html).toMatch(lang === "he" ? /עוד לא נקבע/ : /Not assigned/);
  });

  it("connected reads: the routine's own read first, then live same-concern reads; withdrawn → none, Ask stands", () => {
    const cards = routineKnowledgeCards("bedtime", 3, new Date(NOW));
    expect(cards[0].id).toBe(ROUTINE_WHY_CARD.bedtime);
    expect(cards.length).toBeGreaterThan(1);
    const live = new Set(liveLearnCards(new Date(NOW)).map((c) => c.id));
    for (const c of cards) expect(live.has(c.id)).toBe(true);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    expect(open(plan()).match(/data-testid="routine-knowledge-card"/g)).toHaveLength(cards.length);
    h.withdrawn = true;
    expect(routineKnowledgeCards("bedtime", 3, new Date(NOW))).toEqual([]);
    const html = open(plan());
    expect(html).not.toContain('data-testid="routine-knowledge-card"');
    expect(html).toContain('data-testid="routine-knowledge-ask"');
  });

  it("a routine with no approved read shows no reads, only Ask (never an empty shelf)", () => {
    expect(routineKnowledgeCards("potty", 3, new Date(NOW))).toEqual([]);
  });
});
