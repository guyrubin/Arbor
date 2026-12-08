import { describe, expect, it } from "vitest";
import { AI_WAIT_COPY } from "./aiWaitCopy";

const shape = (v: unknown): unknown => (typeof v === "function" ? `fn${(v as () => unknown).length}` : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);
const strings = (v: unknown): string[] => typeof v === "string" ? [v] : typeof v === "function" ? [String((v as (...a: number[]) => string)(6, 2, 15))] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];

describe("V15 UX-05 — AI wait copy (EN + HE)", () => {
  it("both languages carry the same keys", () => {
    expect(shape(AI_WAIT_COPY.he)).toEqual(shape(AI_WAIT_COPY.en));
  });
  it("plain words: no error codes, no infrastructure, no blame", () => {
    for (const lang of ["en", "he"] as const) {
      for (const s of strings(AI_WAIT_COPY[lang])) {
        expect(s, s).not.toMatch(/\b(error|504|500|timeout|provider|server|vertex|api|exception)\b/i);
        expect(s.trim()).not.toBe("");
      }
    }
  });
  it("Hebrew is Hebrew, addressed in the plural", () => {
    for (const s of strings(AI_WAIT_COPY.he)) expect(s).toMatch(/[֐-׿]/);
    expect(AI_WAIT_COPY.he.failed.retry).toBe("נסו שוב");
  });
  it("the meter states elapsed, the usual time and the bound", () => {
    expect(AI_WAIT_COPY.en.slow.meter(6, 2, 15)).toBe("6 s so far · usually about 2 s · Arbor stops waiting at 15 s");
    expect(AI_WAIT_COPY.he.slow.meter(6, 2, 15)).toContain("15");
  });
  it("the timeout says the parent's words are fine and are still here", () => {
    expect(AI_WAIT_COPY.en.failed.timeout.body).toMatch(/not your words/);
    expect(AI_WAIT_COPY.en.failed.kept).toMatch(/still here/);
  });
});
