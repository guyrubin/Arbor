/**
 * B-INF-06 — the weight limit. The rendered sweep (scripts/rendered-sweep.mjs) writes a
 * `weight` block per cell; this ratchet reads the NEWEST sweeps/<run>/sweep.json whose cells
 * carry it and fails when:
 *   1. any route × viewport × lang in scripts/weight-baseline.json is heavier on any metric
 *      (the baseline is written once from a real sweep by scripts/weight-baseline.mjs and only
 *      ever lowered by hand), or
 *   2. a redesigned route breaks a hard cap: ≤ 7 tappable above the fold at 375, ≤ 4 text
 *      sizes, 0 text under 12 px, 0 upper-case, 0 gradients, ≤ 2 screens. A cap the measured
 *      baseline already violates is a `todo` naming the number — never a loosened cap.
 * With no sweep carrying weight blocks, or no baseline, the sweep-reading suites SKIP (CI
 * without a sweep stays green); the unit suite below always runs.
 *
 * B-INF-08 (29 Oct): My child (`development`) and Together (`practice`) are capped at 375 and
 * 1280 EN+HE; the capture sheet is measured open (`journal … capture-open`, weighed in its
 * dialog); `verdictTokens` (scripts/capture/verdict-tokens.mjs) must be 0 on every cell of a
 * capped route. B-INF-09: the chrome's own block (`chromeWeight`, over [data-chrome]) is capped
 * on every base cell. ARBOR_SWEEP_JSON=<sweep.json> points the suites at one run (a release
 * sweep written outside sweeps/).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHROME_CAPS as CAPS_OF_RECORD, chromeCapViolations as violationsOf, chromeSummary, chromeWeightTotals } from "./capture/chrome-weight.mjs";

type Metric = "tappableAboveFold" | "tappable" | "textSizes" | "under12" | "uppercase" | "uppercaseStray" | "gradients" | "screens" | "verdictTokens";
type Weight = Partial<Record<Metric, number>> & Record<Exclude<Metric, "verdictTokens" | "uppercaseStray">, number>;
type ChromeMetric = "tappable" | "uppercase" | "gradients" | "under12" | "sub44";
type ChromeWeight = Record<ChromeMetric | "textSizes", number> & { regions?: string[] };
type Cell = { route: string; viewport: string; lang: string; state?: string; mounted?: boolean; weight?: Weight; chromeWeight?: ChromeWeight };
/** B-DESIGN-09 R7: a recorded cap ruling, keyed `route|metric` (every viewport/lang of the route) or `route|viewport|metric`. */
type CapRuling = { date: string; item: string; reason: string };
type Baseline = { generatedFrom?: string; cells: Record<string, Weight>; capRulings?: Record<string, CapRuling> };

/** The ruling that covers a baseline cell's broken cap, if one is recorded. */
export function capRulingFor(baseline: Pick<Baseline, "capRulings">, key: string, metric: Metric): CapRuling | null {
  const [route, viewport] = key.split("|");
  return baseline.capRulings?.[`${route}|${viewport}|${metric}`] ?? baseline.capRulings?.[`${route}|${metric}`] ?? null;
}

const METRICS: Metric[] = ["tappableAboveFold", "tappable", "textSizes", "under12", "uppercase", "uppercaseStray", "gradients", "screens", "verdictTokens"];
export const REDESIGNED = ["overview", "behaviors", "journal", "profile", "milestones", "consult", "development", "practice"] as const;
/** B-INF-08: named states weighed like a route (keyed route|viewport|lang|state). */
export const MEASURED_STATES = ["capture-open"] as const;
/**
 * Hard caps; `at375` = the cap applies to the 375-wide cells only; `lang` = to that language's cells only.
 * B-DESIGN-09 R2 (decided 29 Nov, Claude under Guy's delegation): DESIGN.md's 12 px tracked EN kicker wins over
 * B-INF-06's 0-uppercase cap. EN: upper case only on kicker elements (`.kicker`, `.arbor-type-kicker`), at most
 * one kicker per section — `uppercaseStray` (non-kicker upper case + surplus kickers) must be 0. HE: no upper
 * case at all (DESIGN.md RTL), the raw `uppercase` count stays capped at 0.
 */
