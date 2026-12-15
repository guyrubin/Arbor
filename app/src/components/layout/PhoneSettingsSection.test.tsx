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

type Device = { surfaces?: boolean; ios?: boolean; push?: "ok" | "no-vapid" | "native-pending" | "unsupported" };
/** native=true is an Android store app with the ArborPhone plugin; native=false is a desktop browser. */
const html = (native = false, d: Device = {}) => renderToStaticMarkup(
  <PhoneSettingsSection native={native} surfaces={d.surfaces ?? native} ios={d.ios ?? false} push={d.push ?? "ok"} />,
);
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
        "settings-phone-car",
      ]);
      for (const s of [c.title, c.voice.title, c.translation.title, c.calendar.title, c.alerts.title, c.lockScreen.title, c.widgets.title, c.share.title, c.voiceAssistant.title, c.offline.title, c.health.sub, c.watch.sub, c.car.title, c.car.sub, c.voice.notice]) {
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

  it("health, watch and car listening have no switch", () => {
    const m = html(true);
    for (const id of ["health", "watch", "car"]) {
      const row = m.slice(m.indexOf(`data-testid="settings-phone-${id}"`));
      expect(row.slice(0, row.indexOf("</div></div>") + 12)).not.toContain('role="switch"');
    }
  });

  // CAPS-01: the lock screen and widgets switch only where the ArborPhone plugin can draw them.
  it("an iPhone store app (no ArborPhone plugin) shows no lock-screen or widget switch, even when stored on", () => {
    const stored = JSON.stringify({ _: { lockScreen: { on: true, showChildName: false }, widgets: { on: true, showChildName: false } } });
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "arbor.phone" ? stored : null), setItem: () => undefined, removeItem: () => undefined });
    try {
      // The same stored choice does draw the switches where the plugin is (Android).
      expect(switchOf(html(true), "settings-phone-lockscreen-switch")).toBe("true");
      for (const lang of ["en", "he"] as const) {
        h.lang = lang;
        const m = html(true, { surfaces: false, ios: true });
        for (const id of ["lockscreen", "widgets"]) {
          expect(m).toContain(`settings-phone-${id}-app-only`);
          expect(m).not.toContain(`settings-phone-${id}-switch`);
          expect(m).not.toContain(`settings-phone-${id}-names`);
        }
        expect(m).toContain(phoneSettingsCopy(lang).appOnly);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(["en", "he"] as const)("%s: app-only lock screen and widgets name Android only; the assistant names both apps", (lang) => {
    const c = phoneSettingsCopy(lang);
    expect(c.appOnly).toMatch(/Android/);
    expect(c.appOnly).not.toMatch(/iPhone/);
    expect(c.appOnlyBoth).toMatch(/iPhone/);
    h.lang = lang;
    const m = html(false);
    const row = (id: string) => m.slice(m.indexOf(`data-testid="settings-phone-${id}"`), m.indexOf(`data-testid="settings-phone-${id}-app-only"`) + 200);
    expect(row("widgets")).toContain(c.appOnly);
    expect(row("assistant")).toContain(c.appOnlyBoth);
  });

  it.each(["en", "he"] as const)("%s: on an iPhone the share row reads not yet, with no switch", (lang) => {
    h.lang = lang;
    const m = html(true, { surfaces: false, ios: true });
    expect(m).toContain("settings-phone-share-not-yet");
    expect(m).toContain(phoneSettingsCopy(lang).share.notOnIphone);
    expect(m).not.toContain("settings-phone-share-switch");
    expect(html(true)).toContain("settings-phone-share-switch");
  });

  it.each(["en", "he"] as const)("%s: only the entitled iOS bridge enables the share switch", lang => {
    h.lang = lang;
    vi.stubGlobal("window", {
      location: { protocol: "capacitor:", hostname: "localhost" },
      webkit: { messageHandlers: { arborKeep: { postMessage: vi.fn() } } },
    });
    try {
      expect(switchOf(html(true, { surfaces: false, ios: true }), "settings-phone-share-switch")).toBe("true");
      expect(html(false, { ios: true })).toContain("settings-phone-share-not-yet");
    } finally { vi.unstubAllGlobals(); }
  });

  // CAPS-04: every share path takes text only (AndroidManifest text/plain, the web share_target GET).
  it.each(["en", "he"] as const)("%s: the share line claims a message or a link, never a photo or a file", (lang) => {
    const sub = phoneSettingsCopy(lang).share.sub;
    expect(sub).not.toMatch(/photo|PDF|image|file|תמונה|קובץ/i);
    expect(sub).toMatch(lang === "en" ? /message or a link/ : /הודעה או קישור/);
    expect(sub).toMatch(lang === "en" ? /Nothing joins the plan until you keep it/ : /שום דבר לא נכנס לתוכנית עד שתשמרו/);
  });

  // CAPS-02: a store app cannot receive phone alerts yet, so no working-looking switch.
  it.each(["en", "he"] as const)("%s: phone alerts in a store app say they come with the next update", (lang) => {
    h.lang = lang;
    const c = phoneSettingsCopy(lang);
    const m = html(true, { push: "native-pending" });
    expect(m).toContain("settings-phone-alerts-pending");
    expect(m).not.toContain("settings-phone-alerts-switch");
    expect(m).toContain(c.alerts.nativeSub);
    expect(m).not.toContain(c.alerts.sub("21:00–07:00").split(" (")[0]);
    expect(c.alerts.nativeSub).toMatch(lang === "en" ? /next update/ : /בעדכון הבא/);
    expect(html(false, { push: "ok" })).toContain("settings-phone-alerts-switch");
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
