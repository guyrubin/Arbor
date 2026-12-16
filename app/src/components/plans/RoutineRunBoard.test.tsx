import React from "react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionPlan, RoutineOfflineTick } from "../../types";

/* v3 FEAT-07 — the routine run board (the ONE place a routine plan's steps are
   ticked). The actual component runs under deterministic React hook/effect
   slots (the RoutinesCard.receipt harness): this proves its callbacks, the
   order of write → receipt → celebration, and the props it renders — not
   browser layout. setRoutineRun is a deferred promise the test settles. */

const h = vi.hoisted(() => ({
  cursor: 0, slots: [] as any[], effects: [] as (() => void)[], dirty: false,
  lang: "en" as "en" | "he",
  writes: [] as { plan: ActionPlan; resolve: () => void; reject: (e: unknown) => void; offline?: { onQueued: () => void; onSynced?: () => void; onRejected?: () => void }; step?: { day: string; idx: number; tick: RoutineOfflineTick | null }; set?: { day: string; ref: { idx: number; text: string }; done: boolean; outcome: string } }[],
  celebrate: vi.fn(),
  online: true,
  confirmed: true,
  stored: null as ActionPlan | null,
  apply: null as unknown as typeof import("../../lib/routineTemplates").applyRoutineStep,
}));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const memo = (calculate: () => unknown, deps: unknown[]) => {
    const i = h.cursor++, slots = h.slots, prev = slots[i];
    if (!prev || deps.some((d, n) => !Object.is(d, prev.deps[n]))) slots[i] = { deps, value: calculate() };
    return slots[i].value;
  };
  return { ...actual,
    useState: (initial: any) => { const i = h.cursor++, slots = h.slots; if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial; return [slots[i], (next: any) => { const value = typeof next === "function" ? next(slots[i]) : next; if (!Object.is(slots[i], value)) { slots[i] = value; h.dirty = true; } }]; },
    useRef: (initial: any) => { const i = h.cursor++; return h.slots[i] ??= { current: initial }; },
    useId: () => ":routine-run:",
    useMemo: memo, useCallback: (fn: unknown, deps: unknown[]) => memo(() => fn, deps),
    // B-DATA-14: useOnline's store, read straight from the harness.
    useSyncExternalStore: () => h.online,
    useEffect: (effect: () => void | (() => void), deps: unknown[]) => { const i = h.cursor++, slots = h.slots, prev = slots[i]; if (prev && deps.every((d, n) => Object.is(d, prev.deps[n]))) return; const slot = { deps, cleanup: undefined as any }; slots[i] = slot; h.effects.push(() => { prev?.cleanup?.(); slot.cleanup = effect(); }); },
  };
});
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({
    setRoutineRun: (plan: ActionPlan, offline?: { onQueued: () => void; onSynced?: () => void; onRejected?: () => void }) => new Promise<void>((resolve, reject) => { h.writes.push({ plan, resolve, reject, offline }); }),
    // B-DATA-14 (wave 4): the one-step merge write; `plan` is the board's copy it was built from.
    setRoutineRunStep: (plan: ActionPlan, day: string, idx: number, tick: RoutineOfflineTick | null, offline?: { onQueued: () => void; onSynced?: () => void; onRejected?: () => void }) => new Promise<void>((resolve, reject) => { h.writes.push({ plan, resolve, reject, offline, step: { day, idx, tick } }); }),
    // V15 CC-03: the step SET through the owner. The harness's owner reads the
    // plan it is handed (h.stored, when a test sets one, stands in for the
    // plan as stored on the server) and settles with the owner's own answer.
    setRoutineStep: (plan: ActionPlan, day: string, ref: { idx: number; text: string }, done: boolean, offline?: { onQueued: () => void; onSynced?: () => void; onRejected?: () => void }) => new Promise((resolve, reject) => {
      const result = h.apply(h.stored ?? plan, day, ref, done);
      h.writes.push({ plan: result.outcome === "set" ? result.plan : plan, resolve: () => resolve(result), reject, offline, set: { day, ref, done, outcome: result.outcome } });
    }),
    plansConfirmed: h.confirmed,
  }),
}));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) }));
vi.mock("../../lib/celebrate", () => ({ celebrate: h.celebrate }));

import RoutineRunBoard from "./RoutineRunBoard";
import { PendingLine, Receipt } from "../ui/Receipt";
import { translate } from "../../lib/i18n";
import { localized, routineById } from "../../lib/routines";
import { applyRoutineStep, routineRunToday, routineToPlan, toggleRoutineStep } from "../../lib/routineTemplates";
h.apply = applyRoutineStep;

type El = React.ReactElement<Record<string, any>>;
const NOW = new Date(2026, 9, 12, 8, 0).getTime();
const TODAY = "2026-10-12";
const STAMP = { "data-primary-move": "advance-plan-step", style: { background: "var(--arbor-gradient-primary)", color: "var(--arbor-on-accent)" } };
let seq = 0;
/** A fresh invented routine plan per test (the once-a-day celebration is per plan). */
function routinePlan(ticked: number[] = []): ActionPlan {
  const plan = routineToPlan(routineById("bedtime"), h.lang, "Noa", NOW - 86_400_000 * 3 + ++seq * 1000);
  return ticked.reduce((p, i) => toggleRoutineStep(p, TODAY, i), plan);
}
let props: { plan: ActionPlan; primaryProps?: typeof STAMP; now: number };
/** The component under test (a remount test swaps in a freshly imported module). */
let Board: typeof RoutineRunBoard = RoutineRunBoard;
const bedtimeTitle = (lang: "en" | "he") => localized(routineById("bedtime").title, lang);