export const HARD_CAPS: { metric: Metric; max: number; at375?: boolean; lang?: "en" | "he" }[] = [
  { metric: "tappableAboveFold", max: 7, at375: true },
  { metric: "textSizes", max: 4 },
  { metric: "under12", max: 0 },
  { metric: "uppercase", max: 0, lang: "he" },
  { metric: "uppercaseStray", max: 0 },
  { metric: "gradients", max: 0 },
  { metric: "screens", max: 2 },
  { metric: "verdictTokens", max: 0 },
];
/**
 * B-INF-09 — the chrome's caps (P4 B-INF-09 What): ≤ 8 tappable, 0 upper case, 0 gradients,
 * 0 text under 12 px, 0 controls under 44 px. A cap the measured chrome breaks is a `todo`
 * naming the number and the decision that owns it — never a loosened cap.
 */
export const CHROME_CAPS = CAPS_OF_RECORD as readonly { metric: ChromeMetric; max: number }[]; // one home: scripts/capture/chrome-weight.mjs
/** Measured 29 Oct (sweep at 1d763e2): 9 tappable on the phone, 12 on the desktop. B-SHELL-35
 *  (decision 28 Nov: Kid Mode leaves the chrome; everything personal behind the identity chip; the
 *  sidebar is the phone bar's four places + "Tell Arbor or ask"; the top bar is Safety · offline ·
 *  search) removed the doors, so CHROME_CAPS_ON: no known overage remains and every cap is a
 *  hard test. A new overage is fixed in the chrome, never re-listed here. */
export const CHROME_CAPS_ON = true;
export const CHROME_KNOWN_OVER: Readonly<Record<string, Partial<Record<ChromeMetric, number>>>> = {};

/** Chrome caps on one base cell: the broken caps, as "chrome metric value > max". */
export const chromeCapViolations = (cell: Cell): string[] => violationsOf(cell);

const stateOf = (c: Pick<Cell, "state">) => c.state ?? "base";
const keyOf = (c: Pick<Cell, "route" | "viewport" | "lang" | "state">) => `${c.route}|${c.viewport}|${c.lang}${stateOf(c) === "base" ? "" : `|${stateOf(c)}`}`;
/** A weighed cell: a mounted base cell, or a reached MEASURED_STATES cell. */
const isBase = (c: Cell) =>
  !!c.weight && c.mounted !== false && (stateOf(c) === "base" || (MEASURED_STATES as readonly string[]).includes(stateOf(c)));

/** Ratchet: every baseline cell present in the sweep must be no heavier on any metric. */
export function weightViolations(cells: readonly Cell[], baseline: Baseline): string[] {
  const now = new Map(cells.filter(isBase).map((c) => [keyOf(c), c.weight as Weight]));
  const out: string[] = [];
  for (const [key, base] of Object.entries(baseline.cells)) {
    const w = now.get(key);
    if (!w) continue; // route not in this run
    for (const m of METRICS) {
      if (typeof base[m] === "number" && typeof w[m] === "number" && w[m] > base[m]) out.push(`${key} ${m}: ${w[m]} > baseline ${base[m]}`);
    }
  }
  return out;
}

/** Hard caps on one cell: the broken caps, as "metric value > max". */
export function capViolations(cell: Cell): string[] {
  if (!cell.weight) return [];
  return HARD_CAPS.filter((cap) => (!cap.at375 || cell.viewport.startsWith("375x")) && (!cap.lang || cap.lang === cell.lang))
    .filter((cap) => (cell.weight![cap.metric] ?? 0) > cap.max)
    .map((cap) => `${cap.metric} ${cell.weight![cap.metric]} > ${cap.max}`);
}

/* ── the sweep on disk ─────────────────────────────────────────────────────── */
const SWEEPS = path.resolve(__dirname, "..", "..", "sweeps");
const BASELINE_FILE = path.resolve(__dirname, "weight-baseline.json");

