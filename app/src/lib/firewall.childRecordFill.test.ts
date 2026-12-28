/**
 * B-GROWTH-07 — CLINICAL FIREWALL clause: "no proportional fill of a child
 * record" (app/PRODUCT.md: counts, never verdicts).
 *
 * The Milestones Development Map drew the child's checked/total as a ring
 * (`RadialProgress`) and every domain as a fill bar (`ProgressBar`). A fill is
 * a proportion, and a proportion of a child's record reads as a grade however
 * the label is worded. The count stays; the fill goes.
 *
 * Source scan, because the shape is the defect: a render test passes as
 * happily against a second bar under a different name.
 *
 * Allow-list (not scanned): `RoutinesTab.tsx` step progress — a PARENT task,
 * not a child record.
 * Known violations (scanned, owned by other lanes, must STILL violate until
 * that lane clears them — then delete the entry so the guard tightens):
 *   - none. AcademyForYou's RadialProgress + ProgressBar were cleared by
 *     B-PLAY-01 (lane SHELLPLAY); the file is now scanned clean.
 * `components/sections/ChildProfile.tsx` (`width: ${windowRecord.share}%`) is
 * scanned CLEAN: the Profile lane removes that bar in its own commit.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf8");
const stripComments = (src: string) =>
  src.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** RadialProgress / ProgressBar as JSX or import, or an inline `width: `${…}%``. */