function elements(node: React.ReactNode): El[] {
  if (!React.isValidElement<Record<string, any>>(node)) return [];
  const element = node as React.ReactElement<{ children?: React.ReactNode }>;
  return [element, ...React.Children.toArray(element.props.children).flatMap(elements)];
}
function render() {
  for (let n = 0; n < 12; n++) {
    h.cursor = 0; h.dirty = false;
    const tree = Board(props as Parameters<typeof RoutineRunBoard>[0]);
    h.effects.splice(0).forEach((effect) => effect());
    if (!h.dirty) return tree;
  }
  throw Error("render did not settle");
}
function findId(id: string, tree = render()) { return elements(tree).find((el) => el.props["data-testid"] === id || el.props.testId === id); }
function byId(id: string, tree = render()) { const el = findId(id, tree); expect(el, id).toBeDefined(); return el!; }
const tap = (i: number) => byId(`routine-run-step-${i}`).props.onClick();
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
function dispose() { h.slots.forEach((slot) => slot?.cleanup?.()); h.slots = []; h.effects = []; }
const steps = () => elements(render()).filter((el) => typeof el.props["data-testid"] === "string" && el.props["data-testid"].startsWith("routine-run-step-"));

beforeEach(() => {
  h.cursor = 0; h.slots = []; h.effects = []; h.dirty = false; h.lang = "en"; h.writes = []; h.celebrate.mockClear(); h.online = true; h.confirmed = true; h.stored = null;
  Board = RoutineRunBoard;
  props = { plan: routinePlan(), now: NOW };
});
afterEach(() => { dispose(); });

