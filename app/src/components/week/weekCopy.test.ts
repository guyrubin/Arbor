import { describe, expect, it } from "vitest";
import { WEEK_COPY } from "./weekCopy";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

/* H14 — Now › Week copy: EN and HE travel together; counts, never a grade. */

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

describe("H14 · Now › Week copy", () => {
  it("English and Hebrew have the same shape", () => {
    expect(shape(WEEK_COPY.he)).toEqual(shape(WEEK_COPY.en));
  });
  it("every Hebrew string is written in Hebrew (names and digits aside)", () => {
    for (const { path, value } of leaves(WEEK_COPY.he)) {
      if (!value.replace(/X|\d|[·\s.,:;]/g, "")) continue;
      expect(value, path).toMatch(/[֐-׿]/);
      expect(value.replace(/X/g, ""), path).not.toMatch(/[A-Za-z]/);
    }
  });
  it("no score, percent, AI, question mark or verdict token, in either language", () => {
    for (const lang of ["en", "he"] as const) {
      for (const { path, value } of leaves(WEEK_COPY[lang])) {
        expect(value, `${lang}.${path}`).not.toMatch(/%|\?|\bAI\b|score|grade|ציון|בינה מלאכותית/i);
        expect(verdictTextTokens([value]), `${lang}.${path}`).toBe(0);
      }
    }
  });
  it("the board's own words", () => {
    expect(WEEK_COPY.en.needsTitle).toBe("Needs you, across Arbor");
    expect(WEEK_COPY.en.title.week).toEqual(["Your week,", "at a glance"]);
    expect(WEEK_COPY.en.briefLabel).toBe("Arbor’s summary · from your record");
    expect(WEEK_COPY.en.coverageHonest).toBe("Arbor can’t see what never reached it, and sent nothing without you.");
    expect(WEEK_COPY.en.eyebrow("Mon 16 to Sun 22 Nov")).toBe("Now › Week · Mon 16 to Sun 22 Nov");
  });
});
