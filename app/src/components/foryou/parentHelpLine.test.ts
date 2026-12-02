/**
 * H22 (fix) — the line "I need help" dials from For you's check-in comes from
 * Safety's directory and market order: the family region's own talk line, or
 * its emergency number when it has none. Never another country's talk line.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMERGENCY_HELPLINE_IDS, HELPLINE_DIRECTORY } from "../../safety/escalation";
import { parentHelpLine } from "./ForYouWeek";

const withMarket = (market: string | null) =>
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (k === "arbor.attribution" && market ? JSON.stringify({ market }) : null),
    setItem: () => {}, removeItem: () => {},
  });

afterEach(() => { vi.unstubAllGlobals(); });

describe("H22 · parentHelpLine", () => {
  it("Hebrew with no market: ERAN 1201, a talk line", () => {
    withMarket(null);
    expect(parentHelpLine("he")).toMatchObject({ emergency: false, entry: { id: "il_eran", number: "1201" } });
  });
  it("English with no market: the EU emergency number, flagged so the finder shows", () => {
    withMarket(null);
    expect(parentHelpLine("en")).toMatchObject({ emergency: true, entry: { id: "eu_112" } });
  });
  it("the attribution market wins over the UI language, as on Safety", () => {
    withMarket("nl");
    expect(parentHelpLine("en").entry.id).toBe("nl_113");
    withMarket("be");
    expect(parentHelpLine("he").entry.id).toBe("be_1813");
    withMarket("il");
    expect(parentHelpLine("en").entry.id).toBe("il_eran");
  });
  it("every line it returns is in the directory, and a talk line is never an emergency id", () => {
    for (const lang of ["en", "he", "nl", "nl-BE", "en-US", "fr"]) {
      withMarket(null);
      const l = parentHelpLine(lang);
      expect(HELPLINE_DIRECTORY).toContainEqual(l.entry);
      expect(EMERGENCY_HELPLINE_IDS.has(l.entry.id)).toBe(l.emergency);
    }
  });
});
