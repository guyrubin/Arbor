/**
 * Arbor 3.0 V15 lane E — Care/Kids handback regression for the two new parent
 * places: the record-first area page (#/development?view=area&area=talking)
 * and Together's routine sheet (#/practice?routine=bedtime, RoutineRunBoard's
 * current step).
 *
 * The handback contract this pins (KidModeContext.tsx: "Exit = sets
 * isKidModeOpen false, restores nothing (no mutation was made)"): Kid Mode is
 * an overlay above a parent shell that stays mounted. Nothing on the way in or
 * out records or rewrites the parent's address, so the parent's place IS the
 * untouched hash. While Kid Mode is open the root freezes parent navigation
 * (ArborContext setActiveTab and its hashchange listener, LEAK 3).
 *
 * Runs the real KidModeProvider open/close (deterministic hook slots), the real
 * kidModeGate persistence and the real kidSession sitting against a synthetic
 * window. Node harness: no DOM, so browser focus/paint is out of scope here
 * (kids-exit-browser.mjs covers the gate's pointer input).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";

const h = vi.hoisted(() => {
  const local = new Map<string, string>(), session = new Map<string, string>();
  const store = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) });
  const writes: string[] = [];
  const events: string[] = [];
  let hash = "";
  const location = {
    get hash() { return hash; },
    set hash(v: string) { writes.push(v); hash = v.startsWith("#") ? v : `#${v}`; },
  };
  const win = {
    location,
    localStorage: store(local),
    sessionStorage: store(session),
    history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => { writes.push(`replace:${url}`); hash = url; } },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: (e: { type: string }) => { events.push(e.type); return true; },
  };
  (globalThis as unknown as { window: unknown }).window = win;
  (globalThis as unknown as { localStorage: unknown }).localStorage = win.localStorage;
  return {
    local, session, writes, events, win,
    setHash: (v: string) => { hash = v; },
    cursor: 0,
    slots: [] as { value?: any; deps?: unknown[] }[],
  };
});

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState(initial: unknown) {
    const i = h.cursor++, slot = h.slots[i] ??= { value: typeof initial === "function" ? (initial as () => unknown)() : initial };
    return [slot.value, (next: any) => { slot.value = typeof next === "function" ? next(slot.value) : next; }];
  },
  useEffect() { /* the lockstep effect mirrors state into the gate; open/close already set it synchronously */ },
}));
vi.mock("../../lib/kpiEvents", () => ({ trackKidSessionEnd: vi.fn() }));
vi.mock("./KidExitRecap", () => ({ default: () => null }));
vi.mock("./SneakHandBackCard", () => ({ default: () => null }));
vi.mock("./KidsStudioHandBackCard", () => ({ default: () => null }));

import { KidModeProvider } from "./KidModeContext";
import { KIDMODE_LS_KEY, isKidModeActive, setKidModeActive } from "../../lib/kidModeGate";
import { beginKidSession, endKidSession, currentKidSession } from "./kidSession";
import { requestKidsStudio } from "../../lib/kidsStudioBus";
import { hashQuery, resolveHash } from "../../lib/routes";
import { backTargetFor, CARE_DOOR } from "../../lib/companionPlaces";

const SRC = path.resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

const AREA = "#/development?view=area&area=talking";
const ROUTINE = "#/practice?routine=bedtime";
// Synthetic record words and a date as the area record would show them.
const RECORD_WORDS = "Synthetic: said ball twice at the park";
const RECORD_DATE = "2026-11-30";

type Ctx = { isKidModeOpen: boolean; openKidMode: (t?: { view?: string }) => void; closeKidMode: () => void };
function provider(): Ctx {
  h.cursor = 0;
  const el = KidModeProvider({ children: null }) as ReactElement<{ value: Ctx }>;
  return el.props.value;
}

beforeEach(() => {
  setKidModeActive(false);
  h.local.clear(); h.session.clear(); h.writes.length = 0; h.events.length = 0; h.slots.length = 0;
  endKidSession();
});

