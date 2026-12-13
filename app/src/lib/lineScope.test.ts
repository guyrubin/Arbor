/** H03 — the Arbor Line's prompt in the place's words, and a Knows chip that names only what the request carries. */
import { describe, expect, it } from "vitest";
import { translate } from "./i18n";
import { LINE_KNOWS_NAMES_PLACE, linePhonePlaceholder, lineScopeFor, publishLineArea, readLineArea } from "./lineScope";
import { LINE_COPY, lineCopy } from "../components/line/lineCopy";
import { ROUTE_IDS } from "./routes";

describe("H03 · lineScopeFor", () => {
  it("the prompt follows the place", () => {
    expect(lineScopeFor({ tab: "overview", childName: "Dylan Cohen" }).placeholderKey).toBe("companion.line.placeholder.now");
    // S2 (AB-Family-D / AB-Family-Week): Family asks in its own words, by view.
    expect(lineScopeFor({ tab: "family-plan", childName: "Dylan" }).placeholderKey).toBe("line:placeholder.family");
    expect(lineScopeFor({ tab: "family-plan", childName: "Dylan", familyView: "weeks" }).placeholderKey).toBe("line:placeholder.family.weeks");
    expect(lineScopeFor({ tab: "development", childName: "Dylan" })).toMatchObject({ placeholderKey: "companion.line.placeholder.child", vars: { name: "Dylan" } });
    // S2 (AB-Together-D): each Together tab has its own prompt.
    expect(lineScopeFor({ tab: "practice", childName: "Dylan" }).placeholderKey).toBe("line:placeholder.together.practice");
    expect(lineScopeFor({ tab: "daily-play", childName: "Dylan" }).placeholderKey).toBe("line:placeholder.together.daily-play");
    expect(lineScopeFor({ tab: "stories", childName: "Dylan" }).placeholderKey).toBe("line:placeholder.together.stories");
    expect(lineScopeFor({ tab: "programs", childName: "Dylan" }).placeholderKey).toBe("line:placeholder.together.programs");
    // DS 2030 (AB-Care-D): Care's landing asks about the visit; the chip still claims only the child.
    expect(lineScopeFor({ tab: "consult", childName: "Dylan" })).toMatchObject({ placeholderKey: "line:placeholder.care", knows: "Dylan", place: null });
    expect(linePhonePlaceholder("line:placeholder.care")).toBe("line:placeholder.care.phone");
    // S2 (B-Portrait-D, AB-Child-D): the open area on Portrait and Milestones; Moments asks about a moment.
    expect(lineScopeFor({ tab: "development", childName: "Dylan", area: "talking" })).toMatchObject({ placeholderKey: "line:placeholder.child.area", vars: { area: "talking" } });
    expect(lineScopeFor({ tab: "milestones", childName: "Dylan", area: "moving" }).placeholderKey).toBe("line:placeholder.child.area");
    expect(lineScopeFor({ tab: "timeline", childName: "Dylan", area: "talking" }).placeholderKey).toBe("line:placeholder.moments");
    expect(lineScopeFor({ tab: "masterclasses", childName: "Dylan" }).placeholderKey).toBe("companion.line.placeholder.you");
    expect(lineScopeFor({ tab: "overview", childName: "Dylan", conversationShown: true }).placeholderKey).toBe("companion.line.placeholder.followup");
    // polish 2 Dec (AB-Week-D): Now › Week asks about the week.
    expect(lineScopeFor({ tab: "weekly", childName: "Dylan" })).toMatchObject({ placeholderKey: "companion.line.placeholder.week", knows: "Dylan" });
  });

  it("the Knows chip always names the child the request carries (G-EVAL gate: no Family, no You, no area)", () => {
    // Critic S2-C1-03: /chat sends the child and the topicId only, so no area or place word
    // joins the chip until the request carries it (Guy's decision).
    expect(LINE_KNOWS_NAMES_PLACE).toBe(false);
    for (const tab of ROUTE_IDS) {
      expect(lineScopeFor({ tab, childName: "Dylan Cohen" }).knows, tab).toBe("Dylan");
      expect(lineScopeFor({ tab, childName: "Dylan Cohen", area: "talking", familyView: "weeks" }).knows, tab).toBe("Dylan");
    }
  });

  it("S2: the scope records where the parent asks from (for the chip once /chat carries it); an active question wins; For you and Now add nothing", () => {
    expect(lineScopeFor({ tab: "development", childName: "Dylan", area: "talking" }).place).toEqual({ kind: "area", area: "talking" });
    expect(lineScopeFor({ tab: "development", childName: "Dylan" }).place).toEqual({ kind: "place", place: "child" });
    expect(lineScopeFor({ tab: "timeline", childName: "Dylan" }).place).toEqual({ kind: "place", place: "child" });
    expect(lineScopeFor({ tab: "practice", childName: "Dylan" }).place).toEqual({ kind: "place", place: "together" });
    expect(lineScopeFor({ tab: "family-plan", childName: "Dylan" }).place).toEqual({ kind: "place", place: "family" });
    expect(lineScopeFor({ tab: "masterclasses", childName: "Dylan" }).place).toBeNull();
    expect(lineScopeFor({ tab: "overview", childName: "Dylan" }).place).toBeNull();
    const withQuestion = lineScopeFor({ tab: "development", childName: "Dylan", area: "talking", topicTitle: "Bedtime" });
    expect(withQuestion).toMatchObject({ topic: "Bedtime", place: null });
    // No child, no scope words.
    expect(lineScopeFor({ tab: "development", area: "talking" }).place).toBeNull();
  });

  it("S2: the page publishes its open area; the Line forgets it when the page leaves", () => {
    publishLineArea("feelings");
    expect(readLineArea()).toBe("feelings");
    publishLineArea(null);
    expect(readLineArea()).toBeNull();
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

  it("S2: every Line word exists in both languages; Hebrew carries no Latin; no digit, score or verdict word", () => {
    expect(Object.keys(LINE_COPY.he).sort()).toEqual(Object.keys(LINE_COPY.en).sort());
    for (const lang of ["en", "he"] as const) for (const [k, v] of Object.entries(LINE_COPY[lang])) {
      expect(v.trim(), `${lang}:${k}`).not.toBe("");
      expect(v, `${lang}:${k}`).not.toMatch(/\d|%|score|percent|behind|ahead|delay|normal|on track|ציון|אחוז|מאחר|עיכוב|תקין/i);
      if (lang === "he") expect(v.replace(/\{\w+\}/g, ""), k).not.toMatch(/[A-Za-z]/);
    }
    expect(lineCopy("en", "placeholder.child.area", { area: "Talking" })).toBe("Ask about Talking, or keep something you saw");
    expect(lineCopy("en", "suggest.area", { area: "Talking" })).toBe("A moment for Talking");
    expect(lineCopy("en", "kept.area", { area: "Talking" })).toBe("Kept on Talking");
    expect(lineCopy("he", "kept.area", { area: "דיבור" })).toBe("נשמר בתחום דיבור");
  });
});

describe("S2 · SHELL-05: the phone's short prompts (critic S2-C1-02)", () => {
  const LONG = Object.keys(LINE_COPY.en).filter((k) => k.startsWith("placeholder.") && !k.endsWith(".phone"));
  it("every place prompt has a phone form in English and Hebrew; the week too", () => {
    for (const k of LONG) {
      expect(linePhonePlaceholder(`line:${k}` as never)).toBe(`line:${k}.phone`);
      for (const lang of ["en", "he"] as const) expect(LINE_COPY[lang][`${k}.phone` as keyof typeof LINE_COPY.en]).toBeTruthy();
    }
    expect(linePhonePlaceholder("companion.line.placeholder.week")).toBe("line:placeholder.week.phone");
    // Already short (the board's own phone line): unchanged.
    expect(linePhonePlaceholder("companion.line.placeholder.now")).toBe("companion.line.placeholder.now");
    expect(linePhonePlaceholder("line:placeholder.family.phone")).toBe("line:placeholder.family.phone");
  });
  it.each(["en", "he"] as const)("%s: each phone prompt fits the 390 px bar (≤ 26 characters with the longest area); Hebrew has no Latin", (lang) => {
    for (const k of Object.keys(LINE_COPY[lang]).filter((key) => key.endsWith(".phone"))) {
      const words = lineCopy(lang, k as never, { area: translate(lang, "elev.domains.thinking.short") });
      expect(words.length, `${lang} ${k}: ${words}`).toBeLessThanOrEqual(26);
      if (lang === "he") expect(words).not.toMatch(/[A-Za-z]/);
    }
  });
});
