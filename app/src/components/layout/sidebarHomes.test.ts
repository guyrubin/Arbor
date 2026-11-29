/**
 * v3 IA-01 → B-SHELL-35 — the desktop Sidebar shows the phone bar's four places
 * (Now · My child · Together · Menu, B-DESIGN-05) and "Tell Arbor or ask". Menu
 * opens, in place, the rows the phone's Menu sheet holds (For you, the parent ·
 * Care, together · Pause Arbor). Exactly ONE entry is current on every route:
 * the route's home in table A (lib/companionPlaces homeForTab) — a place lights
 * itself, a Menu door lights Menu (and its own row while the rows are open).
 *
 * Before IA-01 the places resolved through placeForTab while the doors matched
 * the tab exactly, so #/consult lit My child AND Care, #/masterclasses lit Now
 * AND For you, and #/school-brief or #/learn lit a place instead of their
 * door. The negative control below replays that logic.
 *
 * Back follows the same homes: a leaf returns to its place or its door, and a
 * home's own route (a place, or coach / masterclasses / consult) has no Back.
 *
 * v3 F-SHELL-2 (critic ruling 10): Talk is a panel over a page, never a place.
 * "Tell Arbor or ask" opens the conversation through requestCompanionConversation
 * and is never current; on #/coach and #/scholar the page under the panel is Now,
 * so Now is lit (litHomeIdOf below).
 *
 * Rendered with renderToStaticMarkup (the vitest environment is node-only);
 * the 1280 px rendered sweep repeats the one-current check in a browser.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROUTE_IDS, type ActiveTab } from "../../lib/routes";
import { translate } from "../../lib/i18n";
import { COMPANION_DOORS, COMPANION_PLACES, backTargetFor, homeForTab, placeForTab } from "../../lib/companionPlaces";

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", activeTab: "overview" as string, setActiveTab: vi.fn() }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ activeTab: state.activeTab, setActiveTab: state.setActiveTab }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: null, signOut: vi.fn(), firebaseEnabled: false }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("./AccountMenu", () => ({ default: () => null }));
const convo = vi.hoisted(() => ({ request: vi.fn(), settings: vi.fn() }));
vi.mock("../../lib/companionConversation", () => ({ requestCompanionConversation: convo.request }));
vi.mock("./settingsBus", () => ({ requestOpenSettings: convo.settings }));
vi.mock("../../lib/pauseArborStore", () => ({ useArborPause: () => ({ paused: false }) }));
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
import Sidebar, { SidebarMenuRows } from "./Sidebar";
import { chromeLitHome, MENU_DOOR_IDS } from "../../lib/companionPlaces";

beforeEach(() => { vi.clearAllMocks(); state.lang = "en"; state.activeTab = "overview"; captured.buttons = []; });

type Lang = "en" | "he";
type Row = { home: string; current: boolean; open: string; style: string; body: string; text: string };
const HOMES = [...COMPANION_PLACES, ...COMPANION_DOORS];
const MENU_DOORS = MENU_DOOR_IDS.map((id) => COMPANION_DOORS.find((d) => d.id === id)!);
const homeIdOf = (tab: ActiveTab) => { const h = homeForTab(tab); return h.kind === "place" ? h.place.id : h.door.id; };
/** v3 F-SHELL-2: the row the Sidebar lights. Talk's routes light Now; a Menu door lights Menu. */
const litHomeIdOf = (tab: ActiveTab) => {
  const id = homeIdOf(tab) === "talk" ? "now" : homeIdOf(tab);
  return (MENU_DOOR_IDS as readonly string[]).includes(id) ? "menu" : id;
};
/** The open Menu rows for a route. */
function renderRows(tab: ActiveTab, lang: Lang = "en"): string {
  state.activeTab = tab;
  state.lang = lang;
  return renderToStaticMarkup(React.createElement(SidebarMenuRows, { lit: chromeLitHome(homeForTab(tab)) }));
}

