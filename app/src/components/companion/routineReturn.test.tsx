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

   IA-04 (Guy, 6 Dec 2026) landed both parts once pinned with it.fails:
   - the current step offers ONE quiet "why" door (routineWhy.tsx): its
     routine's approved Learn read, resolved at render through learnCardById,
     or, with no eligible read, Ask Arbor seeded with a neutral draft (no send);
   - the return marker (child, routine, day key, step; child-scoped
     sessionStorage) reopens the routine for the same child on the same day and
     the board focuses its current-step block once (tabIndex -1, focus()). */

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  withdrawn: false,
  requestLearnRead: [] as unknown[],
  seeds: [] as Record<string, unknown>[],
}));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({
    setRoutineRun: vi.fn(), setRoutineRunStep: vi.fn(), plansConfirmed: true,
    childProfile: { id: "child-a", name: "Noa" },
    requestLearnRead: (r: unknown) => h.requestLearnRead.push(r),
    seedCoach: (o: Record<string, unknown>) => h.seeds.push(o),
  }),
}));
// An expired or withdrawn read: the governed lookup names nothing.
vi.mock("../../learn/learnCards", async (original) => {
  const actual = await original<typeof import("../../learn/learnCards")>();
  return { ...actual, learnCardById: (id: string, now?: Date) => (h.withdrawn ? undefined : actual.learnCardById(id, now)) };
});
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
import { learnCardById } from "../../learn/learnCards";
import { CHILD_DEVICE_KEY_PREFIXES } from "../../lib/childDataSinks";
import { RETURN_ROUTINE_PREFIX, ROUTINE_WHY_CARD, RoutineWhy, markReadEntry, returnRoutineKey, routineWhyCard, takeRoutineReturn, writeRoutineReturn } from "./routineWhy";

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
    step: html.match(/data-testid="routine-run-current-step"[^>]*>([^<]+)</)?.[1],
    text: html.match(/data-testid="routine-run-current-text"[^>]*>([^<]+)</)?.[1],
    ticked: [...html.matchAll(/data-testid="routine-run-step-(\d+)"/g)].filter((m) => html.slice(0, m.index).lastIndexOf('aria-checked="true"') > html.slice(0, m.index).lastIndexOf("<button")).map((m) => Number(m[1])),
  };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); h.withdrawn = false; h.requestLearnRead.length = 0; h.seeds.length = 0; });
afterEach(() => { vi.useRealTimers(); });

