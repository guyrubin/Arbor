/**
 * ONE icon family in parent mode (Guy, 9 Oct 2026).
 *
 * Every parent-mode interface icon is a Material Symbols Rounded glyph drawn
 * through the shared <Icon name> (components/ui/Icon.tsx). lucide-react survives
 * only inside Kid Mode (components/kidmode/), which is its own register. Two
 * families side by side read as two products: different stroke weights, corner
 * radii and optical sizes on the same screen.
 *
 * Three rules, each with a negative control so the guard is provably not
 * vacuous:
 *   (a) no lucide-react import anywhere in runtime src/ outside Kid Mode;
 *   (b) the five places take their glyphs from lib/companionPlaces.ts — the
 *       desktop Sidebar and the mobile dock both read it, neither hardcodes a
 *       place glyph (they used to disagree: My child was `person` on desktop
 *       and `eco` on the phone). SHELL-09 (AB-Foundations §6): the chrome draws
 *       the Arbor line set (components/ui/PlaceIcon, 1.9 stroke) — growth rings
 *       for My child, one leaf for For you — not Material Symbols;
 *   (c) inside lib/navigation.ts, no two different destinations share a glyph
 *       (School Brief and the Learn hub were both `school`) — the hubs, and
 *       since v3 IA-02 the place pill rows (PLACE_PILLS) with them.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PLACE_PILLS, SECTIONS, primaryTabOf, type NavSection } from "../../lib/navigation";
import { CARE_DOOR, COMPANION_PLACES } from "../../lib/companionPlaces";
import { PLACE_GLYPH_IDS, PLACE_GLYPH_PATHS, PLACE_ICON_STROKE } from "./PlaceIcon";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..", "..");
const KID_MODE = "components/kidmode/";
const rel = (p: string) => path.relative(SRC, p).split(path.sep).join("/");
const read = (relPath: string) => readFileSync(path.join(SRC, relPath), "utf8");

/** Runtime source: every .ts/.tsx under src/, tests excluded. */
function runtimeFiles(dir = SRC, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) runtimeFiles(p, out);
    else if (/\.tsx?$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

// ── (a) lucide-react imports ────────────────────────────────────────────────

/** Any module reference to lucide-react (or a subpath): static, type-only and
 *  side-effect imports, re-exports, dynamic import() and require(). A bare
 *  mention in prose ("names from lucide-react") is not a reference. */
const LUCIDE_REF = /\b(?:from|import)\s*\(?\s*["']lucide-react(?:\/[^"']*)?["']|\brequire\(\s*["']lucide-react(?:\/[^"']*)?["']\s*\)/;

function lucideOffenders(files: ReadonlyArray<{ rel: string; text: string }>): string[] {
  return files
    .filter((f) => !f.rel.startsWith(KID_MODE) && LUCIDE_REF.test(f.text))
    .map((f) => f.rel)
    .sort();
}

describe("(a) lucide-react lives only in Kid Mode", () => {
  const files = runtimeFiles().map((p) => ({ rel: rel(p), text: readFileSync(p, "utf8") }));

  it("walks the real tree", () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map((f) => f.rel)).toContain("components/ui/Icon.tsx");
  });

  it("no runtime file outside components/kidmode/ imports lucide-react", () => {
    expect(
      lucideOffenders(files),
      "parent mode draws icons with <Icon name> (Material Symbols Rounded) only — replace these lucide imports",
    ).toEqual([]);
  });

  it("NEGATIVE CONTROL: every import shape is caught, prose is not, and only Kid Mode is exempt", () => {
    const shapes = [
      'import { X } from "lucide-react";',
      "import type { LucideIcon } from 'lucide-react';",
      'import {\n  Heart,\n  Moon,\n} from "lucide-react";',
      'import "lucide-react";',
      'export { Check } from "lucide-react";',
      'const icons = await import("lucide-react");',
      'const { X } = require("lucide-react");',
      'import X from "lucide-react/dist/esm/icons/x";',
    ];
    for (const text of shapes) {
      expect(lucideOffenders([{ rel: "components/tabs/Fixture.tsx", text }]), text).toEqual(["components/tabs/Fixture.tsx"]);
      expect(lucideOffenders([{ rel: `${KID_MODE}Fixture.tsx`, text }]), text).toEqual([]);
    }
    expect(lucideOffenders([{ rel: "practice/data.ts", text: "/** Icon name from lucide-react, rendered in the grid. */" }])).toEqual([]);
  });
});

