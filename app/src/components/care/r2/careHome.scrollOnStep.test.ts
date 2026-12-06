/**
 * C2-01 (S1 round 3): the phone Care page opens on its head (AB-Care-Phone). CareHome scrolls
 * the page only when the parent moves between the visit's prepare and screen steps; the
 * composition settling to "phone" after mount must not scroll (it used to jump the page past
 * the 'Care' h1 once the shell's sticky pill row, and its scroll padding, left <main>).
 * Static source check: the suite renders CareHome to static markup, so effects never run there.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = readFileSync(fileURLToPath(new URL("./CareHome.tsx", import.meta.url)), "utf8");

describe("CareHome scrolls only on a step change", () => {
  it("guards the scrollIntoView effect on the step itself, not on mount or a composition change", () => {
    const at = src.indexOf('getElementById(step === "screen" ? "c2-screen-t" : "consult-h1")');
    expect(at).toBeGreaterThan(-1);
    const effect = src.slice(src.lastIndexOf("useEffect(", at), at);
    expect(effect).toMatch(/if \(lastStep\.current === step\) return;/);
    expect(src).toMatch(/const lastStep = React\.useRef\(step\);/);
  });
});