function newestWeightedSweep(): { file: string; cells: Cell[] } | null {
  const pinned = process.env.ARBOR_SWEEP_JSON;
  if (pinned) {
    const cells = (JSON.parse(fs.readFileSync(pinned, "utf8")).cells ?? []) as Cell[];
    return cells.some((c) => c.weight) ? { file: pinned, cells } : null;
  }
  if (!fs.existsSync(SWEEPS)) return null;
  const runs = fs.readdirSync(SWEEPS)
    .map((d) => path.join(SWEEPS, d, "sweep.json"))
    .filter((f) => fs.existsSync(f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  for (const file of runs) {
    try {
      const cells = (JSON.parse(fs.readFileSync(file, "utf8")).cells ?? []) as Cell[];
      if (cells.some((c) => c.weight)) return { file, cells };
    } catch { /* an unreadable run is not evidence */ }
  }
  return null;
}

const sweep = newestWeightedSweep();
const baseline: Baseline | null = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) : null;
const ready = !!sweep && !!baseline;
const why = !sweep ? "no sweeps/*/sweep.json carries weight blocks yet (run the B-INF-06 sweep)" : "scripts/weight-baseline.json is absent (generate it with scripts/weight-baseline.mjs)";

describe.skipIf(!ready)(`B-INF-06 — the ratchet: no parent route gets heavier than the baseline${ready ? "" : ` [skipped: ${why}]`}`, () => {
  it(`the newest weighted sweep is no heavier than the baseline on any metric`, () => {
    expect(weightViolations(sweep!.cells, baseline!)).toEqual([]);
  });
});

describe.skipIf(!ready)(`B-INF-06 — hard caps on the redesigned routes${ready ? "" : ` [skipped: ${why}]`}`, () => {
  if (!ready) {
    it.skip(why, () => {});
    return;
  }
  for (const route of REDESIGNED) {
    for (const [key, base] of Object.entries(baseline!.cells).filter(([k]) => k.startsWith(`${route}|`))) {
      const [, viewport, lang] = key.split("|");
      for (const cap of HARD_CAPS.filter((c) => (!c.at375 || viewport.startsWith("375x")) && (!c.lang || c.lang === lang))) {
        const label = `${key} ${cap.metric} ≤ ${cap.max}`;
        if ((base[cap.metric] ?? 0) > cap.max) {
          // The measured baseline already breaks the cap: the cap is NOT loosened. Either a recorded
          // cap ruling owns it (B-DESIGN-09 R7: weight-baseline.json capRulings, with its reason), or
          // the screen's own item owes the fix. Recorded with the number either way.
          const ruling = capRulingFor(baseline!, key, cap.metric);
          it.todo(ruling ? `${label} — baseline measured ${base[cap.metric]} (ruled ${ruling.date}, ${ruling.item}: ${ruling.reason})` : `${label} — baseline measured ${base[cap.metric]} (screen owes the fix)`);
          continue;
        }
        it(label, () => {
          const cell = sweep!.cells.find((c) => isBase(c) && keyOf(c) === key);
          if (!cell || typeof cell.weight![cap.metric] !== "number") return; // not in this run (or an older sweep)
          expect(cell.weight![cap.metric]).toBeLessThanOrEqual(cap.max);
        });
      }
    }
  }
});

describe.skipIf(!sweep)(`B-INF-09 — the chrome's caps on every base cell${sweep ? "" : " [skipped: no weighted sweep]"}`, () => {
  it("every mounted base cell records a complete chromeWeight block", () => {
    expect(chromeWeightTotals(sweep!.cells).missing).toEqual([]);
  });
  const viewports = [...new Set((sweep?.cells ?? []).filter((c) => stateOf(c) === "base" && c.chromeWeight).map((c) => c.viewport))];
  for (const viewport of viewports) {
    for (const cap of CHROME_CAPS) {
      const known = CHROME_KNOWN_OVER[viewport]?.[cap.metric];
      const label = `chrome ${viewport} ${cap.metric} ≤ ${cap.max}`;
      if (known !== undefined) {
        it.todo(`${label} — measured ${known} (B-SHELL-35 decision owns the doors)`);
        continue;
      }
      it(label, () => {
        const over = sweep!.cells.filter((c) => stateOf(c) === "base" && c.viewport === viewport && c.chromeWeight && c.chromeWeight[cap.metric] > cap.max);
        expect(over.map((c) => `${keyOf(c)} ${cap.metric} ${c.chromeWeight![cap.metric]}`)).toEqual([]);
      });
    }
    it(`chrome ${viewport}: a known overage never grows`, () => {
      for (const [metric, n] of Object.entries(CHROME_KNOWN_OVER[viewport] ?? {})) {
        const worst = Math.max(0, ...sweep!.cells.filter((c) => stateOf(c) === "base" && c.viewport === viewport && c.chromeWeight).map((c) => c.chromeWeight![metric as ChromeMetric]));
        expect(worst, `${viewport} chrome ${metric}`).toBeLessThanOrEqual(n as number);
      }
    });
  }
});

describe.skipIf(!sweep)(`B-INF-08 — no verdict on a capped route, in any cell${sweep ? "" : " [skipped: no weighted sweep]"}`, () => {
  it("verdictTokens is 0 on every My child and Together cell (base and states)", () => {
    const graded = (sweep?.cells ?? []).filter((c) => ["development", "practice"].includes(c.route) && (c.weight?.verdictTokens ?? 0) > 0);
    expect(graded.map(keyOf)).toEqual([]);
  });
});

describe("B-INF-09 / B-SHELL-35 — the chrome caps are on", () => {
  it("CHROME_CAPS_ON: no viewport carries a known chrome overage, so every cap is enforced", () => {
    expect(CHROME_CAPS_ON).toBe(true);
    expect(CHROME_KNOWN_OVER).toEqual({});
    expect(CHROME_CAPS.find((c) => c.metric === "tappable")?.max).toBe(8);
  });
  it("NEGATIVE CONTROL: a 9-tappable phone cell breaks the cap", () => {
    const cell: Cell = { route: "overview", viewport: "375x812", lang: "en", state: "base", mounted: true, chromeWeight: { tappable: 9, textSizes: 2, under12: 0, uppercase: 0, gradients: 0, sub44: 0 } };
    expect(chromeCapViolations(cell)).toEqual(["chrome tappable 9 > 8"]);
  });
});

/* ── always runs: the ratchet itself ───────────────────────────────────────── */
describe("B-INF-06 — the ratchet mechanism (fixture)", () => {
  const w: Weight = { tappableAboveFold: 6, tappable: 20, textSizes: 4, under12: 0, uppercase: 0, gradients: 0, screens: 1.8 };
  const cell: Cell = { route: "journal", viewport: "375x812", lang: "en", state: "base", mounted: true, weight: w };
  const base: Baseline = { cells: { "journal|375x812|en": { ...w } } };

  it("passes on the baseline itself", () => {
    expect(weightViolations([cell], base)).toEqual([]);
    expect(capViolations(cell)).toEqual([]);
  });

  it("fails when the screen gains one upper-case label", () => {
    const heavier = { ...cell, weight: { ...w, uppercase: 1 } };
    expect(weightViolations([heavier], base)).toEqual(["journal|375x812|en uppercase: 1 > baseline 0"]);
    // B-DESIGN-09 R2: in EN an upper-case kicker is not a cap breach; a stray one is
    expect(capViolations(heavier)).toEqual([]);
    expect(capViolations({ ...heavier, weight: { ...w, uppercase: 1, uppercaseStray: 1 } })).toEqual(["uppercaseStray 1 > 0"]);
  });

  it("B-DESIGN-09 R2: EN keeps one kicker per section; HE keeps no upper case at all", () => {
    const en = { ...cell, weight: { ...w, uppercase: 3, uppercaseStray: 0 } };
    expect(capViolations(en)).toEqual([]);
    expect(capViolations({ ...cell, lang: "he", weight: { ...w, uppercase: 1, uppercaseStray: 0 } })).toEqual(["uppercase 1 > 0"]);
    expect(HARD_CAPS.filter((c) => c.metric === "uppercase")).toEqual([{ metric: "uppercase", max: 0, lang: "he" }]);
    expect(HARD_CAPS.find((c) => c.metric === "uppercaseStray")).toEqual({ metric: "uppercaseStray", max: 0 });
    const src = fs.readFileSync(path.resolve(__dirname, "rendered-sweep.mjs"), "utf8");
    expect(src).toContain('const KICKER = ".kicker, .arbor-type-kicker";');
  });

  it("a lighter screen passes; state cells and other routes are not compared", () => {
    expect(weightViolations([{ ...cell, weight: { ...w, tappable: 12, screens: 1.2 } }], base)).toEqual([]);
    expect(weightViolations([{ ...cell, state: "thread", weight: { ...w, uppercase: 9 } }], base)).toEqual([]);
    expect(weightViolations([{ ...cell, route: "learn", weight: { ...w, uppercase: 9 } }], base)).toEqual([]);
  });

  it("the tappable-above-the-fold cap applies at 375 only", () => {
    const busy = { ...w, tappableAboveFold: 9 };
    expect(capViolations({ ...cell, weight: busy })).toEqual(["tappableAboveFold 9 > 7"]);
    expect(capViolations({ ...cell, viewport: "1280x800", weight: busy })).toEqual([]);
  });

  it("B-DESIGN-09 R7: a drawn pattern, a flat fill and declared artwork are not gradient fills; art is aria-hidden", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "rendered-sweep.mjs"), "utf8");
    // the sweep's own classifier, evaluated here on the computed values the review found
    const body = /const paintsGradientFill = \(bg\) => \{([\s\S]*?)\n {4}\};/.exec(src)?.[1];
    expect(body, "paintsGradientFill in rendered-sweep.mjs").toBeTruthy();
    const fill = new Function("bg", body!) as (bg: string) => boolean;
    expect(fill("repeating-linear-gradient(90deg, rgb(207, 216, 227) 0px, rgb(207, 216, 227) 6px, rgba(0, 0, 0, 0) 6px)")).toBe(false); // the pencil dash
    expect(fill("linear-gradient(rgb(26, 46, 74), rgb(26, 46, 74)), none")).toBe(false); // a flat fill
    expect(fill("none")).toBe(false);
    // NEGATIVE CONTROLS: a two-colour wash is a gradient fill, alone or after a pattern
    expect(fill("linear-gradient(160deg, rgb(211, 224, 248) 0%, rgb(157, 185, 236) 100%)")).toBe(true);
    expect(fill("repeating-linear-gradient(90deg, rgb(1, 2, 3) 0px, rgb(1, 2, 3) 4px), radial-gradient(circle, rgb(255, 183, 161), rgb(240, 105, 79) 72%)")).toBe(true);
    expect(src).toContain('!el.closest("[data-art]")');
    // [data-art] marks decorative artwork only: every use is aria-hidden on the same element
    const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : /\.tsx$/.test(d.name) && !/\.test\./.test(d.name) ? [path.join(dir, d.name)] : []);
    const uses = walk(path.resolve(__dirname, "..", "src")).flatMap((f) => {
      const text = fs.readFileSync(f, "utf8");
      return [...text.matchAll(/<(?:i|span)\b[^>]*data-art=[^>]*>/g)].map((m) => ({ f: path.basename(f), tag: m[0] }));
    });
    expect(uses.length).toBeGreaterThan(0);
    expect(uses.filter((u) => !u.tag.includes('aria-hidden="true"')).map((u) => u.f)).toEqual([]);
  });

  it("every metric of the sweep's weight block is ratcheted", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "rendered-sweep.mjs"), "utf8");
    for (const m of METRICS) expect(src).toContain(m);
    expect(src).toMatch(/^\s+weight,$/m);
    expect(src).toMatch(/^\s+chromeWeight,$/m);
  });
});

