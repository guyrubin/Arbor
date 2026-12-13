/**
 * S1 shell frame (A-System §2/§3), the new behaviour:
 * - TOGETHER-03: a tab may carry a count of family actions; a count is a positive whole number,
 *   zero / unknown / fractional junk draws nothing (counts, never verdicts).
 * - CHILD-05: the ONE tablist can move into the page head; while it is there the shell band draws none.
 * - SHELL-06: the phone header eyebrow reads PLACE › VIEW (Care reads CARE alone; Family names its view).
 * - SHELL-09: the place glyphs are 1.9-stroke line icons.
 * - SHELL-10 / NOW-10 / HEBREW-04: the display-title token, the uppercase .eyebrow, upright Frank Ruhl.
 * - NOW-05: the shell scope line (with the account menu) stays on every place on the desk.
 * - SHELL-11: the bottom bar is phone-only (below 768); the rail shows from 768.
 *
 * Synthetic family only ("Dylan Example"); the repo is public.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translate, type UiLang } from "../../lib/i18n";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", tab: "practice" as string, composition: "desk" as "desk" | "phone" }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang as UiLang, k, v), uiLang: h.lang }),
}));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ activeTab: h.tab, setActiveTab: () => undefined, childProfile: { name: "Dylan Example" } }),
}));
vi.mock("../../design/useComposition", () => ({ useComposition: () => h.composition }));
vi.mock("../../lib/native", () => ({ selectionHaptic: async () => undefined }));
vi.mock("../week/WeekPillBadge", () => ({ default: () => null }));

import PlaceTabs, { PillTabs, resetPlaceTabsForTest, setPlaceTabsForTest, tabCountText } from "./PlaceTabs";
import { placeEyebrowParts } from "./PlaceEyebrow";
import PlaceIcon, { PLACE_GLYPH_IDS, PLACE_ICON_STROKE } from "../ui/PlaceIcon";
import { pageDrawsScope } from "../../lib/navigation";

const SRC = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");
const tFor = (lang: UiLang) => (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
const q = (s = "") => new URLSearchParams(s);

beforeEach(() => { h.lang = "en"; h.tab = "practice"; h.composition = "desk"; resetPlaceTabsForTest(); });
afterEach(() => resetPlaceTabsForTest());

describe("TOGETHER-03 · tab counts are counts of family actions, never anything else", () => {
  it("a positive whole number shows; zero, negatives, NaN, Infinity and undefined draw nothing", () => {
    expect(tabCountText(3)).toBe("3");
    expect(tabCountText(2.7)).toBe("2");
    for (const n of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, undefined]) expect(tabCountText(n)).toBeNull();
  });
  it("the tablist draws the count on its tab, and only there", () => {
    setPlaceTabsForTest({ counts: { practice: 4 } });
    const html = renderToStaticMarkup(<PillTabs where="band" />);
    expect(html).toContain('data-testid="pill-count-practice"');
    expect(html).toMatch(/pill-count-practice"[^>]*>4</);
    expect(html.match(/pill-count-/g)).toHaveLength(1);
    // No percent sign or verdict word ever rides with a count.
    expect(html).not.toMatch(/%/);
  });
  it("with no counts the tablist draws none", () => {
    expect(renderToStaticMarkup(<PillTabs where="band" />)).not.toContain("pill-count");
  });
});

describe("CHILD-05 · the tablist can sit in the page head; then the band draws none", () => {
  it("PlaceTabs draws the one tablist in the head on the desk", () => {
    const html = renderToStaticMarkup(<PlaceTabs />);
    expect(html).toContain('data-testid="place-tabs-head"');
    expect(html).toContain('data-where="head"');
    expect(html.match(/role="tablist"/g)).toHaveLength(1);
  });
  it("on the phone the head draws no tabs (the header eyebrow switches views)", () => {
    h.composition = "phone";
    expect(renderToStaticMarkup(<PlaceTabs />)).toBe("");
  });
  it("Shell draws the band's tablist only while no place has the tabs in its head", () => {
    const shell = read("components/layout/Shell.tsx");
    expect(shell).toMatch(/composition === "desk" && pillRow\.length > 1 && tabsInHead === 0/);
    expect(shell).toContain('<PillTabs where="band"');
  });
  it("a row of one draws no tablist (Care is one view)", () => {
    h.tab = "consult";
    expect(renderToStaticMarkup(<PillTabs where="band" />)).toBe("");
  });
});

describe("SHELL-06 · the phone header eyebrow: PLACE › VIEW", () => {
  it("Now › Today, Now › Week; Together › its lit view", () => {
    const t = tFor("en");
    expect(placeEyebrowParts("overview", q(), t, "en", "Dylan")).toEqual({ place: "Now", view: "Today" });
    expect(placeEyebrowParts("weekly", q(), t, "en", "Dylan")).toEqual({ place: "Now", view: "Week" });
    expect(placeEyebrowParts("plans", q(), t, "en", "Dylan").place).toBe(placeEyebrowParts("practice", q(), t, "en", "Dylan").place);
  });
  it("Care reads CARE alone, in both languages", () => {
    expect(placeEyebrowParts("consult", q(), tFor("en"), "en", "Dylan")).toEqual({ place: "Care", view: null });
    const he = placeEyebrowParts("consult", q(), tFor("he"), "he", "Dylan");
    expect(he.view).toBeNull();
    expect(he.place).toBe("טיפול ומלווים"); // DS-Words: Care = טיפול ומלווים
  });
  it("Family names its view from the page's ?view=", () => {
    expect(placeEyebrowParts("family-plan", q("view=inbox"), tFor("en"), "en", "Dylan").view).toBe("Inbox");
    expect(placeEyebrowParts("family-plan", q("view=weeks"), tFor("he"), "he", "Dylan").view).toBe("השבועיים הקרובים");
    // No ?view= (or an unknown one) opens the Inbox, and the eyebrow names it with the page's own word.
    expect(placeEyebrowParts("family-plan", q(), tFor("en"), "en", "Dylan").view).toBe("Inbox");
    expect(placeEyebrowParts("family-plan", q(), tFor("he"), "he", "Dylan").view).toBe("תיבת ההודעות");
    expect(placeEyebrowParts("family-plan", q("view=overview"), tFor("en"), "en", "Dylan").view).toBe("Inbox");
    expect(placeEyebrowParts("family-plan", q("view=board"), tFor("he"), "he", "Dylan").view).toBe("לוח");
  });
  it("For you is בשבילך in Hebrew (SHELL-12 / HEBREW-05)", () => {
    expect(placeEyebrowParts("masterclasses", q(), tFor("he"), "he", "Dylan").place).toBe("בשבילך");
  });
});

describe("SHELL-09 · the place glyphs are 1.9-stroke line icons", () => {
  it("every glyph renders an unfilled svg at stroke 1.9", () => {
    expect(PLACE_ICON_STROKE).toBe(1.9);
    for (const name of PLACE_GLYPH_IDS) {
      const html = renderToStaticMarkup(<PlaceIcon name={name} />);
      expect(html).toContain(`data-place-icon="${name}"`);
      expect(html).toContain('stroke-width="1.9"');
      expect(html).toContain('fill="none"');
      expect(html).toContain('aria-hidden="true"');
    }
  });
});

describe("SHELL-10 · NOW-10 · HEBREW-04 · the type tokens in index.css", () => {
  const css = read("index.css");
  it("one --display-title token: Fraunces 500, a phone size and a desk size, the second half italic", () => {
    expect(css).toMatch(/--display-title-size:\s*1\.75rem/);
    expect(css).toMatch(/--display-title-size-desk:\s*3\.25rem/);
    expect(css).toMatch(/\.arbor-app \.display-title\s*\{[^}]*font-weight:\s*var\(--display-title-weight\)/);
    expect(css).toMatch(/--display-title-weight:\s*500/);
    expect(css).toMatch(/\.arbor-app \.display-title i\s*\{[^}]*font-style:\s*italic/);
  });
  it(".eyebrow is uppercase and tracked", () => {
    expect(css).toMatch(/\.arbor-app \.eyebrow\s*\{[^}]*text-transform:\s*uppercase[^}]*\}/);
    expect(css).toMatch(/\.arbor-app \.eyebrow\s*\{[^}]*letter-spacing:\s*\.09em/);
    expect(read("components/layout/ShellRowEnd.tsx")).toContain('"eyebrow ds-shellrow-when"');
  });
  it("Hebrew never synthesises an oblique Frank Ruhl", () => {
    expect(css).toMatch(/html\[lang="he"\] \.arbor-app,\s*html\[lang="he"\] \.arbor-parent\s*\{\s*font-synthesis-style:\s*none;/);
  });
});

describe("NOW-05 · one scope marker per screen", () => {
  it("the desk scope line carries the account menu, so no place hides it (C3-01)", () => {
    for (const tab of ["overview", "weekly", "masterclasses", "practice", "development", "consult", "family-plan"] as const) expect(pageDrawsScope(tab)).toBe(false);
  });
});

describe("SHELL-11 · the bottom bar is phone-only; the rail shows from 768", () => {
  it("MobileNav hides at md, the rail shows at md", () => {
    expect(read("components/layout/MobileNav.tsx")).toMatch(/md:hidden fixed bottom-0/);
    expect(read("components/layout/Sidebar.tsx")).toMatch(/hidden md:flex/);
  });
});