const FILL_PATTERNS: [string, RegExp][] = [
  ["RadialProgress", /\bRadialProgress\b/],
  ["ProgressBar", /\bProgressBar\b/],
  ["width %-template", /width:\s*`\$\{[^`]*\}%`/],
];

const growthDir = path.join(SRC, "components", "growth");
const GROWTH_FILES = fs.existsSync(growthDir)
  ? fs.readdirSync(growthDir).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => `components/growth/${f}`)
  : [];

const SCANNED = [
  "components/tabs/MilestonesTab.tsx",
  "components/companion/ChildPortrait.tsx",
  "components/companion/PortraitWatchRow.tsx",
  "components/companion/PortraitKeepsakes.tsx",
  // v3 FEAT-03: the development map on My child.
  "components/companion/DevelopmentMap.tsx",
  // v3 F-CHILD-1: the area row's inline detail (it replaced the domain sheet),
  // the areas table around it, the portrait cards and their pure reads.
  "components/companion/AreaRowDetail.tsx",
  "components/companion/MilestoneAreas.tsx",
  "components/companion/PortraitCards.tsx",
  "components/companion/milestonesModel.ts",
  // v10.1: the map's What to notice next and its check object.
  "components/companion/NoticeNext.tsx",
  "components/companion/DevelopmentCheckCard.tsx",
  // v10.1 (new frame): the header band, the open area's dated line, the reading key.
  "components/companion/MilestonesBand.tsx",
  "components/companion/AreaTimeline.tsx",
  "components/companion/MilestonesReadGuide.tsx",
  // v3 FEAT-08: the words-and-firsts strip on My child (names and words, no fill).
  "components/companion/WordsFirstsStrip.tsx",
  // v3 F-CHILD-4 (MOB-02): My child's doors on a phone (place names, no count).
  "components/companion/ChildDoors.tsx",
  ...GROWTH_FILES,
  "components/sections/ChildProfile.tsx",
  // v3 F-CHILD-3: About's eight areas and the read that fills them.
  "components/about/AspectCard.tsx",
  "lib/aboutAspects.ts",
  "components/sections/AcademyForYou.tsx",
];

const KNOWN_VIOLATIONS = new Set<string>([]);

const violationsIn = (rel: string) => {
  const src = stripComments(read(rel));
  return FILL_PATTERNS.filter(([, re]) => re.test(src)).map(([name]) => name);
};

describe("B-GROWTH-07 — no proportional fill of a child record", () => {
  it("scans a non-empty growth component set", () => {
    expect(GROWTH_FILES.length).toBeGreaterThan(0);
  });

  /* B-GROWTH-30 — the record by area is covered BEFORE it renders (spine §9
     verdict creep): no fill, no fraction of a total, no chart, and its strings
     carry counts of noticed things only. */
  it("covers the record by area (the child portrait's area lens, which replaced RecordByDomain)", () => {
    expect(SCANNED).toContain("components/companion/ChildPortrait.tsx");
    const src = stripComments(read("components/companion/ChildPortrait.tsx"));
    expect(src).not.toMatch(/\btotal\b|%|Chart|<svg/);
    expect(src).not.toMatch(/sort\([^)]*count/);
  });

  /* v3 FEAT-03 — the development map and its domain sheet carry the area
     lens's bans: Seen-it counts only, no total, share, chart or ranking.
     v3 F-CHILD-1 RE-PIN (files only): the domain sheet is replaced by the
     area row's inline detail (AreaRowDetail, a sheet on a phone); the bans
     now cover it, the areas table, the portrait cards and their reads. */
  it("covers the development map and the area row's detail like the area lens", () => {
    for (const rel of [
      "components/companion/DevelopmentMap.tsx", "components/companion/AreaRowDetail.tsx",
      "components/companion/MilestoneAreas.tsx", "components/companion/PortraitCards.tsx",
      "components/companion/milestonesModel.ts", "components/companion/NoticeNext.tsx",
      "components/companion/DevelopmentCheckCard.tsx",
    ]) {
      expect(SCANNED).toContain(rel);
      const src = stripComments(read(rel));
      expect(src, rel).not.toMatch(/\btotal\b|%|Chart|<svg/);
      expect(src, rel).not.toMatch(/sort\(/);
    }
  });

  /* v3 F-CHILD-4 (MOB-02) — the doors under a pill on a phone are navigation:
     a place's name (the memory door adds a waiting sentence), never a count,
     share or chart; the queue is read for a yes or no, never its length. */
  it("covers My child's doors (no total, share, chart or count)", () => {
    const rel = "components/companion/ChildDoors.tsx";
    expect(SCANNED).toContain(rel);
    const src = stripComments(read(rel));
    expect(src).not.toMatch(/\btotal\b|%|Chart|<svg|role="progressbar"|\.length\b/);
  });

  /* v3 F-CHILD-3 — About's eight areas say what the parent TOLD Arbor, never
     how much is known: no total, share, chart or ranking in the cards, the
     read behind them or the page; the count line is "N areas", never "of 8". */
  it("covers About's eight areas like the area lens (no total, share, chart or ranking)", () => {
    for (const rel of ["components/sections/ChildProfile.tsx", "components/about/AspectCard.tsx", "lib/aboutAspects.ts"]) {
      expect(SCANNED).toContain(rel);
      const src = stripComments(read(rel));
      expect(src, rel).not.toMatch(/\btotal\b|%|Chart|<svg|role="progressbar"/);
      expect(src, rel).not.toMatch(/sort\(/);
    }
    const dict = read("lib/i18nCompanion.ts");
    const lines = dict.split("\n").filter((l) => l.includes('"companion.about.'));
    expect(lines.length).toBeGreaterThanOrEqual(2 * 40);
    for (const l of lines) expect(l).not.toMatch(/\{total\}|%|\bof \{|\bof 8\b|מתוך|behind|ahead|score/i);
  });

  it("the Record-by-area strings name no total, share or trend (EN + HE)", () => {
    const growth = read("lib/i18nElevation/growth.ts");
    const lines = growth.split("\n").filter((l) => l.includes("elev.growth.record."));
    expect(lines.length).toBeGreaterThanOrEqual(26);
    for (const l of lines) {
      expect(l).not.toMatch(/\{total\}|%|\bof \{|מתוך|more than|less than|behind|ahead|trend/i);
    }
  });

  for (const rel of SCANNED.filter((f) => !KNOWN_VIOLATIONS.has(f))) {
    it(`${rel} draws no ring, bar or %-width fill`, () => {
      expect(violationsIn(rel)).toEqual([]);
    });
  }

  it("the known violations still violate (delete the entry when the owning lane clears it)", () => {
    for (const rel of KNOWN_VIOLATIONS) expect(violationsIn(rel).length, rel).toBeGreaterThan(0);
  });

  it("the Milestones map keeps the count as text, without a /total fraction", () => {
    const ms = stripComments(read("components/tabs/MilestonesTab.tsx"));
    expect(ms).toContain('data-testid="ms-map-count"');
    // NEXTLEVEL critic r1: the headline is the unwindowed noticed count (lib/pulse).
    expect(ms).toContain('{recordCounts.noticed} {t("ms.domainOf")}');
    expect(ms).not.toContain('{s.checked}/{s.total}');
    // B-LOOP-05: the shelf row carries the noticed count per shelf, as text — never a fraction.
    expect((ms.match(/t\(n === 1 \? "elev\.loop\.shelf\.noticed\.one" : "elev\.loop\.shelf\.noticed", \{ n \}\)/g) ?? []).length).toBe(1);
    expect(ms).not.toMatch(/\{n\}\s*\/\s*\{/);
    expect(ms).not.toMatch(/\}\/\{[a-zA-Z.]+\.length\}/);
  });

  it("NEGATIVE CONTROL — the pre-fix shapes trip every pattern", () => {
    const pre = [
      "<RadialProgress value={windowChecked} total={windowTotal} tone=\"mint\" size={92} thickness={10}>",
      "<ProgressBar value={s.checked} total={s.total} tone={dv.tone} height={9} />",
      "<div style={{ width: `${windowRecord.share}%` }} />",
    ].join("\n");
    expect(FILL_PATTERNS.every(([, re]) => re.test(pre))).toBe(true);
  });

  /* H15 / H16 / H25 (Arbor 2.0) — the growth rings, the leaf's source, the
     milestone map and My child on the phone. The rings are drawn (an <svg> of
     eight EQUAL wedges, never sized by what they hold), so the svg ban moves to
     these rules: no fill or progress, no total, no share, no ordering by count. */
  it("covers the area tiles, the leaf, the milestone map and the phone record", () => {
    for (const rel of [
      "components/companion/portrait/portraitRings.ts", "components/companion/portrait/milestoneMap.ts",
      "components/companion/portrait/AreaTiles.tsx", "components/companion/portrait/AreaPanel.tsx",
      "components/companion/portrait/LeafSource.tsx", "components/companion/portrait/MilestoneMapView.tsx",
      "components/companion/portrait/MyChildPhone.tsx",
    ]) {
      const src = stripComments(read(rel));
      for (const [name, re] of FILL_PATTERNS) expect(src, `${rel}: ${name}`).not.toMatch(re);
      expect(src, rel).not.toMatch(/\btotal\b|Chart|percent/i);
      expect(src, rel).not.toMatch(/sort\([^)]*(count|length)/);
    }
    // Painted home, 28 Dec 2026: eight equal tiles replace the wedges. The one inline style is the area's own
    // paint, and nothing in it (size, order, opacity) can read the count.
    const tiles = stripComments(read("components/companion/portrait/AreaTiles.tsx"));
    expect(tiles.match(/style=/g)).toHaveLength(1);
    expect(tiles).toContain("style={{ background: `var(--arbor-tile-${d})`, color: `var(--arbor-tile-${d}-on)` }}");
    expect(tiles).toContain("DOMAIN_IDS.map((d) =>");
  });
});
