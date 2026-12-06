/**
 * S13 / A2-08 (gap HEBREW-03) — in Hebrew the product is "ארבור", never Latin "Arbor".
 *
 * DS-Words writes the Hebrew names as "השורה של ארבור", "התשובה של ארבור" and "ארבור פלוס".
 * A Latin "Arbor" inside a Hebrew string is also a bidi bug: a line that starts with it
 * resolves LTR under dir="auto" and its full stop moves to the wrong end. A prefix letter
 * joins the Hebrew name directly ("בארבור", "לארבור", "שארבור"), with no maqaf.
 *
 * Two checks:
 *  1. Every value of the Hebrew UI dictionary (`he` in i18n.ts, which also carries the
 *     elevation and companion dictionaries) is free of Latin "Arbor".
 *  2. Every string literal in non-test source under src/ (plus the generated-page sources
 *     and the push worker that ship Hebrew copy) that contains a Hebrew letter is free of
 *     Latin "Arbor". Comments and regular-expression literals are not copy and are skipped.
 *
 * English strings, identifiers (ArborMascot, askArbor), URLs, logos and legal names are
 * untouched: the rule only fires on a literal that also holds Hebrew letters.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { he } from "./i18n";

const APP = path.resolve(__dirname, "../..");
const SRC = path.join(APP, "src");
/** Outside src/ but shipped to Hebrew readers: generated HE landing pages and the push worker. */
const EXTRA = ["scripts/build-plan-landing.ts", "public/firebase-messaging-sw.js"];

const HEBREW = /[א-ת]/;
/**
 * Latin "Arbor" set in Hebrew text: the nearest letter on either side, within four
 * non-letter characters on the same line ("ב-Arbor", "Arbor · הערב", RLM + "Arbor מאיר"),
 * is Hebrew. An English sentence inside a literal that also quotes Hebrew (a model prompt
 * with Hebrew examples, a bilingual page title "… · Guides | Arbor") stays out of scope.
 */
const HEBREW_BEFORE = /[א-ת][^\p{L}\n]{0,4}$/u;
const HEBREW_AFTER = /^[^\p{L}\n]{0,4}[א-ת]/u;
function latinNameInHebrew(text: string): boolean {
  for (const m of text.matchAll(/(?<![A-Za-z])Arbor(?![A-Za-z])/g)) {
    const before = text.slice(Math.max(0, m.index - 5), m.index);
    const after = text.slice(m.index + 5, m.index + 10);
    if (HEBREW_BEFORE.test(before) || HEBREW_AFTER.test(after)) return true;
  }
  return false;
}

/**
 * Literals that must keep the Latin mark, each with its reason. Key: "<file relative to app/>|<literal excerpt>".
 * Add one only where the Latin mark itself is the content (a named sub-product, a domain name, a store listing name).
 */
const ALLOW: Record<string, string> = {
  // "Arbor Vision" is a named sub-product, pinned Latin by todayNarrativeCopy.test.ts (b).
  "src/lib/i18n.ts|מ־Arbor Vision": "named sub-product mark",
};
/** Hebrew dictionary keys whose value keeps the Latin mark, for the same reason as ALLOW. */
const ALLOW_KEYS = new Set(["consult.visionNote.title"]);

function walk(dir: string, out: string[] = []): string[] {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(f) && !/\.test\./.test(f)) out.push(p);
  }
  return out;
}

/** Strips comments; keeps string and template literals; returns the literals with their line. */
function hebrewLiteralsWithLatinName(src: string): { line: number; text: string }[] {
  const hits: { line: number; text: string }[] = [];
  let i = 0;
  let line = 1;
  let prevSignificant = "";
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      line += src.slice(i, stop).split("\n").length - 1;
      i = stop;
      continue;
    }
    // A regular-expression literal starts where an operand is expected.
    if (c === "/" && (prevSignificant === "" || /[(,=:[!&|?{};+\-*%<>~^]/.test(prevSignificant))) {
      let j = i + 1;
      let inClass = false;
      while (j < n && src[j] !== "\n") {
        if (src[j] === "\\") { j += 2; continue; }
        if (src[j] === "[") inClass = true;
        else if (src[j] === "]") inClass = false;
        else if (src[j] === "/" && !inClass) break;
        j++;
      }
      if (src[j] === "/") { i = j + 1; while (i < n && /[a-z]/.test(src[i])) i++; prevSignificant = "/"; continue; }
    }
    if (c === '"' || c === "'" || c === "`") {
      const startLine = line;
      let j = i + 1;
      let depth = 0;
      while (j < n) {
        const d = src[j];
        if (d === "\\") { j += 2; continue; }
        if (d === "\n") line++;
        if (c === "`" && d === "$" && src[j + 1] === "{") { depth++; j += 2; continue; }
        if (c === "`" && depth > 0 && d === "}") { depth--; j++; continue; }
        if (d === c && depth === 0) break;
        if (c !== "`" && d === "\n") break;
        j++;
      }
      const text = src.slice(i + 1, j);
      if (HEBREW.test(text) && latinNameInHebrew(text)) hits.push({ line: startLine, text });
      i = j + 1;
      prevSignificant = "a";
      continue;
    }
    if (!/\s/.test(c)) prevSignificant = c;
    i++;
  }
  return hits;
}

describe("Hebrew copy names the product ארבור, not Latin Arbor (HEBREW-03)", () => {
  it("no value of the Hebrew UI dictionary contains Latin 'Arbor'", () => {
    const values = Object.entries(he);
    expect(values.length).toBeGreaterThan(1000);
    const bad = values.filter(([k, v]) => !ALLOW_KEYS.has(k) && latinNameInHebrew(v)).map(([k, v]) => `${k}: ${v}`);
    expect(bad).toEqual([]);
  });

  it("no Hebrew string literal in shipped source contains Latin 'Arbor'", () => {
    const files = [...walk(SRC), ...EXTRA.map((f) => path.join(APP, f))];
    expect(files.length).toBeGreaterThan(200);
    const bad: string[] = [];
    for (const f of files) {
      const rel = path.relative(APP, f);
      for (const h of hebrewLiteralsWithLatinName(fs.readFileSync(f, "utf8"))) {
        const allowed = Object.keys(ALLOW).some((k) => k.startsWith(`${rel}|`) && h.text.includes(k.slice(rel.length + 1)));
        if (!allowed) bad.push(`${rel}:${h.line}: ${h.text.slice(0, 80)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("negative control: the pre-fix strings trip the scan; English, identifiers, comments and regexes do not", () => {
    const trips = [
      'const a = { t: "Arbor יכול להפוך את היום לסיפור." };',
      "const b = `נשאר ב-Arbor: ${name}`;",
      "const c = '\u200fArbor מאיר';",
      'const g = { tonight: "Arbor · הערב" };',
    ];
    for (const s of trips) expect(hebrewLiteralsWithLatinName(s)).toHaveLength(1);
    const clean = [
      'const d = { en: "Open Arbor", he: "פתחו את ארבור" };',
      "// ארבור is Arbor in Hebrew",
      "/* Arbor הוא */ const e = 1;",
      "const re = /Arbor משפחתי|ארבור משפחתי/;",
      'const f = { askArbor: "לשאול את ארבור על זה", g: ArborMascot };',
      "const p = `You are Arbor, a coach. Example in Hebrew: \"מה עזר היום?\"`;",
      'const t = "מדריכים לרגעים קשים · Guides for hard moments | Arbor";',
    ];
    for (const s of clean) expect(hebrewLiteralsWithLatinName(s)).toEqual([]);
  });
});
