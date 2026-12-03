import { describe, expect, it } from "vitest";
import { NOW_HOUR_COPY } from "./nowHourCopy";
import { verdictTextTokens } from "../../../../scripts/capture/verdict-tokens.mjs";

type Leaf = { path: string; value: string };
const sample = (fn: (...args: never[]) => string) => (fn as (...a: unknown[]) => string)(...Array.from({ length: fn.length }, (_, i) => (i === 0 ? "X" : 2)));
function leaves(node: unknown, path = ""): Leaf[] {
  if (typeof node === "string") return [{ path, value: node }];
  if (typeof node === "function") return [{ path, value: sample(node as (...args: never[]) => string) }];
  if (Array.isArray(node)) return node.flatMap((v, i) => leaves(v, `${path}[${i}]`));
  if (node && typeof node === "object") return Object.entries(node).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}
const shape = (node: unknown): unknown =>
  typeof node === "function" ? `fn${(node as (...a: unknown[]) => unknown).length}` : Array.isArray(node) ? node.map(shape)
    : node && typeof node === "object" ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, shape(v)])) : typeof node;

describe("H04 · Now by the hour copy", () => {
  it("English and Hebrew have the same shape", () => {
    expect(shape(NOW_HOUR_COPY.he)).toEqual(shape(NOW_HOUR_COPY.en));
  });
  it("every Hebrew string is written in Hebrew (names and digits aside)", () => {
    for (const { path, value } of leaves(NOW_HOUR_COPY.he)) {
      // A pure format ("X · 2") carries no words of its own.
      if (!value.replace(/X|\d|[·\s.,:;]/g, "")) continue;
      expect(value, path).toMatch(/[֐-׿]/);
      expect(value.replace(/\{name\}|X/g, ""), path).not.toMatch(/[A-Za-z]/);
    }
  });
  it("no score, percent, AI, question mark or verdict token, in either language", () => {
    for (const lang of ["en", "he"] as const) {
      for (const { path, value } of leaves(NOW_HOUR_COPY[lang])) {
        expect(value, `${lang}.${path}`).not.toMatch(/%|\?|\bAI\b|score|ציון|בינה מלאכותית/i);
        expect(verdictTextTokens([value]), `${lang}.${path}`).toBe(0);
      }
    }
  });
  it("the board's own words: the end line, the book and the greeting", () => {
    expect(NOW_HOUR_COPY.en.end(NOW_HOUR_COPY.en.endWord.evening)).toBe("That’s everything for tonight. Done things leave this list.");
    expect(NOW_HOUR_COPY.he.end(NOW_HOUR_COPY.he.endWord.evening).startsWith("זה הכול להערב.")).toBe(true);
    // The book's door is planStrings card.open ("לפתוח את הספר"); the hour copy keeps no dead keys.
    for (const dead of ["openBook", "nextStep", "line", "focusRegion", "nextAria"]) expect(Object.keys(NOW_HOUR_COPY.en)).not.toContain(dead);
    expect(NOW_HOUR_COPY.en.hello.evening).toEqual(["Good evening.", "One thing before bed."]);
    // The child line's Next reads as what to notice, never a target.
    expect(NOW_HOUR_COPY.en.next).toBe("Next to notice:");
    expect(NOW_HOUR_COPY.he.next).toBe("הדבר הבא לשים לב אליו:");
    for (const lang of ["en", "he"] as const) expect(JSON.stringify(leaves(NOW_HOUR_COPY[lang]))).not.toMatch(/should|most children|רוב הילדים|צריך/i);
  });
});
