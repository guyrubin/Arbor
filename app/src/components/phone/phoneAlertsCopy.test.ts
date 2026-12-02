/**
 * H29 — the phone-alert line never promises what this phone cannot get.
 */
import { describe, expect, it } from "vitest";
import { phoneAlertsCopy, phoneAlertsState, type PhoneAlertsInputs } from "./phoneAlertsCopy";

const base: PhoneAlertsInputs = { on: true, support: "ok", permission: "default", serverEnabled: true };

describe("phoneAlertsState", () => {
  it("off wins; then native; then anything that cannot deliver", () => {
    expect(phoneAlertsState({ ...base, on: false })).toBe("off");
    expect(phoneAlertsState({ ...base, support: "native-pending" })).toBe("native");
    expect(phoneAlertsState({ ...base, support: "no-vapid" })).toBe("unavailable");
    expect(phoneAlertsState({ ...base, support: "unsupported" })).toBe("unavailable");
    expect(phoneAlertsState({ ...base, serverEnabled: false })).toBe("unavailable");
    expect(phoneAlertsState({ ...base, permission: "unsupported" })).toBe("unavailable");
  });

  it("deliverable: blocked, ask (the only state with a button), on", () => {
    expect(phoneAlertsState({ ...base, permission: "denied" })).toBe("blocked");
    expect(phoneAlertsState({ ...base, permission: "default" })).toBe("ask");
    expect(phoneAlertsState({ ...base, permission: "granted" })).toBe("on");
    // While the server's answer is unknown the phone's own state shows.
    expect(phoneAlertsState({ ...base, serverEnabled: null, permission: "granted" })).toBe("on");
  });
});

describe("the words", () => {
  it("EN and HE have every line; the states that cannot deliver say reminders stay in Arbor", () => {
    for (const lang of ["en", "he"] as const) {
      const c = phoneAlertsCopy[lang];
      for (const s of ["off", "native", "unavailable", "blocked", "ask"] as const) expect(c.line[s].length).toBeGreaterThan(20);
      expect(c.onLine("21:00", "08:00")).toContain("21:00");
      expect(c.onLine("21:00", "08:00")).toContain("08:00");
      expect(c.allow.length).toBeGreaterThan(3);
    }
    for (const s of ["off", "native", "unavailable", "blocked"] as const) {
      expect(phoneAlertsCopy.en.line[s]).toMatch(/reminders show (here|in Arbor)/);
    }
  });

  it("the on line states the rules: two a day, quiet hours, no name", () => {
    const on = phoneAlertsCopy.en.onLine("21:00", "08:00");
    expect(on).toMatch(/at most two a day/);
    expect(on).toMatch(/never a child’s name/);
  });
});
