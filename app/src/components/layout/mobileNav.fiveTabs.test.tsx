/**
 * H07 (Arbor 2.0, A-System §3; re-pinned from v10's MobileNav.talk.test) — the phone's five tabs.
 *
 * The bar is the same five places as the desktop rail, in the same order: Now · Family · My child ·
 * Together · For you. Icons with labels; the current one is the dark pill; never more than five.
 * Talk left the bar (H03: the Arbor Line above the tabs is the way to ask; old Talk links open the
 * conversation), and so did Menu and its sheet (For you is a tab; Care, Pause Arbor and settings
 * live in the scope chip's menu; Safety keeps its ring in the header row).
 *
 * The bar lights the route's ONE home through the resolver the desktop rail reads
 * (chromeLitHome(homeForTab)): a place lights its tab; on #/coach the page under the conversation
 * is Now, so Now is lit; a Care route and #/safety light no tab (their Back returns to the place).
 * No tab ever carries a number (B-SHELL-26), however many notes wait for review.
 *
 * Rendered with renderToStaticMarkup (the vitest environment is node-only); the 390 px rendered
 * sweep ("tabs" cell) measures widths, the safe area and the Hebrew mirror.
 */
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COMPANION_PLACES, homeForTab } from "../../lib/companionPlaces";
import { ROUTE_IDS, type ActiveTab } from "../../lib/routes";

type Lang = "en" | "he";
const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he", activeTab: "overview" as string, setActiveTab: vi.fn(),
  buttons: [] as Record<string, any>[],
}));
// Seven notes wait for review: the bar must still show no number anywhere.
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  activeTab: state.activeTab, setActiveTab: state.setActiveTab, milestones: [], actionPlans: [], pendingReviewCount: 7,
  childProfile: { id: "child-a", name: "Noa Lee", age: 5 },
}) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => translate(state.lang, key, vars) }) };
});
vi.mock("../../lib/native", () => ({ selectionHaptic: vi.fn() }));
// Capture each <button>'s props as React builds it, so a handler can be called.
const capture = vi.hoisted(() => (type: unknown, props: unknown) => {
  if (type === "button" && props && typeof props === "object") state.buttons.push(props as Record<string, any>);
});
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  return { ...runtime, jsx: (...a: Parameters<typeof runtime.jsx>) => { capture(a[0], a[1]); return runtime.jsx(...a); }, jsxs: (...a: Parameters<typeof runtime.jsxs>) => { capture(a[0], a[1]); return runtime.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...a: Parameters<typeof runtime.jsxDEV>) => { capture(a[0], a[1]); return runtime.jsxDEV(...a); } };
});
import MobileNav from "./MobileNav";

beforeEach(() => { vi.clearAllMocks(); state.lang = "en"; state.activeTab = "overview"; state.buttons = []; });