for (const lang of ["en", "he"] as const) describe(`FEAT-07 · the routine run board · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; props = { plan: routinePlan(), now: NOW }; });

  it("the receipt appears only after the deferred write resolves", async () => {
    render();
    expect(findId("routine-run-saved")).toBeUndefined();
    tap(1);
    expect(h.writes).toHaveLength(1);
    expect(routineRunToday(h.writes[0].plan, TODAY)).toEqual([1]);
    // Still on its way: a pending line, never a receipt.
    const pending = byId("routine-run-pending");
    expect(pending.type).toBe(PendingLine);
    expect(pending.props.active).toBe(true);
    expect(findId("routine-run-saved")).toBeUndefined();
    await flush();
    expect(findId("routine-run-saved")).toBeUndefined();
    h.writes[0].resolve(); await flush();
    const saved = byId("routine-run-saved");
    expect(saved.type).toBe(Receipt);
    expect(saved.props.children).toBe(translate(lang, "elev.plans.routineRun.saved"));
    expect(byId("routine-run-pending").props.active).toBe(false);
    expect(byId("routine-run-count").props.children).toBe(translate(lang, "elev.plans.routineRun.today", { done: 1, left: 3 }));
  });

  it("a rejected write shows the retry, never a receipt, and the step reads as not done", async () => {
    render(); tap(0);
    h.writes[0].reject(new Error("offline")); await flush();
    expect(findId("routine-run-saved")).toBeUndefined();
    expect(byId("routine-run-failed").props.role).toBe("alert");
    expect(byId("routine-run-failed").props.children).toBe(translate(lang, "elev.plans.routineRun.failed"));
    expect(byId("routine-run-step-0").props["aria-checked"]).toBe(false);
    // Retry rewrites exactly the failed run, then the receipt follows its ack.
    byId("routine-run-retry").props.onClick();
    expect(h.writes).toHaveLength(2);
    expect(h.writes[1].plan.id).toBe(props.plan.id);
    expect(routineRunToday(h.writes[1].plan, TODAY)).toEqual([0]);
    expect(findId("routine-run-saved")).toBeUndefined();
    h.writes[1].resolve(); await flush();
    expect(byId("routine-run-saved").type).toBe(Receipt);
    expect(findId("routine-run-failed")).toBeUndefined();
  });

  it("celebrates once, on the write that finishes today's run, and only after it resolves", async () => {
    props = { plan: routinePlan([0, 1, 2]), now: NOW };
    render(); tap(3);
    expect(h.celebrate).not.toHaveBeenCalled();
    h.writes[0].resolve(); await flush();
    expect(h.celebrate).toHaveBeenCalledTimes(1);
    expect(h.celebrate).toHaveBeenCalledWith({ kind: "routine" });
    expect(h.writes[0].plan.routineCelebratedOn).toBe(TODAY);
    expect(byId("routine-run-saved").props.children).toBe(translate(lang, "elev.plans.routineRun.doneToday", { routine: bedtimeTitle(lang) }));
    // Unticking and ticking the last step again the same day: no second burst.
    tap(3); h.writes[1].resolve(); await flush();
    tap(3); h.writes[2].resolve(); await flush();
    expect(h.writes).toHaveLength(3);
    expect(h.celebrate).toHaveBeenCalledTimes(1);
  });
});

describe("FEAT-07 · persistence boundaries", () => {
  it("a rejected finishing write never celebrates", async () => {
    props = { plan: routinePlan([0, 1, 2]), now: NOW };
    render(); tap(3); h.writes[0].reject(new Error("denied")); await flush();
    expect(h.celebrate).not.toHaveBeenCalled();
    expect(findId("routine-run-done-today")).toBeUndefined();
  });

  it("an older write resolving late never shows a receipt for the newer one", async () => {
    render(); tap(0); tap(1);
    expect(h.writes).toHaveLength(2);
    // The second write builds on the first (both ticks), not on a stale snapshot.
    expect(routineRunToday(h.writes[1].plan, TODAY)).toEqual([0, 1]);
    h.writes[0].resolve(); await flush();
    expect(findId("routine-run-saved")).toBeUndefined();
    h.writes[1].resolve(); await flush();
    expect(findId("routine-run-saved")).toBeDefined();
  });

  it("a reload (fresh module state, the plan as stored) never celebrates the same day again", async () => {
    props = { plan: routinePlan([0, 1, 2]), now: NOW };
    render(); tap(3);
    // The finishing write carries the celebrated day with the run.
    expect(h.writes[0].plan.routineCelebratedOn).toBe(TODAY);
    h.writes[0].resolve(); await flush();
    expect(h.celebrate).toHaveBeenCalledTimes(1);
    // Reload: the page and this module start over; the plan comes back as stored.
    dispose();
    vi.resetModules();
    Board = (await import("./RoutineRunBoard")).default;
    expect(Board).not.toBe(RoutineRunBoard);
    props = { plan: h.writes[0].plan, now: NOW + 3_600_000 };
    expect(byId("routine-run-step-3").props["aria-checked"]).toBe(true);
    tap(3); h.writes[1].resolve(); await flush();
    tap(3); h.writes[2].resolve(); await flush();
    expect(routineRunToday(h.writes[2].plan, TODAY)).toEqual([0, 1, 2, 3]);
    expect(h.celebrate).toHaveBeenCalledTimes(1);
  });

  it("a day already celebrated on another device never celebrates here", async () => {
    props = { plan: { ...routinePlan([0, 1, 2]), routineCelebratedOn: TODAY }, now: NOW };
    render(); tap(3);
    expect(h.writes[0].plan.routineCelebratedOn).toBe(TODAY);
    h.writes[0].resolve(); await flush();
    expect(h.celebrate).not.toHaveBeenCalled();
    expect(byId("routine-run-saved").props.children).toBe(translate("en", "elev.plans.routineRun.doneToday", { routine: bedtimeTitle("en") }));
  });

  it("the days line reads the stored record: it moves only after the write resolved", async () => {
    props = { plan: routinePlan([0, 1, 2]), now: NOW };
    expect(findId("routine-run-days")).toBeUndefined();
    tap(3);
    expect(findId("routine-run-days")).toBeUndefined(); // on its way
    h.writes[0].reject(new Error("offline")); await flush();
    expect(findId("routine-run-days")).toBeUndefined(); // not saved
    byId("routine-run-retry").props.onClick();
    expect(h.writes[1].plan.routineCelebratedOn).toBe(TODAY);
    expect(findId("routine-run-days")).toBeUndefined();
    h.writes[1].resolve(); await flush();
    expect(byId("routine-run-days").props.children).toBe(translate("en", "elev.plans.routineRun.days.one"));
    expect(h.celebrate).toHaveBeenCalledTimes(1);
  });

  it("runs older than the last two weeks never count, even before a write prunes them", () => {
    const full = [0, 1, 2, 3];
    props = { plan: { ...routinePlan(), routineRuns: { "2026-09-12": full, "2026-09-17": full, "2026-09-22": full } }, now: NOW };
    expect(findId("routine-run-days")).toBeUndefined();
    props = { plan: { ...routinePlan(), routineRuns: { "2026-09-22": full, "2026-09-29": full } }, now: NOW };
    expect(byId("routine-run-days").props.children).toBe(translate("en", "elev.plans.routineRun.days.one"));
  });

  it("the done-for-today line names the routine in the reader's language, not the one it was started in", async () => {
    h.lang = "en";
    const started = routinePlan([0, 1, 2]);
    expect(started.title).toBe(bedtimeTitle("en"));
    h.lang = "he";
    props = { plan: started, now: NOW };
    render(); tap(3); h.writes[0].resolve(); await flush();
    expect(byId("routine-run-saved").props.children).toBe(translate("he", "elev.plans.routineRun.doneToday", { routine: bedtimeTitle("he") }));
    expect(String(byId("routine-run-saved").props.children)).not.toContain(started.title);
  });

  it("a write that resolves after the board is gone changes nothing", async () => {
    props = { plan: routinePlan([0, 1, 2]), now: NOW };
    render(); tap(3); dispose();
    h.writes[0].resolve(); await flush();
    expect(h.celebrate).not.toHaveBeenCalled();
  });

  it("the next local day starts at zero; step.completed is never written", async () => {
    props = { plan: routinePlan([0, 1, 2, 3]), now: NOW + 86_400_000 };
    expect(byId("routine-run-count").props.children).toBe(translate("en", "elev.plans.routineRun.today", { done: 0, left: 4 }));
    expect(byId("routine-run-days").props.children).toBe(translate("en", "elev.plans.routineRun.days.one"));
    tap(0);
    expect(h.writes[0].plan.phases.flatMap((ph) => ph.steps).every((s) => s.completed === false)).toBe(true);
  });
});

describe("FEAT-07 · the rows and the contract stamp", () => {
  it("every row is a 44 px switch with its state, and the count is counts only", () => {
    props = { plan: routinePlan([0]), now: NOW };
    const rows = steps();
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.type).toBe("button");
      expect(row.props.role).toBe("switch");
      expect(typeof row.props["aria-checked"]).toBe("boolean");
      expect(row.props.style.minBlockSize).toBe("var(--touch-min)");
    }
    expect(rows.map((r) => r.props["aria-checked"])).toEqual([true, false, false, false]);
    const count = String(byId("routine-run-count").props.children);
    expect(count).not.toMatch(/%|\{\w+\}\s*(of|\/|מתוך)\s*\{\w+\}|\d+\s*(of|\/|מתוך)\s*\d+/);
  });

  it("the host's stamp lands on the current step's own control (V15 slice B), never on a row", () => {
    props = { plan: routinePlan([0]), primaryProps: STAMP, now: NOW };
    const all = () => elements(render()).filter((el) => el.props["data-primary-move"] === "advance-plan-step").map((el) => el.props["data-testid"]);
    expect(all()).toEqual(["routine-run-current-done"]);
    // V16: the dark hero owns the button colours; the host stamp never repaints it.
    expect(byId("routine-run-current-done").props.style.background).toBeUndefined();
    expect(steps().some((r) => "data-primary-move" in r.props)).toBe(false);
    // Without a host stamp the board carries no move at all.
    dispose(); props = { plan: routinePlan(), now: NOW };
    expect(elements(render()).some((el) => "data-primary-move" in el.props)).toBe(false);
  });

  it("the file never names a contract move itself, and holds no share or bar", () => {
    const src = readFileSync(new URL("./RoutineRunBoard.tsx", import.meta.url), "utf8");
    expect(src).not.toContain("data-primary-move");
    // No module-level memory: once-a-day lives on the plan, not in this session.
    expect(src).not.toMatch(/^(?:const|let|var)\s+\w+\s*=\s*new\s+(?:Set|Map)\b/m);
    expect(src).not.toMatch(/ProgressBar|progressbar|Math\.round\([^)]*100|%`|toFixed/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(src).not.toMatch(/\b(?:margin|padding)(?:Left|Right)\b|\b(?:left|right):/);
  });
});

