/**
 * weight-baseline.mjs — B-INF-06: write scripts/weight-baseline.json from ONE rendered sweep.
 *
 *   node scripts/weight-baseline.mjs <sweep.json> [--out scripts/weight-baseline.json]
 *
 * Takes the BASE cells (state "base" or no state) and the weighed MEASURED_STATES cells
 * (B-INF-08: `capture-open`, keyed route|viewport|lang|state) that carry a `weight` block and
 * records, per key, the eight metrics (uppercaseStray: B-DESIGN-09 R2). The ratchet (scripts/weightLimits.test.ts)
 * fails when a later sweep is heavier on any metric. The baseline is written once from a
 * real sweep (Law 9: numbers come from the built artefact) and only ever LOWERED by hand.
 * The sweep must run at its pinned clock (B-DESIGN-05 R10: rendered-sweep.mjs --clock, default
 * 10:30 on the seed's day; the sweep's `clock` is recorded here). A `rebaseline` block already in
 * the --out file (the history of why the numbers moved) is carried over unchanged: add the new
 * entry to it by hand. The `capRulings` block (B-DESIGN-09 R7: a hard cap a measured cell breaks, ruled with
 * its reason, keyed route|metric or route|viewport|metric) is carried over the same way.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const METRICS = ["tappableAboveFold", "tappable", "textSizes", "under12", "uppercase", "uppercaseStray", "gradients", "screens"];
/** Mirrors MEASURED_STATES in scripts/weightLimits.test.ts (a guard test there pins the two equal). */
const MEASURED_STATES = ["capture-open"];

const args = process.argv.slice(2);
const src = args.find((a) => !a.startsWith("--"));
const outIdx = args.indexOf("--out");
const out = outIdx >= 0 ? args[outIdx + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), "weight-baseline.json");
if (!src) {
  console.error("usage: node scripts/weight-baseline.mjs <sweep.json> [--out file]");
  process.exit(1);
}
const sweep = JSON.parse(fs.readFileSync(src, "utf8"));
const cells = {};
for (const c of sweep.cells ?? []) {
  const state = c.state ?? "base";
  if ((state !== "base" && !MEASURED_STATES.includes(state)) || !c.weight || c.mounted === false) continue;
  cells[`${c.route}|${c.viewport}|${c.lang}${state === "base" ? "" : `|${state}`}`] = Object.fromEntries(METRICS.map((m) => [m, c.weight[m]]));
}
if (Object.keys(cells).length === 0) {
  console.error(`no base cell with a weight block in ${src} — run the sweep with the B-INF-06 rendered-sweep.mjs`);
  process.exit(1);
}
let rebaseline;
let capRulings;
try {
  ({ rebaseline, capRulings } = JSON.parse(fs.readFileSync(out, "utf8")));
} catch { /* a first baseline has no history */ }
const body = {
  generatedFrom: path.basename(path.dirname(path.resolve(src))),
  generatedAt: new Date().toISOString(),
  note: "B-INF-06 ratchet baseline: a later sweep may only be lighter. Lower by hand when a screen gets lighter; never raise.",
  ...(sweep.clock ? { clock: sweep.clock } : {}),
  metrics: METRICS,
  ...(rebaseline ? { rebaseline } : {}),
  ...(capRulings ? { capRulings } : {}),
  cells: Object.fromEntries(Object.entries(cells).sort(([a], [b]) => a.localeCompare(b))),
};
fs.writeFileSync(out, `${JSON.stringify(body, null, 2)}\n`);
console.log(`WEIGHT-BASELINE cells=${Object.keys(cells).length} -> ${out}`);