function render(tab: ActiveTab, lang: Lang = "en"): string {
  state.activeTab = tab;
  state.lang = lang;
  state.buttons = [];
  return renderToStaticMarkup(<MobileNav />);
}
const barOf = (html: string) => html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
/** The five places; the round Ask button (painted home, 28 Dec 2026) is the bar's one other control. */
const placesOf = (html: string) => { const bar = barOf(html); return bar.slice(bar.indexOf("phone-tabs\" data-testid"), bar.includes("ask-button-tab-bar") ? bar.lastIndexOf("<button") : undefined); };
const tabs = (html: string) => placesOf(html).split("<button").slice(1).map((b) => "<button" + b.slice(0, b.indexOf("</button>")));
const words = (markup: string) => markup.replace(/<span class="msr[^"]*"[^>]*>[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "").trim();
const FILLED = /FILL(?:'|&#x27;) 1/;
const homeIdOf = (tab: ActiveTab) => { const h = homeForTab(tab); return h.kind === "place" ? h.place.id : h.door.id; };

describe("H07 · five tabs, the five places, nothing else", () => {
  it.each(["en", "he"] as const)("%s: Now · Family · My child · Together · For you, each its place's glyph and name", (lang) => {
    const html = render("overview", lang);
    const list = tabs(html);
    expect(list).toHaveLength(5);
    for (const [i, place] of COMPANION_PLACES.entries()) {
      expect(list[i], place.id).toContain(`data-home="${place.id}"`);
      // SHELL-09: the Arbor line set (PlaceIcon) — rings for My child, one leaf for For you.
      expect(list[i], place.id).toContain(`data-place-icon="${place.glyph}"`);
      expect(list[i], place.id).not.toContain('class="msr"');
      expect(words(list[i]), place.id).toBe(lang === "he" ? place.he : place.en);
      // HE: the place names carry no Latin
      if (lang === "he") expect(words(list[i]), place.id).not.toMatch(/[A-Za-z]/);
    }
    // gone: Talk, Menu and its sheet, the old More rows
    expect(html).not.toMatch(/dock-talk|data-more-door|more-pause|more-sheet|menu-rows|aria-haspopup|aria-expanded/);
    expect(html).not.toContain('role="dialog"');
  });

  it("each tab opens its place's landing route and nothing else", () => {
    render("weekly");
    const byHome = new Map(state.buttons.filter((b) => b["data-home"]).map((b) => [b["data-home"] as string, b] as const));
    expect([...byHome.keys()]).toEqual(COMPANION_PLACES.map((p) => p.id));
    for (const place of COMPANION_PLACES) {
      state.setActiveTab.mockClear();
      (byHome.get(place.id)!.onClick as () => void)();
      expect(state.setActiveTab).toHaveBeenCalledExactlyOnceWith(place.tab);
    }
  });

  it("every tab is at least 48 px tall and labelled at 12 px; the bar clears the home indicator", () => {
    for (const t of tabs(render("overview"))) {
      expect(t).toMatch(/min-h-\[48px\]/);
      expect(t).toMatch(/text-\[12px\]/);
    }
    const src = fs.readFileSync(path.join(__dirname, "MobileNav.tsx"), "utf8");
    expect(src).toContain('paddingBottom: "env(safe-area-inset-bottom, 0px)"');
  });
});

describe("Painted home · the Ask button ends the tab bar", () => {
  it("one round 44 px+ button, named, that marks no place; none on Safety", () => {
    for (const lang of ["en", "he"] as const) {
      const bar = barOf(render("development", lang));
      expect(bar.match(/data-testid="ask-button-tab-bar"/g)).toHaveLength(1);
      const ask = bar.slice(bar.lastIndexOf("<button"));
      expect(ask).toMatch(/aria-label="[^"]+"/);
      expect(ask).toContain("min-h-11 min-w-11");
      expect(ask).not.toMatch(/aria-current|data-home/);
    }
    expect(barOf(render("safety"))).not.toContain("ask-button");
  });
});

describe("H07 · the current tab is marked; one at most", () => {
  it.each(["en", "he"] as const)("all routes in %s: at most one current tab, and it is the route's place", (lang) => {
    for (const tab of ROUTE_IDS) {
      const html = render(tab, lang);
      const current = tabs(html).filter((t) => t.includes('aria-current="page"'));
      const home = homeIdOf(tab);
      const expected = tab === "safety" || home === "care" ? [] : [home === "talk" ? "now" : home];
      expect(current.map((t) => /data-home="([^"]+)"/.exec(t)![1]), tab).toEqual(expected);
      for (const t of current) {
        expect(t, tab).toMatch(/class="[^"]*\bis-on\b/);
        // SHELL-09: the line set has no filled state; the dark pill alone marks the tab.
        expect(t, tab).not.toMatch(FILLED);
      }
      for (const t of tabs(html).filter((t) => !t.includes('aria-current="page"'))) expect(t, tab).not.toMatch(/\bis-on\b/);
    }
  });

  it("painted home: the current tab is ink and weight on the sheet, never a verdict colour", () => {
    const css = fs.readFileSync(path.join(__dirname, "shellChrome.css"), "utf8");
    expect(css).toMatch(/\.phone-tab\.is-on \{ background: transparent; color: var\(--arbor-ink\); font-weight: 700; \}/);
    expect(css).not.toMatch(/\.phone-tab\.is-on \{[^}]*(?:green|danger|peach|success)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.phone-tab \{ transition: none/);
  });

  it("Family lights on its plan; #/family (Family formation) lights Together; Care and Safety light none", () => {
    const lit = (tab: ActiveTab) => tabs(render(tab)).filter((t) => t.includes('aria-current="page"')).map((t) => /data-home="([^"]+)"/.exec(t)![1]);
    expect(lit("family-plan")).toEqual(["family"]);
    expect(lit("family")).toEqual(["together"]);
    expect(lit("masterclasses")).toEqual(["learn"]);
    expect(lit("learn")).toEqual(["learn"]);
    expect(lit("coach")).toEqual(["now"]);
    expect(lit("consult")).toEqual([]);
    expect(lit("safety")).toEqual([]);
  });

  it("no tab carries a number, though seven notes wait for review (B-SHELL-26)", () => {
    for (const lang of ["en", "he"] as const) expect(words(barOf(render("overview", lang)))).not.toMatch(/\d/);
  });
});

describe("H07 · the bar's source", () => {
  const src = fs.readFileSync(path.join(__dirname, "MobileNav.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  it("draws the tabs from COMPANION_PLACES only; no Talk door, no Menu, no sheet, no sections", () => {
    expect(src).toContain("COMPANION_PLACES.map(");
    expect(src).not.toMatch(/requestCompanionConversation|MENU_DOOR_IDS|COMPANION_DOORS|<Sheet|SECTIONS|PRIMARY_SECTION_IDS|badgeText|requestOpenSettings/);
  });
  it("NEGATIVE CONTROL: the old dock (three places, Talk, Menu) is not five places", () => {
    const oldDock = ["now", "child", "together", "talk", "menu"];
    expect(oldDock).toHaveLength(5);
    expect(oldDock).not.toEqual(COMPANION_PLACES.map((p) => p.id));
  });
});