function render(tab: ActiveTab, lang: Lang = "en"): string {
  state.activeTab = tab;
  state.lang = lang;
  return renderToStaticMarkup(React.createElement(Sidebar));
}
/** Every sidebar place/door row (the account button carries no data-home). */
function rows(html: string): Row[] {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
    .map((m) => ({
      home: /\bdata-home="([^"]+)"/.exec(m[1])?.[1] ?? "",
      current: /\baria-current="page"/.test(m[1]),
      open: m[1],
      style: /\bstyle="([^"]*)"/.exec(m[1])?.[1] ?? "",
      body: m[2],
      text: m[2].replace(/<[^>]+>/g, ""),
    }))
    .filter((r) => r.home);
}
const fillOf = (body: string) => /FILL(?:&#x27;|')\s*([01])/.exec(body)?.[1];

describe("B-SHELL-35 · the four places and the ask button, nothing else", () => {
  it.each(["en", "he"] as const)("lists Now, My child, Together, Menu in %s, each with its own name", (lang) => {
    const html = render("overview", lang);
    const list = rows(html);
    expect(list.map((r) => r.home)).toEqual(["now", "child", "together", "menu"]);
    for (const [i, place] of COMPANION_PLACES.entries()) {
      const name = lang === "he" ? place.he : place.en;
      expect(list[i].text, place.id).toContain(name);
      // The glyph is the first thing in the row: inline-start in both directions.
      expect(list[i].body.startsWith('<span class="msr"'), place.id).toBe(true);
      expect(list[i].body.indexOf(`>${place.icon}</span>`), place.id).toBeGreaterThan(-1);
      if (lang === "he") expect(name, place.id).not.toMatch(/[A-Za-z]/);
    }
    expect(list[3].text).toContain(translate(lang, "nav.short.menu"));
    // the doors are behind Menu; Talk is the ask button
    for (const door of COMPANION_DOORS) expect(html).not.toContain(`data-home="${door.id}"`);
    const ask = /<button\b([^>]*data-testid="sidebar-ask"[^>]*)>([\s\S]*?)<\/button>/.exec(html);
    expect(ask).toBeTruthy();
    expect(ask![2].replace(/<[^>]+>/g, "")).toBe("forum" + translate(lang, "nav.tellOrAsk"));
    // B-SHELL-35 acceptance: 4 place buttons, 1 "Tell Arbor", 1 chip (AccountMenu, mocked here)
    expect((html.match(/<button\b/g) ?? []).length).toBe(5);
  });

  it("every row keeps the 44 px floor, the Menu rows included", () => {
    for (const row of rows(render("overview"))) expect(row.open, row.home).toMatch(/class="[^"]*\bmin-h-11\b/);
    for (const row of [...renderRows("overview").matchAll(/<button\b([^>]*)>/g)]) expect(row[1]).toMatch(/class="[^"]*\bmin-h-11\b/);
    expect(render("overview")).toMatch(/data-testid="sidebar-ask"[^>]*class="[^"]*\bmin-h-11\b|class="[^"]*\bmin-h-11\b[^"]*"[^>]*data-testid="sidebar-ask"/);
  });

  it("each place opens its landing tab; Menu toggles its rows and changes no route; ask opens the panel", () => {
    render("weekly");
    const byHome = new Map(captured.buttons.filter((b) => b["data-home"]).map((b) => [b["data-home"] as string, b] as const));
    expect([...byHome.keys()]).toEqual(["now", "child", "together", "menu"]);
    for (const place of COMPANION_PLACES) {
      state.setActiveTab.mockClear();
      (byHome.get(place.id)!.onClick as () => void)();
      expect(state.setActiveTab).toHaveBeenLastCalledWith(place.tab);
    }
    state.setActiveTab.mockClear();
    expect(byHome.get("menu")!["aria-expanded"]).toBe(false);
    expect(byHome.get("menu")!["aria-controls"]).toBe("sidebar-menu-rows");
    const ask = captured.buttons.find((b) => b["data-testid"] === "sidebar-ask")!;
    (ask.onClick as () => void)();
    expect(convo.request).toHaveBeenCalledExactlyOnceWith({ source: "sidebar" });
    expect(state.setActiveTab).not.toHaveBeenCalled();
    expect(COMPANION_PLACES.map((p) => p.tab)).toEqual(["overview", "development", "practice"]);
  });

  it("the Menu rows are the phone sheet's: For you, the parent · Care, together · Pause Arbor, each opening its door", () => {
    for (const lang of ["en", "he"] as const) {
      const html = renderRows("overview", lang);
      const doors = [...html.matchAll(/<button\b[^>]*data-home="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
      expect(doors.map((m) => m[1])).toEqual(["learn", "care"]);
      for (const [i, door] of MENU_DOORS.entries()) expect(doors[i][2].replace(/<[^>]+>/g, "")).toBe(door.icon + (lang === "he" ? door.he : door.en));
      expect(html).toContain('data-testid="sidebar-pause"');
      expect(html).toContain(translate(lang, "companion.pause.more"));
    }
    captured.buttons = [];
    renderRows("overview");
    for (const door of MENU_DOORS) {
      state.setActiveTab.mockClear();
      (captured.buttons.find((b) => b["data-home"] === door.id)!.onClick as () => void)();
      expect(state.setActiveTab).toHaveBeenLastCalledWith(door.tab);
    }
    (captured.buttons.find((b) => b["data-testid"] === "sidebar-pause")!.onClick as () => void)();
    expect(convo.settings).toHaveBeenCalledExactlyOnceWith({ focus: "pause-arbor" });
  });

  it("the ask button announces a dialog and is never current (v3 F-SHELL-2)", () => {
    for (const tab of ROUTE_IDS) {
      const html = render(tab);
      const ask = /<button\b([^>]*data-testid="sidebar-ask"[^>]*)>/.exec(html)![1];
      expect(ask, tab).toContain('aria-haspopup="dialog"');
      expect(ask, tab).not.toContain("aria-current");
    }
    for (const row of rows(render("overview"))) expect(row.open, row.home).not.toContain("aria-haspopup");
  });
});

