/**
 * A2-03 review (H) — the Hebrew the speech surface reads TO the child. A Hebrew prompt is read
 * aloud to a child of either gender, so the Express set speaks in the plural throughout ("ספרו
 * לי", "הייתם") and a story starter narrates as "we": no singular second person, no gendered
 * "I". The category questions are idiomatic and agree with what they ask about ("איזה מאלה הוא
 * פרי?", "איזו מאלה היא חיה?"), never the calque "מה מאלה זה…".
 */
import { describe, expect, it } from "vitest";
import { CATEGORY_ROUNDS, EXPRESS_PROMPTS } from "./playContent";

const HE_WORD = (w: string) => new RegExp(`(?<![\\u05D0-\\u05EA])${w}(?![\\u05D0-\\u05EA])`);

/** Singular second-person forms (either gender) and gendered first-person adjectives. */
const SINGULAR_YOU = ["לך", "לכי", "אתה", "את", "היית", "היה לך", "ספר", "ספרי", "תספר", "תספרי", "תגיד", "תגידי", "שלך", "איתך", "אותך"];
const GENDERED_I = ["התעוררתי קטן", "התעוררתי קטנה", "הייתי קטן", "הייתי קטנה"];

describe("A2-03 review (H) · Hebrew read to the child", () => {
  it("every Express prompt speaks to the child in the plural, never singular you, never a gendered I", () => {
    for (const p of EXPRESS_PROMPTS) {
      for (const w of SINGULAR_YOU) expect(HE_WORD(w).test(p.promptHe), `${p.id}: «${w}»`).toBe(false);
      for (const w of GENDERED_I) expect(p.promptHe, p.id).not.toContain(w);
    }
    // The set is consistent: a prompt that addresses the child does so with the plural imperative.
    const addressing = EXPRESS_PROMPTS.filter((p) => p.kind !== "story-starter");
    for (const p of addressing) expect(/ספרו|הייתם|לכם|אם חתול/.test(p.promptHe), p.id).toBe(true);
  });

  it("the category questions are idiomatic and agree with what they ask about", () => {
    const byId = Object.fromEntries(CATEGORY_ROUNDS.map((r) => [r.id, r.questionHe]));
    expect(byId["cat-fruit"]).toBe("איזה מאלה הוא פרי?");
    expect(byId["cat-animal"]).toBe("איזו מאלה היא חיה?");
    expect(byId["cat-cold"]).toBe("איזו מאלה קרה?");
    expect(byId["cat-fly"]).toBe("מי מאלה יכול לעוף?");
    for (const r of CATEGORY_ROUNDS) expect(r.questionHe, r.id).not.toMatch(/מה מאלה (?:זה|זו|זאת)\b/);
  });
});
