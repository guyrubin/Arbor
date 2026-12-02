import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BRAND_CONFETTI,
  BRAND_HEX,
  cardCls,
  CSS_VARS,
  DOMAIN_VARS,
  PASTEL,
  T,
  TONE_INK,
  TONE_SOFT,
  TONES,
} from "./tokens";
import { DOMAIN_IDS } from "./domains/registry";
import { DOMAIN_PALETTE } from "./domains/visuals";

const here = path.dirname(fileURLToPath(import.meta.url));
const indexCss = readFileSync(path.join(here, "..", "index.css"), "utf8");

/* Snapshot of the exact pre-refactor literals from kit.tsx / playkit.tsx.
   These are the contract: tokens.ts must reproduce them byte-for-byte so the
   refactor ships zero visual change. */
const KIT_PASTEL = {
  mint: { soft: "var(--arbor-green-soft)", ink: "var(--arbor-green-ink)" },
  coral: { soft: "var(--arbor-peach-soft)", ink: "var(--arbor-peach-ink)" },
  lav: { soft: "var(--arbor-lav-soft)", ink: "var(--arbor-lav-ink)" },
  yellow: { soft: "var(--arbor-yellow-soft)", ink: "var(--arbor-yellow-ink)" },
  pink: { soft: "var(--arbor-pink-soft)", ink: "var(--arbor-pink-ink)" },
  sky: { soft: "var(--arbor-sky-soft)", ink: "var(--arbor-sky-ink)" },
} as const;

const PLAYKIT_TONE_INK: Record<string, string> = {
  clay: "var(--arbor-clay-deep)",
  lav: "var(--arbor-lav-ink)",
  sky: "var(--arbor-sky-ink)",
  yellow: "var(--arbor-yellow-ink)",
  pink: "var(--arbor-pink-ink)",
  peach: "var(--arbor-peach-ink)",
};
const PLAYKIT_TONE_SOFT: Record<string, string> = {
  clay: "var(--arbor-green-soft)",
  lav: "var(--arbor-lav-soft)",
  sky: "var(--arbor-sky-soft)",
  yellow: "var(--arbor-yellow-soft)",
  pink: "var(--arbor-pink-soft)",
  peach: "var(--arbor-peach-soft)",
};

const PLAYKIT_BRAND_CONFETTI = ["#34b277", "#5fce97", "#d9763f", "#3f8cc9", "#7a6bd8", "#c2882a"];

const KIT_CARD_CLS =
  "bg-white rounded-[18px] border border-[var(--arbor-rule)] shadow-[var(--shadow-xs)]";

describe("tokens — no value drift vs pre-refactor literals", () => {
  it("PASTEL keys and {soft, ink} values are byte-identical to kit.tsx", () => {
    expect(PASTEL).toEqual(KIT_PASTEL);
  });

  it("TONE_INK is byte-identical to playkit.tsx", () => {
    expect(TONE_INK).toEqual(PLAYKIT_TONE_INK);
  });

  it("TONE_SOFT is byte-identical to playkit.tsx", () => {
    expect(TONE_SOFT).toEqual(PLAYKIT_TONE_SOFT);
  });

  it("BRAND_CONFETTI is byte-identical to playkit.tsx (order + values)", () => {
    expect([...BRAND_CONFETTI]).toEqual(PLAYKIT_BRAND_CONFETTI);
  });

  it("cardCls is byte-identical to kit.tsx", () => {
    expect(cardCls).toBe(KIT_CARD_CLS);
  });
});

describe("tokens — TONES superset stays consistent with derived maps", () => {
  it("derived PASTEL values come straight from TONES", () => {
    for (const k of Object.keys(PASTEL) as (keyof typeof PASTEL)[]) {
      expect(PASTEL[k].soft).toBe(TONES[k].soft);
      expect(PASTEL[k].ink).toBe(TONES[k].ink);
    }
  });

  it("derived TONE_INK / TONE_SOFT come straight from TONES", () => {
    for (const k of Object.keys(TONE_INK)) {
      expect(TONE_INK[k]).toBe(TONES[k as keyof typeof TONES].ink);
      expect(TONE_SOFT[k]).toBe(TONES[k as keyof typeof TONES].soft);
    }
  });

  it("BRAND_HEX matches the hex literals carried on TONES", () => {
    expect(BRAND_HEX.green).toBe("#34b277");
    expect(TONES.mint.hex).toBe(BRAND_HEX.green);
    expect(TONES.coral.hex).toBe(BRAND_HEX.peach);
    expect(TONES.lav.hex).toBe(BRAND_HEX.lav);
    expect(TONES.yellow.hex).toBe(BRAND_HEX.ochre);
    expect(TONES.sky.hex).toBe(BRAND_HEX.sky);
  });
});

describe("tokens — no CSS drift vs index.css :root", () => {
  // Collect every custom property declared in any :root-style block.
  const declared = new Set<string>();
  for (const m of indexCss.matchAll(/(--arbor-[a-z0-9-]+|--gradient-[a-z0-9-]+|--font-[a-z-]+|--t-[a-z0-9]+|--r(?:-[a-z]+)?|--shadow-[a-z]+|--ring|--play-[a-z-]+)\s*:/gi)) {
    declared.add(m[1]);
  }

  const referencedVar = (s: string): string | null => {
    const m = s.match(/^var\((--[a-z0-9-]+)\)$/i);
    return m ? m[1] : null;
  };

  it("declared at least the core token set (sanity on the parser)", () => {
    expect(declared.has("--arbor-paper")).toBe(true);
    expect(declared.has("--arbor-ink")).toBe(true);
    expect(declared.has("--ring")).toBe(true);
  });

  it("every CSS_VARS var() resolves to a declared :root custom property", () => {
    for (const [name, value] of Object.entries(CSS_VARS)) {
      const ref = referencedVar(value);
      expect(ref, `${name} → ${value} should be a var() string`).not.toBeNull();
      expect(declared.has(ref!), `${ref} (from CSS_VARS.${name}) must be declared in index.css`).toBe(true);
    }
  });

  it("every TONES var() resolves to a declared :root custom property", () => {
    for (const [tone, t] of Object.entries(TONES)) {
      for (const field of ["soft", "ink", "solid"] as const) {
        const ref = referencedVar(t[field]);
        expect(ref, `TONES.${tone}.${field} should be a var() string`).not.toBeNull();
        expect(declared.has(ref!), `${ref} (from TONES.${tone}.${field}) must be declared in index.css`).toBe(true);
      }
    }
  });

  it("T is the CSS_VARS alias", () => {
    expect(T).toBe(CSS_VARS);
  });

  it("v3 VIS-02: DOMAIN_VARS is one ink/soft pair per registry domain, each a declared token", () => {
    expect(Object.keys(DOMAIN_VARS)).toEqual([...DOMAIN_IDS]);
    expect(Object.isFrozen(DOMAIN_VARS)).toBe(true);
    for (const id of DOMAIN_IDS) {
      expect(DOMAIN_VARS[id]).toEqual({ ink: `var(--arbor-domain-${id}-ink)`, soft: `var(--arbor-domain-${id}-soft)` });
      for (const field of ["ink", "soft"] as const) {
        const ref = referencedVar(DOMAIN_VARS[id][field]);
        expect(declared.has(ref!), `${ref} (from DOMAIN_VARS.${id}.${field}) must be declared in index.css`).toBe(true);
      }
    }
  });
});

/* TODAY-7 — parent Today surfaces must draw card backgrounds from the paper
   tokens (var(--arbor-paper-elevated) / var(--arbor-paper)), never Tailwind's
   bg-white or a bare "white" style literal: those evade the hex guard on a
   technicality, split Today across two surface colors, and break any future
   paper-tone/dark shift. Source-scan every component in components/overview so
   the regression cannot recur. (kit.tsx's legacy cardCls keeps its own
   byte-identity contract above — it is not an overview file.) */
