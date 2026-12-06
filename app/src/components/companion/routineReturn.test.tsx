import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionPlan } from "../../types";

/* V15 IA-04 — leaving a routine step for knowledge and coming back.

   The routine sheet is #/practice?routine=<id> (TogetherRoutines opens it from
   the address on mount; RoutineRunSheet → RoutineRunBoard). Its place is the
   plan, the day key and the current step, and all three come from the STORED
   plan (plan.routineRuns[day]) and the clock, never from component state, so
   a remount after Back lands on the same step. That is proved here by
   rendering the sheet, discarding it (leaving), and rendering it again from
   the same stored plan at the same clock (returning).

   Two parts are not there yet and are pinned with it.fails:
   - the sheet and its board offer NO knowledge or "why" link: the why-line
     is plain text (RoutineRunSheet.tsx:62) and the board's current block has
     no link out (RoutineRunBoard.tsx:269-293);
   - nothing restores focus to the current-step block on return: the block
     has no tabIndex and no ref/focus() (RoutineRunBoard.tsx:269).
   When either lands, flip the it.fails to it. */

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ setRoutineRun: vi.fn(), setRoutineRunStep: vi.fn(), plansConfirmed: true }),
}));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) };
});
vi.mock("../ui/Modal", () => ({ Modal: ({ children }: { children?: React.ReactNode }) => <div data-surface="modal">{children}</div> }));
vi.mock("../ui/Sheet", () => ({ Sheet: ({ children }: { children?: React.ReactNode }) => <div data-surface="sheet">{children}</div>, useCompactSurface: () => true }));

import RoutineRunSheet from "./RoutineRunSheet";
import { hashQuery } from "../../lib/routes";
import { translate } from "../../lib/i18n";
import { routineById } from "../../lib/routines";
import { routineDayKey, routineToPlan, toggleRoutineStep } from "../../lib/routineTemplates";

const NOW = new Date(2026, 9, 12, 19, 30).getTime();
const DAY = routineDayKey(NOW);
const ROUTINE = "bedtime";

/** Bedtime started three days ago, step 1 ticked today: step 2 is current. */
function storedPlan(): ActionPlan {
  const plan = routineToPlan(routineById(ROUTINE), h.lang, "Noa", NOW - 3 * 86_400_000);
  return toggleRoutineStep(plan, DAY, 0);
}
/** The sheet as #/practice?routine=<id> opens it over the stored plan. */
function openSheet(plan: ActionPlan): string {
  const requested = hashQuery("#/practice?routine=" + ROUTINE).get("routine");
  expect(requested).toBe(ROUTINE);
  return renderToStaticMarkup(
    <RoutineRunSheet routine={routineById(requested!)} plan={plan} start={null} childName="Noa" onStart={() => {}} onClose={() => {}} />,
  );
}
/** The place a reader is at: routine, day heading, current step and its words. */
function place(html: string) {
  return {
    routine: html.match(/data-testid="together-routine-sheet" data-routine="([^"]+)"/)?.[1],
    day: html.match(/data-testid="routine-run-current-day"[^>]*>([^<]+)</)?.[1],
    step: html.match(/data-testid="routine-run-current"[\s\S]*?<p class="t-sm font-semibold"[^>]*>([^<]+)</)?.[1],
    text: html.match(/data-testid="routine-run-current-text"[^>]*>([^<]+)</)?.[1],
    ticked: [...html.matchAll(/data-testid="routine-run-step-(\d+)"/g)].filter((m) => html.slice(0, m.index).lastIndexOf('aria-checked="true"') > html.slice(0, m.index).lastIndexOf("<button")).map((m) => Number(m[1])),
  };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

for (const lang of ["en", "he"] as const) describe(`V15 IA-04 · a routine step, out to knowledge and back · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });

  it("returning to #/practice?routine=<id> restores the same plan, day key and current step (step 2)", () => {
    const plan = storedPlan();
    const before = place(openSheet(plan));
    expect(before.routine).toBe(ROUTINE);
    expect(before.ticked).toEqual([0]);
    expect(before.day).toBeTruthy();
    expect(before.step).toBe(translate(lang, "elev.plans.routineRun.current.step", { n: 2 }));
    expect(before.text).toBe(plan.phases.flatMap((p) => p.steps.map((s) => s.text))[1]);
    // Leave (the sheet unmounts with the route) and come back on Back: the
    // stored plan and the clock are all the board reads.
    const after = place(openSheet(plan));
    expect(after).toEqual(before);
    expect(routineDayKey(Date.now())).toBe(DAY);
    expect(plan.routineRuns?.[DAY]).toEqual([0]);
  });

  it.fails("the routine sheet offers a knowledge / why link out of the current step (none today: RoutineRunSheet.tsx:62 is plain text)", () => {
    const html = openSheet(storedPlan());
    const sheet = html.slice(html.indexOf('data-testid="together-routine-sheet"'));
    expect(sheet).toMatch(/<a [^>]*href="#\/(learn|library|knowledge|wiki)|data-testid="routine-[a-z-]*(why|learn|source)/);
  });
});

describe("V15 IA-04 · focus on return", () => {
  it.fails("the current-step block can take focus back on return (no tabIndex or focus() on routine-run-current: RoutineRunBoard.tsx:269)", () => {
    const src = readFileSync(new URL("../plans/RoutineRunBoard.tsx", import.meta.url), "utf8");
    const block = src.slice(src.indexOf('data-testid="routine-run-current"'), src.indexOf('data-testid="routine-run-current-day"'));
    expect(block).toMatch(/tabIndex=\{-1\}/);
    expect(src).toMatch(/\.focus\(/);
  });
});
