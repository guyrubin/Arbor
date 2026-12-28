/**
 * S10 / JOURNEY-02/03/09/10 — the first-run section heads ("What's often going
 * on", "Try this", "Three things to notice this week", "Children") are
 * sentence-case display heads at the section size (painted home, 28 Dec 2026:
 * the small tracked capitals are gone). They are h2/h3
 * elements, so the app-wide `.arbor-app h1, h2, h3 { font-family: display
 * !important }` (specificity 0,1,1) wins unless the rule sits under
 * `.arbor-app` too (0,2,0).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "onboardingFirstRun.css"), "utf8");
const index = readFileSync(path.join(here, "../../index.css"), "utf8");

describe("first-run section heads", () => {
  it("the app-wide heading face rule is the one the head must outrank", () => {
    expect(index).toMatch(/\.arbor-app h1,\s*\.arbor-app h2,\s*\.arbor-app h3 \{\s*font-family: var\(--font-display\) !important/);
  });
  it("the head rule is scoped under .arbor-app, in the display face, with no capitals", () => {
    expect(css).toMatch(/\.arbor-app \.first-run-hd[^{]*\{[^}]*font-family: var\(--font-display\)[^}]*font-size: var\(--fs-h3\)/);
    expect(css).not.toMatch(/text-transform: uppercase/);
  });
});