/** Hand the phone over from `place`, let the child play, exit through the parent gate. */
function roundTrip(place: string, childId: string) {
  h.setHash(place);
  // The parent's own page holds record content; nothing on the handover path receives it.
  const parentPage = { hash: place, words: RECORD_WORDS, date: RECORD_DATE };
  provider().openKidMode();
  beginKidSession(childId);
  const during = { hash: h.win.location.hash, open: provider().isKidModeOpen, gate: isKidModeActive(), persisted: h.local.get(KIDMODE_LS_KEY) ?? "", session: JSON.stringify(currentKidSession()) };
  // A kid surface asking for the parent's Kids Studio sheet is dropped, never queued.
  requestKidsStudio({ source: "topbar" });
  // HoldExitButton → ParentChallenge passed → onExit = closeKidMode.
  provider().closeKidMode();
  const summary = endKidSession();
  return { parentPage, during, after: { hash: h.win.location.hash, open: provider().isKidModeOpen, gate: isKidModeActive(), persisted: h.local.get(KIDMODE_LS_KEY) }, summary };
}

describe.each([
  { name: "area page (record first)", place: AREA, tab: "development", query: { view: "area", area: "talking" } },
  { name: "Together routine sheet (current step)", place: ROUTINE, tab: "practice", query: { routine: "bedtime" } },
])("Kids handback from the $name", ({ place, tab, query }) => {
  it("exit through the parent gate returns to exactly the same hash", () => {
    const r = roundTrip(place, "child-a");
    expect(r.during.open).toBe(true);
    expect(r.during.gate).toBe(true);
    expect(r.during.hash).toBe(place);
    expect(r.after.open).toBe(false);
    expect(r.after.gate).toBe(false);
    expect(r.after.hash).toBe(place);
    // Nothing assigned or replaced the address at any point.
    expect(h.writes).toEqual([]);
    // The address still resolves to the same place and its query.
    expect(resolveHash(r.after.hash)).toEqual({ tab, unknown: false });
    const q = hashQuery(r.after.hash);
    for (const [k, v] of Object.entries(query)) expect(q.get(k)).toBe(v);
    // Exit leaves no persisted Kid Mode residue to rehydrate into.
    expect(r.after.persisted).toBeUndefined();
  });

  it("child identity is unchanged across the sitting", () => {
    const r = roundTrip(place, "child-a");
    expect(r.summary?.childId).toBe("child-a");
    expect(JSON.parse(r.during.session).childId).toBe("child-a");
  });

  it("no parent record content or address enters Kid Mode state", () => {
    const r = roundTrip(place, "child-a");
    for (const blob of [r.during.persisted, r.during.session]) {
      expect(blob).not.toContain(RECORD_WORDS);
      expect(blob).not.toContain(RECORD_DATE);
      expect(blob).not.toContain("talking");
      expect(blob).not.toContain("routine");
      expect(blob).not.toContain("development");
    }
    expect(Object.keys(JSON.parse(r.during.persisted)).sort()).toEqual(["open", "view"]);
    expect(h.events).toEqual([]);
  });
});

describe("parent navigation is frozen while Kid Mode is open (source pins)", () => {
  const arbor = read("context/ArborContext.tsx");
  it("setActiveTab returns before it writes the hash", () => {
    const fn = arbor.slice(arbor.indexOf("if (isKidModeActive()) {\n      try { track(\"kidlock_blocked_nav\""));
    expect(fn.length).toBeLessThan(arbor.length);
    expect(fn.indexOf("return;")).toBeLessThan(fn.indexOf("window.location.hash = `/${t}`"));
  });
  it("the hashchange listener ignores Back/Forward under the overlay", () => {
    expect(arbor).toMatch(/const onHash = \(\) => \{\n\s+if \(isKidModeActive\(\)\) return;/);
  });
  it("the area page stays mounted under the overlay (keyed on the child only)", () => {
    expect(read("components/layout/Shell.tsx")).toContain('query.get("view") === "area" ? <AreaPage key={childProfile.id}/>');
  });
  it("the routine sheet leaves the address only through its own close", () => {
    const tr = read("components/companion/TogetherRoutines.tsx");
    expect(tr.match(/replaceState/g)).toHaveLength(1);
    expect(tr).toMatch(/const closeRoutine = \(\) => \{[\s\S]{0,200}replaceState/);
  });
});

/* ── Kid Mode's render tree never reaches the area record or the routine sheet ── */
const EXT = [".tsx", ".ts", "/index.tsx", "/index.ts"];
function resolve(from: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), spec);
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const e of EXT) if (existsSync(base + e)) return base + e;
  return null;
}
function importGraph(entry: string): Map<string, string | null> {
  const start = path.join(SRC, entry), prev = new Map<string, string | null>([[start, null]]), queue = [start];
  while (queue.length) {
    const f = queue.shift()!;
    if (!/\.tsx?$/.test(f)) continue;
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g)) {
      const r = resolve(f, m[1] || m[2] || m[3]);
      if (r && !prev.has(r)) { prev.set(r, f); queue.push(r); }
    }
  }
  return prev;
}