describe("v3 IA-01 · exactly one current entry on every route, from table A", () => {
  it.each(["en", "he"] as const)("all 44 routes in %s: one aria-current, and it is the route's home (a Menu door lights Menu)", (lang) => {
    expect(ROUTE_IDS).toHaveLength(44);
    for (const tab of ROUTE_IDS) {
      const html = render(tab, lang);
      expect((html.match(/aria-current="page"/g) ?? []).length, tab).toBe(1);
      const current = rows(html).filter((r) => r.current);
      expect(current.map((r) => r.home), tab).toEqual([litHomeIdOf(tab)]);
      // with the rows open, the door itself is marked inside them, and only there
      const open = renderRows(tab, lang);
      const marked = [...open.matchAll(/<button\b([^>]*)>/g)].filter((m) => /aria-current="page"/.test(m[1])).map((m) => /data-home="([^"]+)"/.exec(m[1])?.[1]);
      expect(marked, tab).toEqual(litHomeIdOf(tab) === "menu" ? [homeIdOf(tab)] : []);
    }
  });

  it("the routes the audit named light the right row and only that row", () => {
    const expected: Partial<Record<ActiveTab, string>> = {
      consult: "menu", "school-brief": "menu", appointments: "menu", sharing: "menu", safety: "menu", reports: "menu", handoff: "menu", "care-team": "menu",
      masterclasses: "menu", learn: "menu",
      // v10: Family formation is a Stories ritual (Together › Stories).
      family: "together",
      // v3 F-SHELL-2 re-pin: Talk is a panel over Now, so its routes light Now.
      coach: "now", scholar: "now",
      behaviors: "child", milestones: "child", development: "child",
      // v10: Plans is Now's third pill.
      plans: "now",
      stories: "together", practice: "together",
      weekly: "now", overview: "now",
    };
    for (const [tab, home] of Object.entries(expected) as [ActiveTab, string][]) {
      expect(rows(render(tab)).filter((r) => r.current).map((r) => r.home), tab).toEqual([home]);
    }
    expect(homeIdOf("consult")).toBe("care");
    expect(homeIdOf("learn")).toBe("learn");
  });

  it("the current row is the only one with the clay-dim wash and a filled glyph", () => {
    for (const tab of ["consult", "masterclasses", "coach", "milestones", "stories", "weekly"] as const) {
      for (const row of rows(render(tab))) {
        if (row.current) {
          expect(row.style, `${tab} ${row.home}`).toContain("background:var(--arbor-clay-dim)");
          expect(fillOf(row.body), `${tab} ${row.home}`).toBe("1");
        } else {
          expect(row.style, `${tab} ${row.home}`).toContain("background:transparent");
          expect(fillOf(row.body), `${tab} ${row.home}`).toBe("0");
        }
      }
    }
  });

  it("the ask button shows no count, on any route (B-SHELL-26)", () => {
    for (const tab of ["coach", "overview"] as const) {
      const ask = /data-testid="sidebar-ask"[^>]*>([\s\S]*?)<\/button>/.exec(render(tab))![1].replace(/<[^>]+>/g, "");
      expect(ask).not.toMatch(/\d/);
    }
  });

  it("NEGATIVE CONTROL: the shipped logic (places by placeForTab, doors by exact tab) lit two rows or the wrong one", () => {
    const shipped = (tab: ActiveTab) => [
      ...COMPANION_PLACES.filter((p) => p.id === placeForTab(tab).id && tab !== "coach").map((p) => p.id),
      ...COMPANION_DOORS.filter((d) => d.tab === tab).map((d) => d.id),
    ];
    expect(shipped("consult")).toEqual(["child", "care"]);
    expect(shipped("masterclasses")).toEqual(["now", "learn"]);
    expect(shipped("school-brief")).toEqual(["child"]);
    expect(shipped("learn")).toEqual(["now"]);
    // The rendered Sidebar does not: one row, Menu, and inside it the door.
    for (const tab of ["consult", "masterclasses", "school-brief", "learn"] as const) {
      const current = rows(render(tab)).filter((r) => r.current).map((r) => r.home);
      expect(current, tab).toEqual(["menu"]);
      expect(current, tab).not.toEqual(shipped(tab));
    }
  });
});