describe("B-DESIGN-09 R7 — cap rulings (fixtures and the recorded set)", () => {
  it("a ruling is found by route|viewport|metric first, then route|metric; an unruled cap has none", () => {
    const r = { date: "2026-12-01", item: "X", reason: "why" };
    const b = { capRulings: { "practice|375x812|tappableAboveFold": r, "overview|screens": { ...r, item: "Y" } } };
    expect(capRulingFor(b, "practice|375x812|en", "tappableAboveFold")).toBe(r);
    expect(capRulingFor(b, "practice|1280x800|en", "tappableAboveFold")).toBeNull();
    expect(capRulingFor(b, "overview|1280x800|he", "screens")?.item).toBe("Y");
    expect(capRulingFor(b, "overview|1280x800|he", "textSizes")).toBeNull();
  });
  it("every recorded ruling names a capped metric and a measured cell that breaks it, with a dated reason", () => {
    const base = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) as Baseline;
    for (const [k, ruling] of Object.entries(base.capRulings ?? {})) {
      const parts = k.split("|");
      const metric = parts[parts.length - 1] as Metric;
      const cap = HARD_CAPS.find((c) => c.metric === metric);
      expect(cap, k).toBeTruthy();
      expect(ruling.reason.length, k).toBeGreaterThan(40);
      expect(ruling.date, k).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const cells = Object.entries(base.cells).filter(([key]) => key.startsWith(`${parts[0]}|`) && (parts.length === 2 || key.split("|")[1] === parts[1]));
      expect(cells.some(([, w]) => (w[metric] ?? 0) > cap!.max), `${k} rules a cap no cell breaks`).toBe(true);
    }
  });
});