/* B-DATA-14 — offline, a tick is kept on this phone and says so in bounded
   time; the "Saved" receipt and the celebration still wait for the server. */
for (const lang of ["en", "he"] as const) describe(`B-DATA-14 · the routine run board offline · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; props = { plan: routinePlan(), now: NOW }; });

  /** setRoutineRun as useChildCollection answers it offline: onQueued, then the call resolves. */
  const keepOnPhone = async (i: number) => { const w = h.writes[i]; w.offline!.onQueued(); w.resolve(); await flush(); };

  it("offline: the tick shows, 'Saved on this phone. Sending when you're back online.', no Saving…, no receipt, no celebration", async () => {
    h.online = false;
    props = { plan: routinePlan([0, 1, 2]), now: NOW };
    render(); tap(3);
    expect(h.writes[0].offline, "the board asks for the bounded answer").toBeDefined();
    await keepOnPhone(0);
    const queued = byId("routine-run-queued");
    expect(queued.type).toBe(Receipt);
    expect(queued.props.children).toBe(translate(lang, "elev.sync.savedOnPhone"));
    expect(byId("routine-run-pending").props.active).toBe(false);
    expect(findId("routine-run-saved")).toBeUndefined();
    expect(byId("routine-run-step-3").props["aria-checked"]).toBe(true);
    expect(h.celebrate).not.toHaveBeenCalled();
    // Another tick offline still works and builds on the kept run: step 0 untick, alone.
    tap(0);
    expect(h.writes[1].step).toMatchObject({ day: TODAY, idx: 0, tick: { done: false } });
    expect(byId("routine-run-step-0").props["aria-checked"]).toBe(false);
    expect(byId("routine-run-step-3").props["aria-checked"]).toBe(true);
  });

  it("reconnected: 'Still sending…' until the server acknowledges, then the fold lands the run with the one celebration", async () => {
    h.online = false; h.confirmed = false;
    const stored = routinePlan([0, 1, 2]);
    props = { plan: stored, now: NOW };
    render(); tap(3); await keepOnPhone(0);
    h.online = true;
    expect(byId("routine-run-queued").props.children).toBe(translate(lang, "elev.sync.savedOnPhoneSending"));
    h.writes[0].offline!.onSynced!(); await flush();
    expect(findId("routine-run-queued")).toBeUndefined();
    expect(byId("routine-run-saved").props.children).toBe(translate(lang, "elev.plans.routineRun.doneToday", { routine: bedtimeTitle(lang) }));
    expect(h.celebrate).not.toHaveBeenCalled();
    // The server's copy arrives with the step's field beside it: one fold write, which celebrates.
    h.confirmed = true;
    props = { plan: { ...stored, routineOfflineTicks: { [TODAY]: { "3": h.writes[0].step!.tick } } }, now: NOW };
    render();
    expect(h.writes).toHaveLength(2);
    expect(h.writes[1].step).toBeUndefined();
    expect(routineRunToday(h.writes[1].plan, TODAY)).toEqual([0, 1, 2, 3]);
    expect(h.writes[1].plan.routineOfflineTicks).toBeUndefined();
    h.writes[1].resolve(); await flush();
    expect(h.celebrate).toHaveBeenCalledTimes(1);
  });

  it("a rejection after the phone kept it takes the receipt back and offers the retry", async () => {
    h.online = false;
    render(); tap(1); await keepOnPhone(0);
    h.writes[0].offline!.onRejected!(); await flush();
    expect(findId("routine-run-queued")).toBeUndefined();
    expect(byId("routine-run-failed").props.role).toBe("alert");
    expect(byId("routine-run-step-1").props["aria-checked"]).toBe(false);
  });

  it("negative control: online with a prompt ack, the old path is unchanged (no kept-on-phone line)", async () => {
    render(); tap(1); h.writes[0].resolve(); await flush();
    expect(findId("routine-run-queued")).toBeUndefined();
    expect(byId("routine-run-saved").type).toBe(Receipt);
  });
});

/* B-DATA-14 (wave 4) — the board's offline tick writes only its own step (the
   same merge write RoutinesCard makes), so two phones never overwrite each
   other; back online on a confirmed read the held ticks fold into the run. */
for (const lang of ["en", "he"] as const) describe(`B-DATA-14 · the board writes one step offline · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });
  const stepText = (plan: ActionPlan, i: number) => plan.phases.flatMap((ph) => ph.steps.map((s) => s.text))[i];

  it("an offline tick on the board writes only itself, never the cached plan", async () => {
    h.online = false; h.confirmed = false;
    const stored = routinePlan([0]);
    props = { plan: stored, now: NOW };
    render(); tap(2);
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].step).toEqual({ day: TODAY, idx: 2, tick: { text: stepText(stored, 2), done: true, at: new Date(NOW).toISOString() } });
    h.writes[0].offline!.onQueued(); h.writes[0].resolve(); await flush();
    expect(byId("routine-run-queued").props.children).toBe(translate(lang, "elev.sync.savedOnPhone"));
    expect(byId("routine-run-step-2").props["aria-checked"]).toBe(true);
    expect(h.writes.every((w) => w.step)).toBe(true);
  });

  it("the context writes the step as a merge of routineOfflineTicks[day][step] only", () => {
    const context = readFileSync(new URL("../../context/ArborContext.tsx", import.meta.url), "utf8");
    expect(context).toMatch(/plansCol\.upsert\(\{ id: plan\.id, routineOfflineTicks: \{ \[day\]: \{ \[String\(idx\)\]: tick \} \} \} as unknown as ActionPlan, \{ merge: true, awaitServer: true/);
    expect(context).toContain("plansConfirmed: plansCol.confirmed,");
  });

  it("two phones: back online, this phone's tick folds into the server's run and the other phone's tick survives", async () => {
    h.online = true; h.confirmed = true;
    const stored = routinePlan([0]); // the other phone ticked step 0 meanwhile
    props = { plan: { ...stored, routineOfflineTicks: { [TODAY]: { "2": { text: stepText(stored, 2), done: true, at: new Date(NOW).toISOString() } } } }, now: NOW };
    render();
    expect(h.writes).toHaveLength(1);
    expect(routineRunToday(h.writes[0].plan, TODAY)).toEqual([0, 2]);
    expect(h.writes[0].plan.routineOfflineTicks).toBeUndefined();
    h.writes[0].resolve(); await flush();
    expect(byId("routine-run-saved").type).toBe(Receipt);
  });

  it("a remounted board offline still says the tick is kept on this phone", () => {
    h.online = false; h.confirmed = false;
    const stored = routinePlan();
    props = { plan: { ...stored, routineOfflineTicks: { [TODAY]: { "1": { text: stepText(stored, 1), done: true, at: new Date(NOW).toISOString() } } } }, now: NOW };
    expect(byId("routine-run-queued").props.children).toBe(translate(lang, "elev.sync.savedOnPhone"));
    expect(byId("routine-run-step-1").props["aria-checked"]).toBe(true);
    expect(h.writes).toHaveLength(0);
  });

  it("negative control: an unconfirmed (cached) read never folds", () => {
    h.online = true; h.confirmed = false;
    const stored = routinePlan();
    props = { plan: { ...stored, routineOfflineTicks: { [TODAY]: { "1": { text: stepText(stored, 1), done: true, at: new Date(NOW).toISOString() } } } }, now: NOW };
    render();
    expect(h.writes).toHaveLength(0);
  });

  it("a rejected offline step retries as the same step write", async () => {
    h.online = false; h.confirmed = false;
    props = { plan: routinePlan(), now: NOW };
    render(); tap(1); h.writes[0].offline!.onQueued(); h.writes[0].resolve(); await flush();
    h.writes[0].offline!.onRejected!(); await flush();
    byId("routine-run-retry").props.onClick();
    expect(h.writes).toHaveLength(2);
    expect(h.writes[1].step).toMatchObject({ day: TODAY, idx: 1, tick: { done: true } });
  });
});

