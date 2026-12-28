import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOMAIN_IDS } from "../lib/domains/registry";
import { PLACE_SCENE_IDS } from "../lib/placeScenes";
import { RESPONSIVE, buildKidLegacy, legacyTokens } from "../../scripts/kid-legacy-tokens.mjs";

/** Painted home (28 Dec 2026): the parent token layer. Contrast is computed from the declared values. */
const css = readFileSync(path.join(__dirname, "painted.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const main = readFileSync(path.join(__dirname, "../main.tsx"), "utf8");
type Decls = Record<string, string>;
const declsOf = (body: string): Decls => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const bodyOf = (selector: string): string => {
  const at = css.indexOf(selector);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
};
const base = declsOf(bodyOf("html .arbor-app,\nhtml .arbor-parent"));
const ground = (id: string): Decls => ({ ...base, ...(id.startsWith("now") ? declsOf(bodyOf('[data-ground^="now"]')) : {}), ...(css.includes(`[data-ground="${id}"]`) ? declsOf(bodyOf(`[data-ground="${id}"]`)) : {}) });
const night = { ...base, ...declsOf(bodyOf("html .arbor-app .on-night")) };

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const HEX = /^#[0-9a-f]{6}$/i;
const AA = 4.5;
const read = (d: Decls, fg: string, bg: string) => {
  expect(d[fg], fg).toMatch(HEX); expect(d[bg], bg).toMatch(HEX);
  return ratio(d[fg], d[bg]);
};

describe("painted home · contrast", () => {
  it.each([...PLACE_SCENE_IDS])("%s: words on the wall and on its sheet clear 4.5:1", (id) => {
    const d = ground(id);
    for (const fg of ["--wall-ink", "--wall-soft"]) expect(read(d, fg, "--wall"), `${fg} on the wall`).toBeGreaterThanOrEqual(AA);
    expect(ratio(d["--wall-on"], d["--wall-ink"])).toBeGreaterThanOrEqual(AA);
    for (const bg of ["--arbor-paper", "--arbor-paper-elevated", "--arbor-paper-deep", "--arbor-paper-sunk"]) {
      for (const fg of ["--arbor-ink", "--arbor-ink-soft", "--arbor-muted", "--arbor-clay", "--arbor-clay-deep"]) expect(read(d, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(AA);
      for (const area of DOMAIN_IDS) expect(read(d, `--arbor-domain-${area}-ink`, bg), `${area} on ${bg}`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("every area tile and soft carries its own ink; washes carry theirs; the primary carries white", () => {
    for (const area of DOMAIN_IDS) {
      expect(read(base, `--arbor-tile-${area}-on`, `--arbor-tile-${area}`), area).toBeGreaterThanOrEqual(AA);
      expect(read(base, `--arbor-domain-${area}-ink`, `--arbor-domain-${area}-soft`), area).toBeGreaterThanOrEqual(AA);
      expect(read(base, "--arbor-ink", `--arbor-domain-${area}-soft`), area).toBeGreaterThanOrEqual(AA);
    }
    for (const w of ["peach", "lav", "pink", "sky", "green", "yellow"]) for (const k of ["wash", "soft"]) expect(read(base, `--arbor-${w}-ink`, `--arbor-${w}-${k}`), w).toBeGreaterThanOrEqual(AA);
    for (const k of ["moment", "hard", "step", "plan", "kid", "date", "note"]) expect(read(base, `--arbor-k-${k}-i`, `--arbor-k-${k}-w`), k).toBeGreaterThanOrEqual(AA);
    expect(ratio(base["--arbor-clay"], "#ffffff")).toBeGreaterThanOrEqual(AA);
    expect(ratio(base["--paint-tomato"], base["--paint-navy"])).toBeGreaterThanOrEqual(AA);
    expect(ratio(base["--paint-mist"], base["--paint-navy"])).toBeGreaterThanOrEqual(AA);
  });

  it("on navy: words and the butter primary", () => {
    for (const bg of ["--arbor-paper", "--arbor-paper-elevated"]) for (const fg of ["--arbor-ink", "--arbor-ink-soft", "--arbor-muted", "--arbor-clay"]) expect(read(night, fg, bg), fg).toBeGreaterThanOrEqual(AA);
    expect(read(night, "--arbor-on-accent", "--arbor-clay")).toBeGreaterThanOrEqual(AA);
  });
});

describe("painted home · Kids Studio is untouched", () => {
  it("kidLegacy.css is the generated reset, loaded before the paint", () => {
    expect(readFileSync(path.join(__dirname, "kidLegacy.css"), "utf8")).toBe(buildKidLegacy());
    expect(main.indexOf("./design/ds.css")).toBeLessThan(main.indexOf("./design/kidLegacy.css"));
    expect(main.indexOf("./design/kidLegacy.css")).toBeLessThan(main.indexOf("./design/painted.css"));
  });
  it("every token the paint changes is given back its original value on .arbor-play", () => {
    const { en } = legacyTokens() as { en: Map<string, string> };
    const NEW = /^--(?:paint-|wall|rail-w|arbor-tile-|r-sheet)/;
    const changed = Object.keys(base).filter((k) => !NEW.test(k));
    expect(changed.length).toBeGreaterThan(100);
    expect(changed.filter((k) => !en.has(k))).toEqual([]);
    expect(changed.filter((k) => (RESPONSIVE as Set<string>).has(k))).toEqual([]);
  });
  it("rules on shared classes exclude .arbor-play", () => {
    const shared = [...css.matchAll(/^(html[^{]*(?:h1, h2, h3|\.display-title|\.eyebrow|\.kicker|\.btn)[^{]*)\{/gm)].map((m) => m[1]);
    expect(shared.length).toBeGreaterThan(5);
    for (const s of shared) expect(s).toContain(":not(.arbor-play *)");
  });
});
