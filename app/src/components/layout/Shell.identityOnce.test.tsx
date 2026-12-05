/**
 * B-SHELL-38 / B-SHELL-35 guard — the active child is unmistakable, and shown once.
 *  · ONE identity line (picture · name · "22 months" / "5 years") and it IS
 *    the switcher: the phone strip mounts it (lg:hidden); H07 (Arbor 2.0)
 *    moved the desktop mount from the sidebar to the band's inline start (the
 *    scope chip, above every title; lg-only band). The "All children" glance
 *    card is gone, the strip no longer repeats the age;
 *  · v10 (canvas V77): the sidebar card is the switcher alone. The old
 *    caption ("Showing Leni's app · 22 months") repeated the name and age the
 *    switcher already shows, so it is gone; never "content for children 5
 *    years old" either way;
 *  · a child switch crossfades the line (200 ms, keyed on the child) and
 *    re-mounts the hub (the motion key carries the child id) — the one motion.
 * The founder's family: Leni (22 months, girl) and Dylan (5 years, boy).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { translate, type UiLang } from "../../lib/i18n";
import type { ChildProfile } from "../../types";

const ISO = new Date().toISOString().slice(0, 10);
const LENI = { id: "leni", name: "Leni", age: 1, ageMonths: 22, ageMonthsAsOf: ISO, gender: "girl", languages: ["Hebrew"], schoolContext: "", strengths: [], challenges: [] } as unknown as ChildProfile;
const DYLAN = { id: "dylan", name: "Dylan", age: 5, ageMonths: 62, ageMonthsAsOf: ISO, gender: "boy", languages: ["Hebrew"], schoolContext: "", strengths: [], challenges: [] } as unknown as ChildProfile;

// A2-03: a child place by default (the dark child chip); Family carries the family marker (below).
const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", active: null as unknown, tab: "development" }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang as UiLang, k, v), uiLang: state.lang }),
}));
vi.mock("../../context/ProfileContext", () => ({
  useProfile: () => ({ profiles: [LENI, DYLAN], activeChild: state.active, setActiveChild: () => undefined }),
}));
vi.mock("../profile/AddChildModal", () => ({ default: () => null }));
vi.mock("../profile/ProfileEditDrawer", () => ({ default: () => null }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ activeTab: state.tab, setActiveTab: () => undefined }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: null, signOut: () => undefined, firebaseEnabled: false }) }));
vi.mock("../../lib/pauseArborStore", () => ({ useArborPause: () => ({ paused: false }) }));
vi.mock("../search/TopbarSearch", () => ({ default: () => null }));
vi.mock("./KidsStudioButton", () => ({ default: () => null }));
vi.mock("../../lib/native", () => ({ selectionHaptic: async () => undefined }));
vi.mock("../ui/OfflineChip", () => ({ default: () => null }));

import AccountMenu, { ChildIdentity } from "./AccountMenu";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

const tFor = (lang: UiLang) => (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/[‎‏⁦-⁩]/g, "").replace(/\s+/g, " ").trim();
const SRC = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

describe("B-SHELL-38 · the identity line prints name over her own age", () => {
  const cases: Array<[ChildProfile, UiLang, string]> = [
    [LENI, "en", "22 months"], [LENI, "he", "22 חודשים"], [DYLAN, "en", "5 years"], [DYLAN, "he", "5 שנים"],
  ];
  for (const [child, lang, age] of cases) {
    it(`${child.name} · ${lang}`, () => {
      const html = renderToStaticMarkup(React.createElement(ChildIdentity, { child, t: tFor(lang) }));
      expect(html).toContain(`data-child-identity="${child.id}"`);
      expect(/data-identity-name[^>]*>([^<]*)</.exec(html)?.[1]).toBe(child.name);
      expect(/data-identity-age[^>]*>([^<]*)</.exec(html)?.[1]).toBe(age);
    });
  }
});

describe("B-SHELL-38 → H07 · the desktop scope chip: the child once, as the switcher (v10: no repeating caption)", () => {
  const cases: Array<[ChildProfile, UiLang, string, string]> = [
    [LENI, "en", "22 months", "Showing Leni's app"],
    [LENI, "he", "22 חודשים", "מוצגת האפליקציה"],
    [DYLAN, "en", "5 years", "Showing Dylan's app"],
    [DYLAN, "he", "5 שנים", "מוצגת האפליקציה"],
  ];
  for (const [child, lang, age, oldCaption] of cases) {
    it(`${child.name} · ${lang}`, () => {
      state.lang = lang;
      state.active = child;
      const html = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
      const words = text(html);
      // the name and the age render once, in the one identity line that IS the switcher
      expect(html.match(/data-identity-name/g)?.length).toBe(1);
      expect(words.split(child.name).length - 1).toBe(1);
      expect(words.split(age).length - 1).toBe(1);
      expect(words).not.toContain(oldCaption);
      expect(words).not.toMatch(/content for children|year-olds|\bAge\b/);
      expect(html).not.toMatch(/family\.glance|data-testid="family-glance"/);
      expect(html).toMatch(/data-testid="account-menu-trigger"[^>]*aria-controls="[^"]+"[^>]*aria-expanded="false"/); // the identity IS the avatar menu's door
      expect(html).toContain('data-testid="account-menu-trigger"');
      // H07: on a child place the marker is the child's — the dark chip that switches the child.
      expect(html).toContain('data-scope="child"');
      expect(html).toMatch(/class="scope-chip is-dark"/);
    });
  }

  it("NEGATIVE CONTROL: the retired caption is still a real string, so the absence check can fail", () => {
    expect(translate("en", "elev.ages.shell.showing.boy", { name: "Dylan", age: "5 years" })).toContain("Showing Dylan's app");
  });
});

describe("B-SHELL-35 · at 1280 the child's name appears exactly once in the chrome (aside + header)", () => {
  for (const lang of ["en", "he"] as const) {
    for (const [label, active] of [["one child", LENI], ["two children: the active one", DYLAN]] as const) {
      it(`${lang} · ${label}`, () => {
        state.lang = lang;
        state.active = active;
        // polish 2 Dec: the desktop chip is the scope line's (Shell), under the band.
        const chrome = text(renderToStaticMarkup(React.createElement(React.Fragment, null, React.createElement(Sidebar), React.createElement(Topbar), React.createElement(AccountMenu, { placement: "topbar" }))));
        expect(chrome.split(active.name).length - 1).toBe(1);
        const other = active === LENI ? DYLAN : LENI;
        expect(chrome).not.toContain(other.name); // the family list is inside the closed menu
      });
      it(`${lang} · ${label} · A2-03: on Family the one marker names the family, each child once, whichever child is active`, () => {
        state.lang = lang;
        state.active = active;
        state.tab = "family-plan";
        try {
          const chrome = text(renderToStaticMarkup(React.createElement(React.Fragment, null, React.createElement(Sidebar), React.createElement(Topbar), React.createElement(AccountMenu, { placement: "topbar" }))));
          for (const kid of [LENI, DYLAN]) expect(chrome.split(kid.name).length - 1, kid.name).toBe(1);
        } finally {
          state.tab = "development";
        }
      });
    }
  }
});

describe("B-SHELL-38 · one identity per screen (source pins)", () => {
  const shell = code(read("components/layout/Shell.tsx"));
  const topbar = code(read("components/layout/Topbar.tsx"));
  const sidebarCard = code(read("components/layout/Sidebar.tsx"));
  const sw = read("components/layout/AccountMenu.tsx");

  it("phone: the strip mounts the identity switcher and does not repeat the age", () => {
    const strip = shell.slice(shell.indexOf("<ChildContextHeader"), shell.indexOf("actions={"));
    expect(strip).toContain('className="lg:hidden"');
    // P5-LOOP c2 r1: no fixed 128 px cap (it cut the name to "D.."); natural width, shrinks in the row
    expect(strip).toContain('identity={<AccountMenu placement="strip" />}');
    expect(strip).not.toMatch(/maxWidth="128px"/);
    expect(strip).not.toMatch(/ageLabel\(|formatChildAge\(/);
  });

  it("desktop (H07, polish 2 Dec): the scope line mounts the one chip above the title; the band and the rail mount none; no glance card", () => {
    expect(topbar).not.toContain("<AccountMenu");
    expect(shell.match(/<AccountMenu placement="topbar" \/>/g)).toHaveLength(1);
    expect(shell.indexOf('className="shell-scope-line"')).toBeLessThan(shell.indexOf('<AccountMenu placement="topbar" />'));
    expect(sidebarCard).not.toContain("<AccountMenu");
    expect(sidebarCard).not.toContain("<FamilyGlanceCard");
    expect(sidebarCard).not.toContain("elev.growthTruth.agechip.switcher");
  });

  it("the one motion: a 200 ms crossfade keyed on the child, and the hub re-mounts per child", () => {
    const identity = sw.slice(sw.indexOf("export function ChildIdentity"), sw.indexOf("/** One row of the avatar menu"));
    expect(identity).toMatch(/key=\{child\.id\}/);
    expect(identity).toMatch(/duration: 0\.2/);
    expect(identity).not.toMatch(/\by:|scale|rotate/);
    expect(shell).toMatch(/key=\{`\$\{activeTab\}@\$\{childProfile\.id\}`\}/);
  });

  it("tokens only, nothing under 12 px in the identity line and the caption", () => {
    const identity = sw.slice(sw.indexOf("export function ChildIdentity"), sw.indexOf("/** One row of the avatar menu"));
    expect(identity).not.toMatch(/#[0-9a-fA-F]{3,8}\b|fontSize: "(?:[0-9]|1[01])px"/);
    expect(sidebarCard).not.toMatch(/text-\[(?:[0-9]|1[01])px\]|uppercase|gradient/);
  });
});