/* Wave 4 — an offline tick then untick of the same step takes this phone's tick
   back (null), so the other phone's tick stands on reconnect; a held tick the
   fold cannot place names its step. */
for (const lang of ["en", "he"] as const) describe(`B-DATA-14 · tick then untick, and the lost step · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });
  const words = (plan: ActionPlan) => plan.phases.flatMap((ph) => ph.steps.map((s) => s.text));

  it("offline tick then untick writes the tick, then takes it back; the other phone's tick survives the fold", async () => {
    h.online = false; h.confirmed = false;
    const stored = routinePlan();
    props = { plan: stored, now: NOW };
    render(); tap(1); h.writes[0].offline!.onQueued(); h.writes[0].resolve(); await flush();
    tap(1);
    expect(h.writes).toHaveLength(2);
    expect(h.writes[1].step).toEqual({ day: TODAY, idx: 1, tick: null });
    expect(byId("routine-run-step-1").props["aria-checked"]).toBe(false);
    h.writes[1].offline!.onQueued(); h.writes[1].resolve(); await flush();
    // Back online: the other phone ticked step 1 meanwhile; this phone's field holds null.
    h.online = true; h.confirmed = true;
    props = { plan: { ...routinePlan([1]), id: stored.id, routineOfflineTicks: { [TODAY]: { "1": null } } }, now: NOW };
    render();
    expect(h.writes).toHaveLength(3);
    expect(routineRunToday(h.writes[2].plan, TODAY)).toEqual([1]);
  });

  it("negative control: without the take-back, the second tap would write the opposite tick", () => {
    h.online = false; h.confirmed = false;
    props = { plan: routinePlan([1]), now: NOW }; // ticked on the server already, no held tick
    render(); tap(1);
    expect(h.writes[0].step).toMatchObject({ idx: 1, tick: { done: false } });
  });

  it("a held tick whose step changed elsewhere is not forced onto another step, and the alert names it", async () => {
    h.online = true; h.confirmed = true;
    const stored = routinePlan();
    props = { plan: { ...stored, routineOfflineTicks: { [TODAY]: { "1": { text: "A step renamed on the other phone", done: true, at: new Date(NOW).toISOString() } } } }, now: NOW };
    render();
    expect(routineRunToday(h.writes[0].plan, TODAY)).toEqual([]);
    h.writes[0].resolve(); await flush();
    const lost = byId("routine-run-lost");
    expect(lost.props.role).toBe("alert");
    expect(elements(lost).filter((el) => el.type === "p").map((el) => el.props.children)).toEqual([translate(lang, "elev.closeloop.routines.lostStep", { step: "A step renamed on the other phone" })]);
    expect(words(stored)).not.toContain("A step renamed on the other phone");
  });
});

/* JOURNEY-11 (AB-FirstWeek Day 6): Now's violet routine lead uses the board's focus variant — the steps as
   done / current / next and ONE Done that ticks the current step; the count header is not drawn there. */
describe("FEAT-07 · the routine run board · focus variant (Now)", () => {
  it("one Done carries the primary and ticks the current step; the steps say done/current/next; no count header", async () => {
    props = { plan: routinePlan([0]), now: NOW, primaryProps: STAMP } as typeof props;
    (props as Record<string, unknown>).variant = "focus";
    (props as Record<string, unknown>).doneLabel = "Done";
    const tree = render();
    const done = byId("routine-run-done", tree);
    expect(done.props["data-primary-move"]).toBe("advance-plan-step");
    expect(findId("routine-run-count", tree)).toBeUndefined();
    const states = elements(tree).filter((el) => el.type === "li" && el.props["data-state"]).map((el) => el.props["data-state"]);
    expect(states).toEqual(["done", "current", "next", "next"]);
    done.props.onClick();
    expect(h.writes).toHaveLength(1);
    expect(routineRunToday(h.writes[0].plan, TODAY)).toEqual([0, 1]);
    h.writes[0].resolve(); await flush();
  });
});

/* Arbor 3.0 V15 · slice B — the bedtime routine's current step comes before the
   sequence, with its date, and ticks through the same owner write as the list. */
for (const lang of ["en", "he"] as const) describe(`V15 slice B · the current step first · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });
  const order = (tree: React.ReactNode) => elements(tree).map((el) => el.props["data-testid"]).filter((id): id is string => typeof id === "string");

  it("shows today's date, the step to do now and what follows, above the whole list", () => {
    props = { plan: routinePlan([0]), now: NOW };
    const tree = render();
    const ids = order(tree);
    expect(ids.indexOf("routine-run-current")).toBeLessThan(ids.indexOf("routine-run-step-0"));
    expect(ids.indexOf("routine-run-current-done")).toBeLessThan(ids.indexOf("routine-run-step-0"));
    const plan = props.plan;
    const text = (plan.phases ?? []).flatMap((ph) => (ph.steps ?? []).map((st) => st.text));
    expect(byId("routine-run-current-text", tree).props.children).toBe(text[1]);
    expect(byId("routine-run-current-next", tree).props.children).toBe(translate(lang, "elev.plans.routineRun.current.next", { step: text[2] }));
    const day = String(byId("routine-run-current-day", tree).props.children);
    expect(day).toMatch(lang === "he" ? /היום/ : /Today/);
    expect(day).toMatch(/12/);
    expect(byId("routine-run-current-done", tree).props.style.minBlockSize).toBe("var(--touch-min)");
  });

  it("Mark done writes only the current step through the owner, stays pending until acknowledged, and Undo reverses exactly it", async () => {
    props = { plan: routinePlan([0]), now: NOW };
    byId("routine-run-current-done").props.onClick();
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].plan.id).toBe(props.plan.id);
    expect(routineRunToday(h.writes[0].plan, TODAY)).toEqual([0, 1]);
    // While the write is on its way: pending, the control holds (no duplicate write), no receipt, no Undo.
    expect(byId("routine-run-pending").props.active).toBe(true);
    expect(byId("routine-run-current-done").props.disabled).toBe(true);
    expect(findId("routine-run-undo")).toBeUndefined();
    expect(findId("routine-run-saved")).toBeUndefined();
    h.writes[0].resolve(); await flush();
    expect(byId("routine-run-saved").type).toBe(Receipt);
    const undo = byId("routine-run-undo");
    undo.props.onClick();
    expect(h.writes).toHaveLength(2);
    expect(routineRunToday(h.writes[1].plan, TODAY)).toEqual([0]);
    h.writes[1].resolve(); await flush();
    expect(findId("routine-run-undo")).toBeUndefined();
  });

  it("a failed mark shows the retry, no receipt and no Undo", async () => {
    props = { plan: routinePlan(), now: NOW };
    byId("routine-run-current-done").props.onClick();
    h.writes[0].reject(new Error("offline")); await flush();
    expect(byId("routine-run-failed").props.role).toBe("alert");
    expect(findId("routine-run-undo")).toBeUndefined();
    expect(findId("routine-run-saved")).toBeUndefined();
  });

  it("a second plan of the same routine gets no Undo from the first plan's mark", async () => {
    props = { plan: routinePlan([0]), now: NOW };
    byId("routine-run-current-done").props.onClick();
    h.writes[0].resolve(); await flush();
    expect(findId("routine-run-undo")).toBeDefined();
    props = { plan: routinePlan([0, 1]), now: NOW };
    expect(findId("routine-run-undo")).toBeUndefined();
  });

  it("all steps done: no current control, the day's line stands", () => {
    props = { plan: routinePlan([0, 1, 2, 3]), now: NOW };
    const tree = render();
    expect(findId("routine-run-current-done", tree)).toBeUndefined();
    expect(findId("routine-run-current-day", tree)).toBeDefined();
    expect(byId("routine-run-done-today", tree)).toBeDefined();
  });
});

