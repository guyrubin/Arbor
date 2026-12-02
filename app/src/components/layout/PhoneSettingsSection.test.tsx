/**
 * H32 — Settings › On your phone. Every phone switch renders here, once, in
 * EN and HE; D2 surfaces are off with no name; app-only surfaces say so on
 * the web; health and watch are honest "not yet" rows; the voice choice
 * keeps Sulafat first and shows the provider notice. Synthetic family.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (k: string) => k }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "c1", name: "Dylan Example", bedtimeFrom: "19:30" } }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "u1" } }) }));
vi.mock("../../hooks/useFamilyPlan", () => ({ useFamilyPlanDates: () => ({ all: [] }) }));
vi.mock("../../lib/calendarLink", () => ({
  calendarLinkActive: async () => false, makeCalendarLink: async () => "", updateCalendarLink: async () => true, stopCalendarLink: async () => undefined,
  webcalUrl: (u: string) => u, googleCalendarUrl: (u: string) => u,
}));

import PhoneSettingsSection from "./PhoneSettingsSection";
import { phoneSettingsCopy } from "./phoneSettingsCopy";

const html = (native = false) => renderToStaticMarkup(<PhoneSettingsSection native={native} />);
const switchOf = (m: string, id: string) => new RegExp(`role="switch" aria-checked="(true|false)"[^>]*data-testid="${id}"`).exec(m)?.[1];

beforeEach(() => { h.lang = "en"; });

describe("H32 · Settings › On your phone", () => {
  for (const lang of ["en", "he"] as const) {
    it(`${lang}: every row, in order, in the parent's language`, () => {
      h.lang = lang;
      const m = html(true);
      const c = phoneSettingsCopy(lang);
      const ids = [...m.matchAll(/data-testid="(settings-phone(?:-[a-z]+)?)"/g)].map((x) => x[1]).filter((id, i, a) => a.indexOf(id) === i);
      expect(ids).toEqual([
        "settings-phone", "settings-phone-voice", "settings-phone-translation", "settings-phone-calendar",
        "settings-phone-alerts", "settings-phone-lockscreen", "settings-phone-widgets", "settings-phone-share",
        "settings-phone-assistant", "settings-phone-offline", "settings-phone-health", "settings-phone-watch",
      ]);
      for (const s of [c.title, c.voice.title, c.translation.title, c.calendar.title, c.alerts.title, c.lockScreen.title, c.widgets.title, c.share.title, c.voiceAssistant.title, c.offline.title, c.health.sub, c.watch.sub, c.voice.notice]) {
        expect(m).toContain(s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;"));
      }
      if (lang === "he") expect(c.title).toMatch(/\p{Script=Hebrew}/u);
    });
  }

  it("Sulafat is the default voice and leads the choices", () => {
    const m = html();
    const radios = [...m.matchAll(/role="radio" aria-checked="(true|false)"[^>]*data-testid="settings-phone-voice-([A-Za-z]+)"/g)].map((x) => [x[2], x[1]]);
    expect(radios[0]).toEqual(["Sulafat", "true"]);
    expect(radios.filter(([, on]) => on === "true")).toHaveLength(1);
  });

  it("D2: the lock-screen card and widgets are off, with no name switch until turned on", () => {
    const m = html(true);
    expect(switchOf(m, "settings-phone-lockscreen-switch")).toBe("false");
    expect(switchOf(m, "settings-phone-widgets-switch")).toBe("false");
    expect(m).not.toContain("settings-phone-lockscreen-names");
    expect(switchOf(m, "settings-phone-cal-names")).toBe("false");
    expect(switchOf(m, "settings-phone-cal-routines")).toBe("false");
  });

  it("on the web, surfaces only the store apps draw say so instead of a dead switch", () => {
    const m = html(false);
    for (const id of ["lockscreen", "widgets", "assistant"]) {
      expect(m).toContain(`settings-phone-${id}-app-only`);
      expect(m).not.toContain(`settings-phone-${id}-switch`);
    }
    expect(m).toContain("settings-phone-alerts-switch");
    expect(m).toContain("settings-phone-offline-switch");
  });

  it("health and watch have no switch", () => {
    const m = html(true);
    for (const id of ["health", "watch"]) {
      const row = m.slice(m.indexOf(`data-testid="settings-phone-${id}"`));
      expect(row.slice(0, row.indexOf("</div></div>") + 12)).not.toContain('role="switch"');
    }
  });

  it("one action is never filled: no primary button in the group", () => {
    expect(html(true)).not.toContain("set-primary");
  });
});

/** "Each switch lives ONCE here": no other component writes a phone setting. */
describe("H32 · the phone switches have one home", () => {
  const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? (f === "node_modules" ? [] : walk(p)) : /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
  it("only the On your phone section calls setPhoneSetting", () => {
    const writers = walk(src).filter((f) => /\bsetPhoneSetting\(/.test(readFileSync(f, "utf8"))).map((f) => path.relative(src, f).replace(/\\/g, "/"));
    expect(writers.sort()).toEqual(["components/layout/PhoneSettingsSection.tsx", "lib/phoneSettings.ts"]);
  });
});

// polish 2 Dec (CAP-Device §3): the calendar kinds sit in one "What goes to your calendar" well.
describe("the calendar well", () => {
  it.each(["en", "he"] as const)("%s: a named group holds the kinds as pills, each with its switch", (lang) => {
    h.lang = lang;
    const m = html();
    const card = m.slice(m.indexOf('data-testid="settings-phone-cal-card"'), m.indexOf("set-cal-acts"));
    expect(m).toMatch(/role="group" aria-labelledby="settings-phone-cal-goes" data-testid="settings-phone-cal-card"/);
    expect(card).toContain(phoneSettingsCopy(lang).calendar.goes);
    for (const id of ["settings-phone-cal-plan", "settings-phone-cal-care", "settings-phone-cal-routines", "settings-phone-cal-names"]) expect(card).toContain(`data-testid="${id}"`);
    const css = readFileSync(new URL("./settingsV10.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.set-cal-card \.set-sub-row \{[^}]*min-height: 48px/);
  });
});
