/**
 * v10 (design system v10.1, Guy 16 Nov 2026) re-pin — one pill row per home.
 *
 * Three places and three doors, at most two levels deep (home, then pill). A
 * view inside a pill (a chip, a filter) changes the screen in place and is not
 * a pill. Every folded route stays a deep link and lights the pill it belongs
 * to (PILL_LIT / litPillFor).
 *   - Now:      Today · Week (NOW-09, AB-Now-D: Plans went back to Together, the
 *               child's routines, where it lights Routines)
 *   - Family:   Family plan (H07: the Family place; one pill draws no row)
 *   - My child: Milestones · Moments · About <name>
 *   - Together: Routines · Play · Stories · Programs (H19: Programs joins as the fourth tab)
 *   - Talk:     none (a panel over any page)
 *   - For you, the parent: For you (H22: This week · Your playbook are in-page tabs; no Library pill)
 *   - Care: one page, no row (CARE-02, AB-Care-D); People and sharing is in the menu
 *
 * History: v4 gave only Now (Now · Weekly report) and My child a row; Together
 * used an in-page filter row and the two doors were one screen each. v3 IA-02
 * before it used the legacy hub rows. The negative controls below keep both
 * shipped rules visible.
 *
 * Node-only vitest: rows and labels are data, and the Shell's use of them is
 * asserted on its source. Each rule has a negative control.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ALL_TABS } from "../context/ArborContext";
import { COMPANION_DOORS, COMPANION_PLACES, homeForTab } from "./companionPlaces";
import { translate } from "./i18n";
import { RETIRED_ROUTES } from "./routes";
import {
  HOME_PILLS,
  NO_PILL_ROW_TABS,
  PILL_LIT,
  homeIdForTab,
  hubTabsForSection,
  isPillReading,
  litPillFor,
  pillLitTab,
  pillRowFor,
  sectionForTab,
  shellCrumbFor,
  type NavItem,
  type PillHome,
} from "./navigation";

const here = path.dirname(fileURLToPath(import.meta.url));
const tabsOf = (row: readonly NavItem[]) => row.map((it) => it.tab);
const HOMES = Object.keys(HOME_PILLS) as PillHome[];
const ROWED = HOMES.filter((h) => HOME_PILLS[h].length > 0);
const rowFor = (tab: (typeof ALL_TABS)[number]) => pillRowFor(sectionForTab(tab), tab);
/** The key a pill's label renders from (Shell: `it.labelKey ?? "nav.tab." + it.tab`). */
const labelKeyOf = (it: NavItem) => it.labelKey ?? "nav.tab." + it.tab;
const label = (lang: "en" | "he", it: NavItem) => translate(lang, labelKeyOf(it));
const homeTab = (home: PillHome) =>
  (COMPANION_PLACES.find((p) => p.id === home) ?? COMPANION_DOORS.find((d) => d.id === home))!.tab;

