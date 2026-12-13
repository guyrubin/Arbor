/**
 * H07 (Arbor 2.0; re-pinned from v3 IA-01 → B-SHELL-35) — the desktop rail shows the FIVE places
 * in the one order every screen draws them (Now · Family · My child · Together · For you), then a
 * divider, then Care (its own, smaller entry), and Safety pinned to the foot. No Menu, no identity
 * chip (the scope chip is the band's), no ask button (H03: the Arbor Line is the way to ask).
 * Exactly ONE entry is current on every route: the route's home in table A (lib/companionPlaces
 * homeForTab) — a place lights itself, a Care route lights Care, #/safety lights Safety (never
 * Care, though its page sits under Care), and Talk's routes light Now (the page under the panel).
 *
 * Before IA-01 the places resolved through placeForTab while the doors matched the tab exactly,
 * so #/consult lit My child AND Care. The negative control below replays that logic.
 *
 * Rendered with renderToStaticMarkup (the vitest environment is node-only); the 1440 px rendered
 * sweep repeats the one-current check in a browser (cell "rail").
 */
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROUTE_IDS, type ActiveTab } from "../../lib/routes";
import { translate } from "../../lib/i18n";
import { CARE_DOOR, CARE_SHORT, COMPANION_DOORS, COMPANION_PLACES, backTargetFor, homeForTab, placeForTab } from "../../lib/companionPlaces";

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", activeTab: "overview" as string, setActiveTab: vi.fn() }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ activeTab: state.activeTab, setActiveTab: state.setActiveTab }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../lib/native", () => ({ selectionHaptic: async () => undefined }));
// Capture each <button>'s props as React builds it, so a row's onClick can be
// called (a static render drops handlers). Same seam as parentRecordHierarchy.
const captured = vi.hoisted(() => ({ buttons: [] as Record<string, unknown>[] }));
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") captured.buttons.push(props as Record<string, unknown>);
});
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});
import Sidebar from "./Sidebar";

beforeEach(() => { vi.clearAllMocks(); state.lang = "en"; state.activeTab = "overview"; captured.buttons = []; });

type Lang = "en" | "he";
type Row = { home: string; current: boolean; open: string; body: string; text: string };
const homeIdOf = (tab: ActiveTab) => { const h = homeForTab(tab); return h.kind === "place" ? h.place.id : h.door.id; };
/** The row the rail lights: Safety its own; Talk's routes light Now; everything else its home. */
const litRowOf = (tab: ActiveTab) => tab === "safety" ? "safety" : homeIdOf(tab) === "talk" ? "now" : homeIdOf(tab);

