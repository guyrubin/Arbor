import { describe, expect, it } from "vitest";
import { PILOT_BETA_UNTIL, PILOT_ORIGINAL_EXPIRY } from "./pilotWindow";
import { HARD_MOMENT_PILOT } from "./pilotRelease";
import { LEARN_PILOT } from "../learn/learnPilotRelease";

describe("pilot beta window (Guy, 1 Dec 2026)", () => {
  it("is three months, ending 1 Mar 2027 Israel time, after the original 3 Dec expiry", () => {
    expect(PILOT_BETA_UNTIL).toBe("2027-03-01T00:00:00.000+02:00");
    expect(Date.parse(PILOT_BETA_UNTIL)).toBeGreaterThan(Date.parse(PILOT_ORIGINAL_EXPIRY));
  });
  it("every editorial-pilot release ends on that one date and stays a real lever", () => {
    for (const release of [HARD_MOMENT_PILOT, LEARN_PILOT]) {
      expect(release.expiresAt).toBe(PILOT_BETA_UNTIL);
      expect(release.status).toBe("active");
      expect(Array.isArray(release.withdrawnIds)).toBe(true);
    }
  });
});
