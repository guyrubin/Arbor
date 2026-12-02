import { describe, expect, it } from "vitest";
import { AREA_COPY } from "./areaCopy";
import { AREA_AI, AREA_DEFINITION, AREA_LISTEN_FOR, AREA_OTHERS, OLDER_ACTIVITIES, SUB_AREA_NAME } from "../../content/areaContent";
import { DOMAIN_IDS, domainDef } from "../../lib/domains/registry";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

/* H17 · H37 — the area page's words: English and Hebrew travel together, every
   Hebrew line is Hebrew, nothing is a score or a verdict. */

type Leaf = { path: string; value: string };
const sample = (fn: (...a: string[]) => string) => fn(...Array.from({ length: fn.length }, (_, i) => (i === 0 ? "X" : "2")));
function leaves(node: unknown, path = ""): Leaf[] {
  if (typeof node === "string") return [{ path, value: node }];
  if (typeof node === "function") return [{ path, value: sample(node as (...a: string[]) => string) }];
  if (Array.isArray(node)) return node.flatMap((v, i) => leaves(v, `${path}[${i}]`));
  if (node && typeof node === "object") return Object.entries(node).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}
const shape = (node: unknown): unknown =>
  typeof node === "function" ? `fn${(node as () => unknown).length}` : Array.isArray(node) ? node.map(shape)
    : node && typeof node === "object" ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, shape(v)])) : typeof node;

describe("H17 · area page copy", () => {
  it("English and Hebrew have the same shape", () => {
    expect(shape(AREA_COPY.he)).toEqual(shape(AREA_COPY.en));
  });
  it("every Hebrew string is Hebrew (names and digits aside)", () => {
    for (const { path, value } of leaves(AREA_COPY.he)) {
      if (!value.replace(/X|\d|[·\s.,:;↓–]/g, "")) continue;
      expect(value, path).toMatch(/[֐-׿]/);
      expect(value.replace(/X/g, ""), path).not.toMatch(/[A-Za-z]/);
    }
  });
  it("no score, percent or verdict, in either language", () => {
    for (const lang of ["en", "he"] as const) for (const { path, value } of leaves(AREA_COPY[lang])) {
      expect(value, `${lang}.${path}`).not.toMatch(/%|\bscore\b|ציון|\bbehind\b|delay|עיכוב/i);
      expect(verdictTextTokens([value]), `${lang}.${path}`).toBe(0);
    }
  });
  it("the board's own words: the six lanes, the three offers, the four taps", () => {
    expect(Object.values(AREA_COPY.en.lane)).toEqual(["1 · Notice", "2 · Do today", "3 · Play it", "4 · Program", "5 · Arbor’s AI here", "6 · With others"]);
    expect([AREA_COPY.en.heard.keep, AREA_COPY.en.heard.another, AREA_COPY.en.heard.notThis]).toEqual(["Keep here", "Another area", "Not this"]);
    expect([AREA_COPY.en.tried.did, AREA_COPY.en.tried.easier, AREA_COPY.en.tried.same, AREA_COPY.en.tried.harder]).toEqual(["Did it", "Easier", "Same", "Harder"]);
    expect(AREA_COPY.en.program.noneLine("6")).toBe("6 practices in this area, offered one at a time.");
  });
});

describe("H17 · area content over the registry", () => {
  it("names all 42 sub-areas and every area's lanes, in both languages", () => {
    const subs = DOMAIN_IDS.flatMap((d) => domainDef(d).subAreas);
    expect(subs).toHaveLength(42);
    for (const id of subs) expect(SUB_AREA_NAME[id]?.he, id).toMatch(/[֐-׿]/);
    for (const d of DOMAIN_IDS) {
      expect(AREA_DEFINITION[d].he).toMatch(/[֐-׿]/);
      expect(AREA_AI[d].length).toBeGreaterThan(0);
      for (const x of AREA_AI[d]) expect(x.text.he).toMatch(/[֐-׿]/);
      expect(AREA_OTHERS[d].button.he).toMatch(/[֐-׿]/);
      for (const band of ["6-8", "9-12"] as const) expect(AREA_LISTEN_FOR[d][band]).toHaveLength(3);
    }
  });
  it("no content line is a verdict, a percent or a diagnosis word", () => {
    const all = [...leaves(AREA_DEFINITION), ...leaves(SUB_AREA_NAME), ...leaves(AREA_AI), ...leaves(AREA_OTHERS), ...leaves(AREA_LISTEN_FOR), ...leaves(OLDER_ACTIVITIES)];
    for (const { path, value } of all) {
      expect(verdictTextTokens([value]), path).toBe(0);
      expect(value, path).not.toMatch(/%|\bscore\b|ציון|diagnos|אבחון|disorder|הפרעה/i);
    }
  });
});