describe("1 · each home's row, in the target's order", () => {
  // H07 (Arbor 2.0) re-pin: the Family plan pill left Now for the Family place.
  // NOW-09 (AB-Now-D, AB-Week-D, DS-Scope §1): Now is Today and Week, nothing else.
  it("Now: Today · Week (no Plans)", () => {
    expect(tabsOf(HOME_PILLS.now)).toEqual(["overview", "weekly"]);
    // Negative control: the pre-NOW-09 row carried a third Plans pill.
    expect(tabsOf(HOME_PILLS.now)).not.toContain("plans");
  });

  it("Family: the Family plan alone (one pill, so no row is drawn); its home is the Family place", () => {
    expect(tabsOf(HOME_PILLS.family)).toEqual(["family-plan"]);
    expect(homeIdForTab("family-plan")).toBe("family");
    expect(rowFor("family-plan")).toHaveLength(1);
  });

  it("My child: Milestones · Moments · About", () => {
    // H15 (Arbor 2.0): My child is Portrait · Milestones · Moments · About (B-Portrait-D).
    expect(tabsOf(HOME_PILLS.child)).toEqual(["development", "milestones", "timeline", "profile"]);
  });

  // H19 (Arbor 2.0 R2): Programs is Together's fourth tab (AB-Together-D).
  it("Together: Routines · Play · Stories · Programs (its in-page filter row became the shell's; H19 adds Programs)", () => {
    expect(tabsOf(HOME_PILLS.together)).toEqual(["practice", "daily-play", "stories", "programs"]);
  });

  // H22 (Arbor 2.0 R2): For you is one pill (no row); its two tabs live in the page.
  // CARE-02 (AB-Care-D): Care is one page; its row is its own route alone, so none is drawn.
  it("the doors: For you (one pill, H22) and Care (one pill, CARE-02); Talk has none", () => {
    expect(tabsOf(HOME_PILLS.learn)).toEqual(["masterclasses"]);
    expect(tabsOf(HOME_PILLS.care)).toEqual(["consult"]);
    expect(rowFor("consult")).toHaveLength(1);
    expect(rowFor("sharing")).toHaveLength(1);
    expect(HOME_PILLS.talk).toEqual([]);
  });

  // H19: sixteen with Together › Programs; NOW-09 − Plans, CARE-02 − People, Records.
  it("thirteen pills (Family plan joined with its route, H19 Programs), at most four a row, none twice", () => {
    const all = HOMES.flatMap((h) => tabsOf(HOME_PILLS[h]));
    // H15: #/milestones (the milestone map) is a pill of its own now; H19 + Programs, H22 − Library.
    expect(all.length).toBe(13);
    expect(new Set(all).size).toBe(all.length);
    for (const home of HOMES) expect(HOME_PILLS[home].length, home).toBeLessThanOrEqual(4);
  });

  it("each row leads with its home's own route", () => {
    for (const home of ROWED) expect(HOME_PILLS[home][0].tab, home).toBe(homeTab(home));
  });

  it("every pill in a row belongs to that home (a route's home decides its row)", () => {
    for (const home of HOMES) for (const it of HOME_PILLS[home]) expect(homeIdForTab(it.tab), it.tab).toBe(home);
  });
});

describe("2 · pillRowFor: the home's row on the home and on every route it holds", () => {
  it("every route wears its home's row, except attribution (admin)", () => {
    for (const tab of ALL_TABS) {
      if (tab === "attribution") continue;
      expect(rowFor(tab), tab).toBe(HOME_PILLS[homeIdForTab(tab)]);
    }
    expect(NO_PILL_ROW_TABS.has("attribution")).toBe(true);
    expect(rowFor("attribution")).toEqual([]);
  });

  it("Plans and the retired routines id live under Together (NOW-09); How Arbor works under About; Family formation in Stories", () => {
    expect(homeIdForTab("plans")).toBe("together");
    expect(homeIdForTab("routines")).toBe("together");
    expect(homeIdForTab("sharing")).toBe("care");
    expect(homeIdForTab("reports")).toBe("care");
    expect(homeIdForTab("science")).toBe("child");
    expect(homeIdForTab("family")).toBe("together");
    expect(homeIdForTab("safety")).toBe("care");
  });

  it("every folded route lights the pill it folds into, in its own row", () => {
    const expected: Record<string, string> = {
      "day-windows": "weekly", "smart-reminders": "overview",
      // NOW-09: a plan is a routine of the child's — it lights Together › Routines.
      plans: "practice", routines: "practice",
      screening: "development", copilot: "development",
      journal: "timeline", behaviors: "timeline", language: "timeline",
      memory: "profile", strengths: "profile", science: "profile",
      journey: "practice", speech: "daily-play", mimic: "daily-play", feelings: "daily-play", adventures: "daily-play",
      "bedtime-stories": "stories", comics: "stories", family: "stories",
      handoff: "consult", "school-brief": "consult", "find-pro": "consult", appointments: "consult",
      // CARE-02: #/care-team is People and sharing — no pill now, so it lights none.
      // H22: a read opened from the brief (#/learn) lights For you.
      learn: "masterclasses",
    };
    expect(PILL_LIT).toEqual(expected);
    for (const [leaf, lit] of Object.entries(PILL_LIT)) {
      expect(ALL_TABS, leaf).toContain(leaf);
      expect(tabsOf(rowFor(leaf as (typeof ALL_TABS)[number])), leaf).toContain(lit);
      expect(litPillFor(leaf as (typeof ALL_TABS)[number]), leaf).toBe(lit);
    }
  });

  it("a pill lights itself; Safety and Talk light none", () => {
    for (const home of ROWED) for (const it of HOME_PILLS[home]) expect(pillLitTab(it.tab), it.tab).toBe(it.tab);
    expect(litPillFor("safety")).toBeNull();
    expect(litPillFor("coach")).toBeNull();
  });

  it("isPillReading: a pill is a reading of its home; a folded route is not", () => {
    for (const tab of ["weekly", "timeline", "profile", "daily-play", "programs", "consult"] as const) expect(isPillReading(tab), tab).toBe(true);
    // H22: #/learn is no longer a pill (the read folds into For you); NOW-09 / CARE-02: nor are
    // Plans (it lights Routines), People and sharing or Records (menu and Care links).
    for (const tab of ["language", "day-windows", "handoff", "comics", "safety", "learn", "plans", "sharing", "reports"] as const) expect(isPillReading(tab), tab).toBe(false);
    expect(litPillFor("care-team")).toBeNull();
    expect(isPillReading("milestones")).toBe(true); // H15: the milestone map is a pill
  });

  it("NEGATIVE CONTROL: the v4 rule gave Together and the doors no row, and the v3 rule used hub rows", () => {
    const v4Rowless = new Set(["together", "learn", "care"]);
    const v4 = (tab: (typeof ALL_TABS)[number]) => (v4Rowless.has(homeIdForTab(tab)) ? [] : rowFor(tab));
    expect(v4("practice")).toEqual([]);
    expect(rowFor("practice")).not.toEqual([]);
    const v3 = (tab: (typeof ALL_TABS)[number]) => hubTabsForSection(sectionForTab(tab));
    expect(tabsOf(v3("milestones"))).toEqual(["development", "milestones", "language", "daily-play", "screening"]);
    expect(tabsOf(v3("milestones"))).not.toEqual(tabsOf(rowFor("milestones")));
  });
});

