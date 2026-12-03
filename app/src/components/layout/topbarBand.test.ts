/**
 * H07 / H13 / H03 re-pin (Arbor 2.0, A-System §2) — the desktop top bar holds the scope chip at
 * the inline start, then the offline chip and the Kids Studio button at the inline end, on every
 * route, in English and Hebrew. Safety moved to the foot of the rail (sidebarHomes.test pins it);
 * search folded into the Arbor Line (H03). Before H07 (B-SHELL-35): Safety · offline · search. The home's title and its breadcrumb left (the
 * page's own H1 says where you are; the sidebar lights the place), the child chip lives once in
 * the sidebar (B-SHELL-38) and Kid Mode opens only from Together's hand-over.
 *
 * Supersedes topbarHomeTitle.test.ts (v3 F-SHELL-2 ruling 6: the title was the route's home).
 * A route crumb set through lib/shellSlots renders nothing here.
 *
 * Rendered with renderToStaticMarkup (node-only vitest); the band's three controls are stubbed
 * with markers so their order is what is under test.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { setShellSlots, resetShellSlotsForTest } from "../../lib/shellSlots";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ROUTE_IDS, type ActiveTab } from "../../lib/routes";
import { COMPANION_DOORS, COMPANION_PLACES } from "../../lib/companionPlaces";

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", activeTab: "overview" as string }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ activeTab: state.activeTab, childProfile: { id: "c1", name: "Sam" } }) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate: tr } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string, vars?: Record<string, string | number>) => tr(state.lang, key, vars) }) };
});
vi.mock("../search/TopbarSearch", () => ({ default: () => React.createElement("i", { "data-band": "search" }) }));
vi.mock("./SafetyRing", () => ({ default: () => React.createElement("i", { "data-band": "safety" }) }));
// H07: the scope chip (AccountMenu) opens the band at its inline start.
vi.mock("./AccountMenu", () => ({ default: () => React.createElement("i", { "data-band": "scope" }) }));
vi.mock("../ui/OfflineChip", () => ({ default: () => React.createElement("i", { "data-band": "offline" }) }));
// H13: the Kids Studio button is the band's last control (top right; mirrored in Hebrew).
vi.mock("./KidsStudioButton", () => ({ default: () => React.createElement("i", { "data-band": "kids" }) }));
import Topbar from "./Topbar";

function band(tab: ActiveTab, lang: "en" | "he"): string {
  state.activeTab = tab;
  state.lang = lang;
  // polish 2 Dec (AB-Now-D): the band holds the home's pills (Shell passes them) at the inline start.
  return renderToStaticMarkup(React.createElement(Topbar, { pills: React.createElement("i", { "data-band": "pills" }) }));
}
const text = (html: string) => html.replace(/<[^>]+>/g, "").trim();

describe("H07 · the top bar: pills · offline · Kids Studio, nothing else (polish 2 Dec: the scope chip opens the page)", () => {
  it.each(["en", "he"] as const)("all routes in %s: the controls in order, no title, no crumb, no search, no Safety", (lang) => {
    for (const tab of ROUTE_IDS) {
      const html = band(tab, lang);
      expect([...html.matchAll(/data-band="([a-z]+)"/g)].map((m) => m[1]), tab).toEqual(["pills", "offline", "kids"]);
      expect(text(html), tab).toBe("");
      expect(html, tab).not.toMatch(/topbar-home-title|topbar-crumb|<button|<h1|Sam/);
      for (const home of [...COMPANION_PLACES, ...COMPANION_DOORS]) expect(html).not.toContain(lang === "he" ? home.he : home.en);
    }
  });

  it("a route's own crumb (lib/shellSlots) renders nothing in the band", () => {
    setShellSlots({ crumb: "Reads" });
    try {
      expect(band("learn", "en")).not.toContain("Reads");
    } finally {
      resetShellSlotsForTest();
    }
  });

  it("the source: the band is a 64 px header with the data-chrome stamp; the pills first", () => {
    const src = readFileSync(new URL("./Topbar.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    expect(src).toContain('data-chrome="topbar"');
    expect(src).toContain('height: "64px"');
    expect(src).not.toMatch(/KidModeButton\b|homeForTab|shellCrumbFor|useShellSlots|<TopbarSearch|<SafetyRing/);
    expect(src).not.toContain("<AccountMenu");
    expect(src.indexOf("{pills}")).toBeLessThan(src.indexOf("<OfflineChip"));
    expect(src.indexOf("<OfflineChip")).toBeLessThan(src.indexOf("<KidsStudioButton"));
    expect(src.slice(src.indexOf("<KidsStudioButton") - 80, src.indexOf("<KidsStudioButton"))).toMatch(/flex-shrink-0/);
  });
});
