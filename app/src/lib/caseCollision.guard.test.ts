/**
 * Arbor 2.0 hotfix (2 Dec 2026): iOS builds on a case-insensitive filesystem.
 * Two files whose paths differ only by letter case (SundayLookBack.tsx and
 * sundayLookBack.ts) resolve to one file there, and the native build broke.
 * Fails when any two source paths collide case-insensitively, ignoring extension.
 */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(path.relative(ROOT, p));
  }
  return out;
}
/** The module key a bundler resolves: path without extension, lower-cased. */
const key = (p: string) => p.replace(/\.(test\.)?(tsx?|jsx?|mjs)$/, (m) => (m.startsWith(".test.") ? ".test" : "")).toLowerCase();

describe("no two source modules differ only by letter case", () => {
  it("src/ has no case-insensitive module collisions", () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const f of walk(ROOT)) {
      if (!/\.(tsx?|jsx?|mjs)$/.test(f)) continue;
      const k = key(f);
      const prev = seen.get(k);
      if (prev && prev !== f) clashes.push(`${prev} <> ${f}`);
      else seen.set(k, f);
    }
    expect(clashes).toEqual([]);
  });
  it("negative control: the old pair would be caught", () => {
    expect(key("components/companion/hour/SundayLookBack.tsx")).toBe(key("components/companion/hour/sundayLookBack.ts"));
  });
});