describe("no parent record content can render in Kid Mode", () => {
  const graph = importGraph("components/kidmode/KidModeOverlay.tsx");
  const rel = (f: string | null | undefined) => (f ? path.relative(SRC, f) : null);
  const files = [...graph.keys()].map(rel) as string[];

  it("the overlay (with every lazy kid surface) never imports the area page, its record or the routine sheet", () => {
    expect(files.length).toBeGreaterThan(50);
    for (const banned of ["components/areas/", "components/companion/TogetherRoutines", "components/companion/RoutineRunSheet", "LeafSource"]) {
      expect(files.filter((f) => f.includes(banned))).toEqual([]);
    }
  });

  it("RoutineRunBoard is reachable only through TogetherFrame, which HeroJourneyTab draws in its parent branch", () => {
    const board = [...graph.keys()].find((f) => f.endsWith("plans/RoutineRunBoard.tsx"));
    expect(rel(graph.get(board!))).toBe("components/together/TogetherFrame.tsx");
    const importers = [...graph.entries()].filter(([, from]) => rel(from) !== null).filter(([f]) => f.endsWith("together/TogetherFrame.tsx")).map(([, from]) => rel(from));
    expect(importers).toEqual(["components/tabs/HeroJourneyTab.tsx"]);
    const hj = read("components/tabs/HeroJourneyTab.tsx");
    // The kid register returns KidLibrary; the frame lives after the parent branch's `) : (`.
    const kid = hj.indexOf("<KidLibrary"), split = hj.indexOf(") : (", kid), frame = hj.indexOf("<TogetherFrame");
    expect(kid).toBeGreaterThan(0);
    expect(split).toBeGreaterThan(kid);
    expect(frame).toBeGreaterThan(split);
  });

  it("the parent shell under the overlay is opaque-covered, inert and aria-hidden", () => {
    const overlay = read("components/kidmode/KidModeOverlay.tsx");
    expect(overlay.match(/background: kidCanvas/g)?.length).toBeGreaterThanOrEqual(2);
    expect(overlay).toContain("shieldShellSiblings");
  });
});

describe("Care door from the area page", () => {
  it("documented contract: Care (#/consult) is a door's own route with no shell Back; Back is browser history", () => {
    // companionPlaces.ts: "A home's own route (the five places, and coach and consult) has no Back: null."
    expect(CARE_DOOR.tab).toBe("consult");
    expect(backTargetFor("consult")).toBeNull();
    // setActiveTab ASSIGNS the hash (a new history entry), never replaceState, so Back pops to the area page.
    const arbor = read("context/ArborContext.tsx");
    expect(arbor).toContain('try { if (window.location.hash.replace(/^#\\/?/, "") !== t) window.location.hash = `/${t}`; } catch { /* noop */ }');
    // The entry popped by Back resolves to the area page with its area intact.
    expect(resolveHash(AREA)).toEqual({ tab: "development", unknown: false });
    expect(hashQuery(AREA).get("view")).toBe("area");
    expect(hashQuery(AREA).get("area")).toBe("talking");
    // The account menu and rail open Care bare: no query, nothing from the page.
    expect(read("components/layout/AccountMenu.tsx")).toContain('else if (row === "care") setActiveTab(CARE_DOOR.tab);');
  });

  it("carries no record text: only requestConsultPrefill feeds the Care request, and neither new place calls it", () => {
    for (const f of ["components/areas/AreaPage.tsx", "components/areas/AreaRecord.tsx", "components/plans/RoutineRunBoard.tsx", "components/companion/RoutineRunSheet.tsx"]) {
      const s = read(f);
      expect(s, f).not.toMatch(/requestConsultPrefill|pendingConsultPrefill|"consult"/);
    }
    // With no prefill and no visit/intake/notice query, #/consult is Care's landing, not the request builder.
    const care = read("components/care/r2/CareHome.tsx");
    expect(care).toContain('if (prefilled || query.has("appointment") || query.has("intake") || query.has("notice")) return <ConsultTab />;\n  return <CareHome />;');
  });
});