function render(tab: ActiveTab, lang: Lang = "en"): string {
  state.activeTab = tab;
  state.lang = lang;
  return renderToStaticMarkup(React.createElement(Sidebar));
}
/** Every rail row: the places and Care (data-home), and Safety (data-testid). */
function rows(html: string): Row[] {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
    .map((m) => ({
      home: /\bdata-home="([^"]+)"/.exec(m[1])?.[1] ?? (/data-testid="sidebar-safety"/.test(m[1]) ? "safety" : ""),
      current: /\baria-current="page"/.test(m[1]),
      open: m[1],
      body: m[2],
      text: m[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"),
    }))
    .filter((r) => r.home);
}
const fillOf = (body: string) => /FILL(?:&#x27;|')\s*([01])/.exec(body)?.[1];

describe("H07 · five places, a divider, Care, Safety at the foot — nothing else", () => {
  it.each(["en", "he"] as const)("lists Now, Family, My child, Together, For you, then Care and Safety in %s", (lang) => {
    const html = render("overview", lang);
    const list = rows(html);
    expect(list.map((r) => r.home)).toEqual(["now", "family", "child", "together", "learn", "care", "safety"]);
    expect(COMPANION_PLACES.map((p) => p.id)).toEqual(["now", "family", "child", "together", "learn"]);
    for (const [i, place] of COMPANION_PLACES.entries()) {
      const name = lang === "he" ? place.he : place.en;
      expect(list[i].text, place.id).toContain(name);
      // The glyph is the first thing in the row: inline-start in both directions.
      // SHELL-09: the Arbor line set (PlaceIcon), the place's own glyph.
      expect(list[i].body.startsWith("<svg"), place.id).toBe(true);
      expect(list[i].body, place.id).toContain(`data-place-icon="${place.glyph}"`);
      expect(list[i].body, place.id).not.toContain('class="msr"');
      if (lang === "he") expect(name, place.id).not.toMatch(/[A-Za-z]/);
    }
    // the divider sits between the places and Care
    const divider = html.indexOf('role="separator"');
    expect(divider).toBeGreaterThan(html.indexOf('data-home="learn"'));
    expect(divider).toBeLessThan(html.indexOf('data-home="care"'));
    expect(list[5].text).toBe(lang === "he" ? CARE_SHORT.he : CARE_SHORT.en);
    expect(list[5].body).toContain('data-place-icon="care"');
    // polish 2 Dec (A-System §2): Safety's rail name is the board's short one; its full name is its label.
    expect(list[6].text).toBe(translate(lang, "companion.rail.safety"));
    expect(list[6].body).toContain('data-place-icon="safety"');
    // Safety is the last control in the rail
    expect(html.lastIndexOf("<button")).toBe(html.slice(0, html.indexOf('data-testid="sidebar-safety"')).lastIndexOf("<button"));
    // 5 places + Care + Safety; no Menu, no ask, no identity chip
    expect((html.match(/<button\b/g) ?? []).length).toBe(7);
    expect(html).not.toMatch(/sidebar-ask|sidebar-menu|sidebar-identity|data-home="menu"|data-home="talk"|account-menu-trigger/);
  });

  it("every row keeps the 44 px floor; Care is the smaller entry", () => {
    const list = rows(render("overview"));
    for (const row of list) expect(row.open, row.home).toMatch(/class="[^"]*\bmin-h-11\b/);
    // polish 2 Dec (AB-Now-D): the rail is icon tiles, the names 12 px; Care is the smaller tile.
    expect(list.find((r) => r.home === "care")!.open).toMatch(/\brail-care\b/);
    const css = readFileSync(new URL("./shellChrome.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.rail-place \{[^}]*inline-size: 68px; min-block-size: 60px;[^}]*font-size: (12px|var\(--fs-cap\))/);
    // SHELL-11 (DS-Spec §4): from md to lg the rail is icons only; a name shows on hover and focus.
    expect(css).toMatch(/@media \(min-width: 768px\) and \(max-width: 1023\.98px\) \{[\s\S]*\.rail-place:hover \.rail-name, \.rail-place:focus-visible \.rail-name \{ opacity: 1; clip-path: none; \}/);
    expect(css).toMatch(/\.rail-care \{ min-block-size: 52px;/);
  });

  it("each place opens its landing tab; Care opens consult; Safety opens safety", () => {
    render("weekly");
    const byHome = new Map(captured.buttons.filter((b) => b["data-home"]).map((b) => [b["data-home"] as string, b] as const));
    expect([...byHome.keys()]).toEqual(["now", "family", "child", "together", "learn", "care"]);
    for (const place of COMPANION_PLACES) {
      state.setActiveTab.mockClear();
      (byHome.get(place.id)!.onClick as () => void)();
      expect(state.setActiveTab).toHaveBeenLastCalledWith(place.tab);
    }
    (byHome.get("care")!.onClick as () => void)();
    expect(state.setActiveTab).toHaveBeenLastCalledWith("consult");
    (captured.buttons.find((b) => b["data-testid"] === "sidebar-safety")!.onClick as () => void)();
    expect(state.setActiveTab).toHaveBeenLastCalledWith("safety");
    expect(COMPANION_PLACES.map((p) => p.tab)).toEqual(["overview", "family-plan", "development", "practice", "masterclasses"]);
  });

  it("no rail row announces a dialog; Safety wears its warning ink; the current place is the white tile", () => {
    for (const row of rows(render("overview"))) expect(row.open, row.home).not.toContain("aria-haspopup");
    const css = readFileSync(new URL("./shellChrome.css", import.meta.url), "utf8");
    // polish 2 Dec: Safety sits at the foot (margin-block-start: auto) in its warning ink; the white tile.
    expect(css).toMatch(/\.rail-safety \{ margin-block-start: auto; color: var\(--arbor-peach-ink\)/);
    expect(css).toMatch(/\.rail-place\.is-on \{ background: var\(--arbor-paper-elevated\); color: var\(--arbor-ink\); box-shadow: var\(--arbor-shadow-card\)/);
  });
});

describe("v3 IA-01 / H07 · exactly one current entry on every route, from table A", () => {
  it.each(["en", "he"] as const)("all 45 routes (H19: + programs) in %s: one aria-current, and it is the route's row", (lang) => {
    expect(ROUTE_IDS).toHaveLength(45);
    for (const tab of ROUTE_IDS) {
      const html = render(tab, lang);
      expect((html.match(/aria-current="page"/g) ?? []).length, tab).toBe(1);
      expect(rows(html).filter((r) => r.current).map((r) => r.home), tab).toEqual([litRowOf(tab)]);
    }
  });

  it("the routes the audit named light the right row and only that row", () => {
    const expected: Partial<Record<ActiveTab, string>> = {
      consult: "care", "school-brief": "care", appointments: "care", sharing: "care", reports: "care", handoff: "care", "care-team": "care",
      // #/safety lights Safety, never Care.
      safety: "safety",
      masterclasses: "learn", learn: "learn",
      // H07: the Family place is the family plan; #/family stays Family formation (Together › Stories).
      "family-plan": "family",
      family: "together",
      // v3 F-SHELL-2: Talk is a panel over Now, so its routes light Now.
      coach: "now", scholar: "now",
      behaviors: "child", milestones: "child", development: "child",
      // NOW-09: plans are the child's routines — they light Together.
      plans: "together",
      stories: "together", practice: "together",
      weekly: "now", overview: "now",
    };
    for (const [tab, home] of Object.entries(expected) as [ActiveTab, string][]) {
      expect(rows(render(tab)).filter((r) => r.current).map((r) => r.home), tab).toEqual([home]);
    }
    expect(homeIdOf("consult")).toBe("care");
    expect(homeIdOf("learn")).toBe("learn");
  });

  // SHELL-09 re-pin: the line set has one stroke and no filled state (AB-Now-D: the current
  // place is the white tile, its glyph the same line); the tile alone marks it.
  it("the current row is the only one with the white tile; every glyph is the same line, never filled", () => {
    for (const tab of ["consult", "masterclasses", "coach", "milestones", "stories", "weekly", "family-plan", "safety"] as const) {
      for (const row of rows(render(tab))) {
        if (row.current) expect(row.open, `${tab} ${row.home}`).toMatch(/class="[^"]*\bis-on\b/);
        else expect(row.open, `${tab} ${row.home}`).not.toMatch(/\bis-on\b/);
        expect(fillOf(row.body), `${tab} ${row.home}`).toBeUndefined();
        expect(row.body, `${tab} ${row.home}`).toContain('fill="none"');
        expect(row.body, `${tab} ${row.home}`).toContain('stroke-width="1.9"');
      }
    }
  });

  it("no row shows a count, on any route (B-SHELL-26)", () => {
    for (const tab of ["coach", "overview", "consult"] as const) {
      // the words only: the glyph ligature (diversity_1) is not a count
      for (const row of rows(render(tab))) expect(row.body.replace(/<span class="msr[^"]*"[^>]*>[^<]*<\/span>/g, "").replace(/<[^>]+>/g, ""), row.home).not.toMatch(/\d/);
    }
  });

  it("NEGATIVE CONTROL: the shipped logic (places by placeForTab, doors by exact tab) lit two rows", () => {
    const shipped = (tab: ActiveTab) => [
      ...COMPANION_PLACES.filter((p) => p.id === placeForTab(tab).id && tab !== "coach").map((p) => p.id),
      ...COMPANION_DOORS.filter((d) => d.tab === tab).map((d) => d.id),
    ];
    expect(shipped("consult")).toEqual(["child", "care"]);
    expect(shipped("school-brief")).toEqual(["child"]);
    // The rendered rail does not: one row, Care.
    for (const tab of ["consult", "school-brief"] as const) {
      const current = rows(render(tab)).filter((r) => r.current).map((r) => r.home);
      expect(current, tab).toEqual(["care"]);
      expect(current, tab).not.toEqual(shipped(tab));
    }
  });
});

describe("v3 IA-01 · Back returns to the home", () => {
  const HOMES = [...COMPANION_PLACES, ...COMPANION_DOORS];
  it("a home's own route has no Back: the five places and the two door routes", () => {
    for (const home of HOMES) expect(backTargetFor(home.tab), home.tab).toBeNull();
    expect(["coach", "masterclasses", "consult", "family-plan"].every((tab) => backTargetFor(tab as ActiveTab) === null)).toBe(true);
  });

  it("every other route returns to its own home, a place or a door", () => {
    for (const tab of ROUTE_IDS) {
      if (HOMES.some((h) => h.tab === tab)) continue;
      const target = backTargetFor(tab);
      expect(target, tab).not.toBeNull();
      expect(target!.id, tab).toBe(homeIdOf(tab));
    }
    expect(backTargetFor("learn")?.tab).toBe("masterclasses");
    expect(backTargetFor("family")?.tab).toBe("practice");
    expect(backTargetFor("school-brief")?.tab).toBe("consult");
    expect(backTargetFor("milestones")?.tab).toBe("development");
    expect(backTargetFor("weekly")?.tab).toBe("overview");
  });

  it("Shell renders Back only when there is a target and no pill row, labelled with that home's name", () => {
    const shell = readFileSync(new URL("./Shell.tsx", import.meta.url), "utf8");
    expect(shell).toContain("const back = pillRow.length > 1 || isCompanionHome(activeTab) ? null : backTargetFor(activeTab);");
    expect(shell).toMatch(/\{back && <button data-testid="secondary-place-back" onClick=\{\(\) => setActiveTab\(back\.tab\)\}/);
    expect(shell).toContain('{uiLang === "he" ? back.he : back.en}');
    expect(shell).not.toContain("setActiveTab(placeForTab(activeTab).tab)");
  });
});

describe("H07 · the rail source", () => {
  const strip = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const code = strip(readFileSync(new URL("./Sidebar.tsx", import.meta.url), "utf8"));
  const LABELS = [...COMPANION_PLACES.map((p) => `"${p.en}"`), ...COMPANION_DOORS.map((d) => `"${d.en}"`), "Talk with Arbor", "Tell Arbor"];

  it("reads the one home resolver; the places come from COMPANION_PLACES; no ask, no Menu, no chip", () => {
    expect(code).toContain("const lit = chromeLitHome(homeForTab(activeTab));");
    expect(code).toContain("COMPANION_PLACES.map(");
    expect(code).not.toContain("placeForTab");
    expect(code).not.toMatch(/requestCompanionConversation|AccountMenu|MENU_DOOR_IDS|sidebar-menu|sidebar-account|sidebar-plan|useEntitlement|KidModeButton|useKidModeEntry|KidsStudioButton/);
  });

  it("holds no place or door label, no Hebrew and no badge of its own", () => {
    for (const label of LABELS) expect(code).not.toContain(label);
    expect(code).not.toMatch(/\p{Script=Hebrew}/u);
    expect(code).toContain("{he ? place.he : place.en}");
    expect(code).toContain("{he ? CARE_SHORT.he : CARE_SHORT.en}");
    expect(code.slice(code.indexOf("export default function Sidebar"))).not.toMatch(/badge/i);
  });
});