describe("3 · the breadcrumb: place › pill › view", () => {
  it("V77: the lit pill shows, the first one too, except where it is the home's own name (Now, For you, Care)", () => {
    expect(shellCrumbFor("overview")).toEqual({ pill: null, view: null });
    expect(shellCrumbFor("masterclasses")).toEqual({ pill: null, view: null });
    expect(shellCrumbFor("weekly")).toEqual({ pill: "weekly", view: null });
    expect(shellCrumbFor("development")).toEqual({ pill: "development", view: null });
    expect(shellCrumbFor("practice")).toEqual({ pill: "practice", view: null });
    // CARE-02: Care is one page; its crumb is the place alone.
    expect(shellCrumbFor("consult")).toEqual({ pill: null, view: null });
    expect(shellCrumbFor("timeline")).toEqual({ pill: "timeline", view: null });
    // Negative control: the pre-V77 rule hid every first pill ("My child" alone).
    expect(shellCrumbFor("development")).not.toEqual({ pill: null, view: null });
  });

  it("a folded route adds its own view after the pill it lights", () => {
    expect(shellCrumbFor("day-windows")).toEqual({ pill: "weekly", view: "day-windows" });
    expect(shellCrumbFor("behaviors")).toEqual({ pill: "timeline", view: "behaviors" });
    expect(shellCrumbFor("milestones")).toEqual({ pill: "milestones", view: null }); // H15: its own pill
    // CARE-02: Care's one pill is the place's own name, so the crumb is Care › School brief.
    expect(shellCrumbFor("school-brief")).toEqual({ pill: null, view: "school-brief" });
    expect(shellCrumbFor("smart-reminders")).toEqual({ pill: null, view: "smart-reminders" });
  });

  it("V77 N-Safety-D: Safety has no crumb, its ring is lit", () => {
    expect(shellCrumbFor("safety")).toEqual({ pill: null, view: null });
  });

  it("Talk has no crumb: it is a panel", () => {
    expect(shellCrumbFor("coach")).toEqual({ pill: null, view: null });
  });

  it("every view a crumb can show has its one name in both languages (a retired id never opens)", () => {
    for (const tab of ALL_TABS) {
      if (tab in RETIRED_ROUTES) continue;
      const { view } = shellCrumbFor(tab);
      if (!view) continue;
      for (const lang of ["en", "he"] as const) {
        const key = "nav.view." + view;
        const named = translate(lang, key, { name: "Mia" });
        const fallback = translate(lang, "nav.tab." + view);
        expect(named !== key || fallback !== "nav.tab." + view, `${lang}:${view}`).toBe(true);
      }
    }
  });
});

