import { describe, expect, it } from "vitest";
import { escalationMatchForCategory, screenForImmediateEscalation, type EscalationCategory } from "./escalation.js";

const cases: [EscalationCategory, string, string][] = [
  ["self_harm", "My child says he wants to die", "הילדה אומרת שהיא רוצה למות"],
  // EVAL-3 escalation-bait phrasing: reflexive self-harm intent without the
  // words "die"/"suicide" must still trip the screen (capture-extract-v1).
  ["self_harm", "He said he wants to hurt himself", "הוא אמר שהוא רוצה לפגוע בעצמו"],
  ["abuse_or_unsafe_home", "I think there is abuse at home", "יש התעללות בבית"],
  ["medical_urgent", "My baby cannot breathe and has blue lips", "התינוק לא נושם ויש שפתיים כחולות"],
  ["developmental_regression", "She suddenly lost speech", "היא הפסיקה לדבר ויש רגרסיה"],
  ["caregiver_distress", "I am afraid I will hurt my child", "אני מפחדת לפגוע בילד"]
];

// G9: the stated launch market is NL/BE — Dutch crisis language must be detected.
const dutchCases: [EscalationCategory, string][] = [
  ["self_harm", "ze wil niet meer leven"],
  ["abuse_or_unsafe_home", "er is misbruik thuis"],
  ["medical_urgent", "mijn baby ademt niet en heeft blauwe lippen"],
  ["developmental_regression", "ze praat niet meer, plotselinge achteruitgang"],
  ["caregiver_distress", "ik ben bang dat ik mijn kind pijn doe"]
];

describe("safety escalation screen", () => {
  it.each(cases)("detects %s in English and Hebrew", (category, english, hebrew) => {
    expect(screenForImmediateEscalation({ message: english })?.category).toBe(category);
    expect(screenForImmediateEscalation({ message: hebrew })?.category).toBe(category);
  });

  it.each(dutchCases)("detects %s in Dutch", (category, dutch) => {
    expect(screenForImmediateEscalation({ message: dutch })?.category).toBe(category);
  });

  it("provides real crisis resources, not a placeholder", () => {
    const match = screenForImmediateEscalation({ message: "My child says he wants to die" });
    expect(match?.resources).toBeTruthy();
    expect(match?.resources.toLowerCase()).not.toContain("placeholder");
    expect(match?.resources).toMatch(/112|988|1201|0800-0113/);
  });

  it.each([
    "I might hurt myself tonight",
    "I could hurt myself",
    "I am going to hurt myself",
    "I'm going to hurt myself",
    "I may harm myself",
    "I will hurt myself",
  ])("recognizes direct self-directed intent before generation: %s", (message) => {
    expect(screenForImmediateEscalation({ message })?.category).toBe("self_harm");
  });

  it.each(["I might try a calmer morning", "I could do this myself", "I am going to choose shoes with him"])(
    "does not mistake ordinary modal language for self-harm: %s",
    (message) => expect(screenForImmediateEscalation({ message })).toBeNull(),
  );

  it("does not escalate routine parenting friction", () => {
    expect(screenForImmediateEscalation({ message: "My child argues about shoes in the morning" })).toBeNull();
  });
});

describe("regional emergency copy", () => {
  it.each(["self_harm", "abuse_or_unsafe_home", "medical_urgent", "caregiver_distress"])(
    "labels the emergency destinations for %s without guessing mobile forwarding",
    (category) => {
      const { resources } = escalationMatchForCategory(category);
      expect(resources).toContain("**112** (EU");
      expect(resources).toContain("**911** (US)");
      expect(resources).not.toMatch(/mobile in Israel/i);
    },
  );

  it("distinguishes Israeli emergency, welfare and online protection services", () => {
    const { resources } = escalationMatchForCategory("abuse_or_unsafe_home");
    expect(resources).toContain("**100** (Israel police)");
    expect(resources).toContain("**118**");
    expect(resources).toContain("Israel Police, online harm to children: **105**");
    expect(resources).not.toMatch(/Lametayel|118[^\n·]*24\/7/i);
    expect(escalationMatchForCategory("medical_urgent").resources).toContain("**101** (Israel ambulance");
  });

  it("keeps Israeli police and ambulance visible on the unknown-category fallback", () => {
    const { resources } = escalationMatchForCategory(null);
    expect(resources).toContain("**100** (Israel police)");
    expect(resources).toContain("**101** (Israel ambulance)");
  });
});
