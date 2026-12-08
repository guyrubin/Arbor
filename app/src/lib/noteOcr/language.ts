/**
 * H05 (ADR 0008): which trained languages the on-device reader starts with,
 * and when it reads again with Hebrew. English and Hebrew only (no Dutch:
 * Guy, 8 Dec 2026). Pure.
 */
export type OcrLangs = "eng" | "heb+eng";

/** A Hebrew interface starts with both; an English one starts with English. */
export const firstPassLangs = (uiLang: "en" | "he"): OcrLangs => (uiLang === "he" ? "heb+eng" : "eng");

const HEBREW = /[֐-׿]/g;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/gu;

/** Share of characters (non-space) that are not letters, digits or common punctuation. */
export function garbageRatio(text: string): number {
  const chars = [...text.replace(/\s+/g, "")];
  if (!chars.length) return 1;
  const ok = chars.filter((ch) => /[\p{L}\p{N}.,:;!?'"()\-/@&%+#[\]–—’‘“”״׳]/u.test(ch)).length;
  return 1 - ok / chars.length;
}

/** Share of letters/digits that are Hebrew. */
export function hebrewRatio(text: string): number {
  const all = (text.match(LETTER_OR_DIGIT) || []).length;
  return all ? (text.match(HEBREW) || []).length / all : 0;
}

/**
 * After an English-only pass: read again with Hebrew when the result looks
 * like a Hebrew page read as Latin (much noise, or very few words), or when
 * Hebrew letters appeared anyway.
 */
export function needsHebrewPass(text: string, confidence: number): boolean {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]{2,}/u.test(w)).length;
  return hebrewRatio(text) > 0.05 || garbageRatio(text) > 0.25 || (confidence < 55 && words < 40) || words === 0;
}