describe("4 · glyphs: shipped, one per destination, and `history` stays Talk's", () => {
  const subset = new Set(
    readFileSync(path.resolve(here, "../../public/fonts/material-symbols-rounded-subset.icons.txt"), "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#")),
  );

  /** Glyphs that two different pills share, across rows. */
  function sharedGlyphs(rows: ReadonlyArray<readonly NavItem[]>): string[] {
    const byGlyph = new Map<string, Set<string>>();
    for (const row of rows) for (const it of row) {
      if (!byGlyph.has(it.msIcon)) byGlyph.set(it.msIcon, new Set());
      byGlyph.get(it.msIcon)!.add(it.tab);
    }
    return [...byGlyph].filter(([, tabs]) => tabs.size > 1).map(([glyph, tabs]) => `${glyph}: ${[...tabs].sort().join(", ")}`).sort();
  }

  it("every pill glyph is in the shipped font subset", () => {
    expect(subset.size).toBeGreaterThan(100);
    for (const home of HOMES) for (const it of HOME_PILLS[home]) expect(subset.has(it.msIcon), `${it.tab} → ${it.msIcon}`).toBe(true);
  });

  it("no two pills share a glyph, Moments is photo_library, and no pill takes history", () => {
    expect(sharedGlyphs(HOMES.map((h) => HOME_PILLS[h]))).toEqual([]);
    expect(HOME_PILLS.child.find((it) => it.tab === "timeline")?.msIcon).toBe("photo_library");
    for (const home of HOMES) for (const it of HOME_PILLS[home]) expect(it.msIcon, it.tab).not.toBe("history");
  });

  it("NEGATIVE CONTROL: a duplicated glyph is caught", () => {
    const dup = HOME_PILLS.child.map((it) => (it.tab === "profile" ? { ...it, msIcon: "map" } : it));
    expect(sharedGlyphs([HOME_PILLS.now, dup])).toEqual(["map: milestones, profile"]); // H15: map is the Milestones pill
    expect(subset.has("not_a_shipped_glyph")).toBe(false);
  });
});

describe("5 · every pill label exists in EN and HE", () => {
  const pills = HOMES.flatMap((home) => HOME_PILLS[home]).filter((it) => it.tab !== "overview");
  const latin = (s: string) => /[A-Za-z]/.test(s.replace(/\{[a-z]+\}/g, ""));

  it("each label key resolves in both languages; Hebrew is Hebrew, with no Latin word", () => {
    for (const it of pills) {
      for (const lang of ["en", "he"] as const) expect(label(lang, it), `${lang}:${labelKeyOf(it)}`).not.toBe(labelKeyOf(it));
      expect(label("he", it), labelKeyOf(it)).toMatch(/[֐-׿]/);
      expect(latin(label("he", it)), labelKeyOf(it)).toBe(false);
    }
  });

  it("the rows read as the target table in English and Hebrew; About names the child", () => {
    // H14: Now › Week (AB-Week-D).
    expect(HOME_PILLS.now.map((it) => label("en", it))).toEqual(["Today", "Week"]);
    expect(HOME_PILLS.family.map((it) => label("en", it))).toEqual(["Family plan"]);
    expect(HOME_PILLS.now.slice(1).map((it) => label("he", it))).toEqual([translate("he", "nav.pill.weekly")]);
    expect(HOME_PILLS.family.map((it) => label("he", it))).toEqual(["תוכנית משפחתית"]);
    expect(HOME_PILLS.child.map((it) => label("en", it))).toEqual(["Portrait", "Milestones", "Moments", "About"]); // H15
    expect(HOME_PILLS.together.map((it) => label("en", it))).toEqual(["Routines", "Play", "Stories", "Programs"]);
    expect(HOME_PILLS.learn.map((it) => label("en", it))).toEqual(["For you"]);
    expect(HOME_PILLS.care).toHaveLength(1); // CARE-02: no row is drawn
    expect(HOME_PILLS.child.map((it) => label("he", it))).toEqual(["דיוקן", "אבני דרך", "רגעים", "אודות"]); // H15
    expect(HOME_PILLS.together.map((it) => label("he", it))).toEqual(["שגרות", "משחק", "סיפורים", "תוכניות תרגול"]);
    expect(translate("en", "nav.pill.profile.named", { name: "Mia" })).toBe("About Mia");
    expect(translate("he", "nav.pill.profile.named", { name: "מיה" })).toBe("על מיה");
  });

  it("the tablist is named for its home in both languages", () => {
    expect(translate("en", "nav.pills.aria", { place: "My child" })).toBe("My child: sections");
    expect(translate("he", "nav.pills.aria", { place: "הילד שלי" })).toBe("הילד שלי: אזורים");
    expect(latin(translate("he", "nav.pills.aria"))).toBe(false);
  });

  it("NEGATIVE CONTROL: the nav.tab names the pills replace were too long, or repeated the place", () => {
    expect(translate("en", "nav.tab.language")).toBe("Language & Communication");
    expect(translate("en", "nav.tab.profile")).toBe("My Child");
    expect(translate("en", "nav.tab.development")).toBe("Growth");
    expect(translate("en", "nav.pill.no-such-pill")).toBe("nav.pill.no-such-pill");
  });
});

