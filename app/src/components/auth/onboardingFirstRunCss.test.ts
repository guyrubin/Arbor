/**
 * S10 / JOURNEY-02/03/09/10 — the first-run section heads ("What's often going
 * on", "Try this", "Three things to notice this week", "Children") are the
 * board's small sans uppercase heads, not the display serif. They are h2/h3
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
  it("the sans head rule is scoped under .arbor-app so it beats it", () => {
    expect(css).toMatch(/\.arbor-app \.first-run-hd \{[^}]*font-family: var\(--font-sans\) !important[^}]*font-size: (10\.5px|var\(--fs-cap\)) !important[^}]*font-weight: 700 !important[^}]*text-transform: uppercase/);
  });
});
