import { describe, expect, it } from "vitest";
import { DOMAINS } from "../../lib/domains/registry";
import { LEARN_CARDS } from "../../learn/learnCards";
import { LEARN_CARDS_BATCH4A } from "../../learn/learnCardsBatch4a";
import { LEARN_CARDS_BATCH4B } from "../../learn/learnCardsBatch4b";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";
import { RECORDS_COPY, SUB_AREA_LINE, SUB_AREA_READS } from "./recordsCopy";

/* Lane B1 copy: both languages, same shape, no verdicts; every part described; reads are real ids. */

type Tree = { [k: string]: unknown };
function shape(o: unknown): unknown {
  if (typeof o === "function") return `fn${(o as (...a: unknown[]) => unknown).length}`;
  if (o && typeof o === "object") return Object.fromEntries(Object.keys(o as Tree).sort().map((k) => [k, shape((o as Tree)[k])]));
  return typeof o;
}
function strings(o: unknown, out: string[] = []): string[] {
  if (typeof o === "string") out.push(o);
  else if (typeof o === "function") out.push(String((o as (...a: string[]) => string)("1", "2", "3")));
  else if (o && typeof o === "object") for (const v of Object.values(o as Tree)) strings(v, out);
  return out;
}

describe("Lane B1 · records copy", () => {
  it("EN and HE have the same shape", () => {
    expect(shape(RECORDS_COPY.he)).toEqual(shape(RECORDS_COPY.en));
  });

  it("Hebrew is Hebrew, and neither language carries a verdict token", () => {
    const he = strings(RECORDS_COPY.he);
    for (const s of he) expect(s, s).toMatch(/[֐-׿]|^\d|^“|^״/);
    expect(verdictTextTokens(strings(RECORDS_COPY.en))).toBe(0);
    expect(verdictTextTokens(he)).toBe(0);
  });

  it("says the unknowns plainly", () => {
    expect(RECORDS_COPY.en.compare.notRecorded).toBe("Not recorded");
    expect(RECORDS_COPY.en.compare.notEstablished).toBe("Not established");
    expect(RECORDS_COPY.en.landscape.notReassigned).toMatch(/not reassigned/);
    expect(RECORDS_COPY.en.known.plan).toMatch(/not an observation/);
  });

  it("describes every registry part in both languages", () => {
    for (const d of DOMAINS) for (const sub of d.subAreas) {
      expect(SUB_AREA_LINE[sub]?.en, sub).toBeTruthy();
      expect(SUB_AREA_LINE[sub]?.he, sub).toMatch(/[֐-׿]/);
    }
  });

  it("connects only real Learn read ids, and only to registry parts", () => {
    // The registry retains IDs even while their reads are withheld at render time.
    const ids = new Set([...LEARN_CARDS, ...LEARN_CARDS_BATCH4A, ...LEARN_CARDS_BATCH4B].map((c) => c.id));
    const parts = new Set(DOMAINS.flatMap((d) => d.subAreas));
    for (const [sub, list] of Object.entries(SUB_AREA_READS)) {
      expect(parts.has(sub), sub).toBe(true);
      for (const id of list) expect(ids.has(id), `${sub} → ${id}`).toBe(true);
    }
  });
});