describe("V15 slice B · review fixes", () => {
  it("a list tap or Start today over drops the current-step Undo (it belongs to that control's own tick)", async () => {
    h.lang = "en"; props = { plan: routinePlan([0]), now: NOW };
    byId("routine-run-current-done").props.onClick();
    h.writes[0].resolve(); await flush();
    expect(findId("routine-run-undo")).toBeDefined();
    byId("routine-run-reset").props.onClick();
    h.writes[1].resolve(); await flush();
    expect(findId("routine-run-undo")).toBeUndefined();
    tap(1); h.writes[2].resolve(); await flush();
    expect(findId("routine-run-undo")).toBeUndefined();
  });
});

/* V15 CC-03 — two caregivers (or two tabs) on the same plan and day. h.stored
   is the plan as stored on the server; props.plan is this board's (possibly
   stale) snapshot. The owner's answer is applyRoutineStep on the stored plan. */
describe("V15 CC-03 · a second caregiver and a stale step index", () => {
  const words = (plan: ActionPlan) => (plan.phases ?? []).flatMap((ph) => (ph.steps ?? []).map((st) => st.text));
  beforeEach(() => { h.lang = "en"; });

  it("every write names the step by index AND words, as a set, never a toggle", () => {
    props = { plan: routinePlan([0]), now: NOW };
    byId("routine-run-current-done").props.onClick();
    expect(h.writes[0].set).toEqual({ day: TODAY, ref: { idx: 1, text: words(props.plan)[1] }, done: true, outcome: "set" });
    tap(0); // a done row: the tap SETS it not done
    expect(h.writes[1].set).toMatchObject({ ref: { idx: 0, text: words(props.plan)[0] }, done: false });
  });

  it("stale index: the step's words moved on another device; refused calmly, nothing written, the stored plan shows", async () => {
    const mine = routinePlan([0]);
    props = { plan: mine, now: NOW };
    // Elsewhere the plan's steps were reordered: index 1 now holds other words.
    const steps = mine.phases![0].steps!;
    const reordered: ActionPlan = { ...mine, phases: [{ ...mine.phases![0], steps: [steps[0], steps[2], steps[1], steps[3]] }] };
    h.stored = reordered;
    byId("routine-run-current-done").props.onClick();
    expect(h.writes[0].set?.outcome).toBe("stale");
    expect(routineRunToday(h.writes[0].plan, TODAY)).toEqual([0]); // the owner wrote nothing
    h.writes[0].resolve(); await flush();
    expect(byId("routine-run-stale").props.children).toBe("This changed on another device; here's the current step.");
    expect(findId("routine-run-saved")).toBeUndefined();
    expect(findId("routine-run-undo")).toBeUndefined();
    // The snapshot arrives: the board renders the stored plan's current step.
    props = { plan: reordered, now: NOW };
    expect(byId("routine-run-current-text").props.children).toBe(steps[2].text);
  });

  it("double mark: the other caregiver already ticked the step; a no-op with the same receipt and no Undo", async () => {
    const stale = routinePlan([0]);
    h.stored = toggleRoutineStep(stale, TODAY, 1); // caregiver B marked step 1 first
    props = { plan: stale, now: NOW };
    byId("routine-run-current-done").props.onClick();
    expect(h.writes[0].set?.outcome).toBe("noop");
    h.writes[0].resolve(); await flush();
    expect(byId("routine-run-saved").props.children).toBe(translate("en", "elev.plans.routineRun.saved"));
    // Undo would remove B's tick: never offered for a no-op.
    expect(findId("routine-run-undo")).toBeUndefined();
    // Marking twice from the same board is idempotent too: no toggle-off.
    expect(applyRoutineStep(h.stored, TODAY, { idx: 1, text: words(stale)[1] }, true).outcome).toBe("noop");
    expect(routineRunToday(h.stored, TODAY)).toEqual([0, 1]);
  });

  it("undo by the other caregiver: this board's Undo disappears, and a stale Undo can never tick the step back on", async () => {
    const start = routinePlan([0]);
    props = { plan: start, now: NOW };
    byId("routine-run-current-done").props.onClick();
    const afterMine = h.writes[0].plan;
    h.writes[0].resolve(); await flush();
    const undo = byId("routine-run-undo");
    // Caregiver B unticks step 1 on another device; this board has not re-rendered yet.
    h.stored = toggleRoutineStep(afterMine, TODAY, 1);
    undo.props.onClick();
    expect(h.writes[1].set).toMatchObject({ ref: { idx: 1 }, done: false, outcome: "noop" });
    h.writes[1].resolve(); await flush();
    expect(routineRunToday(h.stored, TODAY)).toEqual([0]);
    // The snapshot lands: no Undo (nothing of this board's is still there).
    props = { plan: h.stored, now: NOW };
    expect(findId("routine-run-undo")).toBeUndefined();
  });

  it("Undo is withheld once another device's write moved the stored plan and the step's words changed", async () => {
    const start = routinePlan([0]);
    props = { plan: start, now: NOW };
    byId("routine-run-current-done").props.onClick();
    h.writes[0].resolve(); await flush();
    expect(findId("routine-run-undo")).toBeDefined();
    const after = h.writes[0].plan;
    const steps = after.phases![0].steps!;
    props = { plan: { ...after, phases: [{ ...after.phases![0], steps: [steps[0], { ...steps[1], text: "Different words" }, steps[2], steps[3]] }] }, now: NOW };
    expect(findId("routine-run-undo")).toBeUndefined();
  });

  it("a snapshot from another device wins over this board's last write (no masking of their tick)", async () => {
    const start = routinePlan([0]);
    props = { plan: start, now: NOW };
    byId("routine-run-current-done").props.onClick();
    h.writes[0].resolve(); await flush();
    // B ticks step 3 after A's write landed; A's snapshot carries both.
    props = { plan: toggleRoutineStep(h.writes[0].plan, TODAY, 3), now: NOW };
    expect(byId("routine-run-count").props.children).toBe(translate("en", "elev.plans.routineRun.today", { done: 3, left: 1 }));
  });
});

