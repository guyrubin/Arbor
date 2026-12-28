/**
 * B-SHELL-35 → H07 (Arbor 2.0) — the avatar menu (AccountMenu), behind the ONE scope chip. The
 * menu lists, in order: the children (switch) · Add a child · Edit {name}'s details · Care and
 * Safety (phone only: the rail holds them at lg; SHELL-06, A-System §3 callout 4) · People and
 * sharing (CARE-02) · Reminders · Your plan · Your data · Settings · Pause Arbor
 * (moved from the retired Menu) · Sign out (only when signed in), each a 44 px row, in English and
 * Hebrew. Every row delegates to an existing home. Like SettingsModal, nothing of the menu mounts
 * while Kid Mode is open.
 *
 * The family is invented (Leni, Dylan, "Alexandra-Rose Cohen"); the repo is public.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translate, type UiLang } from "../../lib/i18n";
import type { ChildProfile } from "../../types";

const ISO = new Date().toISOString().slice(0, 10);
const LENI = { id: "leni", name: "Leni", age: 1, ageMonths: 22, ageMonthsAsOf: ISO, gender: "girl" } as unknown as ChildProfile;
const LONG = { id: "ar", name: "Alexandra-Rose Cohen", age: 5, ageMonths: 62, ageMonthsAsOf: ISO, gender: "girl" } as unknown as ChildProfile;

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he", active: null as unknown, profiles: [] as unknown[], locked: false, tab: "development",
  user: null as null | { displayName: string }, setActiveChild: vi.fn(), setActiveTab: vi.fn(), signOut: vi.fn(), settings: vi.fn(),
}));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang as UiLang, k, v), uiLang: h.lang }),
}));
vi.mock("../../context/ProfileContext", () => ({ useProfile: () => ({ profiles: h.profiles, activeChild: h.active, setActiveChild: h.setActiveChild }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ setActiveTab: h.setActiveTab, activeTab: h.tab }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: h.user, signOut: h.signOut, firebaseEnabled: true }) }));
vi.mock("./settingsBus", () => ({ requestOpenSettings: h.settings }));
vi.mock("../../lib/kidModeGate", () => ({ isKidModeActive: () => h.locked, subscribeKidMode: () => () => undefined }));
vi.mock("../profile/AddChildModal", () => ({ default: () => React.createElement("i", { "data-mock": "add-child-modal" }) }));
vi.mock("../profile/ProfileEditDrawer", () => ({ default: () => React.createElement("i", { "data-mock": "profile-edit-drawer" }) }));
vi.mock("../../lib/pauseArborStore", () => ({ useArborPause: () => ({ paused: false }) }));

import AccountMenu, { ACCOUNT_MENU_ROWS, AccountMenuBody } from "./AccountMenu";

const tFor = (lang: UiLang) => (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const body = (lang: UiLang, signedIn: boolean, onAction = vi.fn(), onPick = vi.fn(), compact = true) =>
  AccountMenuBody({ profiles: [LENI, LONG], activeChild: LENI, t: tFor(lang), signedIn, compact, onPick, onAction });
const html = (lang: UiLang, signedIn: boolean, compact = true) => renderToStaticMarkup(body(lang, signedIn, vi.fn(), vi.fn(), compact));
const rowsOf = (markup: string) => [...markup.matchAll(/<button\b[^>]*data-testid="account-menu-([a-z-]+)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => ({ id: m[1], text: text(m[2]) }));

beforeEach(() => {
  vi.clearAllMocks();
  h.lang = "en"; h.active = LENI; h.profiles = [LENI, LONG]; h.locked = false; h.user = { displayName: "Sam Example" };
  // A child place: the dark child chip (A2-03 gives Now, Family and For you their own markers, below).
  h.tab = "development";
});

describe("H07 · the scope chip's menu: the children, then its rows, in order", () => {
  const LABEL: Record<string, string> = {
    add: "nav.account.add", edit: "nav.account.edit", care: "nav.account.care", safety: "nav.account.safety", sharing: "nav.account.sharing", records: "nav.account.records", reminders: "nav.account.reminders", plan: "nav.account.plan",
    data: "nav.account.data", settings: "nav.account.settings", pause: "companion.pause.more", "sign-out": "nav.account.signOut",
  };
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: the children first, then the twelve rows (phone); each a 44 px row`, () => {
      const markup = html(lang, true);
      // 1 · the children, as options (switch)
      expect((markup.match(/role="option"/g) ?? []).length).toBe(2);
      expect(markup.indexOf('role="listbox"')).toBeLessThan(markup.indexOf('role="option"'));
      expect(markup.indexOf('role="listbox"')).toBeLessThan(markup.indexOf("account-menu-add"));
      // 2–8
      const rows = rowsOf(markup);
      expect(rows.map((r) => r.id)).toEqual([...ACCOUNT_MENU_ROWS]);
      for (const r of rows) expect(r.text, r.id).toContain(translate(lang, LABEL[r.id], { name: "Leni" }));
      expect(rows.find((r) => r.id === "edit")!.text).toContain("Leni");
      for (const m of markup.matchAll(/<button\b([^>]*)>/g)) expect(Number(/min-height:(\d+)px/.exec(m[1])?.[1] ?? 0)).toBeGreaterThanOrEqual(44); // painted home, 28 Dec 2026: rows grew to 56 px
      if (lang === "he") for (const r of rows) expect(r.text.replace(/Leni|[a-z_]+/g, ""), r.id).toMatch(/\p{Script=Hebrew}/u);
    });
  }

  it("Sign out appears only when signed in", () => {
    expect(rowsOf(html("en", false)).map((r) => r.id)).toEqual(ACCOUNT_MENU_ROWS.filter((r) => r !== "sign-out"));
    expect(rowsOf(html("en", true)).map((r) => r.id)).toContain("sign-out");
  });

  it("Care and Safety are rows only on the phone, below md (the rail holds them from 768); People and sharing and Records are rows at every width", () => {
    expect(ACCOUNT_MENU_ROWS).toEqual(["add", "edit", "care", "safety", "sharing", "records", "reminders", "plan", "data", "settings", "pause", "sign-out"]);
    expect(rowsOf(html("en", true, false)).map((r) => r.id)).toEqual(ACCOUNT_MENU_ROWS.filter((r) => r !== "care" && r !== "safety"));
    expect(rowsOf(html("en", true, true)).map((r) => r.id)).toContain("care");
    expect(rowsOf(html("en", true, true)).map((r) => r.id)).toContain("safety");
    expect(rowsOf(html("en", true, false)).map((r) => r.id)).toContain("sharing");
    // CARE-02: with the Care pill row gone, Records (#/reports, the full record and its export)
    // stays one tap away from every screen, a fresh family's included.
    expect(rowsOf(html("en", true, false)).map((r) => r.id)).toContain("records");
    expect(rowsOf(html("he", true, false)).find((r) => r.id === "records")!.text).toContain("רשומות");
    // The Care and Safety rows draw the Arbor line set (SHELL-09).
    expect(html("en", true, true)).toContain('data-place-icon="care"');
    expect(html("en", true, true)).toContain('data-place-icon="safety"');
    const src = readFileSync(path.join(__dirname, "AccountMenu.tsx"), "utf8");
    expect(src).toContain('else if (row === "care") setActiveTab(CARE_DOOR.tab);');
    expect(src).toContain('else if (row === "safety") setActiveTab("safety");');
    expect(src).toContain('else if (row === "sharing") setActiveTab("sharing");');
    expect(src).toContain('else if (row === "records") setActiveTab("reports");');
    // The menu doubles the rail nowhere: its Care and Safety rows follow the phone (md) query, not lg.
    expect(src).toContain('const PHONE_QUERY = "(max-width: 767.98px)";');
    expect(src).toContain("compact={phone}");
    expect(src).toContain('else if (row === "pause") requestOpenSettings({ focus: "pause-arbor" });');
    // Pause reads "Arbor is paused" while it is
    const paused = renderToStaticMarkup(AccountMenuBody({ profiles: [LENI], activeChild: LENI, t: tFor("en"), signedIn: true, paused: true, onPick: vi.fn(), onAction: vi.fn() }));
    expect(text(paused)).toContain(translate("en", "companion.pause.moreOn"));
  });

  it("a long name reads in full in the menu (it may wrap; it never ellipsizes there)", () => {
    const markup = html("en", true);
    expect(text(markup)).toContain("Alexandra-Rose Cohen");
    const option = markup.slice(markup.indexOf("Alexandra-Rose Cohen") - 400, markup.indexOf("Alexandra-Rose Cohen"));
    expect(option).not.toMatch(/text-overflow:ellipsis[^>]*>$/);
  });
});

describe("B-SHELL-35 · every row delegates to its existing home", () => {
  it("Reminders is the route; plan, data and Settings open Shell's SettingsModal through the bus; Sign out is AuthContext's", () => {
    const captured: Record<string, () => void> = {};
    const tree = body("en", true, vi.fn(), vi.fn());
    // walk the element tree for the buttons' onClick props
    const walk = (n: any) => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(walk);
      const tid = n.props?.row;
      if (tid && n.props.onClick) captured[`account-menu-${tid}`] = n.props.onClick;
      walk(n.props?.children);
    };
    walk(tree);
    expect(Object.keys(captured)).toEqual(ACCOUNT_MENU_ROWS.map((r) => `account-menu-${r}`));
    const src = readFileSync(path.join(__dirname, "AccountMenu.tsx"), "utf8");
    expect(src).toContain('else if (row === "reminders") setActiveTab("smart-reminders");');
    expect(src).toContain('else if (row === "plan") requestOpenSettings({ focus: "plan" });');
    expect(src).toContain('else if (row === "data") requestOpenSettings({ focus: "data" });');
    expect(src).toContain('else if (row === "settings") requestOpenSettings();');
    expect(src).toContain('else if (row === "sign-out") void signOut();');
    expect(src).toContain('if (row === "add") setShowAdd(true);');
    expect(src).toContain('else if (row === "edit") setShowEdit(true);');
    expect(src).toContain("setActiveChild(id); close();");
    // the plan focus lands on Settings' Subscription section
    const bus = readFileSync(path.join(__dirname, "settingsBus.ts"), "utf8");
    expect(bus).toContain('plan: "settings-plan-row"');
    expect(readFileSync(path.join(__dirname, "SettingsModal.tsx"), "utf8")).toContain('<div className="set-plan" data-testid="settings-plan-row">');
    // languageSettingsCanonical: the menu never switches language itself
    expect(src).not.toContain("setUiLang");
  });
});

describe("H07 · the scope chip, and Kid Mode", () => {
  it.each(["en", "he"] as const)("the closed chip names the child once and is the menu's door (%s)", (lang) => {
    h.lang = lang;
    const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
    expect(markup).toContain('data-testid="account-menu-trigger"');
    // H07: the screen's one scope marker; on a child place it is the child's (the dark chip).
    expect(markup).toContain("data-scope-chip");
    expect(markup).toContain('data-scope="child"');
    expect(markup).not.toMatch(/Family ·|You ·/);
    // at lg the menu is a disclosure popover (aria-controls); below lg a Sheet (aria-haspopup="dialog")
    expect(markup).toMatch(/aria-controls="[^"]+"/);
    expect(markup).toContain('aria-expanded="false"');
    const src = readFileSync(path.join(__dirname, "AccountMenu.tsx"), "utf8");
    expect(src).toContain('aria-haspopup={asSheet ? "dialog" : undefined}');
    expect(text(markup).split("Leni").length - 1).toBe(1);
    expect(markup).not.toContain('data-testid="account-menu"');
    expect(markup).toContain('data-mock="add-child-modal"');
  });

  it.each(["en", "he"] as const)("A2-03: Family carries the family marker, stacked initials and the children's names; the same menu (%s)", (lang) => {
    h.lang = lang;
    for (const tab of ["family-plan"]) {
      h.tab = tab;
      const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
      expect(markup, tab).toContain('data-scope="family"');
      expect(markup, tab).toContain("data-scope-faces");
      expect(markup, tab).not.toContain("is-dark");
      expect(text(markup).replace(/[\u2066-\u2069]/g, ""), tab).toContain(lang === "he" ? "משפחה · " : "Family · ");
      expect(markup, tab).toContain('data-testid="account-menu-trigger"');
      // Names only: never a count or a verdict in the marker.
      expect(markup, tab).not.toMatch(/data-scope-label[^>]*>[^<]*\d/);
    }
  });

  it.each(["en", "he"] as const)("NOW-05 (critic): the phone strip draws the compact 'Family ▾' chip, its full name kept for assistive tech (%s)", (lang) => {
    h.lang = lang; h.tab = "family-plan";
    const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "strip" }));
    const label = markup.match(/data-scope-label[^>]*>([^<]*)</)?.[1];
    expect(label).toBe(translate(lang, "scope.family.bare"));
    expect(markup).toContain("data-scope-faces");
    const aria = markup.match(/aria-label="([^"]*)"/)?.[1] ?? "";
    expect(aria.replace(/[\u2066-\u2069]/g, "")).toContain(lang === "he" ? "משפחה · " : "Family · ");
    // The desk keeps the full "Family · Dylan and Leni" chip.
    const desk = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
    expect(desk.match(/data-scope-label[^>]*>([^<]*)</)?.[1]).not.toBe(translate(lang, "scope.family.bare"));
  });

  it.each(["en", "he"] as const)("A2-03 review (F): Now and coach/Ask keep the dark child chip naming the child in view: every /chat request carries one child (%s)", (lang) => {
    h.lang = lang;
    for (const tab of ["overview", "weekly", "coach"]) {
      h.tab = tab;
      const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
      expect(markup, tab).toContain('data-scope="child"');
      expect(markup, tab).toContain("scope-chip is-dark");
      expect(markup, tab).not.toContain("data-scope-faces");
      expect(text(markup).replace(/[\u2066-\u2069]/g, ""), tab).not.toContain(lang === "he" ? "משפחה · " : "Family · ");
      expect(text(markup), tab).toContain((h.active as { name: string }).name);
    }
  });

  it("A2-03 rule 3: with one child the family marker is the child chip (no 'Family ·')", () => {
    h.tab = "family-plan"; h.profiles = [LENI];
    const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
    expect(markup).toContain('data-scope="child"');
    expect(markup).not.toMatch(/Family ·/);
  });

  it.each(["en", "he"] as const)("A2-03: For you carries 'You · <parent>' with the parent's initial (%s)", (lang) => {
    h.lang = lang; h.tab = "masterclasses";
    const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
    expect(markup).toContain('data-scope="you"');
    expect(text(markup).replace(/[\u2066-\u2069]/g, "")).toContain(translate(lang, "scope.you", { name: "Sam" }).replace(/[\u2066-\u2069]/g, ""));
    expect(text(markup)).not.toContain("Leni");
    h.user = null;
    expect(text(renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" })))).toContain(translate(lang, "scope.you.bare"));
  });

  it("a long name ellipsizes inside the chip", () => {
    h.active = LONG;
    const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "topbar" }));
    expect(markup).toMatch(/data-identity-name[^>]*text-overflow:ellipsis/);
  });

  it("while Kid Mode is open nothing of the menu is mounted (only the inert chip under the overlay)", () => {
    h.locked = true;
    const markup = renderToStaticMarkup(React.createElement(AccountMenu, { placement: "strip" }));
    expect(markup).not.toContain('data-mock="add-child-modal"');
    expect(markup).not.toContain('data-mock="profile-edit-drawer"');
    expect(markup).not.toContain('data-testid="account-menu"');
    const src = readFileSync(path.join(__dirname, "AccountMenu.tsx"), "utf8");
    expect(src).toContain("const kidLocked = useSyncExternalStore(subscribeKidMode, isKidModeActive, isKidModeActive);");
    expect(src).toMatch(/!kidLocked && asSheet && \(/);
    expect(src).toMatch(/!kidLocked && !asSheet && open && \(/);
  });
});
