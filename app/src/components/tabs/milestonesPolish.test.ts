import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { ALL_MILESTONES } from "../../lib/milestoneData";

/**
 * UND-3 / UND-8 — source-based guards for the Milestones journey polish
 * (same pattern as clinicalFirewall.wave3.test.ts: string-scan the shipped
 * files so a regression is caught at CI time).
 *
 *  - UND-8: no native window.prompt/window.confirm dialogs (inline in-app
 *    patterns only), and no text below 11px on the screen.
 *  - UND-3: the "Gentle watch points" card must be DERIVED from the canonical
 *    useMonitoring watch-area derivation — the hardcoded, always-asserted
 *    "code-switching" insight must never return.
 *  - UND-6: the weekly focus must go through the age-aware selector, never the
 *    naive first-unchecked-in-array pick.
 */

const SRC_ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(SRC_ROOT, rel), "utf8");
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");

describe("UND-8 — Milestones consumer polish", () => {
  const code = stripComments(read("components/tabs/MilestonesTab.tsx"));

  it("uses no native window.prompt / window.confirm dialogs", () => {
    expect(code).not.toMatch(/window\.(prompt|confirm)\s*\(/);
  });

  it("renders no text below 11px (readable mobile minimum)", () => {
    expect(code).not.toMatch(/text-\[(?:\d|10)px\]/);
  });

  it("the explain() seam goes through the months-precise prompt builder", () => {
    // pre-review R05: the CORRECTED age and the sourced sentence (never chronological months alone)
    expect(code).toContain("explainMilestonePrompt(item.title, comparisonMonths, milestoneAgeLine(item, t))");
    expect(code).not.toMatch(/\$\{childProfile\.age\}-year-old/);
  });
});

describe("UND-3 — watch points card is derived, never fabricated", () => {
  const code = read("components/tabs/MilestonesTab.tsx");

  it("no longer hardcodes the static code-switching / 'a few areas' insight", () => {
    expect(code).not.toContain("code-switching between");
    expect(code).not.toContain("A few areas are still in the");
  });

  // P5-LOOP c2 r1 (milestones product P1): the panel is removed from the map;
  // the watch signal stays derived in Screening (useMonitoring) and Today's door.
  it("the watch-points panel is absent from #/milestones (the card's A4 close is the only close)", () => {
    expect(code).not.toContain('data-testid="ms-watch-points"');
    expect(code).not.toContain("watchPointsSummary");
    expect(read("components/sections/ArborNoticedCard.tsx").length).toBeGreaterThan(0);
  });
});

describe("UND-7 — governed milestone example-media seam ships empty, renders fail-closed", () => {
  const code = read("components/tabs/MilestonesTab.tsx");

  it("the render site sits behind the fail-closed governance guard + locale match", () => {
    // The JSX block must OPEN with the guard: no path reaches the media record
    // without isRenderableMilestoneMedia (missing reviewer/rightsRef → never
    // renders) AND the viewer-locale check.
    expect(code).toMatch(
      /\{isRenderableMilestoneMedia\(item\.exampleMedia\) && item\.exampleMedia\.locale === uiLang && \(/,
    );
    expect(code).toContain('import { isRenderableMilestoneMedia } from "../../content/governance"');
  });

  it("ships with ZERO media entries — prod stays visually unchanged until GD-8", () => {
    expect(ALL_MILESTONES.length).toBeGreaterThan(0);
    expect(ALL_MILESTONES.every((m) => m.exampleMedia === undefined)).toBe(true);
  });
});

describe("UND-6 — weekly focus is age-aware", () => {
  // Parity 9 Oct: the weekly focus lives in the portrait's watch row.
  const code = stripComments(read("components/companion/PortraitWatchRow.tsx"));

  it("selects through selectWeeklyFocus with corrected months, not array order", () => {
    expect(code).toContain("selectWeeklyFocus(milestones, comparisonMonths)");
    expect(code).not.toMatch(/milestones\.find\(\s*\(m\)\s*=>\s*!m\.checked\s*\)/);
  });
});

/* B-GROWTH-13 — one h1 on #/milestones and the 44 px floor on EVERY button
   (rename Save/Cancel, delete confirm/cancel and gestation Save/Clear/Cancel
   were 30–36 px). Source scan over every <button opening tag in the file. */
describe("B-GROWTH-13 — Milestones h1 and touch floor", () => {
  const src = stripComments(read("components/tabs/MilestonesTab.tsx"));

  /** Every `<button …>` opening tag, braces respected. */
  const buttonTags = (code: string): string[] => {
    const out: string[] = [];
    for (const m of code.matchAll(/<button\b/g)) {
      let i = (m.index ?? 0) + 7;
      let depth = 0;
      for (; i < code.length; i++) {
        const c = code[i];
        if (c === "{") depth++;
        else if (c === "}") depth--;
        else if (c === ">" && depth === 0) break;
      }
      out.push(code.slice(m.index, i + 1));
    }
    return out;
  };

  it("exactly one h1 (the route title) on the hero step of the type scale (B-DESIGN-03)", () => {
    expect((src.match(/<h1\b/g) ?? []).length).toBe(0);
    // Painted home, 28 Dec 2026: the h1 is the painted head's (ChildStrip; was MilestonesBand), titled with the route's own words.
    // V77 RE-PIN: the desk band names the child; the phone keeps the route title (fold law).
    expect(src).toContain('title={desk ? bandTitle : t("ms.title")} titleId="ms-list-title"');
    expect(src).not.toContain("md:text-[2rem]");
    const band = fs.readFileSync(path.join(__dirname, "..", "companion", "portrait", "ChildStrip.tsx"), "utf8");
    expect((band.match(/<h1\b/g) ?? []).length).toBe(1);
  });

  it("no <button without min-h-11 or touch-target", () => {
    const tags = buttonTags(src);
    expect(tags.length).toBeGreaterThan(20);
    const bare = tags.filter((tag) => !/min-h-11|touch-target/.test(tag));
    expect(bare).toEqual([]);
  });

  it("NEGATIVE CONTROL — the pre-fix rename Save trips the scan", () => {
    const pre = '<button type="submit" className="text-white font-extrabold text-xs px-4 py-2 rounded-xl transition">Save</button>';
    expect(buttonTags(pre).filter((tag) => !/min-h-11|touch-target/.test(tag))).toHaveLength(1);
  });
});