// ── (b) one glyph per place ─────────────────────────────────────────────────

// H07 re-pin: five places (Family `groups`, For you `school` join).
// polish 2 Dec (A-System §1): the board's line glyphs, in the one icon family.
const PLACE_GLYPHS = { now: "wb_twilight", family: "family_home", child: "nest_eco_leaf", together: "psychiatry", learn: "eco" } as const;
const PLACE_TABS = COMPANION_PLACES.map((p) => p.tab as string);

/** The `name` of every <Icon> / <PlaceIcon> in `src` between `start` and the first `end`
 *  after it that is NOT the place's own line glyph (`place.glyph` / `place?.glyph`).
 *  SHELL-09 re-pin: the chrome draws PlaceIcon from the place's `glyph`; a Material
 *  <Icon> in the block is an offender whatever its name. */
function nonPlaceGlyphs(src: string, start: string, end: string): string[] {
  const from = src.indexOf(start);
  if (from < 0) return [`<block start "${start}" not found>`];
  const to = src.indexOf(end, from + start.length);
  if (to < 0) return [`<block end "${end}" not found>`];
  const block = src.slice(from, to);
  const names = [...block.matchAll(/<(Icon|PlaceIcon)\b[^>]*?\bname=(\{[^}]*\}|"[^"]*"|'[^']*')/g)].map((m) => ({ tag: m[1], name: m[2] }));
  if (names.length === 0) return ["<no <Icon> in the place block>"];
  return names.filter((n) => n.tag !== "PlaceIcon" || !/^\{\s*place\??\.glyph\b/.test(n.name)).map((n) => n.name);
}

/** A place glyph written as a literal (`icon: "eco"`, `name="home"`, …) or a
 *  place tab paired with a literal glyph — a second source of truth. */
function hardcodedPlaceGlyphs(src: string): string[] {
  const out: string[] = [];
  const glyphs = new Set<string>(Object.values(PLACE_GLYPHS));
  for (const m of src.matchAll(/["'`]([a-z][a-z0-9_]*)["'`]/g)) if (glyphs.has(m[1])) out.push(m[0]);
  const pair = new RegExp(`tab:\\s*["'](${PLACE_TABS.join("|")})["'][^}]*?\\bicon:\\s*["']([a-z0-9_]+)["']`, "g");
  for (const m of src.matchAll(pair)) out.push(`${m[1]} → ${m[2]}`);
  return out;
}

describe("(b) the five places take their glyphs from companionPlaces.ts", () => {
  const sidebar = read("components/layout/Sidebar.tsx");
  const mobileNav = read("components/layout/MobileNav.tsx");
  const SIDEBAR_BLOCK = ["COMPANION_PLACES.map(", "})}"] as const;
  // H07: the phone bar draws COMPANION_PLACES directly (the five tabs).
  const DOCK_BLOCK = ["COMPANION_PLACES.map(", "})}"] as const;

  it("companionPlaces.ts: Now wb_twilight · Family family_home · My child nest_eco_leaf · Together psychiatry · For you eco", () => {
    expect(Object.fromEntries(COMPANION_PLACES.map((p) => [p.id, p.icon]))).toEqual(PLACE_GLYPHS);
  });

  // SHELL-09 (AB-Foundations §6, A-System §1–§3): the chrome's line set.
  it("SHELL-09: each place and Care carries its own line glyph; My child is rings, For you one leaf, and no two share", () => {
    expect(Object.fromEntries(COMPANION_PLACES.map((p) => [p.id, p.glyph]))).toEqual({ now: "now", family: "family", child: "child", together: "together", learn: "foryou" });
    expect(CARE_DOOR.glyph).toBe("care");
    const glyphs = [...COMPANION_PLACES.map((p) => p.glyph), CARE_DOOR.glyph, "safety"];
    expect(new Set(glyphs).size).toBe(glyphs.length);
    expect([...PLACE_GLYPH_IDS].sort()).toEqual([...glyphs].sort());
    // My child is growth rings (two circles), For you one leaf (no circle): never two leaves side by side.
    expect(PLACE_GLYPH_PATHS.child.filter((s) => s.circle)).toHaveLength(2);
    expect(PLACE_GLYPH_PATHS.foryou.some((s) => s.circle)).toBe(false);
    expect(JSON.stringify(PLACE_GLYPH_PATHS.child)).not.toEqual(JSON.stringify(PLACE_GLYPH_PATHS.foryou));
    expect(PLACE_ICON_STROKE).toBe(1.9);
  });

  it("SHELL-09: the rail's Care and Safety, and the menu's Care and Safety rows, draw the line set", () => {
    const sidebarSrc = read("components/layout/Sidebar.tsx");
    expect(sidebarSrc).toContain("<PlaceIcon name={CARE_DOOR.glyph}");
    expect(sidebarSrc).toContain('<PlaceIcon name="safety"');
    expect(sidebarSrc).not.toMatch(/<Icon\b/);
    const menu = read("components/layout/AccountMenu.tsx");
    expect(menu).toContain("glyph: CARE_DOOR.glyph");
    expect(menu).toContain('glyph: "safety"');
  });

  it("the desktop Sidebar renders each place's own glyph", () => {
    expect(sidebar).toContain('from "../../lib/companionPlaces"');
    expect(nonPlaceGlyphs(sidebar, ...SIDEBAR_BLOCK)).toEqual([]);
  });

  it("the phone's five tabs render each place's own glyph, straight from COMPANION_PLACES", () => {
    expect(mobileNav).toContain('from "../../lib/companionPlaces"');
    expect(nonPlaceGlyphs(mobileNav, ...DOCK_BLOCK)).toEqual([]);
    // No section fallback remains: the bar is the places, never more than five.
    expect(mobileNav).not.toContain("sec.msIcon");
    expect(mobileNav).not.toContain("PRIMARY_SECTION_IDS");
    expect(COMPANION_PLACES).toHaveLength(5);
  });

  it("neither shell file hardcodes a place glyph", () => {
    expect(hardcodedPlaceGlyphs(sidebar)).toEqual([]);
    expect(hardcodedPlaceGlyphs(mobileNav)).toEqual([]);
  });

  // polish 2 Dec: the week's place tiles draw the shell's glyphs too (they
  // used to hardcode eco / interests / groups / diversity_1 / school).
  it("the week at a glance takes its place tiles' glyphs from companionPlaces.ts", () => {
    const week = read("components/week/WeekAtGlance.tsx");
    expect(week).toContain('from "../../lib/companionPlaces"');
    expect(week).not.toMatch(/PLACE_ICON\s*:/);
    expect(hardcodedPlaceGlyphs(week)).toEqual([]);
    for (const old of ['"interests"', '"school"']) expect(week).not.toContain(old);
  });

  it("NEGATIVE CONTROL: a section glyph or a literal in the place block, and a hardcoded place glyph, are caught", () => {
    const ok = `{COMPANION_PLACES.map(place => { return <button><PlaceIcon name={place.glyph} size={20} /></button>; })}`;
    expect(nonPlaceGlyphs(ok, ...SIDEBAR_BLOCK)).toEqual([]);
    // SHELL-09: the pre-fix Material glyph (place.icon) in the chrome is caught.
    const material = `{COMPANION_PLACES.map(place => { return <button><Icon name={place.icon} size={24} /></button>; })}`;
    expect(nonPlaceGlyphs(material, ...SIDEBAR_BLOCK)).toEqual(["{place.icon}"]);
    const fromSection = `{COMPANION_PLACES.map((sec) => { return <button><Icon name={sec.msIcon} size={21} chrome /></button>; })}`;
    expect(nonPlaceGlyphs(fromSection, ...DOCK_BLOCK)).toEqual(["{sec.msIcon}"]);
    const literal = `{COMPANION_PLACES.map(place => { return <Icon name="person" size={24} />; })}`;
    expect(nonPlaceGlyphs(literal, ...SIDEBAR_BLOCK)).toEqual(['"person"']);
    expect(nonPlaceGlyphs("{COMPANION_PLACES.map(() => { return null; })}", ...DOCK_BLOCK)).toEqual(["<no <Icon> in the place block>"]);
    expect(hardcodedPlaceGlyphs(`const links = [{ tab: "development", icon: "person" }];`)).toEqual(["development → person"]);
    expect(hardcodedPlaceGlyphs(`<Icon name="psychiatry" size={21} />`)).toEqual(['"psychiatry"']);
  });
});

// ── (c) one glyph per destination in navigation.ts ──────────────────────────

/** Glyphs that two DIFFERENT destinations share. A hub's destination is its
 *  landing tab (primaryTabOf), so a hub and its own landing pill may agree. */
function glyphCollisions(sections: readonly NavSection[]): string[] {
  const byGlyph = new Map<string, Set<string>>();
  const add = (glyph: string, dest: string) => {
    if (!byGlyph.has(glyph)) byGlyph.set(glyph, new Set());
    byGlyph.get(glyph)!.add(dest);
  };
  for (const s of sections) {
    add(s.msIcon, primaryTabOf(s));
    for (const it of [...s.items, ...s.primaryTabs, ...s.tools]) add(it.msIcon, it.tab);
  }
  return [...byGlyph]
    .filter(([, dests]) => dests.size > 1)
    .map(([glyph, dests]) => `${glyph}: ${[...dests].sort().join(", ")}`)
    .sort();
}

describe("(c) navigation.ts — one glyph per destination", () => {
  it("every hub, sub-tab and tool pill carries a glyph", () => {
    for (const s of SECTIONS) {
      expect(s.msIcon, s.id).toMatch(/^[a-z][a-z0-9_]+$/);
      for (const it of [...s.items, ...s.primaryTabs, ...s.tools]) expect(it.msIcon, it.tab).toMatch(/^[a-z][a-z0-9_]+$/);
    }
  });

  it("no two different destinations share a glyph", () => {
    expect(glyphCollisions(SECTIONS)).toEqual([]);
  });

  it("NEGATIVE CONTROL: the pre-fix School Brief `school` and a sprout shared by two Growth pills are caught", () => {
    const withGlyph = (tab: string, msIcon: string): NavSection[] =>
      SECTIONS.map((s) => {
        const swap = <T extends { tab: string; msIcon: string }>(list: T[]) => list.map((it) => (it.tab === tab ? { ...it, msIcon } : it));
        return { ...s, items: swap(s.items), primaryTabs: swap(s.primaryTabs), tools: swap(s.tools) };
      });
    expect(glyphCollisions(withGlyph("school-brief", "school"))).toEqual(["school: masterclasses, school-brief"]);
    expect(glyphCollisions(withGlyph("milestones", "eco"))).toEqual(["eco: development, milestones"]);
  });

  // v3 IA-02: the place pill rows are destinations too. They join the same
  // check as one section (its glyph is Now's home pill, so it adds nothing).
  const placeRows = (swap?: { tab: string; msIcon: string }): NavSection => {
    const items = [...PLACE_PILLS.now, ...PLACE_PILLS.child].map((it) => (swap && it.tab === swap.tab ? { ...it, msIcon: swap.msIcon } : it));
    return { id: "today", label: "Place pill rows", msIcon: items[0].msIcon, items, primaryTabs: [items[0]], tools: [] };
  };

  it("v3 IA-02: every place pill carries a glyph, and none is shared with another destination", () => {
    for (const it of placeRows().items) expect(it.msIcon, it.tab).toMatch(/^[a-z][a-z0-9_]+$/);
    expect(glyphCollisions([...SECTIONS, placeRows()])).toEqual([]);
  });

  it("NEGATIVE CONTROL: a place pill sharing a glyph with another pill, or with a hub's destination, is caught", () => {
    // v4: My child's row is Milestones (map), Moments, About.
    // H15 (Arbor 2.0): the map glyph moved to the Milestones pill (#/milestones); the Portrait pill wears "yard".
    expect(glyphCollisions([...SECTIONS, placeRows({ tab: "profile", msIcon: "map" })])).toEqual(["map: milestones, profile"]);
    expect(glyphCollisions([...SECTIONS, placeRows({ tab: "timeline", msIcon: "school" })])).toEqual(["school: masterclasses, timeline"]);
  });
});