describe("B-INF-08 — the capped routes and the capture sheet (fixtures)", () => {
  const w: Weight = { tappableAboveFold: 6, tappable: 14, textSizes: 4, under12: 0, uppercase: 0, gradients: 0, screens: 1.5, verdictTokens: 0 };
  const child: Cell = { route: "development", viewport: "375x812", lang: "he", state: "base", mounted: true, weight: w };

  it("My child and Together are capped routes, the capture sheet a weighed state", () => {
    expect(REDESIGNED).toContain("development");
    expect(REDESIGNED).toContain("practice");
    expect(MEASURED_STATES).toContain("capture-open");
    const base = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) as Baseline;
    for (const route of ["development", "practice"]) for (const vp of ["375x812", "1280x800"]) for (const lang of ["en", "he"]) expect(base.cells[`${route}|${vp}|${lang}`], `${route} ${vp} ${lang}`).toBeTruthy();
    for (const vp of ["375x812", "1280x800"]) for (const lang of ["en", "he"]) expect(base.cells[`journal|${vp}|${lang}|capture-open`]).toBeTruthy();
  });

  it("the baseline writer weighs the same measured states as this ratchet", () => {
    const writer = fs.readFileSync(path.resolve(__dirname, "weight-baseline.mjs"), "utf8");
    expect(writer).toContain(`const MEASURED_STATES = ${JSON.stringify(MEASURED_STATES)};`);
  });

  it("B-DESIGN-05: the V3 baseline weighs the five hubs (Now, My child, Together, For you, Care) at 375 and 1280, EN and HE", () => {
    const base = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) as Baseline;
    // B-DESIGN-05 R10: the V3 baseline re-measured at the sweep's pinned clock (weight-v3 -> weight-v3-clock); B-DESIGN-09 re-measured it at the same seed instant (weight-v3-design09).
    expect(base.generatedFrom).toBe("weight-v3-design09");
    expect((base as Baseline & { clock?: string }).clock).toMatch(/T10:30:00$/);
    for (const route of ["overview", "development", "practice", "masterclasses", "consult"]) for (const vp of ["375x812", "1280x800"]) for (const lang of ["en", "he"]) expect(base.cells[`${route}|${vp}|${lang}`], `${route} ${vp} ${lang}`).toBeTruthy();
  });

  it("fails when one count line lands on an area row of My child", async () => {
    const { verdictTextTokens } = await import("./capture/verdict-tokens.mjs");
    const row = ["Talking & understanding", "Last moment · 12 Oct"];
    expect(verdictTextTokens(row)).toBe(0);
    const counted = verdictTextTokens([...row, "Seen 3 of 12"]);
    expect(counted).toBe(1);
    expect(capViolations({ ...child, weight: { ...w, verdictTokens: counted } })).toEqual(["verdictTokens 1 > 0"]);
    // a count is not a verdict; a coverage denominator is not a verdict (13 Oct ruling)
    expect(verdictTextTokens(["31 seen", "Reviewed 28 of 44 for this age"])).toBe(0);
    // Hebrew "מאחר ש…" is "since", not a grade; "מאחר בדיבור" (behind in speech) is (round 2)
    expect(verdictTextTokens(["מאחר שהיה עייף, הלכנו הביתה מוקדם"])).toBe(0);
    expect(verdictTextTokens(["מאחר בדיבור", "מאחרת בהליכה"])).toBe(2);
  });

  it("fails when the capture sheet's save button takes a gradient", () => {
    const sheet: Cell = { route: "journal", viewport: "375x812", lang: "en", state: "capture-open", mounted: true, weight: { ...w, gradients: 0 } };
    expect(capViolations(sheet)).toEqual([]);
    expect(capViolations({ ...sheet, weight: { ...w, gradients: 1 } })).toEqual(["gradients 1 > 0"]);
    expect(weightViolations([{ ...sheet, weight: { ...w, gradients: 2 } }], { cells: { "journal|375x812|en|capture-open": { ...w, gradients: 1 } } }))
      .toEqual(["journal|375x812|en|capture-open gradients: 2 > baseline 1"]);
  });

  it("an unmeasured state is not weighed; a measured one is", () => {
    const base: Baseline = { cells: { "journal|375x812|en|search": { ...w } } };
    expect(weightViolations([{ ...child, route: "journal", state: "search", weight: { ...w, uppercase: 3 } }], base)).toEqual([]);
  });
});

