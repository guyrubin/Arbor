/**
 * V15 VS-01 guard — the V15 surfaces paint with tokens only.
 *
 * Reads the source of the V15 pieces and fails on a raw colour (a hex, rgb()/
 * rgba() or hsl()/hsla() literal) anywhere outside a `var(--…)` token. A
 * literal used as a var() fallback (`var(--arbor-on-accent, #fff)`) is inside
 * the token and allowed. Scope:
 *   - AreaRecord.tsx, and the `.ar-record*` / `.ar-nomatch` rules of areaPage.css;
 *   - RoutineRunBoard's current block (`routine-run-current` … `</section>`);
 *   - ProgramRunNow.tsx; ProgramJourney.tsx and programJourney.css (V15 B3);
 *   - LeafSource's ask button (`leaf-ask`) and the `.pr-act` rules it wears;
 *   - the Family coordination board (FamilyBoard.tsx, familyBoard.css).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(dir, rel), "utf8");

/** Removes every var(--…) call, nested fallbacks included. */
function dropVars(src: string): string {
  let out = "";
  for (let i = 0; i < src.length; i++) {
    if (src.startsWith("var(", i)) {
      let depth = 0;
      for (; i < src.length; i++) {
        if (src[i] === "(") depth++;
        else if (src[i] === ")" && --depth === 0) break;
      }
      continue;
    }
    out += src[i];
  }
  return out;
}
const dropComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const RAW = /(?<![\w&$])#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{1,5})?\b|\b(?:rgba?|hsla?)\(/g;
const rawColours = (src: string) => dropVars(dropComments(src)).match(RAW) ?? [];

/** The CSS rules (innermost `selector { … }`) whose selector matches. */
function rules(css: string, selector: RegExp): string {
  return [...dropComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => selector.test(m[1]))
    .map((m) => `${m[1].trim()} { ${m[2].trim()} }`)
    .join("\n");
}
function slice(src: string, from: string, to: string): string {
  const start = src.indexOf(from);
  expect(start, `marker ${from}`).toBeGreaterThanOrEqual(0);
  const end = src.indexOf(to, start);
  expect(end, `marker ${to}`).toBeGreaterThan(start);
  return src.slice(start, end + to.length);
}

const leaf = read("companion/portrait/LeafSource.tsx");
const askAt = leaf.indexOf('data-testid="leaf-ask"');
const SCOPE: Record<string, string> = {
  "areas/AreaRecord.tsx": read("areas/AreaRecord.tsx"),
  "areas/areaPage.css (.ar-record*, .ar-nomatch)": rules(read("areas/areaPage.css"), /\.ar-(record|nomatch)/),
  "plans/RoutineRunBoard.tsx (current block)": slice(read("plans/RoutineRunBoard.tsx"), 'data-testid="routine-run-current"', "</section>"),
  "program/ProgramRunNow.tsx": read("program/ProgramRunNow.tsx"),
  // V15 B3: the program journey (stage map, inspector, its stylesheet).
  "program/ProgramJourney.tsx": read("program/ProgramJourney.tsx"),
  "program/programJourney.css": read("program/programJourney.css"),
  "companion/portrait/LeafSource.tsx (ask button)": leaf.slice(leaf.lastIndexOf("<button", askAt), leaf.indexOf("</button>", askAt) + 9),
  "companion/portrait/portrait.css (.pr-act)": rules(read("companion/portrait/portrait.css"), /\.pr-act(?![\w-])/),
  // V15 B4: the Family coordination board and its stylesheet.
  "familyPlan/FamilyBoard.tsx": read("familyPlan/FamilyBoard.tsx"),
  "familyPlan/familyBoard.css": read("familyPlan/familyBoard.css"),
};

describe("V15 VS-01 · tokens only on the V15 surfaces", () => {
  it("every scoped source is found and non-empty", () => {
    for (const [name, src] of Object.entries(SCOPE)) expect(src.length, name).toBeGreaterThan(40);
    expect(askAt).toBeGreaterThan(0);
  });
  for (const [name, src] of Object.entries(SCOPE)) {
    it(`${name}: no raw hex, rgb() or hsl() outside var(--…)`, () => {
      expect(rawColours(src)).toEqual([]);
    });
  }
  it("the detector catches what it must and spares fallbacks", () => {
    expect(rawColours("a { color: #fff; background: rgba(0,0,0,.2); fill: hsl(1 2% 3%); }")).toEqual(["#fff", "rgba(", "hsl("]);
    expect(rawColours("a { color: var(--arbor-on-accent, #fff); box-shadow: var(--x, var(--y, rgb(1,2,3))); }")).toEqual([]);
    expect(rawColours('<a href="#/practice?routine=bedtime">&#x27;</a>')).toEqual([]);
  });
});
