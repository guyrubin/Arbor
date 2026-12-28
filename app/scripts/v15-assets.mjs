/**
 * V15 VS-02 — asset integrity for the V15 screens.
 *
 * BUILD_SPEC (Arbor 3.0 V15) puts "approved asset hashes" under Visual
 * sophistication and E07 asks for "exact approved asset hashes". This module
 * derives, from source, every static asset the V15 screens load and the icon
 * glyphs they ask for; src/v15Assets.test.ts holds them against the committed
 * manifest src/v15Assets.manifest.json.
 *
 *   node scripts/v15-assets.mjs           # print the derived manifest (no write)
 *   node scripts/v15-assets.mjs --write   # rewrite src/v15Assets.manifest.json
 *
 * Re-writing the manifest is a reviewable change: a hash moving in a diff is
 * the signal a human must look at the asset. The manifest records integrity,
 * not art approval — art approval stays a human decision (see `artApproval`).
 *
 * WHAT COUNTS AS A V15 ASSET
 *   · the Material Symbols subset font (index.html @font-face) and its glyph list;
 *   · the self-hosted text faces (src/textFonts.css) of every family named by a
 *     --font-* token the V15 screens' stylesheets use (src/index.css declarations);
 *   · any image/icon file a V15 scope or its stylesheets reference (none today:
 *     a new one fails the guard until it is hashed here).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const APP = path.join(here, "..");
export const MANIFEST = path.join(APP, "src", "v15Assets.manifest.json");
export const ICON_LIST = "public/fonts/material-symbols-rounded-subset.icons.txt";

/**
 * The V15 screens. `testid` narrows a scope to one JSX element (the RoutineRunBoard
 * current block, the LeafSource ask button, the AreaPage NoMatch block and the
 * WorriedLine it renders); no testid = the whole file.
 */
export const V15_SCOPES = [
  { file: "src/components/areas/AreaRecord.tsx" },
  { file: "src/components/plans/RoutineRunBoard.tsx", testid: "routine-run-current" },
  { file: "src/components/program/ProgramRunNow.tsx" },
  { file: "src/components/plans/v10/ChallengeRunNow.tsx" },
  { file: "src/components/companion/portrait/LeafSource.tsx", testid: "leaf-ask" },
  { file: "src/components/areas/AreaPage.tsx", testid: "area-no-match" },
  { file: "src/components/companion/portrait/AreaPanel.tsx", testid: "portrait-worried" },
];

/** Stylesheets the V15 scopes load. */
export const V15_CSS = [
  "src/components/areas/areaPage.css",
  "src/components/companion/portrait/portrait.css",
  "src/components/plans/v10/plans.css",
];

const read = (rel) => readFileSync(path.join(APP, rel), "utf8");
export const sha256 = (rel) => createHash("sha256").update(readFileSync(path.join(APP, rel))).digest("hex");

/** The source of the JSX element carrying data-testid=`testid`: from its opening
 *  tag to the matching close tag (same-tag nesting counted; container elements only). */