/* V15 IA-04 (real-app trip, 6 Dec 2026): back from a step's "why" read, focus must
   land on the current-step block. In the running app it landed on the sheet's
   Close: the board focused in its passive effect, StrictMode's replay re-registered
   the dialog (dispose blurs what is inside), and the dialog stack's queued
   reconcile then focused the first tabbable, while the board's once-guard was
   already spent. The focus now waits one task, after that reconcile, and a
   cleared timer is retried rather than marked done. */
describe("V15 IA-04 · focus on return survives the dialog stack", () => {
  afterEach(() => { vi.useRealTimers(); });
  const wire = (tree: ReturnType<typeof render>) => {
    const section = byId("routine-run-current", tree);
    const focus = vi.fn();
    (section.props.ref as { current: unknown }).current = { focus };
    return focus;
  };

  it("does not focus synchronously (the dialog's microtask comes first), then focuses the current step once", async () => {
    vi.useFakeTimers();
    props = { plan: routinePlan([0]), now: NOW } as typeof props;
    (props as Record<string, unknown>).focusCurrent = true;
    const focus = wire(render());
    await flush();
    expect(focus).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(focus).toHaveBeenCalledTimes(1);
    render(); vi.advanceTimersByTime(10);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("a replayed effect (cleanup before the timer fires) is retried, not spent", () => {
    vi.useFakeTimers();
    props = { plan: routinePlan([0]), now: NOW } as typeof props;
    (props as Record<string, unknown>).focusCurrent = true;
    const focus = wire(render());
    h.slots.forEach((slot) => slot?.cleanup?.()); // StrictMode's disconnect
    vi.advanceTimersByTime(10);
    expect(focus).not.toHaveBeenCalled();
    (props as Record<string, unknown>).focusCurrent = false; render();
    (props as Record<string, unknown>).focusCurrent = true; render();
    vi.advanceTimersByTime(0);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("a normal open never moves focus", () => {
    vi.useFakeTimers();
    props = { plan: routinePlan([0]), now: NOW } as typeof props;
    const focus = wire(render());
    vi.advanceTimersByTime(10);
    expect(focus).not.toHaveBeenCalled();
  });
});

/* Arbor 3.0 V15 lane B2 — the routine as a SEQUENCE object: numbered nodes with
   their state from the run, a selected-step inspector that writes only through
   the same owner path, and earlier days read from the stored record only. */
describe("V15 lane B2 · the sequence object", () => {
  beforeEach(() => { h.lang = "en"; });
  const node = (i: number, tree = render()) => byId(`routine-seq-node-${i}`, tree);

  it("each node carries its state from today's run: done, the step now, later", () => {
    props = { plan: routinePlan([0, 2]), now: NOW };
    const tree = render();
    expect([0, 1, 2, 3].map((i) => node(i, tree).props["data-state"])).toEqual(["done", "current", "done", "later"]);
    // With no choice made, the step now is the selected one and the shipped current block stands.
    expect(node(1, tree).props["data-selected"]).toBe("true");
    expect(findId("routine-run-current", tree)).toBeDefined();
    expect(findId("routine-seq-inspector", tree)).toBeUndefined();
  });

  it("picking another step opens its inspector (board-held selection); its action is the same owner set, never a toggle", async () => {
    props = { plan: routinePlan([0]), now: NOW };
    byId("routine-seq-pick-3").props.onClick();
    const tree = render();
    expect(findId("routine-run-current", tree)).toBeUndefined();
    expect(byId("routine-seq-inspector-text", tree).props.children).toBe(props.plan.phases![0].steps![3].text);
    expect(String(byId("routine-seq-inspector-state", tree).props.children.at(-1))).toBe("Not marked yet");
    byId("routine-seq-inspector-act", tree).props.onClick();
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].set).toMatchObject({ ref: { idx: 3, text: props.plan.phases![0].steps![3].text }, done: true, outcome: "set" });
    // While on its way the action holds (no duplicate write).
    expect(byId("routine-seq-inspector-act").props.disabled).toBe(true);
    h.writes[0].resolve(); await flush();
    // Back to the step now restores the shipped current block.
    byId("routine-seq-back-now").props.onClick();
    expect(findId("routine-run-current")).toBeDefined();
  });

  it("a host-held selection (the address) drives the inspector and every pick reports to the host", () => {
    const seen: unknown[] = [];
    props = { plan: routinePlan([0]), now: NOW } as typeof props;
    Object.assign(props, { selection: { step: 2, day: null }, onSelect: (s: unknown) => seen.push(s) });
    expect(byId("routine-seq-inspector-text").props.children).toBe(props.plan.phases![0].steps![2].text);
    byId("routine-seq-pick-1").props.onClick(); // the step now: no step in the address
    byId("routine-seq-pick-3").props.onClick();
    expect(seen).toEqual([{ step: null, day: null }, { step: 3, day: null }]);
  });

  it("an earlier day is read from the stored record, read only: no switch, no action, its own marks", () => {
    const base = routinePlan();
    const plan: ActionPlan = { ...base, routineRuns: { "2026-10-11": [1], [TODAY]: [0] } };
    props = { plan, now: NOW } as typeof props;
    Object.assign(props, { selection: { step: 1, day: "2026-10-11" }, onSelect: () => {} });
    const tree = render();
    expect([0, 1, 2, 3].map((i) => node(i, tree).props["data-state"])).toEqual(["unmarked", "done", "unmarked", "unmarked"]);
    expect(steps()).toHaveLength(0);
    expect(findId("routine-seq-inspector-act", tree)).toBeUndefined();
    expect(byId("routine-seq-readonly", tree)).toBeDefined();
    expect(findId("routine-run-current", tree)).toBeUndefined();
  });

  it("the day strip exists only when the record reaches an earlier day; a day before the start cannot be chosen", () => {
    props = { plan: routinePlan(), now: NOW }; // started three days ago
    const tree = render();
    expect(byId("routine-seq-days", tree)).toBeDefined();
    const before = elements(tree).filter((el) => typeof el.props["data-testid"] === "string" && el.props["data-testid"].startsWith("routine-seq-day-2"));
    expect(before).toHaveLength(7);
    expect(before.filter((el) => el.props.disabled).length).toBe(3);
    dispose();
    props = { plan: routineToPlan(routineById("bedtime"), "en", "Noa", NOW), now: NOW }; // started today
    expect(findId("routine-seq-days")).toBeUndefined();
  });

  it("compact: the step now and the next one only; full again on demand", () => {
    props = { plan: routinePlan([0]), now: NOW };
    byId("routine-seq-fold").props.onClick();
    expect(steps().map((el) => el.props["data-testid"])).toEqual(["routine-run-step-1", "routine-run-step-2"]);
    expect(byId("routine-seq-fold").props["aria-expanded"]).toBe(false);
    byId("routine-seq-fold").props.onClick();
    expect(steps()).toHaveLength(4);
  });

  it("the header says who only from the host's record, else Not assigned; no time the template does not carry", () => {
    props = { plan: routinePlan(), now: NOW } as typeof props;
    Object.assign(props, { header: true });
    expect(byId("routine-seq-who").props.children).toBe("Not assigned");
    expect(byId("routine-seq-meta").props.children).toBe("Bedtime · 30 min template · 4 steps");
    Object.assign(props, { who: "You" });
    expect(byId("routine-seq-who").props.children).toBe("You");
  });
});