for (const lang of ["en", "he"] as const) describe(`V15 IA-04 · a routine step, out to knowledge and back · ${lang}`, () => {
  beforeEach(() => { h.lang = lang; });

  it("returning to #/practice?routine=<id> restores the same plan, day key and current step (step 2)", () => {
    const plan = storedPlan();
    const before = place(openSheet(plan));
    expect(before.routine).toBe(ROUTINE);
    expect(before.ticked).toEqual([0]);
    expect(before.day).toBeTruthy();
    expect(before.step).toBe(translate(lang, "elev.plans.routineRun.current.step", { n: 2, m: plan.phases.flatMap((p) => p.steps).length }));
    expect(before.text).toBe(plan.phases.flatMap((p) => p.steps.map((s) => s.text))[1]);
    // Leave (the sheet unmounts with the route) and come back on Back: the
    // stored plan and the clock are all the board reads.
    const after = place(openSheet(plan));
    expect(after).toEqual(before);
    expect(routineDayKey(Date.now())).toBe(DAY);
    expect(plan.routineRuns?.[DAY]).toEqual([0]);
  });

  it("the routine sheet offers a knowledge / why link out of the current step", () => {
    const html = openSheet(storedPlan());
    const sheet = html.slice(html.indexOf('data-testid="together-routine-sheet"'));
    expect(sheet).toMatch(/<a [^>]*href="#\/(learn|library|knowledge|wiki)|data-testid="routine-[a-z-]*(why|learn|source)/);
  });

  it("the link goes to the routine's approved read: app-built href, aria-label naming the card, quiet (not the primary)", () => {
    const html = openSheet(storedPlan());
    const link = html.match(/<a [^>]*data-testid="routine-why-link"[^>]*>/)?.[0] ?? "";
    const card = learnCardById(ROUTINE_WHY_CARD[ROUTINE])!;
    expect(card.id).toBe("bedtime-routine");
    expect(link).toContain('href="#/learn"');
    expect(link).toContain('data-card="bedtime-routine"');
    const label = link.match(/aria-label="([^"]+)"/)?.[1] ?? "";
    expect(label.replace(/&quot;/g, '"')).toContain(card.title[lang]);
    expect(link).not.toMatch(/data-primary-move|companion-primary/);
    expect(link).toMatch(/var\(--touch-min\)/);
    expect(html).not.toContain('data-testid="routine-why-ask"');
  });

  it("an expired or withdrawn read shows NO link; the Ask Arbor fallback stands in", () => {
    h.withdrawn = true;
    expect(routineWhyCard(ROUTINE)).toBeUndefined();
    const html = openSheet(storedPlan());
    expect(html).not.toContain("routine-why-link");
    expect(html).toContain('data-testid="routine-why-ask"');
  });

  it("the fallback seeds Ask Arbor with a neutral draft naming the routine and step, never sending", () => {
    const routine = routineById("potty");
    expect(ROUTINE_WHY_CARD.potty).toBeUndefined();
    const el = RoutineWhy({ routine, current: { index: 1, text: "Wash hands", day: DAY } }) as React.ReactElement<{ onClick: () => void; "data-testid": string }>;
    expect(el.props["data-testid"]).toBe("routine-why-ask");
    el.props.onClick();
    expect(h.seeds).toHaveLength(1);
    const seed = h.seeds[0];
    // V15 context-in: the seed also carries the composer's removable "About" chip (display + grounding, never a send).
    expect(Object.keys(seed).sort()).toEqual(["about", "prompt", "source"]);
    expect(seed.about).toMatchObject({ kind: "routine", id: "potty", step: 2 });
    expect((seed.about as { label: string }).label).toContain(routine.title[lang]);
    expect(seed).not.toHaveProperty("send");
    expect(seed.prompt).toContain(routine.title[lang]);
    expect(seed.prompt).toContain("Wash hands");
    // A mapped, live read is a link, never the fallback.
    const linked = RoutineWhy({ routine: routineById(ROUTINE), current: { index: 1, text: "x", day: DAY } }) as React.ReactElement<{ "data-testid": string; onClick: (e: { preventDefault: () => void }) => void }>;
    expect(linked.props["data-testid"]).toBe("routine-why-link");
  });

  it("copy is in the reader's language with no verdict words", () => {
    const keys = ["link", "aria", "ask", "askDraft"].map((k) => `elev.plans.routineRun.why.${k}`);
    for (const key of keys) {
      const text = translate(lang, key, { card: "C", routine: "R", step: "S" });
      expect(text).not.toBe(key);
      expect(text).not.toMatch(/normal|delay|behind|ahead|wrong|fail|disorder|diagnos|should|on track|late/i);
      expect(text).not.toMatch(/תקין|עיכוב|מאחר|בעיה|הפרעה|אבחנ|צריך/);
      if (lang === "he") expect(text).toMatch(/[\u0590-\u05FF]/);
      else expect(text).not.toMatch(/[\u0590-\u05FF]/);
    }
  });

  it("one primary move: before a start the sheet's one primary is Start, and no why door shows", () => {
    const html = renderToStaticMarkup(
      <RoutineRunSheet routine={routineById(ROUTINE)} plan={null} start={null} childName="Noa" onStart={() => {}} onClose={() => {}} />,
    );
    expect(html.match(/companion-primary/g)).toHaveLength(1);
    expect(html).not.toMatch(/routine-why-(link|ask)/);
    const started = openSheet(storedPlan());
    expect(started.match(/companion-primary/g) ?? []).toHaveLength(0);
    expect(started.match(/routine-why-(link|ask)/g)).toHaveLength(1);
  });
});

describe("V15 IA-04 · the return marker", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("leaving through the link writes the child, routine, day key and step, and opens that read", () => {
    const el = RoutineWhy({ routine: routineById(ROUTINE), current: { index: 1, text: "x", day: DAY } }) as React.ReactElement<{ onClick: (e: { preventDefault: () => void }) => void }>;
    const prevent = vi.fn();
    el.props.onClick({ preventDefault: prevent });
    expect(prevent).toHaveBeenCalled();
    expect(h.requestLearnRead).toEqual([{ cardId: "bedtime-routine", source: "routine-why" }]);
    expect(JSON.parse(store.get(returnRoutineKey("child-a"))!)).toEqual({ childId: "child-a", routine: ROUTINE, day: DAY, step: 1 });
  });

  it("the same child on the same day restores routine, day key and step, once", () => {
    writeRoutineReturn({ childId: "child-a", routine: ROUTINE, day: DAY, step: 1 });
    expect(takeRoutineReturn("child-a", DAY)).toEqual({ childId: "child-a", routine: ROUTINE, day: DAY, step: 1 });
    expect(takeRoutineReturn("child-a", DAY)).toBeNull();
  });

  it("another child restores nothing (its own key is empty, and a marker naming another child is refused)", () => {
    writeRoutineReturn({ childId: "child-a", routine: ROUTINE, day: DAY, step: 1 });
    expect(takeRoutineReturn("child-b", DAY)).toBeNull();
    store.set(returnRoutineKey("child-b"), JSON.stringify({ childId: "child-a", routine: ROUTINE, day: DAY, step: 1 }));
    expect(takeRoutineReturn("child-b", DAY)).toBeNull();
    expect(store.has(returnRoutineKey("child-b"))).toBe(false);
  });

  it("another day key restores nothing, and the marker is still consumed", () => {
    writeRoutineReturn({ childId: "child-a", routine: ROUTINE, day: DAY, step: 1 });
    expect(takeRoutineReturn("child-a", "1999-01-01")).toBeNull();
    expect(store.size).toBe(0);
  });

  it("the key is child-scoped and swept by the child's erase", () => {
    expect(CHILD_DEVICE_KEY_PREFIXES).toContain(RETURN_ROUTINE_PREFIX);
    expect(returnRoutineKey("child-a")).toBe(`${RETURN_ROUTINE_PREFIX}.child-a`);
  });

  it("every mapped read exists and is live in the catalogue today", () => {
    for (const [routine, card] of Object.entries(ROUTINE_WHY_CARD)) {
      expect(routineById(routine).id, routine).toBe(routine);
      expect(learnCardById(card), `${routine} → ${card}`).toBeDefined();
    }
  });
});