export function jsxElement(src, testid) {
  const at = src.indexOf(`data-testid="${testid}"`);
  if (at < 0) return null;
  const open = src.lastIndexOf("<", at);
  const tag = /^<([A-Za-z][\w.]*)/.exec(src.slice(open))?.[1];
  if (!tag) return null;
  const re = new RegExp(`<${tag}(?=[\\s>])|</${tag}>`, "g");
  re.lastIndex = open;
  let depth = 0;
  for (let m; (m = re.exec(src)); ) {
    depth += m[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return src.slice(open, m.index + m[0].length);
  }
  return null;
}

/** The scope's source text, or throws when a scope marker vanished (a refactor must update this list). */
/** @param {{ file: string, testid?: string }} scope */
export function scopeSource({ file, testid }) {
  const src = read(file);
  if (!testid) return src;
  const el = jsxElement(src, testid);
  if (!el) throw new Error(`V15 scope ${file} [data-testid="${testid}"] not found`);
  return el;
}

/**
 * Icon glyph names a scope asks for: every <Icon …/> tag's `name`. A literal or a
 * ternary of literals is read; a name with no literal at all is returned in
 * `dynamic` so the guard can refuse it (an unverifiable glyph).
 */
export function iconRefs(src) {
  const names = new Set();
  const dynamic = [];
  for (const m of src.matchAll(/<Icon\b([\s\S]*?)\/?>/g)) {
    const attr = /\bname=(?:"([^"]+)"|\{([^}]*)\})/.exec(m[1]);
    if (!attr) continue;
    if (attr[1]) { names.add(attr[1]); continue; }
    const lits = [...attr[2].matchAll(/["']([a-z0-9_]+)["']/g)].map((x) => x[1]);
    if (lits.length) lits.forEach((n) => names.add(n)); else dynamic.push(attr[2].trim());
  }
  return { names: [...names].sort(), dynamic };
}

/** Image/icon files a scope or stylesheet references. */
export function imageRefs(src) {
  return [...src.matchAll(/["'(]([^"'()\s]+\.(?:png|svg|webp|jpe?g|avif|gif|ico))["')]/gi)].map((m) => m[1]);
}

/** Families the given --font-* tokens resolve to in src/index.css (every declaration, EN and HE). */
export function tokenFamilies(tokens) {
  const css = read("src/index.css") + read("src/design/painted.css");
  const fams = new Set();
  for (const t of tokens) {
    for (const m of css.matchAll(new RegExp(`--${t}\\s*:([^;]+);`, "g"))) {
      for (const f of m[1].matchAll(/['"]([^'"]+)['"]/g)) fams.add(f[1]);
    }
  }
  return fams;
}

/** The public/ files the derived V15 set loads, each with why it is in. */
export function deriveAssets() {
  const assets = new Map();
  const add = (rel, why) => { if (!assets.has(rel)) assets.set(rel, why); };

  // 1. icon font, from index.html's own @font-face
  const html = read("index.html");
  const iconFont = /url\(['"]?(\/fonts\/material-symbols[^'")]+\.woff2)/.exec(html)?.[1];
  if (!iconFont) throw new Error("index.html no longer declares the Material Symbols @font-face");
  add(`public${iconFont}`, "icon font (index.html @font-face)");
  add(ICON_LIST, "glyph list shipped in the icon subset");
  add("public/fonts/LICENSE.txt", "icon font licence (Apache-2.0)");

  // 2. text faces for the --font-* tokens the V15 stylesheets use
  const tokens = new Set();
  for (const c of V15_CSS) for (const m of read(c).matchAll(/var\(--(font-[a-z]+)\)/g)) tokens.add(m[1]);
  const families = tokenFamilies(tokens);
  const textCss = read("src/textFonts.css");
  for (const block of textCss.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const fam = /font-family:\s*['"]([^'"]+)['"]/.exec(block[1])?.[1];
    const url = /url\(([^)]+)\)/.exec(block[1])?.[1]?.replace(/['"]/g, "");
    if (fam && url && families.has(fam)) add(`public${url}`, `text face ${fam} (src/textFonts.css)`);
  }
  if ([...assets.keys()].some((k) => k.startsWith("public/fonts/text/"))) add("public/fonts/text/LICENSE.txt", "text face licence (OFL-1.1)");

  // 3. images/icons referenced by a V15 scope or stylesheet
  for (const s of V15_SCOPES) for (const ref of imageRefs(scopeSource(s))) add(ref.startsWith("/") ? `public${ref}` : path.posix.join(path.posix.dirname(s.file), ref), `image in ${s.file}`);
  for (const c of V15_CSS) for (const ref of imageRefs(read(c))) add(ref.startsWith("/") ? `public${ref}` : path.posix.join(path.posix.dirname(c), ref), `image in ${c}`);

  return { assets, tokens: [...tokens].sort(), families: [...families].sort() };
}

export function buildManifest() {
  const { assets, tokens, families } = deriveAssets();
  const out = {};
  for (const rel of [...assets.keys()].sort()) {
    if (!existsSync(path.join(APP, rel))) throw new Error(`V15 asset missing: ${rel}`);
    out[rel] = { sha256: sha256(rel), why: assets.get(rel) };
  }
  return {
    $comment: "V15 VS-02 asset integrity. Generated by `node scripts/v15-assets.mjs --write`; guard: src/v15Assets.test.ts. A changed hash is a reviewable change.",
    artApproval: "Integrity only. Art/visual approval of these assets is a human decision (owner/design review, BUILD_SPEC §1/§6); this manifest does not record or imply it.",
    fontTokens: tokens,
    fontFamilies: families,
    assets: out,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = buildManifest();
  const json = `${JSON.stringify(m, null, 2)}\n`;
  if (process.argv.includes("--write")) { writeFileSync(MANIFEST, json); console.log(`wrote ${path.relative(APP, MANIFEST)} (${Object.keys(m.assets).length} assets)`); }
  else process.stdout.write(json);
}