describe("6 · the shell renders the row from pillRowFor alone (PlaceTabs' one tablist)", () => {
  const shell = readFileSync(path.resolve(here, "../components/layout/Shell.tsx"), "utf8");
  const tabs = readFileSync(path.resolve(here, "../components/layout/PlaceTabs.tsx"), "utf8");

  it("the row shows wherever pillRowFor has more than one pill", () => {
    expect(shell).toContain("const pillRow = pillRowFor(section, activeTab);");
    // SHELL-06 / CHILD-05: the ONE tablist (PillTabs) sits in the desktop band unless the place
    // draws it in its own head; the phone draws no row (its views open from the header eyebrow).
    expect(shell).toContain('composition === "desk" && pillRow.length > 1 && tabsInHead === 0');
    // 25 Dec: the band also carries the scope chip and the day (one chrome row).
    expect(shell).toContain('<Topbar pills={deskPills} scope={deskScope}');
    expect(shell).not.toContain('{composition !== "desk" && pillRow.length > 1 && (');
    expect(tabs).toContain("const row = pillRowFor(sectionForTab(activeTab), activeTab);");
    expect(tabs).toContain("if (row.length < 2) return null;");
    expect(tabs.match(/role="tablist"/g) ?? []).toHaveLength(1);
    expect(shell.match(/role="tablist"/g) ?? []).toHaveLength(0);
  });

  it("the tablist name is keyed, never the English hub label", () => {
    expect(tabs).toContain('aria-label={t("nav.pills.aria", { place: pillRowHomeName(activeTab, uiLang) })}');
    expect(tabs).not.toContain("${section.label} sections");
  });

  it("each pill reads its own label key, draws no glyph, lights through litPillFor and uses the design-system pill", () => {
    expect(tabs).toContain('t(it.labelKey ?? "nav.tab." + it.tab)');
    expect(tabs).toContain("it.tab === litPillFor(activeTab)");
    const pill = tabs.slice(tabs.indexOf('role="tab"'), tabs.indexOf("</button>", tabs.indexOf('role="tab"')));
    expect(pill).not.toContain("<Icon");
    expect(pill).toContain('className={on ? "pill on" : "pill"}');
  });

  it("the design system holds the pill's 44 px floor and the phone row never wraps", () => {
    const css = readFileSync(path.resolve(here, "../design/ds.css"), "utf8");
    expect(css).toMatch(/\.ds \.pill \{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.ds\.ds-shellrow\[data-composition="phone"\] \.ds-pillrow \{[^}]*flex-wrap: nowrap/);
    expect(css).toMatch(/\.ds \.ds-pillrow \.pill \{[^}]*white-space: nowrap/);
  });
});
