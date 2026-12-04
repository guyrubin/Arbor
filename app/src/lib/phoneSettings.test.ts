import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PHONE_SETTINGS,
  PHONE_SETTINGS_KEY,
  PHONE_VOICES,
  bindPhoneSettingsAccount,
  getPhoneSetting,
  getPhoneSettings,
  inQuietHours,
  normalizePhoneSettings,
  phoneCapabilityStatus,
  phoneSurfaceName,
  resetPhoneSettings,
  setPhoneSetting,
  subscribePhoneSettings,
} from "./phoneSettings";
import { ACCOUNT_DEVICE_KEYS } from "./childDataSinks";

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("H32 phoneSettings", () => {
  it("defaults: Sulafat voice, D2 surfaces off with no child name, routines off the calendar", () => {
    const s = getPhoneSettings("u1", mem());
    expect(s.voice).toBe("Sulafat");
    expect(PHONE_VOICES[0]).toBe("Sulafat");
    expect(s.lockScreen).toEqual({ on: false, showChildName: false });
    expect(s.widgets).toEqual({ on: false, showChildName: false });
    expect(s.calendar.kinds.routines).toBe(false);
    expect(s.calendar.showChildName).toBe(false);
  });

  it("keeps each account's choices apart on one device", () => {
    const st = mem();
    setPhoneSetting("lockScreen", { on: true }, "u1", st);
    expect(getPhoneSetting("lockScreen", "u1", st)).toEqual({ on: true, showChildName: false });
    expect(getPhoneSetting("lockScreen", "u2", st).on).toBe(false);
    resetPhoneSettings("u1", st);
    expect(getPhoneSetting("lockScreen", "u1", st).on).toBe(false);
  });

  it("merges nested values and the calendar kinds one level deep", () => {
    const st = mem();
    setPhoneSetting("calendar", { kinds: { routines: true } as never }, "u1", st);
    expect(getPhoneSetting("calendar", "u1", st).kinds).toEqual({ familyPlan: true, care: true, routines: true });
  });

  it("drops unknown voices and malformed values", () => {
    const s = normalizePhoneSettings({ voice: "Evil", alerts: { on: 3 }, offline: { on: "yes" } });
    expect(s.voice).toBe(DEFAULT_PHONE_SETTINGS.voice);
    expect(s.alerts).toEqual({ on: true });
    expect(s.offline.on).toBe(true);
  });

  it("uses the bound account and notifies subscribers", () => {
    const fn = vi.fn();
    const off = subscribePhoneSettings(fn);
    bindPhoneSettingsAccount("bound");
    expect(fn).toHaveBeenCalled();
    off();
    bindPhoneSettingsAccount(null);
  });

  it("quiet hours are the Gentle reminders' own, wrapping midnight", () => {
    const s = { quietStart: 21, quietEnd: 7 };
    expect(inQuietHours(new Date(2026, 0, 1, 22, 0), s)).toBe(true);
    expect(inQuietHours(new Date(2026, 0, 1, 6, 59), s)).toBe(true);
    expect(inQuietHours(new Date(2026, 0, 1, 12, 0), s)).toBe(false);
  });

  it("D2: a phone surface shows the neutral label unless the name was chosen", () => {
    const s = normalizePhoneSettings({});
    expect(phoneSurfaceName("lockScreen", "Dylan", "Tonight", s)).toBe("Tonight");
    expect(phoneSurfaceName("lockScreen", "Dylan", "Tonight", normalizePhoneSettings({ lockScreen: { on: true, showChildName: true } }))).toBe("Dylan");
  });

  it("health and watch are honest not-yet states", () => {
    expect(phoneCapabilityStatus("health")).toBe("not-yet");
    expect(phoneCapabilityStatus("watch")).toBe("not-yet");
    expect(phoneCapabilityStatus("car")).toBe("not-yet");
  });

  it("is a registered account device key", () => {
    expect(ACCOUNT_DEVICE_KEYS[PHONE_SETTINGS_KEY]).toBeTruthy();
  });
});