describe("v3 IA-01 · Back returns to the home", () => {
  it("a home's own route has no Back: the three places and the three door routes", () => {
    for (const home of HOMES) expect(backTargetFor(home.tab), home.tab).toBeNull();
    expect(["coach", "masterclasses", "consult"].every((tab) => backTargetFor(tab as ActiveTab) === null)).toBe(true);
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
    expect(backTargetFor("appointments")?.tab).toBe("consult");
    expect(backTargetFor("milestones")?.tab).toBe("development");
    expect(backTargetFor("stories")?.tab).toBe("practice");
    expect(backTargetFor("weekly")?.tab).toBe("overview");
  });

  it("NEGATIVE CONTROL: Back by placeForTab sent a door's leaves past their door, and gave the door itself a Back", () => {
    expect(placeForTab("learn").tab).toBe("overview");
    expect(placeForTab("school-brief").tab).toBe("development");
    expect(placeForTab("coach").tab).not.toBe("coach");
    expect(backTargetFor("learn")?.tab).not.toBe(placeForTab("learn").tab);
  });

  it("Shell renders Back only when there is a target and no pill row, labelled with that home's name", () => {
    const shell = readFileSync(new URL("./Shell.tsx", import.meta.url), "utf8");
    // v10 re-pin: every home has a pill row and the top bar shows the
    // breadcrumb, so Back appears only on a rowless route (attribution).
    expect(shell).toContain("const back = pillRow.length > 1 || isCompanionHome(activeTab) ? null : backTargetFor(activeTab);");
    expect(shell).toMatch(/\{back && <button data-testid="secondary-place-back" onClick=\{\(\) => setActiveTab\(back\.tab\)\}/);
    expect(shell).toContain('{uiLang === "he" ? back.he : back.en}');
    expect(shell).not.toContain("setActiveTab(placeForTab(activeTab).tab)");
  });
});

describe("v3 IA-01 · the Sidebar source", () => {
  const strip = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const code = strip(readFileSync(new URL("./Sidebar.tsx", import.meta.url), "utf8"));
  const doorsAt = code.indexOf("MENU_DOOR_IDS.map(");
  const doors = code.slice(doorsAt, code.indexOf("})}", doorsAt));

  it("reads the one home resolver; the Menu rows come from MENU_DOOR_IDS; ask opens the shared seam", () => {
    expect(code).toContain("const lit = chromeLitHome(homeForTab(activeTab));");
    expect(code).toContain('onClick={() => requestCompanionConversation({ source: "sidebar" })}');
    expect(code).not.toContain('setActiveTab("coach")');
    expect(doorsAt).toBeGreaterThan(-1);
    expect(code).not.toContain("placeForTab");
    expect(code).not.toContain('activeTab !== "coach"');
    // no account row, no plan line, no Kid Mode door (B-SHELL-35)
    expect(code).not.toMatch(/sidebar-account|sidebar-plan|useEntitlement|KidModeButton|useKidModeEntry/);
  });

  it("holds no door label, no Hebrew and no badge of its own", () => {
    for (const door of COMPANION_DOORS) expect(code).not.toContain(door.en);
    expect(code).not.toContain("Talk with Arbor");
    expect(code).not.toContain("Tell Arbor");
    expect(code).not.toMatch(/\p{Script=Hebrew}/u);
    expect(doors).toContain("{he ? door.he : door.en}");
    expect(doors).not.toMatch(/badge/i);
  });
});