describe("parent surfaces (components/overview) — no bg-white / \"white\" literals", () => {
  const overviewDir = path.join(here, "..", "components", "overview");
  const files = readdirSync(overviewDir).filter((f) => f.endsWith(".tsx"));

  it("scans a non-empty overview component set (sanity)", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const f of files) {
    it(`${f} uses paper tokens, not white literals`, () => {
      const code = readFileSync(path.join(overviewDir, f), "utf8");
      expect(code, `${f} uses Tailwind bg-white — use var(--arbor-paper-elevated)`).not.toMatch(/\bbg-white\b/);
      expect(code, `${f} uses a bare "white" literal — use var(--arbor-paper)`).not.toMatch(/["']white["']/);
    });
  }
});

/* PLAT-6 — repo-wide hex-creep guard. The design constraint is tokens
   (--arbor-*) only; raw hex literals in component code drift the palette and
   evade the token↔CSS consistency checks above. Some hex is legitimate —
   SVG artwork (ArborMascot, StoryIllustration, Avatar palettes),
   confetti/brand literals, print-CSS template strings — so the guard is a
   RATCHET: every hex value currently present in any .tsx file under
   src/components is snapshotted below per file, and the suite fails when
     (a) a hex literal appears in a file not listed here,
     (b) a NEW hex value appears in a listed file, or
     (c) a listed value disappears (stale allowlist — ratchet it down).
   To fix a failure: use a var(--arbor-*) token. Only extend the allowlist for
   genuine SVG-art / print-CSS / brand-literal cases, in a reviewed commit. */
const HEX_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

/** file (POSIX path relative to src/) → sorted unique lowercased hex literals allowed there */
const HEX_ALLOWLIST: Record<string, readonly string[]> = {
  "components/auth/LoginScreen.tsx": ["#1976d2", "#4caf50", "#ff3d00", "#ffc107"], // Google logo SVG
  "components/kidmode/KidDashboard.tsx": ["#58a6ff"],
  "components/kidmode/KidsStudioSessionViews.tsx": ["#14225a", "#3aa877", "#5cc28e", "#7fd1a8", "#ffb3a7"], // H24: Sprout SVG art, ported from the KS-Studio board's own drawing
  "components/layout/AdminDashboard.tsx": ["#fff"],
  "components/layout/SettingsModal.tsx": ["#eef6f1"],
  "components/overview/CourseCard.tsx": ["#fff"],
  "components/overview/DailyPlanCard.tsx": ["#fff"],
  "components/overview/DailyPlayCard.tsx": ["#fff"],
  "components/practice/EarlyReadingTrack.tsx": ["#fff", "#ffffff"],
  "components/practice/MemoryMatch.tsx": ["#fff"],
  "components/practice/MimicMatch.tsx": ["#1c222b", "#5fce97", "#a8a093"], // game canvas art
  "components/practice/WordWorldTab.tsx": ["#fff"],
  "components/profile/AvatarCreator.tsx": ["#fff"],
  "components/stories/StoryIllustration.tsx": [
    // SVG illustration palette — allowlisted art file
    "#5fae86", "#6f9e6f", "#7a6bd8", "#8fc3a3", "#9bbf8f", "#a89cda", "#bcd9c6", "#c2785f",
    "#c7c0e8", "#cfe0c2", "#cfe6f6", "#d79f86", "#dcd6f4", "#e4f0fa", "#e7c6b6", "#ece9fb",
    "#f3b24d", "#f4d991", "#f6b27a", "#f6cdd9", "#f6d9b8", "#fbe1ea", "#fbeede", "#fce39a",
  ],
  "components/tabs/ComicsTab.tsx": ["#fff"],
  "components/ui/ArborMascot.tsx": ["#16352a", "#5fce97", "#ef8a52", "#f3a886", "#fff", "#ffffff"], // mascot SVG
  "components/ui/HeroAvatar.tsx": ["#fff"],
  "components/ui/HeroCrest.tsx": ["#fff"],
  "components/ui/ProvenanceBadge.tsx": ["#fff"],
};

describe("hex-creep guard — src/components/**/*.tsx stays on the token allowlist", () => {
  const componentsDir = path.join(here, "..", "components");

  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return walk(p);
      return e.name.endsWith(".tsx") ? [p] : [];
    });

  const found = new Map<string, string[]>(); // rel path → sorted unique lowercased hexes
  for (const abs of walk(componentsDir)) {
    const rel = path.relative(path.join(here, ".."), abs).split(path.sep).join("/");
    const hexes = [...new Set((readFileSync(abs, "utf8").match(HEX_RE) ?? []).map((h) => h.toLowerCase()))].sort();
    if (hexes.length > 0) found.set(rel, hexes);
  }

  it("scans a non-trivial component set (sanity)", () => {
    expect(found.size).toBeGreaterThan(10);
  });

  it("no hex literals outside the allowlist (new file or new value = creep)", () => {
    const violations: string[] = [];
    for (const [rel, hexes] of found) {
      const allowed = new Set(HEX_ALLOWLIST[rel] ?? []);
      for (const h of hexes) {
        if (!allowed.has(h)) violations.push(`${rel}: ${h}`);
      }
    }
    expect(
      violations,
      `Hex creep detected — use a var(--arbor-*) token instead (or, for genuine ` +
        `SVG art / print-CSS, extend HEX_ALLOWLIST in a reviewed commit):\n${violations.join("\n")}`,
    ).toEqual([]);
  });

  it("allowlist carries no stale entries (ratchet down when hex is removed)", () => {
    const stale: string[] = [];
    for (const [rel, allowed] of Object.entries(HEX_ALLOWLIST)) {
      const present = new Set(found.get(rel) ?? []);
      for (const h of allowed) {
        if (!present.has(h)) stale.push(`${rel}: ${h}`);
      }
    }
    expect(
      stale,
      `HEX_ALLOWLIST entries no longer present in source — delete them so the ratchet only tightens:\n${stale.join("\n")}`,
    ).toEqual([]);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   W4.1 — flat-register token-leak freeze (provisional-pending-GD-2).
   :root declares the glass/2035 palette; the flat clinical block
   (.arbor-app,.arbor-parent) historically re-declared only a subset, so the
   remaining :root tokens LEAKED glass values into the flat register. The
   freeze byte-copies today's resolved values into the flat block so rendering
   is unchanged and a future GD-2 retint edits ONE block. This suite pins that
   contract: every :root custom property must be re-declared in the flat
   block, and the frozen values must equal the :root ones — except the
   documented exception sets below.
   ═══════════════════════════════════════════════════════════════════════════ */

/** P1-NEXTLEVEL critic r2 (journal + consult design) — six exact flat-scope
    replacements: the jewel -soft tokens were still gradients in the parent
    register (green-soft was already flat), so every icon disc counted as a
    gradient (26 on #/journal; the law is one, the CTA). Each = the old
    gradient midpoint (10%) composited over the flat --arbor-paper #fbfaf7.
    :root keeps its glass gradients; tokens.contrast.test pins "no gradient
    -soft in the parent scope". */
const P1_NEXTLEVEL_FLAT_SOFTS: Readonly<Record<string, string>> = {
  "--arbor-clay-soft": "#ebf2f8",
  "--arbor-peach-soft": "#fbede1",
  "--arbor-lav-soft": "#f3eff7",
  "--arbor-yellow-soft": "#fbf4e2",
  "--arbor-pink-soft": "#fae8ee",
  "--arbor-sky-soft": "#e3f2f6",
};

/** The 24 tokens the flat block ALREADY overrode by design (the clinical
    re-skin). Their values intentionally differ from :root — GD-1/GD-2 own any
    change to this set. */
const FLAT_INTENTIONAL_OVERRIDES = new Set([
  "--arbor-paper", "--arbor-paper-elevated", "--arbor-paper-deep", "--arbor-paper-sunk",
  "--arbor-paper-tinted",
  "--shadow-xs", "--shadow-sm", "--shadow-md", "--shadow-lg", "--shadow-xl",
  "--glass-blur", "--glass-border",
  "--arbor-rule", "--arbor-rule-strong",
  "--arbor-ink", "--arbor-ink-soft", "--arbor-muted", "--arbor-faint",
  "--arbor-clay", "--arbor-clay-deep", "--arbor-clay-dim", "--arbor-clay-border",
  "--arbor-green-soft", "--arbor-green-ink",
  ...Object.keys(P1_NEXTLEVEL_FLAT_SOFTS),
]);

/** CR-01: only the two primary CTA gradients receive authorized AA stops.
    They remain literal in the flat scope to avoid inherited var() surprises.
    The decorative progress gradient is now the same frozen literal in both
    scopes and remains subject to the ordinary byte-copy assertion. */
const FLAT_RESOLVED_INLINE: Record<string, string> = {
  "--arbor-gradient-primary": "linear-gradient(135deg, #1a6be8, #1558c0 60%, #124da8)",
  "--gradient-cta": "linear-gradient(135deg, #1a6be8, #1558c0 60%, #124da8)",
};

/** Independent pre-CR01 effective declarations, captured during round-one
 * source inspection (2026-09-03). These literal expectations never read
 * indexCss. Keep them fixed when editing CSS: only the exact CR01 replacements
 * below are authorized. The flat baseline shares unchanged literals, then
 * records its pre-existing overrides, including its extra surface tokens. */
const PRE_CR01_ROOT_BASELINE: Readonly<Record<string, string>> = {
  "--arbor-paper": "#f7f8f5",
  "--arbor-paper-elevated": "#ffffff",
  "--arbor-paper-deep": "#f1f4f2",
  "--arbor-paper-sunk": "#e9eeec",
  "--arbor-ink": "#1a1a2e",
  "--arbor-ink-soft": "#2d3748",
  "--arbor-muted": "#475569",
  "--arbor-faint": "#64748b",
  "--arbor-rule": "rgba(28, 56, 74, 0.11)",
  "--arbor-rule-strong": "rgba(28, 56, 74, 0.2)",
  "--mobile-nav-h": "58px",
  "--arbor-clay": "#58a6ff",
  "--arbor-clay-deep": "#1f6feb",
  "--arbor-clay-dim": "rgba(88, 166, 255, 0.12)",
  "--arbor-clay-soft": "linear-gradient(135deg, rgba(88,166,255,0.15), rgba(88,166,255,0.05))",
  "--arbor-clay-glow": "0 0 20px rgba(88, 166, 255, 0.3)",
  "--arbor-clay-border": "rgba(88, 166, 255, 0.2)",
  "--arbor-green-soft": "linear-gradient(135deg, rgba(52,211,153,0.15), rgba(52,211,153,0.05))",
  "--arbor-green-ink": "#059669",
  "--arbor-sage": "#10b981",
  "--arbor-gradient-primary": "linear-gradient(135deg, var(--arbor-clay), var(--arbor-clay) 60%, var(--arbor-clay-deep))",
  "--arbor-gradient-lav": "linear-gradient(135deg, var(--arbor-lav), var(--arbor-lav-ink))",
  "--shadow-lav": "0 8px 20px rgba(167,139,250,0.28)",
  "--arbor-gradient-progress": "linear-gradient(90deg, var(--arbor-clay), var(--arbor-clay-deep))",
  "--arbor-peach": "#f97316",
  "--arbor-peach-soft": "linear-gradient(135deg, rgba(249,115,22,0.15), rgba(249,115,22,0.05))",
  "--arbor-peach-ink": "#b45309",
  "--arbor-peach-glow": "0 0 16px rgba(249,115,22,0.2)",
  "--arbor-lav": "#a78bfa",
  "--arbor-lav-soft": "linear-gradient(135deg, rgba(167,139,250,0.15), rgba(167,139,250,0.05))",
  "--arbor-lav-ink": "#6d28d9",
  "--arbor-lav-glow": "0 0 16px rgba(167,139,250,0.2)",
  "--arbor-yellow": "#fbbf24",
  "--arbor-yellow-soft": "linear-gradient(135deg, rgba(251,191,36,0.15), rgba(251,191,36,0.05))",
  "--arbor-yellow-ink": "#b45309",
  "--arbor-yellow-glow": "0 0 16px rgba(251,191,36,0.2)",
  "--arbor-pink": "#ec4899",
  "--arbor-pink-soft": "linear-gradient(135deg, rgba(236,72,153,0.15), rgba(236,72,153,0.05))",
  "--arbor-pink-ink": "#be185d",
  "--arbor-pink-glow": "0 0 16px rgba(236,72,153,0.2)",
  "--arbor-sky": "#0ea5e9",
  "--arbor-sky-soft": "linear-gradient(135deg, rgba(14,165,233,0.15), rgba(14,165,233,0.05))",
  "--arbor-sky-ink": "#0369a1",
  "--arbor-sky-glow": "0 0 16px rgba(14,165,233,0.2)",
  "--arbor-blue": "#58a6ff",
  "--arbor-ochre": "#f59e0b",
  "--arbor-danger": "#ef4444",
  "--glass-blur": "blur(12px)",
  "--glass-border": "1.5px solid rgba(88, 166, 255, 0.2)",
  "--t-caption": "10px",
  "--t-xs": "0.75rem",
  "--t-sm": "0.8125rem",
  "--t-body": "13px",
  "--t-md": "1.0625rem",
  "--t-lg": "1.1875rem",
  "--t-xl": "1.4375rem",
  "--t-display": "26px",
  "--arbor-on-accent": "#ffffff",
  "--arbor-cam-stage": "#1c222b",
  "--arbor-on-dark-muted": "#a8a093",
  "--arbor-green-cta-start": "#58a6ff",
  "--arbor-green-mid": "#79b8ff",
  "--arbor-paper-tinted": "rgba(88,166,255,0.06)",
  "--arbor-cam-floor": "#16352a",
  "--arbor-muted-alt": "#69747f",
  "--gradient-cta": "linear-gradient(135deg, var(--arbor-green-cta-start), var(--arbor-clay) 60%, var(--arbor-clay-deep))",
  "--arbor-pack-courage": "#e2562d",
  "--arbor-pack-responsibility": "#d7aa55",
  "--arbor-pack-growth": "#6f9e6f",
  "--arbor-pack-wisdom": "#68b4ff",
  "--arbor-metric-resilience": "#a07af8",
  "--arbor-metric-empathy": "#38c8f0",
  "--arbor-pack-truth": "#4f6ae6",
  "--arbor-metric-truth": "#4f6ae6",
  "--font-display": "'Fraunces', 'Frank Ruhl Libre', Georgia, 'Times New Roman', serif",
  "--font-sans": "'Nunito', 'Heebo', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
  "--font-editorial": "'Instrument Serif', Georgia, serif",
  "--t-base": "0.9375rem",
  "--t-2xl": "1.75rem",
  "--touch-min": "44px",
  "--r-sm": "10px",
  "--r": "14px",
  "--r-lg": "18px",
  "--r-xl": "22px",
  "--shadow-xs": "0 1px 2px rgba(22,35,45,0.04)",
  "--shadow-sm": "0 4px 12px rgba(22,35,45,0.06)",
  "--shadow-md": "0 10px 24px rgba(22,35,45,0.08)",
  "--shadow-lg": "0 18px 38px rgba(22,35,45,0.1)",
  "--shadow-xl": "0 24px 56px rgba(22,35,45,0.13)",
  "--shadow-green": "0 0 24px rgba(52,211,153,0.25)",
  "--ring": "0 0 0 3px rgba(88, 166, 255, 0.18)",
  "--page-max": "1480px",
  "--content-max": "1040px",
  "--rail-width": "360px",
  "--shell-pad-x": "clamp(16px, 3vw, 48px)"
};

const PRE_CR01_FLAT_BASELINE: Readonly<Record<string, string>> = {
  ...PRE_CR01_ROOT_BASELINE,
  "--arbor-paper": "#fbfaf7",
  "--arbor-paper-deep": "#eef3fb",
  "--arbor-paper-sunk": "#e7eeea",
  "--arbor-paper-tinted": "#eef3fb",
  "--shadow-xs": "0 1px 2px rgba(20,34,90,.04)",
  "--shadow-sm": "0 3px 12px rgba(20,34,90,.045)",
  "--shadow-md": "0 8px 24px -18px rgba(20,34,90,.16)",
  "--shadow-lg": "0 12px 30px -22px rgba(20,34,90,.18)",
  "--shadow-xl": "0 16px 36px -24px rgba(20,34,90,.2)",
  "--glass-blur": "none",
  "--glass-border": "1px solid #e8eee9",
  "--arbor-rule": "#e8eee9",
  "--arbor-rule-strong": "#e8eef7",
  "--arbor-ink": "#14225a",
  "--arbor-ink-soft": "#1a2e4a",
  "--arbor-muted": "#6b7a6e",
  "--arbor-faint": "#8a958e",
  "--accent": "#2b7fff",
  "--arbor-clay": "#2b7fff",
  "--arbor-clay-deep": "#1a6be8",
  "--arbor-clay-dim": "rgba(43,127,255,0.10)",
  "--arbor-clay-border": "rgba(43,127,255,0.18)",
  "--arbor-green-soft": "#e7f6ef",
  "--arbor-green-ink": "#047857",
  "--arbor-hero-grad": "linear-gradient(140deg, #2b7fff 0%, #2b7fff 48%, #1f8a8c 108%)",
  "--arbor-coach-grad": "linear-gradient(140deg, #eaf2ff, #e3eefa)",
  "--arbor-avatar-grad": "linear-gradient(135deg, #2b7fff, #1f6fe0)",
  "--arbor-tint": "#eef3fb",
  "--arbor-tint-2": "#eaf2ff",
  "--arbor-track": "#e7eeea",
  "--arbor-success": "#10b981",
  "--arbor-topbar-band": "#eef3fb",
  "--arbor-subtab-active": "#14225a",
  "--arbor-subtab-on-ink": "#ffffff",
  "--arbor-gradient-primary": "linear-gradient(135deg, #58a6ff, #58a6ff 60%, #1f6feb)",
  "--arbor-gradient-progress": "linear-gradient(90deg, #58a6ff, #1f6feb)",
  "--gradient-cta": "linear-gradient(135deg, #58a6ff, #58a6ff 60%, #1f6feb)"
};

/** W2-CAREPRO c2 r1 — three exact ADDITIONS (both scopes): flat 9% washes of
 *  peach/lav/pink over paper-elevated, so a page's only gradient is its CTA.
 *  Contrast-pinned in tokens.contrast.test.ts (TINTS). */
const W2_CAREPRO_FLAT_WASHES: Readonly<Record<string, string>> = {
  "--arbor-peach-wash": "#fef2ea",
  "--arbor-lav-wash": "#f7f5ff",
  "--arbor-pink-wash": "#fdeff6",
  // The one shell token for sticky offsets inside <main> (sub-nav rail + 16px).
  "--sticky-offset": "calc(1rem + 44px + 16px)",
  // W2-CAREPRO c2 r2: the lg topbar band outside <main> (Topbar.tsx height).
  // v3 F-SHELL-2 re-pin: the header band is 64 px (was 74 px).
  "--shell-topbar-h": "64px",
};

/** B-DESIGN-02 — the P7-DESIGN token move, AUTHORIZED by the framer decision
 *  (REJECTIONS.md §"Framer decision — P7-DESIGN direction", Guy 7 Oct: "do the
 *  right combination" → Option A + three B elements; decision 2 "font swap" taken).
 *  Exact values, both scopes byte-identical (the W4.1 freeze still holds):
 *  · --font-sans: Nunito/Heebo → ONE Latin-first stack Instrument Sans / IBM Plex
 *    Sans Hebrew (the kid register keeps Nunito/Heebo through its .arbor-play pin);
 *  · the top type steps, hero/title weights and the editorial size-adjust;
 *  · depth = hairline ring + one 2 px lift; the deep shadow for the primary card;
 *  · three fixed-strength shelf washes by the shipped 9 % (yellow 11 %) formula
 *    (contrast-pinned in tokens.contrast.test.ts TINTS);
 *  · the 44 px shelf-glyph chip. */
const B_DESIGN_02_TOKENS: Readonly<Record<string, string>> = {
  "--font-sans": "'Instrument Sans', 'IBM Plex Sans Hebrew', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
  "--t-kicker": "0.75rem",
  "--t-title": "1.375rem",
  "--t-say": "1.5rem",
  "--t-hero": "2.125rem",
  "--arbor-w-hero": "500",
  "--arbor-w-title": "600",
  "--arbor-editorial-adjust": "0.5",
  // polish 2 Dec (palette): the boards' e1 (tile) and e3 (the one focus card).
  "--arbor-shadow-card": "0 0 0 1px #14225a0f, 0 1px 2px #14225a0d",
  "--arbor-shadow-primary": "0 0 0 1px #14225a0d, 0 40px 80px -40px #14225a73, 0 8px 20px -12px #14225a2e",
  "--arbor-sky-wash": "#e9f7fd",
  "--arbor-green-wash": "#e9f9f4",
  "--arbor-yellow-wash": "#fff8e7",
  "--arbor-glyph-chip": "44px",
};
/** B-DESIGN-02 — sticky chrome glass (top bar + dock only), parent scope only:
 *  paper #fbfaf7 at 80 % (= color-mix(paper 80%, transparent)) + blur 14 px.
 *  Framer decision 3 ("glass on chrome") taken. */
const B_DESIGN_02_FLAT_CHROME: Readonly<Record<string, string>> = {
  "--arbor-chrome-glass": "#f4f6fbcc",   // polish 2 Dec: the room (--z0) at 80 %
  "--arbor-chrome-blur": "saturate(1.4) blur(14px)",
};

/** v3 VIS-02 — one ink/soft pair per registry domain (lib/domains/registry.ts),
 *  both scopes byte-identical (the W4.1 freeze holds). Every value ALIASES a
 *  shipped AA token, so no new colour enters the palette: the mock's soft hexes
 *  had no token, so the nearest shipped washes stand in (talking takes the
 *  tinted well; there is no clay wash). Body shares thinking's pair and family
 *  shares hands' ink (#92400e); the domain glyph and name disambiguate.
 *  Contrast-pinned per domain in tokens.contrast.test.ts. */
const V3_DOMAIN_TOKENS: Readonly<Record<string, string>> = Object.fromEntries(
  // polish 2 Dec (palette): the boards' eight area colours, exact (lib/domains/visuals
  // DOMAIN_PALETTE). Hue literal; ink = the hue unless it fails 4.5:1 somewhere
  // (Hands); soft = the board tint.
  DOMAIN_IDS.flatMap((id) => {
    const c = DOMAIN_PALETTE[id];
    return [
      [`--arbor-domain-${id}`, c.hue],
      [`--arbor-domain-${id}-ink`, c.ink === c.hue ? `var(--arbor-domain-${id})` : c.ink],
      [`--arbor-domain-${id}-soft`, c.soft],
    ];
  }),
);

/** polish 2 Dec (palette) — the app's ground, hairlines and secondary inks align
 *  with the boards (arbor2030.css / AB-Foundations › Colour by role). Flat scope
 *  (the app) only; contrast-pinned in tokens.contrast.test.ts. */
const POLISH_2DEC_FLAT: Readonly<Record<string, string>> = {
  "--arbor-paper": "#f4f6fb",
  "--arbor-rule": "#e6ebf2",
  "--arbor-rule-strong": "#cfd8e3",
  "--arbor-ink-soft": "#2d3a66",
  "--arbor-muted": "#4a5878",
  "--glass-border": "1px solid #e6ebf2",
};

/** Exact replacements, not permission to change these tokens arbitrarily.
 * Root progress changes representation only: its pre-change resolved colours
 * stay pinned by the existing decorative-progress assertion. */
const CR01_APPROVED_ROOT: Readonly<Record<string, string>> = {
  "--arbor-faint": "var(--arbor-muted)",
  "--arbor-clay": "#1558c0",
  "--arbor-clay-deep": "#124da8",
  "--arbor-clay-ink": "var(--arbor-clay-deep)",
  "--arbor-green-ink": "#066446",
  "--arbor-gradient-primary": "linear-gradient(135deg, var(--arbor-green-cta-start), var(--arbor-clay) 60%, var(--arbor-clay-deep))",
  "--arbor-gradient-progress": "linear-gradient(90deg, #58a6ff, #1f6feb)",
  "--arbor-peach-ink": "#92400e",
  "--arbor-yellow-ink": "#92400e",
  "--arbor-pink-ink": "#9d174d",
  "--arbor-sky-ink": "#075985",
  "--arbor-green-cta-start": "#1a6be8",
  "--arbor-muted-alt": "var(--arbor-muted)",
  ...W2_CAREPRO_FLAT_WASHES,
  ...B_DESIGN_02_TOKENS,
  ...V3_DOMAIN_TOKENS,
};

const CR01_APPROVED_FLAT: Readonly<Record<string, string>> = {
  "--arbor-muted": "#475569",
  "--arbor-faint": "var(--arbor-muted)",
  "--accent": "var(--arbor-clay)",
  "--arbor-clay": "#1558c0",
  "--arbor-clay-deep": "#124da8",
  "--arbor-clay-ink": "var(--arbor-clay-deep)",
  "--arbor-green-ink": "#066446",
  "--arbor-gradient-primary": "linear-gradient(135deg, #1a6be8, #1558c0 60%, #124da8)",
  "--arbor-peach-ink": "#92400e",
  "--arbor-yellow-ink": "#92400e",
  "--arbor-pink-ink": "#9d174d",
  "--arbor-sky-ink": "#075985",
  "--arbor-green-cta-start": "#1a6be8",
  "--arbor-muted-alt": "var(--arbor-muted)",
  "--gradient-cta": "linear-gradient(135deg, #1a6be8, #1558c0 60%, #124da8)",
  ...W2_CAREPRO_FLAT_WASHES,
  ...P1_NEXTLEVEL_FLAT_SOFTS,
  ...B_DESIGN_02_TOKENS,
  ...B_DESIGN_02_FLAT_CHROME,
  ...V3_DOMAIN_TOKENS,
  ...POLISH_2DEC_FLAT,
};

function tokenBaselineDrift(
  actual: ReadonlyMap<string, string>,
  baseline: Readonly<Record<string, string>>,
  approved: Readonly<Record<string, string>>,
): string[] {
  const expected = { ...baseline, ...approved };
  const names = new Set([...Object.keys(expected), ...actual.keys()]);
  return [...names].sort().flatMap((name) => actual.get(name) === expected[name] ? [] :
    [name + ": expected [" + expected[name] + "], received [" + actual.get(name) + "]"]);
}

describe("W4.1 token-leak freeze — flat block mirrors :root byte-for-byte", () => {
  /** Extract `sel { ... }` body (first block whose header line matches). */
  const blockBody = (css: string, header: RegExp): string => {
    const m = header.exec(css);
    if (!m) return "";
    const open = css.indexOf("{", m.index);
    const close = css.indexOf("\n}", open); // top-level blocks in index.css close at col 0
    return css.slice(open + 1, close);
  };

  /** name → last-declared value (later duplicate wins, matching the cascade). */
  const declsOf = (body: string): Map<string, string> => {
    const out = new Map<string, string>();
    // strip comments so commented-out decls don't count
    const clean = body.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of clean.matchAll(/(?:^|[;{\s])(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
      out.set(m[1], m[2].replace(/\s+/g, " ").trim());
    }
    return out;
  };

  const rootDecls = declsOf(blockBody(indexCss, /^:root\s*$|^:root\s*\{/m));
  const flatDecls = declsOf(blockBody(indexCss, /^\.arbor-app,\s*\n\.arbor-parent/m));

  it("parses both blocks (sanity)", () => {
    expect(rootDecls.size).toBeGreaterThanOrEqual(95);
    expect(flatDecls.size).toBeGreaterThanOrEqual(95); // 95 mirrored + flat-only tokens
  });

  it("every :root custom property is re-declared in the flat block (no leak)", () => {
    const missing = [...rootDecls.keys()].filter((k) => !flatDecls.has(k));
    expect(
      missing,
      `:root tokens leaking glass values into the flat register — add a byte-copied ` +
        `declaration to the W4.1 freeze block in index.css:\n${missing.join("\n")}`,
    ).toEqual([]);
    const overlap = [...rootDecls.keys()].filter((k) => flatDecls.has(k)).length;
    expect(overlap).toBeGreaterThanOrEqual(95);
  });

  it("frozen values are string-equal to :root (outside the two exception sets)", () => {
    const drift: string[] = [];
    for (const [name, rootVal] of rootDecls) {
      if (FLAT_INTENTIONAL_OVERRIDES.has(name)) continue;
      if (name in FLAT_RESOLVED_INLINE) continue;
      const flatVal = flatDecls.get(name);
      if (flatVal !== rootVal) drift.push(`${name}: root=[${rootVal}] flat=[${flatVal}]`);
    }
    expect(
      drift,
      `W4.1 freeze drift — the flat block must byte-copy :root until GD-2 rules:\n${drift.join("\n")}`,
    ).toEqual([]);
  });

  it("resolved-inline CTA exceptions carry the authorized CR-01 literals", () => {
    for (const [name, expected] of Object.entries(FLAT_RESOLVED_INLINE)) {
      // the :root source must still be var()-based (else fold back to byte-copy)
      expect(rootDecls.get(name), `${name} in :root should still reference var()`).toContain("var(");
      expect(flatDecls.get(name), `${name} frozen literal drifted`).toBe(expected);
    }
  });

  it("pins every root/flat token to the independent baseline plus exact CR01 corrections", () => {
    expect(tokenBaselineDrift(rootDecls, PRE_CR01_ROOT_BASELINE, CR01_APPROVED_ROOT)).toEqual([]);
    expect(tokenBaselineDrift(flatDecls, PRE_CR01_FLAT_BASELINE, CR01_APPROVED_FLAT)).toEqual([]);
  });

  it("rejects unrelated palette drift even when root and flat change identically", () => {
    const changedCss = indexCss.replace(/(--arbor-lav\s*:\s*)#[0-9a-f]+/gi, "$1#c4b5fd");
    const root = declsOf(blockBody(changedCss, /^:root\s*$|^:root\s*\{/m));
    const flat = declsOf(blockBody(changedCss, /^\.arbor-app,\s*\n\.arbor-parent/m));
    // The old root-versus-flat equality check accepts this exact regression.
    expect(root.get("--arbor-lav")).toBe("#c4b5fd");
    expect(flat.get("--arbor-lav")).toBe(root.get("--arbor-lav"));
    for (const drift of [
      tokenBaselineDrift(root, PRE_CR01_ROOT_BASELINE, CR01_APPROVED_ROOT),
      tokenBaselineDrift(flat, PRE_CR01_FLAT_BASELINE, CR01_APPROVED_FLAT),
    ]) {
      expect(drift).toEqual(["--arbor-lav: expected [#a78bfa], received [#c4b5fd]"]);
    }
  });

  it("does not permit unrelated token additions/removals or arbitrary approved-token values", () => {
    for (const changed of [
      new Map([...rootDecls].filter(([name]) => name !== "--arbor-sage")),
      new Map(rootDecls).set("--unapproved-palette", "#fff"),
      new Map(rootDecls).set("--arbor-clay", "#58a6ff"),
    ]) {
      expect(tokenBaselineDrift(changed, PRE_CR01_ROOT_BASELINE, CR01_APPROVED_ROOT)).toHaveLength(1);
    }
  });
  it("polish 2 Dec: every registry domain has its hue, ink and soft in :root and the flat block, the board palette exactly", () => {
    const expected = DOMAIN_IDS.flatMap((id) => [`--arbor-domain-${id}`, `--arbor-domain-${id}-ink`, `--arbor-domain-${id}-soft`]);
    expect(Object.keys(V3_DOMAIN_TOKENS).sort()).toEqual([...expected].sort());
    for (const name of expected) {
      expect(rootDecls.get(name), `${name} in :root`).toBe(V3_DOMAIN_TOKENS[name]);
      expect(flatDecls.get(name), `${name} in the flat block`).toBe(V3_DOMAIN_TOKENS[name]);
    }
    // The board hexes (AB-Foundations › The eight areas; arbor2030.css --a-* / --a-*-t).
    expect(Object.fromEntries(DOMAIN_IDS.map((id) => [id, DOMAIN_PALETTE[id].hue]))).toEqual({
      talking: "#1558c0", moving: "#0a7a55", hands: "#b45309", thinking: "#6d28d9",
      playing: "#0b766e", feelings: "#be185d", body: "#4338ca", family: "#075985",
    });
    // Eight different hues: no two areas share a colour.
    expect(new Set(DOMAIN_IDS.map((id) => DOMAIN_PALETTE[id].hue)).size).toBe(DOMAIN_IDS.length);
    // No stray domain token outside the registry (a ninth area, or a renamed id).
    for (const decls of [rootDecls, flatDecls]) {
      expect([...decls.keys()].filter((k) => k.startsWith("--arbor-domain-")).sort()).toEqual([...expected].sort());
    }
  });

  it("the decorative progress gradient retains its pre-CR-01 value", () => {
    const frozen = "linear-gradient(90deg, #58a6ff, #1f6feb)";
    expect(rootDecls.get("--arbor-gradient-progress")).toBe(frozen);
    expect(flatDecls.get("--arbor-gradient-progress")).toBe(frozen);
  });

  it("intentional-override allowlist is exactly the pre-freeze 24 + the six P1-NEXTLEVEL r2 flat softs, all present", () => {
    expect(FLAT_INTENTIONAL_OVERRIDES.size).toBe(24 + Object.keys(P1_NEXTLEVEL_FLAT_SOFTS).length);
    expect(Object.keys(P1_NEXTLEVEL_FLAT_SOFTS)).toHaveLength(6);
    for (const name of FLAT_INTENTIONAL_OVERRIDES) {
      expect(rootDecls.has(name), `${name} gone from :root — update the allowlist`).toBe(true);
      expect(flatDecls.has(name), `${name} gone from the flat block — update the allowlist`).toBe(true);
    }
  });

  it("Hebrew font swap survives the freeze (html[lang=he] mirror present)", () => {
    // The flat block re-declares --font-display at .arbor-app scope, which beats
    // the inherited html[lang="he"] value; the mirror restores the Hebrew display.
    // B-DESIGN-02 (framer decision, 7 Oct): the body face is ONE Latin-first stack
    // for both locales, so neither Hebrew rule declares its own --font-sans any more
    // (re-pinned from `--font-sans: "Heebo"`); IBM Plex Sans Hebrew rides in that stack.
    const mirror = /html\[lang="he"\]\s+\.arbor-app,\s*\n\s*html\[lang="he"\]\s+\.arbor-parent\s*\{([^}]*)\}/.exec(indexCss);
    expect(mirror).not.toBeNull();
    expect(mirror![1]).toMatch(/--font-display:\s*"Frank Ruhl Libre"/);
    expect(mirror![1].replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/--font-sans/);
    const heRoot = /^html\[lang="he"\]\s*\{([^}]*)\}/m.exec(indexCss);
    expect(heRoot![1].replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/--font-sans/);
    expect(B_DESIGN_02_TOKENS["--font-sans"]).toMatch(/^'Instrument Sans', 'IBM Plex Sans Hebrew',/);
  });

  it("B-DESIGN-02: the kid register keeps its pre-change toy voice (.arbor-play pin, both locales)", () => {
    expect(indexCss).toContain(".arbor-play { --font-sans: 'Nunito', 'Heebo', -apple-system, BlinkMacSystemFont, system-ui, sans-serif; }");
    expect(indexCss).toContain('html[lang="he"] .arbor-play { --font-sans: "Heebo", "Assistant", -apple-system, system-ui, sans-serif; }');
  });

  it("W4.5: the CSS nth-child entrance stagger stays removed (Shell owns entrance)", () => {
    expect(indexCss).not.toContain("arbor-fade-up");
    expect(indexCss).not.toMatch(/main\s*>\s*div\s*>\s*\*:nth-child/);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   W4.4a — rgba()-creep ratchet over ALL of src/ (ts, tsx, css; test files
   excluded — allowlists live in them). rgba literals evade the hex guard on a
   technicality. GD-1 blocks deleting the existing ones (some may still
   render), so this is growth-prevention only: any INCREASE per file fails;
   decreases and file removals are auto-tolerated (no stale-baseline failure);
   a file not listed here must not introduce rgba at all.
   Baseline snapshot: 2026-08-11 (post-W4.1 freeze — index.css includes the 21
   rgba occurrences byte-copied from :root by the freeze block).
   ═══════════════════════════════════════════════════════════════════════════ */
const RGBA_BASELINE: Record<string, number> = {
  "components/auth/LoginScreen.tsx": 1,
  "components/profile/AddChildFields.tsx": 2, // B-SHELL-07: six rgba(52,178,119,…) → green-ink color-mix tokens
  "components/kidmode/ParentChallenge.tsx": 1,
  "components/plans/RoutinesCard.tsx": 1,
  "components/practice/EarlyReadingTrack.tsx": 2,
  "components/practice/HeroArcade.tsx": 1,
  "components/practice/MemoryMatch.tsx": 1,
  "components/practice/MimicMatch.tsx": 5,
  "components/practice/MimicStudioTab.tsx": 1,
  "components/profile/AvatarCreator.tsx": 5,
  "components/profile/ProfileEditDrawer.tsx": 1,
  "components/search/TopbarSearch.tsx": 1,
  "components/sections/Masterclasses.tsx": 1,
  "components/sections/Screening.tsx": 2,
  "components/stories/ComicReader.tsx": 1,
  "components/tabs/CoachTab.tsx": 1,
  "components/tabs/HeroJourneyTab.tsx": 3,
  "components/tabs/SciencePage.tsx": 1,
  "components/ui/Button.tsx": 2,
  "components/ui/EmotionAvatar.tsx": 1,
  "components/ui/HeroAvatar.tsx": 2,
  "components/ui/Modal.tsx": 1,
  "components/ui/playkit.tsx": 7,
  "components/ui/ProvenanceBadge.tsx": 1,
  "context/ToastContext.tsx": 3,
  "index.css": 57, // P1-NEXTLEVEL r2: six parent -soft gradients flattened (12 rgba stops gone)
  "lib/shareCard.ts": 2,
};

const srcRoot = path.join(here, "..");

const walkSrc = (dir: string, exts: readonly string[]): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walkSrc(p, exts);
    return exts.some((x) => e.name.endsWith(x)) ? [p] : [];
  });

const relOf = (abs: string): string => path.relative(srcRoot, abs).split(path.sep).join("/");
const isTestFile = (rel: string): boolean => /\.test\.(ts|tsx)$/.test(rel);

describe("rgba-creep ratchet — src/**/*.{ts,tsx,css} may only shrink", () => {
  const rgbaCount = (text: string): number => (text.match(/rgba\(/g) ?? []).length;
  const counts = new Map<string, number>();
  for (const abs of walkSrc(srcRoot, [".ts", ".tsx", ".css"])) {
    const rel = relOf(abs);
    if (isTestFile(rel)) continue; // ratchet baselines live in test files
    const n = rgbaCount(readFileSync(abs, "utf8"));
    if (n > 0) counts.set(rel, n);
  }
  /** Allowances that differ from the file's count (slack, or a stale file). */
  const slackOf = (c: ReadonlyMap<string, number>) =>
    Object.entries(RGBA_BASELINE)
      .filter(([rel, allowed]) => (c.get(rel) ?? 0) !== allowed)
      .map(([rel, allowed]) => `${rel}: allowance ${allowed}, file has ${c.get(rel) ?? 0}`);
  /** Files whose count exceeds their allowance (0 for an unlisted file). */
  const growthOf = (c: ReadonlyMap<string, number>) =>
    [...c].filter(([rel, n]) => n > (RGBA_BASELINE[rel] ?? 0)).map(([rel, n]) => `${rel}: ${n} > baseline ${RGBA_BASELINE[rel] ?? 0}`);
  /** The real file's text, edited, recounted into a copy of the real scan. */
  const recount = (rel: string, edit: (text: string) => string) => {
    const real = readFileSync(path.join(srcRoot, rel), "utf8");
    const mutated = edit(real);
    expect(mutated).not.toBe(real);
    return new Map(counts).set(rel, rgbaCount(mutated));
  };
  const ADD_CHILD = "components/profile/AddChildFields.tsx";

  it("scans a non-trivial set (sanity)", () => {
    expect(counts.size).toBeGreaterThan(20);
  });

  // B-INF-13: an allowance is the file's count, not a ceiling with slack — a decrease that
  // left the old number would let the next commit add rgba() back unseen.
  it("every allowance equals its file's current count (ratcheted down, no slack, no stale file)", () => {
    const slack = slackOf(counts);
    expect(slack, `ratchet RGBA_BASELINE down to the file counts:\n${slack.join("\n")}`).toEqual([]);
  });

  it("NEGATIVE CONTROL (B-INF-13): the real AddChildFields, one rgba() lighter, leaves slack that is caught", () => {
    // The 10 Oct shape: the file dropped a literal and its allowance kept the old number.
    const lighter = recount(ADD_CHILD, (text) => text.replace(/rgba\([^)]*\)/, "var(--arbor-green-ink)"));
    expect(slackOf(lighter)).toEqual([`${ADD_CHILD}: allowance ${RGBA_BASELINE[ADD_CHILD]}, file has ${RGBA_BASELINE[ADD_CHILD] - 1}`]);
  });

  it("no file grows its rgba() count; unlisted files introduce none", () => {
    const growth = growthOf(counts);
    expect(
      growth,
      `rgba() creep — use a var(--arbor-*) token instead (GD-1 blocks deleting old ` +
        `literals, but nothing may add new ones). If a decrease landed, ratchet the ` +
        `RGBA_BASELINE down in a reviewed commit:\n${growth.join("\n")}`,
    ).toEqual([]);
  });

  it("NEGATIVE CONTROL (B-INF-13): one rgba() added to real source is caught, listed file or not", () => {
    const grown = recount(ADD_CHILD, (text) => `${text}\nconst creep = "rgba(0, 0, 0, 0.1)";\n`);
    expect(growthOf(grown)).toEqual([`${ADD_CHILD}: ${RGBA_BASELINE[ADD_CHILD] + 1} > baseline ${RGBA_BASELINE[ADD_CHILD]}`]);
    const UNLISTED = "components/layout/AccountMenu.tsx";
    expect(RGBA_BASELINE[UNLISTED]).toBeUndefined();
    const fresh = recount(UNLISTED, (text) => `${text}\nconst creep = "rgba(0, 0, 0, 0.1)";\n`);
    expect(growthOf(fresh)).toEqual([`${UNLISTED}: 1 > baseline 0`]);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   W4.4b — hex-creep guard extension: src/lib/ + src/practice/ (.ts/.tsx,
   test files excluded — fixtures/allowlists live there). Same ratchet rules
   as the components guard above. GD-1 blocks the stale-green cleanup, so the
   values below (incl. legacy greens like #3cc081/#34b277) stay listed until
   that gate opens — the guard only prevents growth.
   ═══════════════════════════════════════════════════════════════════════════ */
const LIB_PRACTICE_HEX_ALLOWLIST: Record<string, readonly string[]> = {
  "lib/behaviorUtils.ts": ["#6f9e6f", "#9bbf5a", "#d7aa55", "#e08a3c", "#e2562d"],
  // B-ASKJB-14: the behaviour-log print CSS moved here from BehaviorsTab.
  "lib/behaviorExport.ts": ["#14160f", "#ccc", "#f0ece0"], // print-CSS template string
  "lib/domains/visuals.ts": ["#075985", "#0a7068", "#0a7451", "#0a7a55", "#0b766e", "#1558c0", "#4338ca", "#6d28d9", "#a24b08", "#b45309", "#be185d", "#e4f1f8", "#e8f5f3", "#eaf6f0", "#eef3fb", "#efeefd", "#f3effd", "#fcedf4", "#fdf3e6"], // polish 2 Dec: the board area palette, mirrored from index.css (tokens.test pins them equal)
  "lib/library/bookPrint.ts": ["#29333f", "#69747f", "#e8edea"], // H23: the parent-only printed book, same print-CSS palette as reportExport
  "lib/native.ts": ["#eef2ef"],
  "lib/plans/planPrint.ts": ["#1f8a5a", "#29333f", "#69747f", "#9aa0a8", "#e8edea"], // B-BOOK-79: the parent-only printed plan, same print-CSS palette as reportExport
  "lib/reportExport.ts": ["#1f8a5a", "#29333f", "#2a9c66", "#69747f", "#9aa0a8", "#e4f4ec", "#e8edea", "#fff"], // print-report CSS template
  "lib/shareCard.ts": ["#1f8a5a", "#29333f", "#34b277", "#3a4651", "#5f6b75", "#d6ebde", "#e4f4ec", "#eef6f0", "#fff", "#ffffff"], // share-card canvas art
  "lib/tokens.ts": ["#16352a", "#2a9c66", "#34b277", "#3cc081", "#3f8cc9", "#5fce97", "#69747f", "#7a6bd8", "#c2882a", "#d65f87", "#d9763f", "#eef6f1"], // legacy brand literals (GD-1)
  "practice/content.ts": ["#1f8a5a", "#2f7bbf", "#6354c4", "#a9780f", "#bd4f74", "#e4f4ec", "#e5f0fb", "#ece9fb", "#fbf1d4", "#fce2ec"],
  "practice/goalBuilder.ts": ["#34b277", "#3cc081", "#3f8cc9", "#7a6bd8", "#c2882a", "#d9763f", "#e07b5a"],
  "practice/playContent.ts": ["#1f8a5a", "#2f7bbf", "#6354c4", "#a9780f", "#bd4f74", "#cf6f37"],
};

describe("hex-creep guard — src/lib + src/practice stay on the token allowlist", () => {
  const found = new Map<string, string[]>();
  for (const dir of ["lib", "practice"]) {
    for (const abs of walkSrc(path.join(srcRoot, dir), [".ts", ".tsx"])) {
      const rel = relOf(abs);
      if (isTestFile(rel)) continue;
      const hexes = [...new Set((readFileSync(abs, "utf8").match(HEX_RE) ?? []).map((h) => h.toLowerCase()))].sort();
      if (hexes.length > 0) found.set(rel, hexes);
    }
  }

  it("scans both directories (sanity)", () => {
    expect([...found.keys()].some((r) => r.startsWith("lib/"))).toBe(true);
    expect([...found.keys()].some((r) => r.startsWith("practice/"))).toBe(true);
  });

  it("no hex literals outside the allowlist (new file or new value = creep)", () => {
    const violations: string[] = [];
    for (const [rel, hexes] of found) {
      const allowed = new Set(LIB_PRACTICE_HEX_ALLOWLIST[rel] ?? []);
      for (const h of hexes) {
        if (!allowed.has(h)) violations.push(`${rel}: ${h}`);
      }
    }
    expect(
      violations,
      `Hex creep in lib/practice — use a var(--arbor-*) token instead:\n${violations.join("\n")}`,
    ).toEqual([]);
  });

  it("allowlist carries no stale entries (ratchet down when hex is removed)", () => {
    const stale: string[] = [];
    for (const [rel, allowed] of Object.entries(LIB_PRACTICE_HEX_ALLOWLIST)) {
      const present = new Set(found.get(rel) ?? []);
      for (const h of allowed) {
        if (!present.has(h)) stale.push(`${rel}: ${h}`);
      }
    }
    expect(
      stale,
      `LIB_PRACTICE_HEX_ALLOWLIST entries no longer present — delete them so the ratchet only tightens:\n${stale.join("\n")}`,
    ).toEqual([]);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   OBJ-GROWTH-02 + TJB-16 + journey rgba (law 4) — a ZERO pin, not a ratchet.

   The two guards above are growth-preventers: a file already carrying a
   literal keeps carrying it, and the cleanup never has to happen. These four
   parent surfaces were the item's evidence — PhysicalGrowthCard's three
   HEX_* consts (behind a comment claiming an SVG stroke cannot take a CSS
   variable), its focus:ring-[#34b277] and three "#fff" fills; JourneyTab's
   today-card rgba(52,178,119,0.55); PlanKanban's "#fff" card, "#69747f"
   column tint and two rgba borders; DailyPlayTab's inline "#fff" CTA ink —
   and they are pinned at zero so nothing creeps back in behind a decrease.

   `rgb(` is included: neither guard above catches it (the rgba ratchet
   matches "rgba(" only), which is how the PhysicalGrowthCard CTA shipped one.
   ═════════════════════════════════════════════════════════════════════════ */
const RAW_COLOUR_ZERO = [
  "components/sections/PhysicalGrowthCard.tsx",
  "components/practice/JourneyTab.tsx",
  "components/plans/PlanSteps.tsx", // B-ASKJB-26: PlanKanban became the step list
  "components/tabs/DailyPlayTab.tsx",
] as const;

const RAW_COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\(/g;

/** Comments name the literals that were removed; only live code is scanned. */
const stripComments = (s: string): string =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("law 4 zero-pin — four parent surfaces carry no raw colour at all", () => {
  it("negative control: every literal these four files shipped is caught", () => {
    const shipped = [
      'const HEX_GREEN = "#34b277";',
      '"w-full rounded-xl px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-[#34b277]"',
      'style={{ background: "rgb(52,178,119)" }}',
      'border: "1px solid rgba(52,178,119,0.55)"',
      '{ status: "todo", label: "Not Started", tint: "text-[#69747f]" }',
      'color: "#fff"',
    ];
    for (const line of shipped) {
      expect([...line.matchAll(RAW_COLOUR)].length, line).toBeGreaterThan(0);
    }
    // …and a token reference is not a false positive.
    expect([...'color: "var(--arbor-on-accent)"'.matchAll(RAW_COLOUR)].length).toBe(0);
  });

  it("all four files are readable (a rename must fail loudly, not silently pass)", () => {
    for (const rel of RAW_COLOUR_ZERO) {
      expect(readFileSync(path.join(srcRoot, rel), "utf8").length).toBeGreaterThan(500);
    }
  });

  it("no raw hex, rgb() or rgba() in live code", () => {
    const violations: string[] = [];
    for (const rel of RAW_COLOUR_ZERO) {
      const live = stripComments(readFileSync(path.join(srcRoot, rel), "utf8"));
      for (const m of live.matchAll(RAW_COLOUR)) violations.push(`${rel}: ${m[0]}`);
    }
    expect(
      violations,
      `raw colour on a pinned parent surface — use a var(--arbor-*) token:\n${violations.join("\n")}`,
    ).toEqual([]);
  });
});

/* P7-DESIGN fix r1 (milestones design P1-2, 8 Oct): the 44 px desktop hero
   step was dead app-wide — the flat block re-declared --t-hero 2.125rem at
   .arbor-app/.arbor-parent AFTER the 1280 media rule, at equal specificity.
   The checker walks index.css in source order (the cascade order for equal
   specificity) and reports the last --t-hero each app scope receives with and
   without the ≥ 1280 media rules applied. */
export function heroCascade(css: string): { base: string | null; wide: string | null } {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const stack: { selectors: string[]; wide: boolean; media: boolean }[] = [];
  let buffer = "";
  let base: string | null = null;
  let wide: string | null = null;
  const take = (decl: string) => {
    const m = /^--t-hero\s*:\s*(.+)$/s.exec(decl.trim());
    const rule = stack[stack.length - 1];
    if (!m || !rule || !rule.selectors.some((s) => s === ".arbor-app" || s === ".arbor-parent")) return;
    const value = m[1].trim();
    const inMedia = stack.some((r) => r.media);
    const inWide = stack.some((r) => r.wide);
    if (inMedia && !inWide) return;
    if (!inMedia) base = value;
    wide = value;
  };
  for (const ch of src) {
    if (ch === "{") {
      const head = buffer.trim();
      stack.push({ selectors: head.split(",").map((s) => s.trim()), media: head.startsWith("@media"), wide: /^@media\s*\(min-width:\s*1280px\)/.test(head) });
      buffer = "";
    } else if (ch === "}") {
      take(buffer);
      stack.pop();
      buffer = "";
    } else if (ch === ";") {
      take(buffer);
      buffer = "";
    } else buffer += ch;
  }
  return { base, wide };
}

describe("P7-DESIGN fix r1 — the hero step: 34 px, 44 px at >= 1280 (the breakpoint wins the cascade)", () => {
  it("in the app scopes the last --t-hero is 2.125rem below 1280 and 2.75rem at >= 1280", () => {
    expect(heroCascade(indexCss)).toEqual({ base: "2.125rem", wide: "2.75rem" });
  });
  it("NEGATIVE CONTROL: the pre-fix order (breakpoint before the flat block) leaves 1280 at 2.125rem", () => {
    const before = "@media (min-width: 1280px) {\n  :root, .arbor-app, .arbor-parent { --t-hero: 2.75rem; }\n}\n.arbor-app,\n.arbor-parent {\n  --t-hero:   2.125rem;\n}\n";
    expect(heroCascade(before)).toEqual({ base: "2.125rem", wide: "2.125rem" });
  });
});
