/**
 * B-SHELL-35 — the desktop top bar holds only the Safety ring, the offline chip and the search
 * field, on every route, in English and Hebrew. The home's title and its breadcrumb left (the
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
vi.mock("../ui/OfflineChip", () => ({ default: () => React.createElement("i", { "data-band": "offline" }) }));
// H13: the Kids Studio button is the band's last control (top right; mirrored in Hebrew).
vi.mock("./KidsStudioButton", () => ({ default: () => React.createElement("i", { "data-band": "kids" }) }));
import Topbar from "./Topbar";

function band(tab: ActiveTab, lang: "en" | "he"): string {
  state.activeTab = tab;
  state.lang = lang;
  return renderToStaticMarkup(React.createElement(Topbar));
}
const text = (html: string) => html.replace(/<[^>]+>/g, "").trim();

describe("B-SHELL-35 · the top bar: Safety · offline · search, nothing else", () => {
  it.each(["en", "he"] as const)("all routes in %s: the three controls in order, no title, no crumb, no child, no Kid Mode", (lang) => {
    for (const tab of ROUTE_IDS) {
      const html = band(tab, lang);
      expect([...html.matchAll(/data-band="([a-z]+)"/g)].map((m) => m[1]), tab).toEqual(["safety", "offline", "search", "kids"]);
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

  it("the source: the band is a 64 px glass header with the data-chrome stamp; Safety first and fixed", () => {
    const src = readFileSync(new URL("./Topbar.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    expect(src).toContain('data-chrome="topbar"');
    expect(src).toContain('height: "64px"');
    expect(src).not.toMatch(/KidModeButton\b|AccountMenu|homeForTab|shellCrumbFor|useShellSlots/);
    expect(src.indexOf("<TopbarSearch")).toBeLessThan(src.indexOf("<KidsStudioButton"));
    expect(src.indexOf("<SafetyRing")).toBeLessThan(src.indexOf("<OfflineChip"));
    expect(src.indexOf("<OfflineChip")).toBeLessThan(src.indexOf("<TopbarSearch"));
    expect(src.slice(src.indexOf("<SafetyRing") - 80, src.indexOf("<SafetyRing"))).toMatch(/flex-shrink-0/);
  });
});
