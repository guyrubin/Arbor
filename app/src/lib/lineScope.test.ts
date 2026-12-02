/** H03 — the Arbor Line's prompt in the place's words, and a Knows chip that names only what the request carries. */
import { describe, expect, it } from "vitest";
import { translate } from "./i18n";
import { lineScopeFor } from "./lineScope";
import { ROUTE_IDS } from "./routes";

describe("H03 · lineScopeFor", () => {
  it("the prompt follows the place", () => {
    expect(lineScopeFor({ tab: "overview", childName: "Dylan Cohen" }).placeholderKey).toBe("companion.line.placeholder.now");
    expect(lineScopeFor({ tab: "family-plan", childName: "Dylan" }).placeholderKey).toBe("companion.line.placeholder.now");
    expect(lineScopeFor({ tab: "development", childName: "Dylan" })).toMatchObject({ placeholderKey: "companion.line.placeholder.child", vars: { name: "Dylan" } });
    expect(lineScopeFor({ tab: "practice", childName: "Dylan" }).placeholderKey).toBe("companion.line.placeholder.child");
    expect(lineScopeFor({ tab: "masterclasses", childName: "Dylan" }).placeholderKey).toBe("companion.line.placeholder.you");
    expect(lineScopeFor({ tab: "overview", childName: "Dylan", conversationShown: true }).placeholderKey).toBe("companion.line.placeholder.followup");
    // polish 2 Dec (AB-Week-D): Now › Week asks about the week.
    expect(lineScopeFor({ tab: "weekly", childName: "Dylan" })).toMatchObject({ placeholderKey: "companion.line.placeholder.week", knows: "Dylan" });
  });

  it("the Knows chip always names the child the request carries (G-EVAL gate: no Family, no You, no area)", () => {
    for (const tab of ROUTE_IDS) expect(lineScopeFor({ tab, childName: "Dylan Cohen" }).knows, tab).toBe("Dylan");
  });

  it("EN and HE words; the Hebrew carries no Latin and a long Hebrew name fits the placeholder", () => {
    for (const key of ["now", "child", "you", "followup", "week"]) {
      const k = `companion.line.placeholder.${key}`;
      expect(translate("en", k)).not.toBe(k);
      expect(translate("he", k).replace(/\{name\}/g, "")).not.toMatch(/[A-Za-z]/);
    }
    expect(translate("he", "companion.line.placeholder.child", { name: "אלכסנדרה-רוז" })).toBe("לשאול או לשמור משהו על אלכסנדרה-רוז…");
    expect(translate("en", "companion.line.knows", { scope: "Dylan" })).toBe("Knows: Dylan");
    expect(translate("he", "companion.line.knows", { scope: "דילן" })).toBe("יודע: דילן");
  });
});
