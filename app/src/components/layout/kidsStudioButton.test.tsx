/**
 * H13 (Arbor 2.0) — the Kids Studio button, top right of every adult screen.
 *
 * - EN and HE names (the Hebrew name carries no Latin);
 * - a 44 px target that opens a dialog and never claims to be the current page;
 * - nothing while Kid Mode is open;
 * - one tap asks the ONE sheet through the bus, with its door as the source;
 * - mounted in the desktop band and the phone header row on every route.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../lib/i18n";
import { ROUTE_IDS } from "../../lib/routes";

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", locked: false }));
vi.mock("../../context/LanguageContext", () => ({
  useLanguage: () => ({ uiLang: state.lang, t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v) }),
}));
vi.mock("../../lib/kidModeGate", () => ({ isKidModeActive: () => state.locked, subscribeKidMode: () => () => undefined }));
vi.mock("../../lib/native", () => ({ selectionHaptic: async () => undefined }));
const tracked = vi.hoisted(() => [] as string[]);
vi.mock("../../lib/kpiEvents", () => ({ trackKidsStudioOpen: (s: string) => { tracked.push(s); } }));
import KidsStudioButton from "./KidsStudioButton";
import { KIDS_STUDIO_OPEN_EVENT, requestKidsStudio } from "../../lib/kidsStudioBus";

const render = (variant: "round" | "label", lang: "en" | "he" = "en") => {
  state.lang = lang;
  return renderToStaticMarkup(React.createElement(KidsStudioButton, { variant, source: variant === "round" ? "strip" : "topbar" }));
};

afterEach(() => { state.locked = false; tracked.length = 0; });

describe("H13 · the Kids Studio button", () => {
  it("EN and HE: named Kids Studio / הסטודיו לילדים; the Hebrew name has no Latin", () => {
    expect(render("label", "en")).toContain(">Kids Studio<");
    const he = render("label", "he");
    expect(he).toContain("הסטודיו לילדים");
    expect(translate("he", "kidsStudio.button")).not.toMatch(/[A-Za-z]/);
    expect(translate("he", "kidsStudio.sheet.title")).not.toMatch(/[A-Za-z]/);
    expect(translate("he", "kidsStudio.sheet.who")).not.toMatch(/[A-Za-z]/);
    // The round button is the sprout alone: its name is its label.
    expect(render("round", "he")).toContain('aria-label="הסטודיו לילדים"');
  });

  it("a 44 px target that opens a dialog and is never the current page", () => {
    for (const variant of ["round", "label"] as const) {
      const html = render(variant);
      expect(html).toContain('data-testid="kids-studio-button"');
      expect(html).toMatch(/min-h-11/);
      expect(html).toMatch(/min-w-11/);
      expect(html).toContain('aria-haspopup="dialog"');
      expect(html).not.toContain("aria-current");
    }
    const css = readFileSync(new URL("./shellChrome.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.kids-studio-button\.is-round \{[^}]*inline-size: 44px; block-size: 44px/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.kids-studio-button \{ transition: none/);
  });

  it("renders nothing while Kid Mode is open", () => {
    state.locked = true;
    expect(render("label")).toBe("");
    expect(render("round")).toBe("");
  });

  it("the bus carries the door as its source, and drops a request while Kid Mode is open", () => {
    const got: unknown[] = [];
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    try {
      target.addEventListener(KIDS_STUDIO_OPEN_EVENT, (e) => got.push((e as CustomEvent).detail));
      requestKidsStudio({ source: "strip" });
      requestKidsStudio({ source: "together" });
      state.locked = true;
      requestKidsStudio({ source: "topbar" });
      expect(got).toEqual([{ source: "strip" }, { source: "together" }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the click: a haptic, the source-only analytics event, then the bus (never Kid Mode itself)", () => {
    const src = readFileSync(new URL("./KidsStudioButton.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/trackKidsStudioOpen\(source\);\s*requestKidsStudio\(\{ source \}\);/);
    expect(src).not.toMatch(/openKidMode\(|useKidModeEntry\(/);
  });

  it("mounted on every route: the desktop band's last control and the phone header row's last control", () => {
    const strip = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const topbar = strip(readFileSync(new URL("./Topbar.tsx", import.meta.url), "utf8"));
    const shell = strip(readFileSync(new URL("./Shell.tsx", import.meta.url), "utf8"));
    expect(topbar).toContain('<KidsStudioButton variant="label" source="topbar" />');
    expect(shell).toContain('<KidsStudioButton variant="round" source="strip" />');
    // Neither mount sits behind a route condition: the band and the strip render on every route.
    expect(topbar).not.toMatch(/activeTab/);
    const stripStart = shell.indexOf("<ChildContextHeader");
    expect(shell.slice(stripStart, shell.indexOf("<KidsStudioButton", stripStart))).not.toMatch(/activeTab\s*[!=]==/);
    expect(ROUTE_IDS.length).toBeGreaterThan(34);
    // One host for the sheet, mounted once in Shell, never in Kid Mode.
    expect(shell).toMatch(/\{!kidLocked && <KidsStudioSheetHost \/>\}/);
    expect(shell.match(/<KidsStudioSheetHost\b/g)).toHaveLength(1);
  });
});
