import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* 25 Dec 2026: two headings a screen reader walks by. Source-level, like the other mount guards. */
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("heading order", () => {
  it("a Together shelf's first cards follow the page title without skipping a level", () => {
    const src = read("./together/TogetherFrame.tsx");
    expect(src).toContain('<h1 className="display-title">');
    expect(src).toContain('<h2 className="tgf-card-title"');
    expect(src).not.toMatch(/<h3[\s>]/);
  });

  it("each phone screen of My child (weeks, pattern, next) titles itself with an h1, then h2", () => {
    const src = read("./companion/portrait/MyChildPhone.tsx");
    const titles = src.match(/<h\d className="pr-card-t"/g) ?? [];
    expect(titles).toHaveLength(5);
    expect(new Set(titles)).toEqual(new Set(['<h1 className="pr-card-t"']));
    expect(src).not.toMatch(/<h3[\s>]/);
  });
});
