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
    // Painted home, 28 Dec 2026: a screen of its own gets its h1 from the painted head; inside Moments,
    // which has its own h1, the week card titles itself with an h2. Never both.
    expect(src).toContain('{back && <ChildStrip title={title} titleId={titleId}');
    expect(src).toContain('const cardTitle = back ? null : <h2 className="pr-card-t" id={titleId}>');
    expect(src).not.toMatch(/<h1[\s>]/);
    expect(read("./companion/portrait/ChildStrip.tsx")).toContain('<h1 className="display-title"');
    expect(src).not.toMatch(/<h3[\s>]/);
  });
});