/* V15 IA-04 (real-app trip, 6 Dec 2026): two doors the browser run found shut. */
describe("V15 IA-04 · the read's own back and the wide Ask", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("the link names the read on the #/learn entry, so the reader's own back retraces to the routine", () => {
    const replaced: unknown[][] = [];
    const win = {
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      location: { hash: "#/practice?routine=bedtime", href: "http://x/#/practice?routine=bedtime" },
      history: { state: { keep: 1 } as unknown, replaceState: (...a: unknown[]) => { replaced.push(a); win.history.state = a[0]; } },
    };
    vi.stubGlobal("window", win);
    h.requestLearnRead.length = 0;
    // requestLearnRead pushes #/learn synchronously (setActiveTab); the stub stands in for that.
    const el = RoutineWhy({ routine: routineById(ROUTINE), current: { index: 1, text: "x", day: DAY } }) as React.ReactElement<{ onClick: (e: { preventDefault: () => void }) => void }>;
    const orig = h.requestLearnRead.push.bind(h.requestLearnRead);
    h.requestLearnRead.push = (...r: unknown[]) => { win.location.hash = "#/learn"; win.location.href = "http://x/#/learn"; return orig(...r); };
    el.props.onClick({ preventDefault: () => {} });
    expect(replaced).toEqual([[{ keep: 1, arborLearnCard: "bedtime-routine" }, "", "http://x/#/learn"]]);
    // LearnLibrary.closeCard goes back only from an entry naming a card.
    const lib = readFileSync(new URL("../sections/LearnLibrary.tsx", import.meta.url), "utf8");
    expect(lib).toMatch(/if \(state\.arborLearnCard\) \{ try \{ window\.history\.back\(\)/);
  });

  it("the entry is left alone when the read did not open on #/learn", () => {
    const replace = vi.fn();
    vi.stubGlobal("window", { location: { hash: "#/practice", href: "http://x/#/practice" }, history: { state: null, replaceState: replace } });
    markReadEntry("bedtime-routine");
    expect(replace).not.toHaveBeenCalled();
  });

  it("Ask Arbor (no read) calls the host's onAsk before it seeds the composer, and sends nothing", () => {
    h.withdrawn = true; h.seeds.length = 0;
    const order: string[] = [];
    const el = RoutineWhy({ routine: routineById("potty"), current: { index: 0, text: "Sit", day: DAY }, onAsk: () => order.push(`close:${h.seeds.length}`) }) as React.ReactElement<{ onClick: () => void; "data-testid": string }>;
    expect(el.props["data-testid"]).toBe("routine-why-ask");
    el.props.onClick();
    expect(order).toEqual(["close:0"]);
    expect(h.seeds).toHaveLength(1);
    expect(h.seeds[0]).toMatchObject({ source: "routine-why" });
  });

  it("only the wide host (Modal) closes before Ask: the phone Sheet keeps the routine under the conversation", () => {
    const sheet = readFileSync(new URL("./RoutineRunSheet.tsx", import.meta.url), "utf8");
    expect(sheet).toMatch(/onAsk=\{compact \? undefined : onClose\}/);
    expect(sheet).toMatch(/const Surface = compact \? Sheet : Modal/);
  });
});

describe("V15 IA-04 · focus on return", () => {
  it("the current-step block can take focus back on return (tabIndex -1 and focus() on routine-run-current)", () => {
    const src = readFileSync(new URL("../plans/RoutineRunBoard.tsx", import.meta.url), "utf8");
    const block = src.slice(src.indexOf('data-testid="routine-run-current"'), src.indexOf('data-testid="routine-run-current-day"'));
    expect(block).toMatch(/tabIndex=\{-1\}/);
    expect(src).toMatch(/\.focus\(/);
    // Focus is on return only: Together passes `returning` from the consumed marker, never on a normal open.
    const host = readFileSync(new URL("./TogetherRoutines.tsx", import.meta.url), "utf8");
    expect(host).toMatch(/takeRoutineReturn\(childProfile\.id, routineDayKey\(/);
    expect(host).toMatch(/returning=\{returnedTo !== null/);
    const sheet = readFileSync(new URL("./RoutineRunSheet.tsx", import.meta.url), "utf8");
    expect(sheet).toMatch(/focusCurrent=\{returning\}/);
    expect(sheet).toMatch(/returning = false/);
  });
});