describe("B-INF-09 — the chrome's caps (fixtures)", () => {
  const chrome: ChromeWeight = { tappable: 8, textSizes: 3, under12: 0, uppercase: 0, gradients: 0, sub44: 0 };
  const cell: Cell = { route: "overview", viewport: "375x812", lang: "en", state: "base", mounted: true, chromeWeight: chrome };
  it("holds at the caps and names each broken one", () => {
    expect(chromeCapViolations(cell)).toEqual([]);
    expect(chromeCapViolations({ ...cell, chromeWeight: { ...chrome, tappable: 9, under12: 1, uppercase: 1 } })).toEqual(["chrome tappable 9 > 8", "chrome uppercase 1 > 0", "chrome under12 1 > 0"]);
  });
  it("the run totals count weighed cells, name a cell with no block, and count cells over each cap", () => {
    const over = { ...cell, viewport: "1280x800", chromeWeight: { ...chrome, tappable: 12 } };
    const bare = { ...cell, route: "journal", chromeWeight: undefined };
    const unmounted = { ...cell, route: "learn", mounted: false, chromeWeight: undefined };
    const stateCell = { ...cell, state: "capture-open", chromeWeight: { ...chrome, under12: 4 } };
    const t = chromeWeightTotals([cell, over, bare, unmounted, stateCell]);
    expect(t).toMatchObject({ cells: 2, mounted: 3, missing: ["journal|375x812|en"] });
    expect(t.worst.tappable).toBe(12);
    expect(t.overCells).toEqual({ tappable: 1, uppercase: 0, gradients: 0, under12: 0, sub44: 0 });
    expect(chromeSummary(t)).toBe("chrome=2/3 chromeOver=tappable:1 chromeWorstTap=12");
  });
  it("the sweep writes the chrome totals into sweep.json and its SWEEP line", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "rendered-sweep.mjs"), "utf8");
    expect(src).toContain("chrome: chromeWeightTotals(baseCells)");
    expect(src).toContain("chromeSummary(t.chrome)");
  });
  it("the chrome regions are marked in source: dock, strip, sidebar, top bar", () => {
    const read = (f: string) => fs.readFileSync(path.resolve(__dirname, "..", "src", "components", "layout", f), "utf8");
    expect(read("MobileNav.tsx")).toContain('data-chrome="phone-dock"');
    expect(read("ChildContextHeader.tsx")).toContain('data-chrome="strip"');
    expect(read("Sidebar.tsx")).toContain('data-chrome="sidebar"');
    expect(read("Topbar.tsx")).toContain('data-chrome="topbar"');
  });
});
