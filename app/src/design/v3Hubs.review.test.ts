/**
 * B-DESIGN-05 (28 Nov) — the G0/G1 review of the five V3 hubs fixed three rendered defects.
 * Source pins, so each fix holds without a sweep on disk:
 *   1. Hebrew sets no text-transform anywhere in the app (DESIGN.md RTL): the v10 kickers
 *      rendered "הערב, דבר אחד עם DYLAN" on Now.
 *   2. Now's part-of-day badge is a flat fill, not a decorative gradient.
 *   3. Together's routine rows: the step pips never cover the time (phone) and never run past
 *      the tile (1280, five steps).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8").replace(/\r\n/g, "\n");

describe("B-DESIGN-05 — V3 hub review fixes", () => {
  it("Hebrew has no upper case: one app-wide rule beats every kicker", () => {
    expect(read("index.css")).toContain('html[lang="he"] .arbor-app, html[lang="he"] .arbor-app * { text-transform: none !important; }');
  });

  it("Now's part-of-day badge takes a flat fill", () => {
    const css = read("components/companion/nowV41.css");
    const badge = css.split("\n").filter((line) => line.startsWith(".now-right-now-badge"));
    expect(badge.length).toBeGreaterThan(4);
    for (const line of badge) expect(line).not.toMatch(/gradient/);
  });

  it("Together's step pips fit the routine tile and sit on their own row on the phone", () => {
    const css = read("components/together/together.css");
    expect(css).toContain(".ds .dm-c .tg-steps i{width:12px;height:12px}");
    expect(css).toContain(".ds .dm-c .tg-steps i+i{margin-inline-start:8px}");
    expect(css).toContain(".ds .dm-pm .dm-c .tg-steps{grid-row:3;justify-self:start;padding:2px 0 0}");
    // five 12 px pips with 8 px gaps (92 px) fit the 1280 tile's 104 px text column; the
    // longest routine has five steps (lib/routines.ts).
    expect(5 * 12 + 4 * 8).toBeLessThanOrEqual(104);
  });
});

/* B-DESIGN-09 R9 — the V3 CSS ports carry tokens, never hex: their drawn lines and washes are named in
   design/ds.css (the tokens' one home), their alphas a color-mix of the token. */
describe("B-DESIGN-09 R9: no hex literal in the V3 ports", () => {
  for (const rel of ["components/together/together.css", "components/companion/now10/nowV10.css"]) {
    it(`${rel} names its colours by token`, () => {
      const css = fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8");
      expect(css.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
    });
  }
  it("every token the two ports use is defined", () => {
    const ds = fs.readFileSync(path.resolve(__dirname, "ds.css"), "utf8") + fs.readFileSync(path.resolve(__dirname, "..", "index.css"), "utf8") + fs.readFileSync(path.resolve(__dirname, "painted.css"), "utf8");
    for (const rel of ["components/together/together.css", "components/companion/now10/nowV10.css"]) {
      const css = fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8");
      const used = [...new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))];
      const local = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
      const missing = used.filter((v) => !local.has(v) && !new RegExp(`${v}\\s*:`).test(ds));
      expect(missing, rel).toEqual([]);
    }
  });
});
