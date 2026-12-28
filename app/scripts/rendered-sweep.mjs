/**
 * rendered-sweep.mjs — the rendered regression sweep (THE backlog operating model v2, item C)
 * ─────────────────────────────────────────────────────────────────────────────────────────
 * ONE command renders every parent/kid route of the RUNNING sandbox and writes evidence to
 * files, so the validator and the critics read JSON + PNGs instead of driving a browser pane.
 *
 *   node scripts/rendered-sweep.mjs --out <dir> [--base http://localhost:4805] [--routes a,b]
 *        [--diff <prev sweep.json>] [--no-shots] [--no-api-cache] [--runs 1]  (npm run sweep -- …)
 *        [--seed demo|day0] [--states | --no-states]   (v2, below; --routes also takes "shell")
 *        [--matrix release|device|design] [--viewport <id>[,<id>…]]   (device = the matrix of record,
 *        DEVICE_VIEWPORTS; design = B-DESIGN-05's cells, scripts/capture/route-accounting.mjs)
 *        [--deadline <minutes>]   (B-INF-11: the run's bound; default = warm-up + 30 s per cell)
 *        [--clock HH:MM|<ISO>|real]   (B-DESIGN-05 R10: the pinned page clock, below; default 10:30)
 *        [--report-only]   (AR-REL-1: exit 3 = SWEEP-LAW FAIL — an unmounted, unready, shotless or MISSING
 *        base cell, or any rendered cell with a console error or horizontal overflow;
 *        scripts/capture/sweep-law.mjs; --report-only keeps 0)
 *
 * B-INF-11 bounds (scripts/capture/sweep-bound.mjs): the server must answer its own origin (a dev
 * sandbox whose CORS_ORIGINS omits --base answers every module 500 and renders blank: exit 2 with
 * the fix); the warm-up must reach ready (exit 2 with the cause, never 172 blank cells); every cell
 * waits for the route, the network AND document.fonts before it is recorded, and for every open
 * overlay to settle (a Modal opens at scale 0.95: measured on its first frame each 44 px control
 * read 42 px); one cell never runs past CELL_BOUND_MS; the run stops at its deadline and the cells
 * it never reached are recorded as missing (sweep.json `expected`, `deadlineExpired`).
 *
 * Routes = every `route:` in SURFACE_CONTRACTS (src/lib/surfaceContract.ts); the run aborts
 * (exit 1) if that set differs from ROUTE_IDS (src/lib/routes.ts). Each route is a FULL LOAD
 * `${base}/?cb=<n>#/<route>` in the four RELEASE_VIEWPORTS cells (mobile/desktop × EN/HE), one
 * isolated browser context per cell type; locale (arbor.uiLang + arbor.aiLang) and a CLOSED
 * kid mode (arbor.kidmode.active) are written to localStorage BEFORE load; animations and
 * transitions are disabled and prefers-reduced-motion = reduce. Never starts a server:
 * exit 2 when the base URL is not HTTP 200 within 60 s. Determinism: one unrecorded warm-up
 * load; Vite's HMR socket is held silent; GET /api reads are cached per run (429 = wait out
 * the 30/min limiter, retry); a cell that fails to mount is retried once (firstAttempt kept).
 *
 * Per cell (sweep.json → cells[]): route · viewport · lang · finalHash · mounted · errorBoundary
 * · h1 · htmlLang · dir · modules (top-level data-module names, DOM order) · moduleCount ·
 * demotedModules · primaryMove {id,x,y,w,h} · pctStrings (+pctCount) · latinChromeHE
 * (+latinChromeHECount; HE only; allow-list "Arbor" + seeded child name; icon ligatures out) ·
 * sub44AboveFold {tag,text,w,h,y,inMain} (+sub44Count; inMain=false = shell chrome) ·
 * consoleErrors (429s counted apart as rateLimited) · overflow {scrollWidth,clientWidth} ·
 * apiRequests (/api calls, "(cache)" marked — the model-spend evidence) · loadMs · shot ·
 * weight {tappableAboveFold, tappable, textSizes, under12, uppercase, uppercaseStray, gradients, screens}
 * (B-INF-06: measured in <main>, visible elements only, icon-font spans excluded; ratchet =
 * scripts/weightLimits.test.ts against scripts/weight-baseline.json).
 * chromeWeight {regions, tappable, textSizes, under12, uppercase, gradients, sub44} (B-INF-09:
 * over every [data-chrome] region; caps in scripts/capture/chrome-weight.mjs).
 * primaryMoveOccluded (+ primaryMoveFoldY) — P5 design r1 P0-1: the stamp's rect vs every
 *   FIXED bottom element (the capture dock, the tab bar) that overlaps it horizontally, plus an
 *   elementFromPoint probe at each control's centre inside the stamp; true = a control of the
 *   primary move is covered (at 375 EN "Did it" sat under the dock while the fold gate read true).
 * totals = routes · cells · mounted · consoleErrorCells · pctCells · latinHECells · sub44Cells ·
 * overflowCells · occludedCells · chrome (B-INF-09: scripts/capture/chrome-weight.mjs — weighed/mounted base cells,
 * missing keys, worst per metric, cells over each cap). Stdout: one `SWEEP …` line; `--diff` adds `DIFF changed=<n> cells` + one line
 * per changed field; `--runs 2` re-runs (run2/ subdir, no shots) and prints STABLE | UNSTABLE <n>.
 *
 * B-DESIGN-05 R10 — THE PINNED CLOCK. Now's and This week's weights follow the time of day and
 * the seed day, so an unpinned sweep read 1–2 heavier per weekly metric (screens ±0.1) between
 * runs 30 min apart and could turn scripts/weightLimits.test.ts red with no code change. Every
 * cell whose state names no `now` of its own (every base cell, and states such as journal
 * capture-open) loads at the PINNED clock through the same dev-only hook (`/?now=`,
 * lib/devClock): `--clock HH:MM` (default SWEEP_CLOCK = "10:30", a weekday-neutral daytime
 * moment: the morning part of the day, before the evening door can open) on THE SEED'S OWN DAY
 * — the UTC calendar day of the bundle's seededAt, the day demoFamily.ts counts `daysAgo`
 * from — as a local time in the page's zone (PAGE_TZ, Asia/Jerusalem). With --seed day0 the
 * day is today's in PAGE_TZ. `--clock <ISO>` pins an exact instant; `--clock real` turns the
 * pin off. Named states keep their own `now` (loop-morning 07:30, loop-tonight 21:00, …).
 * Recorded as sweep.json `clock` and per cell `clock`. The weight baseline
 * (scripts/weight-baseline.json) is measured at the default pin; a seed applied on another
 * day can still move This week's counts (re-seed and re-sweep the same day before reading a
 * red ratchet as a regression).
 *
 * How the critics use it: the validator diffs the wave's sweep against the previous baseline
 * (`--diff`), reads totals for the laws (pct = clinical firewall, latinHE = both locales,
 * sub44 = touch targets, overflow = containment) and opens shots/<route>.<WxH>.<lang>.png for
 * the fold. Exit 0 whatever the findings; the numbers are the verdict input, not the verdict.
 *
 * v2 — SEEDED STATES (critics failed screens three rounds running because v1 only ever saw
 * day-0/empty records):
 *   --seed demo|day0 (default demo). demo = the sanitized demo family (src/demo/demoFamily.ts)
 *     in EVERY context: the sweep reads the bundle once from GET /sandbox/demo-family.json
 *     (written by `npm run seed:demo -- --apply`; exit 1 with the command when absent) and
 *     serves that same body to every page, so the hydrator (lib/demoFamilyHydrate.ts) seeds
 *     before first render without racing its 1.5 s timeout. day0 = the bundle has no child →
 *     the hydrator no-ops → today's empty record. `seed` (+ `seedBundle`) at the top level,
 *     `seed` + `seedHydrated` (the demo family is in the page: the hydrator's marker matches
 *     the bundle; always false with day0) per cell; totals.seedHydratedCells.
 *   --states / --no-states (default on with demo, off with day0). After a route's base cell
 *     (`state: "base"`), its named STATES (the STATES table below) render as extra cells with
 *     `state: "<name>"` and shots/<route>.<WxH>.<lang>.<state>.png. Each state runs in its OWN
 *     throwaway browser context (fresh hydration), selector-first with EN/HE text fallbacks
 *     from lib/i18n.ts, inside a 15 s budget; one that cannot be reached records
 *     {state, reached:false, reason} and the run goes on. Non-route surfaces (Settings, Your
 *     data, paywall, search, More sheet, Kid Mode door) render from #/overview as route
 *     "shell" (`--routes` accepts "shell"). States never leave lasting data: see each entry's
 *     `writes` (recorded per cell) — the one local write (capture) is undone in-page and
 *     verified, and server-writing taps (memory approve, share grant, checkout) are never made.
 *   Fold gate: primaryMove.aboveFold = y + min(h, 56) <= the EFFECTIVE fold (min of the
 *     viewport height and the top of any fixed bottom element over the stamp's columns);
 *     stampHeight = primaryMove.h (critics assert the stamp sits on one control: h <= 120).
 *   Totals: cells/mounted count BASE cells (backward compatible); the law totals (consoleErr,
 *     pct, latinHE, sub44, overflow) count base + reached state cells; + stateCells,
 *     statesUnreached. `--runs 2` prints STABLE | UNSTABLE <n> for base cells and
 *     STATE-STABLE | STATE-UNSTABLE <n> for state cells; `--diff` keys cells by
 *     route+viewport+lang(+state), so a v1 sweep.json diffs against v2 base cells.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { networkInterfaces } from "node:os";
import { assertLoopbackOnly, captureRevision } from "./capture/config.mjs";
import { DEVICE_VIEWPORTS, RELEASE_VIEWPORTS, expectedSeedMarker, requiresConversationReadiness } from "./capture/release-config.mjs";
import { classifyReleaseConsole, createRuntimeDiagnostics } from "./capture/runtime-diagnostics.mjs";
import { SWEEP_LAW_EXIT, expectedBaseCells, sweepLawExplained, sweepLawExplainedLines, sweepLawFailures, sweepLawLines } from "./capture/sweep-law.mjs";
import { initializeSyntheticOnline } from "./capture/small-state.mjs";
import { CELL_BOUND_MS, SETTLE_BUDGET_MS, WARMUP_BOUND_MS, raceBound, settleOverlayGeometry, sweepDeadlineMs } from "./capture/sweep-bound.mjs";
import { VERDICT_TEXT_PATTERNS } from "./capture/verdict-tokens.mjs";
import { chromeSummary, chromeWeightTotals } from "./capture/chrome-weight.mjs";
import { DESIGN_VIEWPORT_IDS } from "./capture/route-accounting.mjs";
import { PAGE_TZ, SWEEP_CLOCK, sweepClock } from "./capture/sweep-clock.mjs";
import { captureFontContextOptions, installOfflineFonts, captureScreenshot } from "./capture/font-runtime.mjs";
import { fileURLToPath, pathToFileURL } from "node:url";

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_DIR = path.resolve(APP_DIR, "..");

// Every route has the same EN/HE × mobile/desktop matrix. No HE desktop exception.
// `--matrix device` widens it to the matrix of record (DEVICE_VIEWPORTS); `--viewport <id>` takes any id in it.
const VIEWPORTS = RELEASE_VIEWPORTS;
const syntheticOnline = process.env.ARBOR_CAPTURE_CONNECTIVITY === "synthetic-online";
if (syntheticOnline || process.env.ARBOR_CAPTURE_FONT_MODE === "exact") {
  assertLoopbackOnly(networkInterfaces());
  if (process.platform !== "linux" || !existsSync("/.dockerenv")) throw new Error("OFFLINE_CONTAINER_REQUIRED");
}
const READY_SELECTOR = "main h1, [data-module], [data-primary-move]";
const READY_BUDGET_MS = 20_000;
const QUIET_MS = 500;
const SERVER_BUDGET_MS = 60_000;
const STATE_BUDGET_MS = 15_000;
const SHELL = "shell";
let BASE_CLOCK = null; // set once in main() from --clock and the seed
/** H12: an entitlement for the Plus-moment cells, relative to the pinned page clock. A running
 *  trial four calendar days before its end (day 11 of 14), or one that has ended. */
function plusTrialEntitlement({ ended = false } = {}) {
  const DAY = 86_400_000;
  const clockMs = BASE_CLOCK && Number.isFinite(Date.parse(BASE_CLOCK)) ? Date.parse(BASE_CLOCK) : Date.now();
  const trialEndsAt = new Date(ended ? clockMs - 3 * DAY : clockMs + 4 * DAY + 2 * 3_600_000).toISOString();
  return {
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      plan: ended ? "free" : "plus",
      limits: ended
        ? { coachMessagesPerDay: 5, maxChildren: 1, professionalReports: false, advancedPlans: false, coParentSeats: 0 }
        : { coachMessagesPerDay: null, maxChildren: 6, professionalReports: true, advancedPlans: true, coParentSeats: 0 },
      source: ended ? "default" : "trial", enforced: true, usage: { coachMessagesToday: 0 }, status: ended ? "active" : "in_trial",
      provider: null, currentPeriodEnd: trialEndsAt, willRenew: null, isAdmin: false, cohort: "family",
      trialEndsAt, trialDays: 14, accessEnded: ended,
    }),
  };
}

/* ── args ─────────────────────────────────────────────────────────────────── */
function parseArgs(argv) {
  const out = { base: "http://localhost:4805", shots: true, apiCache: true, runs: 1, routes: null, diff: null, out: null, seed: "demo", states: null, viewport: null, matrix: "release", reportOnly: false, deadline: null, clock: SWEEP_CLOCK };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) fail(`missing value for ${a}`);
      return v;
    };
    if (a === "--out") out.out = next();
    else if (a === "--base") out.base = next().replace(/\/+$/, "");
    else if (a === "--routes") out.routes = next().split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--viewport") {
      // B-INF-11: a comma list cuts a run to named cells (e.g. wide-en,mobile-he).
      out.viewport = next().split(",").map((part) => part.trim()).filter(Boolean).map((id) => DEVICE_VIEWPORTS.find((vp) => vp.id === id));
      if (!out.viewport.length || out.viewport.some((vp) => !vp)) fail("unknown release viewport");
    }
    else if (a === "--deadline") {
      out.deadline = Number(next());
      if (!Number.isFinite(out.deadline) || out.deadline <= 0) fail("--deadline takes minutes > 0");
    }
    else if (a === "--matrix") {
      out.matrix = next();
      if (!["release", "device", "design"].includes(out.matrix)) fail(`--matrix must be release, device or design (got ${out.matrix})`);
    }
    else if (a === "--clock") {
      out.clock = next();
      if (sweepClock(out.clock, null) === undefined) fail(`--clock takes HH:MM, an ISO date-time or "real" (got ${out.clock})`);
    }
    else if (a === "--diff") out.diff = next();
    else if (a === "--no-shots") out.shots = false;
    else if (a === "--no-api-cache") out.apiCache = false;
    else if (a === "--report-only") out.reportOnly = true;
    else if (a === "--runs") out.runs = Math.max(1, Number.parseInt(next(), 10) || 1);
    else if (a === "--seed") {
      out.seed = next();
      if (!["demo", "day0"].includes(out.seed)) fail(`--seed must be demo or day0 (got ${out.seed})`);
    } else if (a === "--states") out.states = true;
    else if (a === "--no-states") out.states = false;
    else fail(`unknown argument ${a}`);
  }
  // B-DESIGN-05: `design` = the design acceptance cells (EN/HE at 375 and 1280, plus 1920 EN).
  const designCells = DESIGN_VIEWPORT_IDS.map((id) => DEVICE_VIEWPORTS.find((vp) => vp.id === id));
  out.viewports = out.viewport ? out.viewport : out.matrix === "design" ? designCells : out.matrix === "device" ? DEVICE_VIEWPORTS : VIEWPORTS;
  if (out.states === null) out.states = out.seed === "demo";
  if (!out.out) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    out.out = path.join(REPO_DIR, "sweeps", stamp);
  }
  out.out = path.resolve(out.out);
  return out;
}

function fail(msg, code = 1) {
  console.error(`SWEEP ERROR: ${msg}`);
  process.exit(code);
}

/** Closure 7 Oct: a demo sweep never renders a stale seed. The source's DEMO_FAMILY_VERSION
 *  (src/demo/demoFamily.ts) must equal the bundle the sandbox serves (.data/demo-family.json);
 *  otherwise exit 2. The sweep never applies the seed — the orchestrator does. */
function checkSeedFresh() {
  let source = "unknown";
  try {
    const src = readFileSync(path.join(APP_DIR, "src", "demo", "demoFamily.ts"), "utf8");
    source = /export const DEMO_FAMILY_VERSION\s*=\s*"([^"]+)"/.exec(src)?.[1] ?? "unknown";
  } catch { /* reported as unknown */ }
  let bundle = "missing";
  try {
    bundle = String(JSON.parse(readFileSync(path.join(APP_DIR, ".data", "demo-family.json"), "utf8")).version ?? "unknown");
  } catch { /* reported as missing */ }
  if (bundle !== source) {
    console.log(`SEED STALE ${bundle} != ${source}: run npm run seed:demo -- --apply`);
    process.exit(2);
  }
}

/* ── routes: SURFACE_CONTRACTS, cross-checked against ROUTE_IDS ───────────── */
async function loadRoutes() {
  const contractFile = path.join(APP_DIR, "src", "lib", "surfaceContract.ts");
  const routesFile = path.join(APP_DIR, "src", "lib", "routes.ts");
  let contractRoutes;
  let routeIds;
  try {
    // Real module evaluation (both files only `import type`, so nothing else loads).
    const { tsImport } = await import("tsx/esm/api");
    const sc = await tsImport(pathToFileURL(contractFile).href, import.meta.url);
    const rt = await tsImport(pathToFileURL(routesFile).href, import.meta.url);
    contractRoutes = sc.SURFACE_CONTRACTS.map((c) => c.route);
    routeIds = [...rt.ROUTE_IDS];
  } catch (err) {
    // Fallback: literal parse. Same cross-check applies, so a parse drift still fails loudly.
    console.error(`SWEEP WARN: tsx import failed (${err?.message ?? err}); parsing literals`);
    const sc = readFileSync(contractFile, "utf8");
    contractRoutes = [...sc.matchAll(/^\s*route:\s*"([a-z0-9-]+)"/gm)].map((m) => m[1]);
    const rt = readFileSync(routesFile, "utf8");
    const block = rt.slice(rt.indexOf("export const ROUTE_IDS"), rt.indexOf("] as const"));
    routeIds = [...block.replace(/\/\/.*$/gm, "").matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
  }
  const a = new Set(contractRoutes);
  const b = new Set(routeIds);
  const onlyContract = [...a].filter((r) => !b.has(r));
  const onlyIds = [...b].filter((r) => !a.has(r));
  if (contractRoutes.length !== routeIds.length || a.size !== contractRoutes.length || onlyContract.length || onlyIds.length) {
    fail(
      `SURFACE_CONTRACTS (${contractRoutes.length}, ${a.size} unique) disagrees with ROUTE_IDS (${routeIds.length}); ` +
        `only in contracts: [${onlyContract}] · only in ROUTE_IDS: [${onlyIds}]`,
    );
  }
  return contractRoutes;
}

function seededChildName() {
  try {
    const src = readFileSync(path.join(APP_DIR, "src", "initialData.ts"), "utf8");
    return src.match(/defaultChildProfile[\s\S]{0,200}?name:\s*"([^"]+)"/)?.[1] ?? null;
  } catch {
    return null;
  }
}

function gitSha() {
  if (process.env.ARBOR_CAPTURE_SHA) return captureRevision(process.env.ARBOR_CAPTURE_SHA);
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: APP_DIR, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

async function waitForServer(base) {
  const deadline = Date.now() + SERVER_BUDGET_MS;
  let last = "no response";
  while (Date.now() < deadline) {
    try {
      // B-INF-11: ask as the page will. A module script carries `Origin: <base>`; a sandbox
      // whose CORS_ORIGINS omits it answers every module 500, so the app renders blank.
      const res = await fetch(`${base}/`, { signal: AbortSignal.timeout(5000), headers: { Origin: base } });
      if (res.status === 200) return;
      last = `HTTP ${res.status}`;
      const bare = await fetch(`${base}/`, { signal: AbortSignal.timeout(5000) }).then((r) => r.status, () => 0);
      if (bare === 200) {
        fail(`server ${base} refuses its own origin (HTTP ${res.status} with Origin: ${base}, 200 without): every module script will fail and every cell render blank. Start the sandbox with CORS_ORIGINS=${base}`, 2);
      }
    } catch (err) {
      last = err?.cause?.code ?? err?.message ?? String(err);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(`server ${base} unreachable after ${SERVER_BUDGET_MS / 1000}s (${last})`, 2);
}

/* ── seed: the demo-family bundle the sandbox serves (B-DIST-01) ─────────────── */
const DEMO_BUNDLE_PATH = "/sandbox/demo-family.json";
const DEMO_MARKER_KEY = "arbor.demoFamily.seeded"; // lib/demoFamilyHydrate.ts DEMO_FAMILY_MARKER

async function loadSeed(base, seed) {
  if (seed === "day0") return { seed, body: null, info: null };
  let res;
  try {
    res = await fetch(`${base}${DEMO_BUNDLE_PATH}`, { signal: AbortSignal.timeout(10_000), headers: { Accept: "application/json" } });
  } catch (err) {
    fail(`--seed demo: ${base}${DEMO_BUNDLE_PATH} unreachable (${err?.message ?? err})`);
  }
  const body = await res.text();
  let bundle = null;
  try { bundle = JSON.parse(body); } catch { /* reported below */ }
  if (res.status !== 200 || !bundle?.child?.id || bundle.child.demo !== true || !bundle.collections) {
    fail(
      `--seed demo needs the demo-family bundle, but ${base}${DEMO_BUNDLE_PATH} answered HTTP ${res.status}` +
        `${bundle ? "" : " (not JSON)"}. Seed it once from Arbor/app: \`npm run seed:demo -- --apply\` ` +
        "(sandbox only, writes app/.data/demo-family.json), or sweep the empty record with --seed day0.",
    );
  }
  const info = {
    version: String(bundle.version),
    seededAt: String(bundle.seededAt),
    lang: bundle.lang ?? null,
    childId: bundle.child.id,
    childName: bundle.child.name ?? null,
    marker: `${String(bundle.version)}@${String(bundle.seededAt)}`,
  };
  return { seed, body, info, bundle };
}

/** Every context: demo = the SAME bundle body to every page (no 1.5 s hydrator race);
 *  day0 = a body with no child (not a 404, which would log a console error in every cell),
 *  so the hydrator returns "none" and the record stays empty. */
async function applySeed(context, seedCtx) {
  await context.route((u) => u.pathname === DEMO_BUNDLE_PATH, (route) =>
    seedCtx.body
      ? route.fulfill({ status: 200, contentType: "application/json", body: seedCtx.body, headers: { "cache-control": "no-store" } })
      : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ sweep: "day0" }) }),
  );
}

/** EN/HE text fallbacks come from the app's own dictionaries (lib/i18n.ts → translate). */
async function loadTranslate() {
  try {
    const { tsImport } = await import("tsx/esm/api");
    const mod = await tsImport(pathToFileURL(path.join(APP_DIR, "src", "lib", "i18n.ts")).href, import.meta.url);
    return (lang, key) => {
      const s = mod.translate(lang, key);
      return s && s !== key ? s : null;
    };
  } catch (err) {
    console.error(`SWEEP WARN: i18n import failed (${err?.message ?? err}); states run selector-only`);
    return () => null;
  }
}

async function launchBrowser() {
  const { chromium } = await import("playwright");
  const errors = [];
  for (const channel of ["msedge", "chrome", undefined]) {
    try {
      const browser = await chromium.launch({ channel, headless: true });
      return { browser, channel: channel ?? "chromium (bundled)" };
    } catch (err) {
      errors.push(`${channel ?? "bundled"}: ${String(err?.message ?? err).split("\n")[0]}`);
    }
  }
  fail(`no browser could launch — ${errors.join(" | ")}. Run \`npx playwright install chromium\`.`);
}

/* ── in-page: storage + motion (runs before any app script, every load) ───── */
function initScript({ lang }) {
  try {
    localStorage.setItem("arbor.uiLang", lang);
    localStorage.setItem("arbor.aiLang", lang);
    // kidModeGate.serializeKidModeState({ open: false }) — parses to CLOSED → parent register.
    localStorage.setItem("arbor.kidmode.active", JSON.stringify({ open: false }));
  } catch {
    /* storage unavailable — the record's htmlLang will show it */
  }
  const css =
    "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;" +
    "animation-iteration-count:1!important;transition-duration:0s!important;transition-delay:0s!important;" +
    "scroll-behavior:auto!important;caret-color:transparent!important}";
  const inject = () => {
    if (document.getElementById("__sweep_still")) return;
    const s = document.createElement("style");
    s.id = "__sweep_still";
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", inject, { once: true });
  else inject();
}

/* ── in-page: the per-cell record ────────────────────────────────────────── */
function collect({ lang, allowLatin, verdict = [], region: regionKind = "main" }) {
  const vh = window.innerHeight;
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "TITLE", "META", "LINK"]);
  const boxOf = (el) => {
    // display:contents has no box — measure its rendered descendants instead.
    let cur = el;
    while (cur && cur.nodeType === 1 && getComputedStyle(cur).display === "contents") cur = cur.parentElement;
    return cur;
  };
  const visible = (el) => {
    const box = boxOf(el);
    if (!box || !box.isConnected) return false;
    if (typeof box.checkVisibility === "function") {
      return box.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    }
    const cs = getComputedStyle(box);
    return cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width || r.height || getComputedStyle(el).display !== "contents") return r;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const c of el.children) {
      const cr = rectOf(c);
      if (!cr.width && !cr.height) continue;
      x1 = Math.min(x1, cr.left); y1 = Math.min(y1, cr.top);
      x2 = Math.max(x2, cr.right); y2 = Math.max(y2, cr.bottom);
    }
    return x1 === Infinity ? r : { left: x1, top: y1, width: x2 - x1, height: y2 - y1, right: x2, bottom: y2 };
  };
  const clip = (s, n) => {
    const t = (s || "").replace(/\s+/g, " ").trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
  };
  // Deepest visible element whose text matches (React splits `{n}%` into several text nodes,
  // so text-node matching would miss it; the deepest element containing the whole match won't).
  const deepest = (test, exclude) => {
    const hits = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (SKIP.has(el.tagName) || el.closest("script,style,noscript,template")) continue;
      const text = el.textContent || "";
      if (!test(text)) continue;
      let childHit = false;
      for (const c of el.children) if (test(c.textContent || "")) { childHit = true; break; }
      if (childHit) continue;
      if (exclude && exclude(el)) continue;
      if (!visible(el)) continue;
      hits.push(clip(text, 80));
    }
    return hits;
  };

  const root = document.getElementById("root") || document.body;
  const main = document.querySelector("main");
  const scope = main || root;
  const hasText = (scope.innerText || "").trim().length > 0;
  const errorBoundary =
    !!scope.querySelector('[role="alert"] button') && !scope.querySelector("h1, [data-module], [data-primary-move]");
  const h1El = document.querySelector("main h1") || document.querySelector("h1");

  const moduleEls = [...document.querySelectorAll("[data-module]")].filter(
    (el) => !el.parentElement || !el.parentElement.closest("[data-module]"),
  );
  const modules = moduleEls.map((el) => el.getAttribute("data-module"));
  const demotedModules = moduleEls.filter((el) => el.hasAttribute("data-module-demoted")).map((el) => el.getAttribute("data-module"));

  // B-INF-11: the rendered stamp only — a hidden (display:none, 0×0) stamp is not the screen's
  // move (Speech HE read a 0×0 stamp when the route rendered none).
  const shown = (el) => {
    if (!visible(el)) return false;
    const r = rectOf(el);
    return r.width > 1 && r.height > 1;
  };
  // F-TALK-1: on a conversation route (coach/scholar) the place behind the open
  // Talk panel stays rendered with its own stamps; the screen's move is the
  // panel's own (the composer, "ask"), so it is read first when the panel is open.
  const panelMove = [...document.querySelectorAll(".companion-workspace.is-open .companion-conversation [data-primary-move]")].find(shown);
  const pmEl = panelMove ?? [...document.querySelectorAll("[data-primary-move]")].find(shown) ?? null;
  let primaryMove = null;
  if (pmEl) {
    const r = rectOf(pmEl);
    primaryMove = {
      id: pmEl.getAttribute("data-primary-move"),
      x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
    };
    // P5 design r1 P0-1: the effective fold is the top of any fixed element
    // docked in the lower part of the viewport over the stamp's columns (the
    // capture dock, the tab bar) — not the viewport's bottom edge.
    const docks = [...document.querySelectorAll("body *")].filter((el) => {
      if (el === pmEl || el.contains(pmEl) || pmEl.contains(el)) return false;
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" || cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return false;
      const d = rectOf(el);
      if (!(d.width > 0 && d.height > 0 && d.top >= vh * 0.4 && d.top < vh && d.left < r.right && d.right > r.left)) return false;
      // A dock is one the eye can see: at its own centre it is on top (a bar
      // under a full-screen dialog — the phone's Talk panel — covers nothing).
      const hit = document.elementFromPoint(d.left + d.width / 2, Math.min(vh - 1, d.top + Math.min(d.height, vh - d.top) / 2));
      return !!hit && el.contains(hit);
    });
    const foldY = Math.round(Math.min(vh, ...docks.map((el) => rectOf(el).top)));
    primaryMove.foldY = foldY;
    // v2 fold gate: the stamp's first 56 px (one control's height) must be on screen.
    primaryMove.aboveFold = primaryMove.y + Math.min(primaryMove.h, 56) <= foldY;
    // Occlusion: the stamp overlaps a dock, or a control's centre resolves to
    // something outside the stamp (only probed when the centre is in the viewport).
    const overlapsDock = docks.some((el) => {
      const d = rectOf(el);
      return d.top < r.bottom && d.bottom > r.top;
    });
    // Only rendered controls are probed: a collapsed tray or a hidden file input
    // has no box (0×0 at the origin), so its "centre" hits whatever is there.
    const controls = [...pmEl.querySelectorAll("button, a[href], [role=button], input")].filter(shown);
    const probes = (controls.length ? controls : [pmEl]).map((el) => rectOf(el));
    const probeHidden = probes.some((p) => {
      const cx = p.left + p.width / 2;
      const cy = p.top + p.height / 2;
      if (cy < 0 || cy > vh || cx < 0 || cx > innerWidth) return false;
      const hit = document.elementFromPoint(cx, cy);
      return !!hit && !pmEl.contains(hit);
    });
    primaryMove.occluded = overlapsDock || probeHidden;
  }

  const pctStrings = deepest((t) => /\d\s?%/.test(t));

  let latinChromeHE = null;
  if (lang === "he") {
    // Letter boundaries, not \b: "Dylan5" (name glued to the age) must still drop the name.
    const allow = new RegExp(`(?<![A-Za-z])(?:${allowLatin.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![A-Za-z])`, "gi");
    // FSI…PDI (U+2068…U+2069) is how the app isolates interpolated user data (child/parent
    // names, profile fields) inside localized strings — data, not chrome.
    const strip = (t) =>
      t.replace(/⁨[^⁩]*⁩/g, " ")
        .replace(/https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.]+|[\w-]+\.(?:com|org|net|io|app)\b/gi, " ")
        .replace(allow, " ");
    // Icon-font ligatures ("chevron_left" in Material Symbols) render as glyphs, not words.
    const iconFont = (el) => /material (symbols|icons)/i.test(getComputedStyle(el).fontFamily);
    // P5 critic r2 (P0-1): test each element's OWN direct text nodes, not only
    // leaf elements — `<a>English label <span class=icon/></a>` was never tested,
    // because the icon child made the anchor a non-leaf and the icon is excluded.
    const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join(" ");
    const latinTest = (t) => /[A-Za-z]{3,}/.test(strip(t));
    const latinExclude = (el) => !!el.closest('[lang^="en"], [dir="ltr"]') || iconFont(el);
    const own = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (SKIP.has(el.tagName) || el.closest("script,style,noscript,template")) continue;
      const text = ownText(el);
      if (!text.trim() || !latinTest(text) || latinExclude(el) || !visible(el)) continue;
      own.push(clip(text, 80));
    }
    latinChromeHE = own;
  }

  const sub44 = [];
  const interactive = document.querySelectorAll(
    'button, a[href], [role="button"], input:not([type="hidden"]), select, textarea, [tabindex="0"]',
  );
  for (const el of interactive) {
    if (el.closest('[aria-hidden="true"], [inert]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue; // visually-hidden (sr-only) control
    // B-INF-11: a clipped sr-only control (the skip link: 1 px + its 1 px border = 2×2) is not a
    // tap target until focus unclips it — measured as one, it put a "sub-44" in every cell.
    const clipCs = getComputedStyle(el);
    if (/^inset\(50%\)$/.test(clipCs.clipPath) || /^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(clipCs.clip)) continue;
    if (r.top >= vh || r.bottom <= 0) continue;
    if (r.width >= 44 && r.height >= 44) continue;
    if (!visible(el)) continue;
    sub44.push({
      tag: el.tagName.toLowerCase(),
      text: clip(el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || el.value || "", 40),
      w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.top),
      inMain: !!(main && main.contains(el)), // false = shell chrome (topbar, nav), true = the surface
    });
  }

  // B-INF-06 — the weight of the screen, measured in <main> (the surface, not the shell):
  // visible elements only, icon-font spans (Material Symbols ligatures) excluded.
  //   tappable          a, button, [role=button], input, select, textarea, [tabindex] (a
  //                     tabindex="-1" focus target that is not itself a control is not tappable)
  //   tappableAboveFold the tappables whose box intersects the first viewport
  //   textSizes         distinct computed font-size values on elements holding visible text
  //   under12           elements holding visible text with a computed font-size < 12 px
  //   uppercase         elements holding visible text with text-transform: uppercase
  //   uppercaseStray    B-DESIGN-09 R2 (29 Nov ruling: DESIGN.md's 12 px tracked EN kicker wins over a 0 cap):
  //                     upper case outside the kicker is stray. A kicker is `.kicker` (src/design/ds.css) or
  //                     `.arbor-type-kicker` (DESIGN.md Typography), text inside one counts as it; a section
  //                     (the nearest section, [data-module] or aside) holds at most one. Stray = upper-cased
  //                     text with a cased letter outside any kicker + every kicker beyond a section's first.
  //                     Digits alone ("28" under a day head) have no case and are not counted here.
  //   gradients         elements whose computed background-image paints a colour gradient: a non-repeating
  //                     linear/radial/conic gradient with two or more distinct colours. B-DESIGN-09 R7 (cap ruling):
  //                     not a gradient FILL, and not counted — a repeating gradient (a drawn pattern: the pencil
  //                     dash, hatched days, the guide and legend lines), a one-colour gradient (a flat fill), and
  //                     declared artwork, any element inside [data-art] (the Living Forms orbs, the day arc's sun).
  //   screens           main's height / viewport height, one decimal
  //   verdictTokens     B-INF-08: percentages, achievement ratios, graded words (the pattern
  //                     sources come from scripts/capture/verdict-tokens.mjs), progress bars,
  //                     and area rows painted in more than one background (counted once)
  // A state that declares `measure: "dialog"` (capture-open) is weighed in its open modal.
  const weight = (() => {
    const dialogRegion = regionKind === "dialog" ? [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].find((el) => visible(el)) : null;
    const region = dialogRegion || main || root;
    const iconFontEl = (el) => /material (symbols|icons)/i.test(getComputedStyle(el).fontFamily);
    const hasBox = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const holdsText = (el) => {
      for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) return true;
      return false;
    };
    const CONTROL = 'a, button, [role="button"], input:not([type="hidden"]), select, textarea';
    let tappable = 0, tappableAboveFold = 0, under12 = 0, uppercase = 0, gradients = 0, uppercaseLoose = 0;
    const KICKER = ".kicker, .arbor-type-kicker";
    // B-DESIGN-09 R7: a colour gradient fill = a non-repeating gradient with two or more distinct colours.
    const paintsGradientFill = (bg) => {
      if (!/(^|[\s,(])(linear|radial|conic)-gradient\(/.test(bg)) return false;
      const colours = new Set((bg.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi) || []).map((c) => c.replace(/\s+/g, "")));
      return colours.size >= 2;
    };
    const kickersBySection = new Map();
    const cased = /[\p{Lu}\p{Ll}]/u;
    for (const el of region.querySelectorAll(`${CONTROL}, [tabindex]`)) {
      if (el.getAttribute("tabindex") === "-1" && !el.matches(CONTROL)) continue;
      if (el.closest('[aria-hidden="true"], [inert]')) continue;
      if (!visible(el) || !hasBox(el)) continue;
      tappable++;
      const r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) tappableAboveFold++;
    }
    const sizes = new Set();
    const verdictPatterns = verdict.map((source) => new RegExp(source, "iu"));
    let verdictTokens = 0;
    for (const el of region.querySelectorAll("*")) {
      if (SKIP.has(el.tagName)) continue;
      const cs = getComputedStyle(el);
      if (paintsGradientFill(cs.backgroundImage || "") && !el.closest("[data-art]") && visible(el) && hasBox(el)) gradients++;
      if (!holdsText(el) || iconFontEl(el) || !visible(el) || !hasBox(el)) continue;
      const px = parseFloat(cs.fontSize);
      if (Number.isFinite(px)) {
        sizes.add(cs.fontSize);
        if (px < 12) under12++;
      }
      if (cs.textTransform === "uppercase") {
        uppercase++;
        const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join("");
        const kicker = el.closest(KICKER);
        if (kicker && region.contains(kicker)) {
          const section = kicker.closest("section, [data-module], aside") || region;
          if (!kickersBySection.has(section)) kickersBySection.set(section, new Set());
          kickersBySection.get(section).add(kicker);
        } else if (cased.test(ownText)) uppercaseLoose++;
      }
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join(" ");
      if (verdictPatterns.some((re) => re.test(own))) verdictTokens++;
    }
    for (const el of region.querySelectorAll('[role="progressbar"], progress')) if (visible(el) && hasBox(el)) verdictTokens++;
    // v10.1: a territory's colour names its AREA (production's domain palette),
    // so only the territories with nothing recorded are compared: they must
    // share one neutral paint (a second paint there would be a state colour).
    // Painted home (28 Dec 2026): the Portrait's tiles wear their area's own flat
    // paint, empty or not, so the other lawful page is the one where EVERY tile,
    // recorded ones too, matches its own area token exactly. Any other paint counts.
    const paintOf = (el) => { const cs = getComputedStyle(el); return `${cs.backgroundColor}|${cs.backgroundImage}`; };
    const mapTiles = [...region.querySelectorAll('[data-testid="dev-map-tile"]')].filter((el) => visible(el));
    const rowPaint = new Set(mapTiles.filter((el) => el.getAttribute("data-tone") === "quiet").map(paintOf));
    const wearsItsArea = (el) => {
      const probe = document.createElement("i");
      probe.style.background = `var(--arbor-tile-${el.getAttribute("data-domain")})`;
      el.parentNode.appendChild(probe);
      const same = paintOf(probe) === paintOf(el);
      probe.remove();
      return same;
    };
    if (rowPaint.size > 1 && !mapTiles.every(wearsItsArea)) verdictTokens++;
    const height = Math.max(region.scrollHeight || 0, region.getBoundingClientRect().height || 0);
    let surplusKickers = 0;
    for (const set of kickersBySection.values()) surplusKickers += Math.max(0, set.size - 1);
    const uppercaseStray = uppercaseLoose + surplusKickers;
    return {
      tappableAboveFold, tappable, textSizes: sizes.size, under12, uppercase, uppercaseStray, gradients,
      screens: Math.round((height / vh) * 10) / 10,
      verdictTokens,
      ...(dialogRegion ? { region: "dialog" } : {}),
    };
  })();

  // B-INF-09 — the chrome's own weight, over every [data-chrome] region (the phone dock and
  // strip, the sidebar, the top bar): tappable controls, distinct text sizes, text under 12 px,
  // upper case, gradients and controls under 44 px. Visible elements only, icon spans excluded.
  const chromeWeight = (() => {
    const regions = [...document.querySelectorAll("[data-chrome]")].filter((el) => visible(el));
    const iconFontEl = (el) => /material (symbols|icons)/i.test(getComputedStyle(el).fontFamily);
    const holdsText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const CONTROL = 'a[href], button, [role="button"], input:not([type="hidden"]), select, textarea';
    const controls = new Set();
    const texts = new Set();
    for (const region of regions) {
      for (const el of region.querySelectorAll(CONTROL)) controls.add(el);
      for (const el of region.querySelectorAll("*")) texts.add(el);
    }
    let tappable = 0, sub44 = 0, under12 = 0, uppercase = 0, gradients = 0;
    const sizes = new Set();
    for (const el of controls) {
      if (el.closest('[aria-hidden="true"], [inert]') || !visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue;
      const cs = getComputedStyle(el);
      if (/^inset\(50%\)$/.test(cs.clipPath)) continue; // a clipped sr-only control
      tappable++;
      if (r.width < 44 || r.height < 44) sub44++;
    }
    for (const el of texts) {
      if (SKIP.has(el.tagName) || !visible(el)) continue;
      const cs = getComputedStyle(el);
      if ((cs.backgroundImage || "").includes("gradient")) gradients++;
      if (!holdsText(el) || iconFontEl(el)) continue;
      const px = parseFloat(cs.fontSize);
      if (Number.isFinite(px)) { sizes.add(cs.fontSize); if (px < 12) under12++; }
      if (cs.textTransform === "uppercase") uppercase++;
    }
    return { regions: regions.map((el) => el.getAttribute("data-chrome")), tappable, textSizes: sizes.size, under12, uppercase, gradients, sub44 };
  })();

  const de = document.documentElement;
  return {
    finalHash: location.hash,
    mounted: !!main && hasText && !errorBoundary,
    errorBoundary,
    h1: h1El ? clip(h1El.textContent, 200) : null,
    htmlLang: de.lang || null,
    dir: de.dir || getComputedStyle(de).direction || null,
    modules,
    moduleCount: modules.length,
    demotedModules,
    primaryMove,
    stampHeight: primaryMove ? primaryMove.h : null,
    primaryMoveOccluded: primaryMove ? primaryMove.occluded === true : null,
    primaryMoveFoldY: primaryMove ? primaryMove.foldY : null,
    pctStrings: pctStrings.slice(0, 50),
    pctCount: pctStrings.length,
    latinChromeHE: latinChromeHE ? latinChromeHE.slice(0, 20) : null,
    latinChromeHECount: latinChromeHE ? latinChromeHE.length : null,
    sub44AboveFold: sub44,
    sub44Count: sub44.length,
    weight,
    chromeWeight,
    overflow: { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth },
  };
}

/* ── v2: named states ─────────────────────────────────────────────────────── */
let SEED = null; // { seed, body, info } — set once in main()

/** A state whose precondition is absent (no pending fact, visit is past…): recorded, not retried. */
class Unreached extends Error {}
/** B-INF-14: a state's authored target never rendered (stale selector or a regression): retried, then a law failure. */
class StateTargetMissing extends Error {}
/** B-INF-14: the route under the state never mounted, or the state outran its budget. */
class StateRouteUnmounted extends Error {}
class StateBudgetExceeded extends Error {}
/** The named category of a state that did not reach its screen (never OTHER_ERROR). */
function stateFailureReason(err) {
  if (err instanceof Unreached) return "STATE_PRECONDITION_ABSENT";
  if (err instanceof StateTargetMissing) return "STATE_TARGET_MISSING";
  if (err instanceof StateRouteUnmounted) return "STATE_ROUTE_UNMOUNTED";
  if (err instanceof StateBudgetExceeded) return "STATE_BUDGET_EXCEEDED";
  if (err?.name === "TimeoutError") return "STATE_ACTION_TIMEOUT";
  const kind = classifyReleaseConsole(err?.message);
  return kind === "OTHER_ERROR" ? "STATE_ASSERTION_FAILED" : kind;
}
/** The first line of a state's thrown message, URL queries cut, at most 240 characters. */
function stateMessage(err) {
  const line = String(err?.message ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  return line.replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g, "$1").slice(0, 240);
}
const skip = (reason) => { throw new Unreached(reason); };

function stateHelpers(page, vp, tr) {
  const asList = (s) => [].concat(s).filter(Boolean);
  const h = {
    page,
    lang: vp.lang,
    vp,
    /** The app's own string for `key` in this cell's language (null when unknown). */
    tr: (key) => tr(vp.lang, key),
    /** First VISIBLE match among selectors/locators, polled until `timeout`. */
    async first(cands, timeout = 5_000) {
      const deadline = Date.now() + timeout;
      for (;;) {
        for (const c of asList(cands)) {
          const loc = typeof c === "string" ? page.locator(c) : c;
          const n = await loc.count().catch(() => 0);
          for (let i = 0; i < n; i++) {
            const el = loc.nth(i);
            if (await el.isVisible().catch(() => false)) return el;
          }
        }
        if (Date.now() > deadline) return null;
        await page.waitForTimeout(150);
      }
    },
    /** Selector-first; then the localized label as a button name, then as exact text. */
    async click(selectors, texts, what) {
      const labels = asList(texts);
      const cands = [...asList(selectors), ...labels.flatMap((t) => [page.getByRole("button", { name: t }), page.getByText(t, { exact: true })])];
      const el = await h.first(cands);
      // B-INF-14: a missing target is a failure, not an absent precondition (a state that
      // knows its precondition says so with skip()).
      if (!el) throw new StateTargetMissing(`${what} not found (${asList(selectors).join(" | ")}${labels.length ? ` | text ${labels.map((t) => JSON.stringify(t)).join(" / ")}` : ""})`);
      await el.click({ timeout: 5_000 });
      return el;
    },
    async need(cands, what, timeout = 8_000) {
      const el = await h.first(cands, timeout);
      // Retryable: a slow answer or a dropped load gets one fresh context.
      if (!el) throw new StateTargetMissing(`${what} did not render`);
      return el;
    },
    async has(cands, timeout = 1_500) {
      return !!(await h.first(cands, timeout));
    },
    /** Scroll an element to the top of its scroller, clear of the sticky top bar. */
    async top(el) {
      // The target lands below the shell's sticky chrome (top bar, and the v10
      // pill row that sticks under it): 96 px at least, more when the sticky
      // band is taller, so neither the target nor what sits just above it is
      // drawn under a sticky bar.
      await el.evaluate((e) => {
        let band = 0;
        for (const s of document.querySelectorAll("header, nav, [class*=shellrow], [class*=topbar], [class*=sticky]")) {
          const cs = getComputedStyle(s);
          if (cs.position !== "sticky" && cs.position !== "fixed") continue;
          const r = s.getBoundingClientRect();
          if (r.height > 0 && r.height < 240 && r.width > 200 && r.top < 120) band = Math.max(band, r.bottom);
        }
        // Where the target's top should land, in viewport pixels.
        const want = Math.max(96, Math.ceil(band) + 16);
        // Already wholly in view below the sticky band: leave the page where it is.
        const r = e.getBoundingClientRect();
        if (r.top >= want && r.bottom <= window.innerHeight) return;
        // scrollIntoView lands the target at the scroller's top plus its own
        // scroll-padding (v10: <main> pads by the sticky pill row) plus this
        // margin, so only the remainder is set here; adding the whole band
        // again would count the pill row twice and push the target down.
        let scroller = e.parentElement;
        while (scroller && scroller !== document.body) {
          const oy = getComputedStyle(scroller).overflowY;
          if ((oy === "auto" || oy === "scroll") && scroller.scrollHeight > scroller.clientHeight) break;
          scroller = scroller.parentElement;
        }
        const top = scroller && scroller !== document.body ? scroller.getBoundingClientRect().top : 0;
        const pad = scroller && scroller !== document.body ? parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0 : 0;
        e.style.scrollMarginTop = `${Math.max(0, Math.ceil(want - top - pad))}px`;
        e.scrollIntoView({ block: "start" });
      });
      await page.waitForTimeout(200);
    },
    skip,
  };
  return h;
}

const ASK_Q = {
  en: "He melts down when we leave the playground",
  he: "הוא מתפרק כשאנחנו עוזבים את גן השעשועים",
};
const CAPTURE_TEXT = { en: "Stacked the cups by himself and laughed", he: "בנה מגדל כוסות לבד וצחק" };
const SHELL_SEARCH = { en: "bedtime", he: "שינה" };
/** loop-quotes: the parent's THEN / NOW notes, in each shelf's own terms (fixture copy, never shipped). */
const QUOTE_NOTES = {
  sleep: { en: ["Took an hour to settle after the bath", "Asleep before the second song"], he: ["לקח שעה להירגע אחרי האמבטיה", "נרדם לפני השיר השני"] },
  food: { en: ["Pushed the plate away after two bites", "Tried the peas and asked for more"], he: ["דחף את הצלחת אחרי שני ביסים", "טעם את האפונה וביקש עוד"] },
  words: { en: ["Pointed at the ball and said 'ba'", "Said 'more juice please' in one go"], he: ["הצביע על הכדור ואמר 'כה'", "אמר 'עוד מיץ בבקשה' ברצף אחד"] },
  feelings: { en: ["Cried at the gate for ten minutes", "Waved at the gate and walked in"], he: ["בכה בשער עשר דקות", "נופף בשער ונכנס לבד"] },
  play: { en: ["Played next to the other kids, not with them", "Took turns with the blocks at the park"], he: ["שיחק ליד הילדים האחרים, לא איתם", "חיכה לתור שלו עם הקוביות בגינה"] },
  moving: { en: ["Held the rail on every step", "Jumped off the bottom step with both feet"], he: ["החזיק במעקה בכל מדרגה", "קפץ מהמדרגה התחתונה בשתי רגליים"] },
  hands: { en: ["Gave up after one try at the puzzle", "Did six puzzle pieces and wanted more"], he: ["ויתר על הפאזל אחרי ניסיון אחד", "הרכיב שש חתיכות פאזל ורצה עוד"] },
  school: { en: ["Scribbled when asked for a circle", "Drew a round sun and named it"], he: ["קשקש כשביקשנו עיגול", "צייר שמש עגולה ונתן לה שם"] },
  family: { en: ["Hid behind me when Grandma came in", "Ran to the door to hug Grandma"], he: ["התחבא מאחוריי כשסבתא נכנסה", "רץ לדלת לחבק את סבתא"] },
};
const SHARE_EMAIL = "other.parent@example.com"; // never sent: the grant button is never tapped

/** Sum of every per-child behaviour-log list in local storage (the capture write's home). */
const momentCount = (page) =>
  page.evaluate(() => {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("arbor.behaviorLogs.")) continue;
      try { const v = JSON.parse(localStorage.getItem(k) || "[]"); if (Array.isArray(v)) n += v.length; } catch { /* skip */ }
    }
    return n;
  });

/**
 * B-INF-14: Now has ONE lead (v3, CoS 18 Oct; lib/today/dayCard.ts selectNowLead). The practice
 * card leads only as the fallback, after an urgent line, a chosen step, a from-record question,
 * a visit, Tonight and a plan; on a record where one of those leads, the practice states have
 * no screen to render. That is an absent precondition, named, not a failure.
 */
async function practiceLeads(h) {
  if (await h.has("main [data-module=today-practice]", 4_000)) return;
  const lead = await h.page.evaluate(() => document.querySelector("main [data-module^=now-], main [data-module=today-tonight]")?.getAttribute("data-module") ?? null);
  skip(`the practice card is not Now's lead on this record: ${lead ?? "no lead"} leads (selectNowLead: the practice card is the fallback after an urgent line, a chosen step, a from-record question, a visit, Tonight and a plan)`);
}

/** Today (P5 pass A9): the practice card's own Undo; true when the answers ask again. */
async function undoPractice(h) {
  await h.page.locator("main [data-testid=practice-undo]").first().click({ timeout: 5_000 });
  await h.page.waitForTimeout(400);
  return (await h.page.locator("main [data-testid=practice-answers]").count()) > 0;
}

/**
 * B-LOOP-17 `loop-first-open`: a fresh child — every observation source emptied and every
 * milestone answer cleared (the write seam's own fields, lib/milestones/observe) in this
 * throwaway context, then a reload; `ready` is the route's first-open anchor. Shared by
 * #/overview, #/journal and #/milestones.
 */
const FIRST_OPEN_WRITES = "the throwaway context's local record is emptied (no moments, plays, steps, practice rows, words, keepsakes; every milestone unanswered) before a reload; nothing leaves the context";
async function firstOpen(h, ready, what) {
  await h.page.evaluate(() => {
    const id = localStorage.getItem("arbor.activeChildId");
    const sources = ["behaviorLogs", "playLogs", "actionLoops", "practiceEvents", "langObs", "keepsakes", "growthEntries", "goalObservations", "speechAttempts", "mimicSessions", "adventureResults", "missionRecords", "screenings", "sleepLogs"];
    for (const c of sources) localStorage.setItem(`arbor.${c}.${id}`, "[]");
    const mk = `arbor.milestones.${id}`;
    const clear = ["observationStatus", "observationUpdatedAt", "observedAt", "observedWhen", "observationSource", "observationProvenance"];
    const ms = JSON.parse(localStorage.getItem(mk) || "[]").map((m) => {
      const out = { ...m, checked: false };
      for (const k of clear) delete out[k];
      return out;
    });
    localStorage.setItem(mk, JSON.stringify(ms));
  });
  await h.page.reload({ waitUntil: "domcontentloaded" });
  await h.need(ready, what, 12_000); // first open is read from the top: no scroll
  // The acceptance: no "0" anywhere on first open (empty-but-not-"0"). Recorded as `via`
  // with each hit's context; the critic reads it beside the shot.
  const zeros = await h.page.evaluate(() => {
    const text = document.querySelector("main")?.innerText ?? "";
    const out = [];
    for (const m of text.matchAll(/(^|[^\d:.,/])0(?![\d:.,])/gm)) out.push(text.slice(Math.max(0, m.index - 24), m.index + 26).replace(/\s+/g, " ").trim());
    return out;
  });
  return { via: zeros.length ? `"0" strings ${zeros.length}: ${zeros.slice(0, 5).map((z) => JSON.stringify(z)).join(" · ")}` : '"0" strings 0' };
}

/** Consult step 1 → choose the pediatrician (the first audience). */
async function consultPediatrician(h) {
  await h.click("[data-module=consult-packet] [role=radio] >> nth=0", [], "the Pediatrician audience");
}

/** The avatar menu, from the shell's one identity chip (B-SHELL-35): the phone strip's chip
 *  below lg (a Sheet), the sidebar's at lg and up (a popover). `first` picks the visible one. */
async function openAccountMenu(h) {
  await h.click("[data-testid=account-menu-trigger]", [], "the identity chip");
  return h.need("[data-testid=account-menu]", "the avatar menu");
}

/** Settings modal, from the shell's own door: the avatar menu's Settings row at every width
 *  (B-SHELL-35; the More sheet's Settings row and the sidebar's account row are gone). */
async function openSettings(h) {
  const anchor = "[role=dialog] [data-testid=settings-data-row]";
  await openAccountMenu(h);
  await h.click("[data-testid=account-menu-settings]", [], "the avatar menu's Settings row");
  return h.need(anchor, "the Settings modal");
}

/**
 * B-PROG-12 — the program seed states (src/demo/demoPrograms.ts, built by the
 * engine's own writers): one state merged by id into this throwaway context's
 * local record, its device flags set, then a reload; `ready` is the program
 * page of that program. The base demo family carries no enrolment.
 */
const PROGRAM_STATE_WRITES = "one program seed state (src/demo/demoPrograms.ts: the enrolment, its practice rows and the state's words, diary nights or booked session) merged by id into the throwaway context's local record before a reload; nothing leaves the context";
let demoProgramsModule = null;
async function programState(h, name) {
  if (!demoProgramsModule) {
    const { tsImport } = await import("tsx/esm/api");
    demoProgramsModule = await tsImport(pathToFileURL(path.join(APP_DIR, "src", "demo", "demoPrograms.ts")).href, import.meta.url);
  }
  const childId = await h.page.evaluate(() => localStorage.getItem("arbor.activeChildId"));
  if (!childId) h.skip("no active child in the sandbox record");
  const st = demoProgramsModule.buildDemoProgramState(name, { now: Date.now(), lang: h.lang, childId });
  await h.page.evaluate(({ id, state }) => {
    for (const [col, docs] of Object.entries(state.collections)) {
      const key = `arbor.${col}.${id}`;
      let old = [];
      try { old = JSON.parse(localStorage.getItem(key) || "[]"); } catch { old = []; }
      const ids = new Set(docs.map((d) => d.id));
      localStorage.setItem(key, JSON.stringify([...(Array.isArray(old) ? old : []).filter((d) => !ids.has(d?.id)), ...docs]));
    }
    for (const [k, v] of Object.entries(state.flags ?? {})) localStorage.setItem(k, v);
  }, { id: childId, state: st });
  await h.page.reload({ waitUntil: "domcontentloaded" });
  return h.need(`[data-testid=program-page][data-program-id=${st.programId}]`, `the ${st.programId} program page (${name})`, 12_000);
}

/**
 * H04 — Now by the hour (Arbor 2.0). Each hour state seeds what that hour's focus needs into
 * this throwaway context's local record before a reload: a started morning routine (a
 * `plan-routine-morning-<ms>` action plan built by lib/routineTemplates' own routineToPlan,
 * nothing ticked today) and an active plan book (the drop-off pattern, approved eight days
 * ago, tonight not yet kept). Then it reads the hour list: exactly one Focus
 * ([data-hour-focus]), at most two items ([data-hour-item]) and the end line, and checks the
 * seeded object leads where the hour names one (07:41 the routine, 19:40 the plan book), so a
 * wrong local key or a routine that did not take shows as a failure, not as the fallback.
 * Sunday (H04 Phase B, Release 2): a moment kept yesterday gives the week something, so Sunday
 * 19:40 is the look-back hour and the look-back leads.
 */
const HOUR_SHOWN = { morning: "morning", day: "day", evening: "evening", sunday: "sunday" };
const HOUR_EXPECTED_FOCUS = { morning: "routine", evening: "planNight", sunday: "lookBack" };
const HOUR_STATE_WRITES = "a started morning routine (action plan) and an active plan book merged by id into the throwaway context's local record before a reload; nothing leaves the context";
let routineTemplatesModule = null;
async function hourState(h, hour) {
  if (!routineTemplatesModule) {
    const { tsImport } = await import("tsx/esm/api");
    routineTemplatesModule = await tsImport(pathToFileURL(path.join(APP_DIR, "src", "lib", "routineTemplates.ts")).href, import.meta.url);
  }
  const childId = await h.page.evaluate(() => localStorage.getItem("arbor.activeChildId"));
  if (!childId) skip("no active child in the sandbox record");
  const routine = routineTemplatesModule.routineTemplatesForAge(36).find((r) => r.id === "morning");
  const started = Date.now() - 14 * 86_400_000;
  const plan = routine ? routineTemplatesModule.routineToPlan(routine, h.lang, "", started) : null;
  const approved = new Date(Date.now() - 8 * 86_400_000).toISOString();
  const book = { id: "plan-dropoff.sweep", bookId: "plan-dropoff.sweep", kind: "plan", pattern: "plan-dropoff", lang: h.lang,
    stepMenuIds: ["goodbye-ritual", "thing-from-home", "door-opens-again"], minutes: 5, time: "evening", boxItemIds: ["book"], durationDays: 14,
    approvedAt: approved, approvedBy: "sweep", createdAt: approved, updatedAt: approved, status: "active" };
  // H04 Phase B: one synthetic moment kept the day before the page clock, so the week has something in it.
  const pageNow = await h.page.evaluate(() => Date.now());
  const moment = { id: "sweep-week-moment", timestamp: new Date(pageNow - 86_400_000).toISOString(), behaviorType: "Moment", trigger: "Put his shoes on by the door.", notes: "", response: "" };
  await h.page.evaluate(({ id, collections }) => {
    for (const [col, docs] of Object.entries(collections)) {
      const key = `arbor.${col}.${id}`;
      let old = [];
      try { old = JSON.parse(localStorage.getItem(key) || "[]"); } catch { old = []; }
      const ids = new Set(docs.map((d) => d.id));
      localStorage.setItem(key, JSON.stringify([...(Array.isArray(old) ? old : []).filter((d) => !ids.has(d?.id)), ...docs]));
    }
  }, { id: childId, collections: { actionPlans: plan ? [plan] : [], books: [book], ...(hour === "sunday" ? { behaviorLogs: [moment] } : {}) } });
  await h.page.reload({ waitUntil: "domcontentloaded" });
  const end = await h.need("main [data-testid=now-hour-end]", `the hour list's end line (${hour})`, 12_000);
  const focus = await h.page.evaluate(() => [...document.querySelectorAll("main [data-hour-focus]")].map((el) => el.getAttribute("data-hour-focus")));
  const items = await h.page.evaluate(() => [...document.querySelectorAll("main [data-hour-item]")].map((el) => el.getAttribute("data-hour-item")));
  const shown = await h.page.evaluate(() => document.querySelector("main [data-testid=now-kicker]")?.getAttribute("data-hour") ?? null);
  if (focus.length !== 1) throw new Error(`hour-${hour}: ${focus.length} [data-hour-focus] on Now, not exactly one`);
  if (items.length > 2) throw new Error(`hour-${hour}: ${items.length} [data-hour-item] on Now (${items.join(",")}), more than two`);
  if (shown !== HOUR_SHOWN[hour]) throw new Error(`hour-${hour}: the page reads the ${shown ?? "no"} hour, not ${HOUR_SHOWN[hour]}`);
  const expected = HOUR_EXPECTED_FOCUS[hour];
  if (expected && focus[0] !== expected) throw new Error(`hour-${hour}: the focus is ${focus[0]}, not the seeded ${expected}`);
  await h.top(end);
  return { via: `hour ${hour} · focus ${focus[0]} · items ${items.join(",") || "none"}` };
}
/**
 * JOURNEY-07: the Plus card sits under a look-back kept today. Writes one synthetic
 * look-back row for this week (kept at the page clock) into the throwaway context's
 * sandbox record, then reloads so Now draws the card.
 */
async function keepLookBackToday(h) {
  await h.page.evaluate(() => {
    const id = localStorage.getItem("arbor.activeChildId");
    if (!id) return;
    const now = new Date();
    const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const pad = (n) => String(n).padStart(2, "0");
    const week = `${sunday.getFullYear()}-${pad(sunday.getMonth() + 1)}-${pad(sunday.getDate())}`;
    localStorage.setItem(`arbor.lookBacks.${id}`, JSON.stringify([{ id: week, feel: "easier", subject: "Out the door", at: now.toISOString() }]));
  });
  await h.page.reload({ waitUntil: "domcontentloaded" });
}
/** The Sunday on or after today, 19:40 local (the look-back hour once built; an evening until then), as the page clock. */
function sundayClock(realNow = Date.now()) {
  const d = new Date(realNow);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:40:00`;
}

/**
 * THE STATES TABLE. route → [{ name, run(h), from?, now?, only?(vp), writes? }].
 *  `from` = the hash the state loads (a route, or a route + query: "journal?view=all");
 *  `now` = the page clock, "HH:MM" local or ISO (B-LOOP-17: `/?now=` → lib/devClock, honoured
 *  ONLY by the Vite dev server; recorded on the cell as `clock`).
 *  run returns { name?, via?, undo? } (name overrides for a runtime-chosen state; undo runs
 *  after the shot). `writes` is recorded on the cell: what the state touches and why that
 *  leaves nothing behind. Every state runs in a throwaway context.
 */
const STATES = {
  // B-INF-14: "answered" waited for the answer's More block (coach-answer-more), which the
  // structured report no longer has, so it failed on every cell as OTHER_ERROR; it now asks
  // through the companion composer and ends on the report. "more-open" opened that block and
  // is retired with it (the report's own sections are the release harness's "ask" group,
  // scripts/capture/release-interactions.mjs).
  coach: [
    {
      name: "answered",
      writes: "POST /api/chat (mock fixture, zero model calls); the thread lives only in this state's throwaway context",
      run: async (h) => {
        const box = await h.need([".companion-conversation:not([hidden]) [data-testid=companion-composer] textarea", "[data-primary-move=ask] textarea"], "the Ask composer");
        await box.fill(ASK_Q[h.lang]);
        await h.click([".companion-conversation:not([hidden]) [data-testid=coach-send]", "[data-testid=coach-send]"], [], "the send button");
        await h.top(await h.need("[data-testid=coach-answer-cards]", "the structured answer (the coach report)", 12_000));
      },
    },
    // H12 — asking after the trial: calm, never a wall. This context reads an ended trial and
    // /api/chat answers the server's 402 trial_ended body (no model call); the thread shows
    // the calm card in Arbor's place, never the modal.
    {
      name: "ask-after-trial",
      writes: "none (POST /api/chat is answered 402 trial_ended in this context)",
      setup: async (context) => {
        await context.route(/\/api\/entitlement(\?|$)/, (route) => route.fulfill(plusTrialEntitlement({ ended: true })));
        await context.route(/\/api\/chat(\?|$)/, (route) => route.fulfill({
          status: 402, contentType: "application/json",
          body: JSON.stringify({ error: "Your Arbor trial has ended", details: "Subscribe to Arbor Plus to keep Arbor's answers coming.", upgrade: { feature: "trial_ended", plan: "plus" } }),
        }));
      },
      run: async (h) => {
        const box = await h.need([".companion-conversation:not([hidden]) [data-testid=companion-composer] textarea", "[data-primary-move=ask] textarea"], "the Ask composer");
        await box.fill(ASK_Q[h.lang]);
        await h.click([".companion-conversation:not([hidden]) [data-testid=coach-send]", "[data-testid=coach-send]"], [], "the send button");
        await h.top(await h.need("[data-testid=trial-ended-ask]", "the calm after-trial card", 12_000));
        return { via: "entitlement read as an ended trial; /api/chat → 402 trial_ended (this context only)" };
      },
    },
    {
      name: "tone-sheet",
      run: async (h) => {
        await h.click("[data-testid=coach-tone]", [], "the tone door");
        await h.need("[data-testid=tone-sheet]", `the tone sheet (${h.tr("coach.tone.title")})`);
      },
    },
  ],
  overview: [
    // H04 — Now by the hour: the board's four presets (AB-Now-D), each with the hour's sources seeded.
    { name: "hour-morning", now: "07:41", writes: HOUR_STATE_WRITES, run: (h) => hourState(h, "morning") },
    { name: "hour-day", now: "13:10", writes: HOUR_STATE_WRITES, run: (h) => hourState(h, "day") },
    { name: "hour-evening", now: "19:40", writes: HOUR_STATE_WRITES, run: (h) => hourState(h, "evening") },
    // H04 Phase B (Release 2): the Sunday look-back leads.
    { name: "hour-sunday", get now() { return sundayClock(); }, writes: HOUR_STATE_WRITES, run: (h) => hourState(h, "sunday") },
    // P5 critic r1 on #/overview (pass A9, 6 Oct): the loop's own states.
    // practice-did = loop-morning-did; practice-quotes = loop-quotes.
    // B-LOOP-17: `now` = the page clock (`/?now=HH:MM`, lib/devClock — dev server only);
    // the demo seed v2026-10-07.1 never writes today's dose row, so 07:30 is "pending".
    {
      name: "loop-morning",
      now: "07:30",
      run: async (h) => {
        await practiceLeads(h);
        await h.need("main [data-module=today-practice] [data-testid=practice-answers] [data-answer=did]", "today's practice, pending (Did it · Not today) at 07:30", 12_000);
        return { via: "clock 07:30" };
      },
    },
    {
      name: "loop-morning-did",
      now: "07:30",
      writes: "one practice dose row in the local record; the card's Undo removes it after the shot (cell.undone = the answers ask again)",
      run: async (h) => {
        await practiceLeads(h);
        await h.click("main [data-testid=practice-answers] [data-answer=did]", [h.tr("elev.loop.practice.didIt")], "the practice card's Did it");
        await h.top(await h.need("main [data-testid=practice-receipt]", "the Did-it receipt (filed on the shelf)"));
        return { undo: () => undoPractice(h) };
      },
    },
    {
      name: "loop-morning-not-today",
      now: "07:30",
      writes: "one practice dose row (not today) in the local record; Undo removes it after the shot",
      run: async (h) => {
        await practiceLeads(h);
        await h.click("main [data-testid=practice-answers] [data-answer=not_today]", [h.tr("elev.loop.practice.notToday")], "the practice card's Not today");
        await h.top(await h.need("main [data-testid=practice-receipt]", "the Not-today line (Tomorrow is fine.)"));
        return { undo: () => undoPractice(h) };
      },
    },
    {
      // B-LOOP-17: 21:00 — the evening door is open, today's practice is done ("Did it",
      // tapped in the flow when the seed left it pending), Tonight's flow sits at step 1
      // asking how it went. Before the clock hook this state opened the flow early
      // through the morning pointer; the pointer stays the fallback.
      name: "loop-tonight",
      now: "21:00",
      writes: "one practice dose row (did) in this throwaway context's local record when today's practice was still pending; no outcome is tapped",
      run: async (h) => {
        if (!(await h.has("main [data-testid=tonight-flow]", 4_000))) {
          await h.click("main [data-testid=today-tonight-pointer]", [h.tr("elev.loop.today.tonight")], "Tonight's pointer line");
        }
        const flow = await h.need('main [data-testid=tonight-flow][data-step="1"]', "the three-question Tonight flow at step 1");
        let via = "clock 21:00 · practice already answered";
        const did = await h.first("main [data-testid=tonight-flow] [data-testid=tonight-practice-answers] [data-answer=did]", 1_500);
        if (did) {
          await did.click({ timeout: 5_000 });
          via = "clock 21:00 · Did it tapped in step 1";
        }
        await h.need("main [data-testid=tonight-flow] [data-testid=tonight-how]", "step 1 after the practice: how did it go (helped · somewhat)");
        // 07dba149: Tonight carries Today's ONE stamp on its CURRENT step (TonightFlow `stamp`).
        await h.need("main [data-testid=tonight-flow] [data-primary-move]", "the primary move on Tonight's current step");
        const stamps = await h.page.locator("[data-primary-move]").count();
        if (stamps !== 1) throw new Error(`loop-tonight: ${stamps} data-primary-move stamps on the page (expected exactly 1, on Tonight's current step)`);
        await h.top(flow);
        return { via: `${via} · primaryMove on the current step` };
      },
    },
    {
      // Closure 7 Oct: the notes were puzzle sentences whatever the shelf, so on a Sleep pick
      // they read as puzzle notes on Sleep. Now: the shelf is the chooser's pick as rendered
      // (the card's data-shelf), and the two notes are THAT shelf's own words (QUOTE_NOTES).
      // Last night's line (the v.2 seed's yesterday dose row) leads the words slot over
      // THEN / NOW, so it is cleared in this throwaway context; loop-yesterday covers it.
      name: "loop-quotes",
      now: "07:30",
      writes: "two dated notes on the practice's shelf, and yesterday's dose row without its 'What happened' line, in this throwaway context's local record only (outside the 30-day count, so the pick is unchanged)",
      run: async (h) => {
        await practiceLeads(h);
        const card = await h.need("main [data-testid=practice-card]", "the practice card");
        const shelf = await card.getAttribute("data-shelf");
        if (!shelf) skip("the practice card carries no shelf");
        const notes = (QUOTE_NOTES[shelf] ?? QUOTE_NOTES.words)[h.lang === "he" ? "he" : "en"];
        await h.page.evaluate(({ shelf, notes }) => {
          const id = localStorage.getItem("arbor.activeChildId");
          const key = `arbor.behaviorLogs.${id}`;
          const logs = JSON.parse(localStorage.getItem(key) || "[]");
          const at = (d) => new Date(Date.now() - d * 86_400_000).toISOString();
          logs.unshift(
            { id: "sweep-quote-now", timestamp: at(38), behaviorType: "Moment", durationMinutes: 0, trigger: notes[1], context: "Home", shelf },
            { id: "sweep-quote-then", timestamp: at(52), behaviorType: "Moment", durationMinutes: 0, trigger: notes[0], context: "Home", shelf },
          );
          localStorage.setItem(key, JSON.stringify(logs));
          // lib/today/shelfWords lastNightWords reads yesterday's dose row (practice.<child>.<day>).
          const y = new Date();
          y.setDate(y.getDate() - 1);
          const day = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
          const lk = `arbor.actionLoops.${id}`;
          const rows = JSON.parse(localStorage.getItem(lk) || "[]").map((r) => (r && r.id === `practice.${id}.${day}` ? { ...r, whatHappened: "" } : r));
          localStorage.setItem(lk, JSON.stringify(rows));
        }, { shelf, notes });
        await h.page.reload({ waitUntil: "domcontentloaded" });
        const quotes = await h.need("main [data-testid=practice-quotes]", "the parent's own words under the practice title (THEN / NOW)", 12_000);
        const shown = await quotes.innerText();
        if (!shown.includes(notes[1])) throw new Error(`loop-quotes: the NOW note (${JSON.stringify(notes[1])}) is not in the words slot: ${JSON.stringify(shown.slice(0, 160))}`);
        await h.top(quotes);
        return { via: `two ${shelf} notes on ${shelf}` };
      },
    },
    {
      // Closure 7 Oct: the v.2 seed's yesterday dose row carries a "What happened?" line —
      // at 07:30 the practice card quotes it first ("Last night you wrote:" · shelf · date;
      // 3b63650e: lastNightWords → the quote with a practice-quote-shelf slot).
      // P7-DESIGN r1 (3044e18b, 8 Oct): unreached on every cell, NOT a markup change — the
      // line still renders as practice-quote(:has practice-quote-shelf) inside practice-quotes,
      // now inside the practice-words block on the ink rule (B-DESIGN-04). The seed is
      // calendar-relative to its seededAt in UTC (demoFamily.ts `at`: now − daysAgo, UTC
      // hours): the 2026-10-08.1 bundle was applied at 01:14 local (23:14Z on 7 Oct), so its
      // "yesterday" dose row is practice.<child>.2026-10-06 and on 8 Oct lastNightWords finds
      // no row for 7 Oct. So: read-only when the seed's yesterday row carries its line; else
      // the seed's newest night line is re-anchored to yesterday (the seed's own intent) in
      // this throwaway context, the dose count unchanged, and `via` says so.
      name: "loop-yesterday",
      now: "07:30",
      writes: "only when the seed is not anchored on the sweep's local day: the seed's newest dose row with a 'What happened' line is re-dated to yesterday (moved, not copied — the dose count is unchanged) in this throwaway context's local record",
      run: async (h) => {
        await practiceLeads(h);
        const anchor = await h.page.evaluate(() => {
          const id = localStorage.getItem("arbor.activeChildId");
          if (!id) return { error: "no active child in the local record" };
          const lk = `arbor.actionLoops.${id}`;
          const rows = JSON.parse(localStorage.getItem(lk) || "[]");
          const y = new Date();
          y.setDate(y.getDate() - 1);
          const pad = (n) => String(n).padStart(2, "0");
          const day = `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`;
          const yId = `practice.${id}.${day}`;
          const said = (r) => !!(r && typeof r.whatHappened === "string" && r.whatHappened.trim() && r.shelf);
          const yRow = rows.find((r) => r && r.id === yId);
          if (said(yRow)) return { moved: null, day };
          const prefix = `practice.${id}.`;
          const src = rows
            .filter((r) => r && typeof r.id === "string" && r.id.startsWith(prefix) && r.id !== yId && said(r))
            .sort((a, b) => b.id.localeCompare(a.id))[0];
          if (!src) return { error: `no dose row with a 'What happened' line for ${id}` };
          const at = (hh) => { const d = new Date(y); d.setHours(hh, 0, 0, 0); return d.toISOString(); };
          const next = yRow
            ? rows.map((r) => (r === yRow ? { ...r, whatHappened: src.whatHappened, shelf: r.shelf || src.shelf } : r))
            : rows.map((r) => (r === src ? { ...r, id: yId, acceptedAt: at(9), ...(r.outcomeAt ? { outcomeAt: at(19) } : {}) } : r));
          localStorage.setItem(lk, JSON.stringify(next));
          return { moved: src.id.slice(prefix.length), day };
        });
        if (anchor.error) skip(`loop-yesterday: ${anchor.error}`);
        if (anchor.moved) await h.page.reload({ waitUntil: "domcontentloaded" });
        const lead = h.tr("elev.loop.practice.lastNight");
        const quote = await h.need("main [data-testid=practice-card] [data-testid=practice-words] [data-testid=practice-quotes] [data-testid=practice-quote]:has([data-testid=practice-quote-shelf])", "last night's line in the practice card's words block (Last night you wrote: … · shelf · date)", 12_000);
        const text = await quote.innerText();
        if (lead && !text.includes(lead.replace(/:$/, ""))) throw new Error(`loop-yesterday: the quote does not open with ${JSON.stringify(lead)}: ${JSON.stringify(text.slice(0, 160))}`);
        await h.top(await h.need("main [data-testid=practice-card]", "the practice card"));
        const how = anchor.moved ? `seed line re-anchored ${anchor.moved} → ${anchor.day}` : "seed's own yesterday line";
        return { via: `clock 07:30 · ${how} · ${text.replace(/\s+/g, " ").trim().slice(0, 90)}` };
      },
    },
    {
      name: "loop-first-open",
      writes: FIRST_OPEN_WRITES,
      run: async (h) => {
        return firstOpen(h, "main [data-module=today-practice], main [data-module=today-notice]", "Today's first-open blocks");
      },
    },
    {
      // Closure 7 Oct: first open in the EVENING — a fresh record at 21:00, no pointer click.
      // Today's practice leads the page (the first data-module) under its evening caption
      // ("Tonight's practice" — PracticeCard mode "tonight", elev.loop.tonight.practice.caption).
      name: "loop-first-open-evening",
      now: "21:00",
      writes: FIRST_OPEN_WRITES,
      run: async (h) => {
        const res = await firstOpen(h, "main [data-module^=now-], main [data-module^=today-]", "Now's lead on an evening first open");
        await practiceLeads(h);
        const order = await h.page.evaluate(() =>
          [...document.querySelectorAll("main [data-module]")]
            .filter((el) => !el.parentElement || !el.parentElement.closest("[data-module]"))
            .map((el) => el.getAttribute("data-module")),
        );
        if (order[0] !== "today-practice") throw new Error(`loop-first-open-evening: the first module is ${order[0] ?? "none"} (order ${order.join(",")}), not today-practice`);
        const caption = h.tr("elev.loop.tonight.practice.caption");
        const card = await h.need("main [data-module=today-practice] [data-testid=practice-card]", "the practice card in today-practice");
        const label = (await card.getAttribute("aria-label")) ?? "";
        const mode = (await card.getAttribute("data-mode")) ?? "";
        if (caption ? label !== caption : mode !== "tonight") throw new Error(`loop-first-open-evening: the practice card reads ${JSON.stringify(label)} (data-mode ${mode}), not ${JSON.stringify(caption ?? "mode tonight")}`);
        return { via: `clock 21:00 · first open · order ${order.join(",")} · ${res.via}` };
      },
    },
    {
      name: "loop-thin-shelf",
      run: async (h) => {
        // The thin-shelf slot (a Notice card in the practice's place) shows only
        // when NO practice fits the window; shelf-level practices (Sleep, Family)
        // fit every window, so the seeded record cannot reach it.
        const slot = await h.first("main [data-module=today-practice] [data-testid=notice-card]", 1_500);
        if (!slot) skip("unreachable by design (since 6 Oct) on #/overview: no window without a practice — shelf-level practices (Sleep, Family) fit every age, so the thin-shelf Notice slot cannot render for the demo child; #/journal loop-thin-shelf covers the thin shelf");
        await h.top(slot);
      },
    },
    {
      // v4: "More for today" dissolved into its objects; the one collapsible on
      // Now is Notice today's fold toggle.
      name: "notice-folded",
      run: async (h) => {
        await h.click("main [data-testid=today-notice-toggle]", [h.tr("elev.loop.today.notice.title")], "Notice today's head (the fold control)");
        await h.top(await h.need("main [data-testid=today-notice-toggle][aria-expanded=false]", "Notice today folded (head only)"));
      },
    },
  ],
  // P5 critic r1 on #/milestones (+ P1-NEXTLEVEL r3 "marked"): the screen's
  // one move rendered — Seen it (receipt · Undo · When · Keep), Not yet
  // (the neutral line · Undo), a kept line, the shelf door (later bands
  // titles only) and the word search. Every answer is undone through the
  // card's own Undo (restores the pre-answer document); the throwaway
  // context discards the kept line's keepsake.
  // H15 (Arbor 2.0): #/milestones is the milestone map; these states drive the list at ?view=list.
  milestones: [
    {
      name: "notice-seen",
      from: "milestones?view=list",
      writes: "one milestone answer in the local record; the card's Undo restores the pre-answer document after the shot (cell.undone = the first card asks again)",
      run: async (h) => {
        await h.click("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=yes]", [], "the first Notice card's Seen it");
        await h.click("[data-testid=ms-shelf-map] [data-when=this_week]", [], "When? This week");
        await h.top(await h.need("[data-testid=ms-shelf-map] [data-testid=notice-seen-strip]", "the Seen-it strip (receipt · Undo · When · Keep)"));
        return {
          undo: async () => {
            await h.page.locator("[data-testid=ms-shelf-map] [data-testid=notice-undo]").first().click({ timeout: 5_000 });
            await h.page.waitForTimeout(400);
            return (await h.page.locator("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=yes]").count()) > 0;
          },
        };
      },
    },
    {
      name: "not-yet",
      from: "milestones?view=list",
      writes: "one milestone answer in the local record; the card's Undo restores it after the shot",
      run: async (h) => {
        await h.click("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=not_yet]", [], "the first Notice card's Not yet");
        await h.top(await h.need("[data-testid=ms-shelf-map] [data-testid=notice-thanks]", "the neutral Not-yet line with Undo"));
        return {
          undo: async () => {
            await h.page.locator("[data-testid=ms-shelf-map] [data-testid=notice-undo]").first().click({ timeout: 5_000 });
            await h.page.waitForTimeout(400);
            return (await h.page.locator("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=yes]").count()) > 0;
          },
        };
      },
    },
    {
      name: "notice-kept",
      from: "milestones?view=list",
      writes: "one milestone answer + one keepsake line in the local record; Undo restores the milestone, the throwaway context drops the keepsake",
      run: async (h) => {
        await h.click("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=yes]", [], "the first Notice card's Seen it");
        const input = await h.need("[data-testid=ms-shelf-map] [data-testid=notice-keep-quote]", "the Keep a moment line");
        await input.fill(h.lang === "he" ? "הוא אמר 'כדור גדול' ליד הגינה" : "He said 'big ball' at the park");
        await h.click("[data-testid=ms-shelf-map] [data-testid=notice-keep-save]", [], "Keep it");
        await h.top(await h.need("[data-testid=ms-shelf-map] [data-testid=notice-kept]", "the kept line (quote on the ink rule · Kept in {name}'s story)"));
        return {
          undo: async () => {
            await h.page.locator("[data-testid=ms-shelf-map] [data-testid=notice-undo]").first().click({ timeout: 5_000 });
            await h.page.waitForTimeout(400);
            return (await h.page.locator("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=yes]").count()) > 0;
          },
        };
      },
    },
    {
      name: "not-sure",
      from: "milestones?view=list",
      writes: "one milestone answer in the local record; the card's Undo restores it after the shot",
      run: async (h) => {
        // B-DESIGN-03 (a962f4fa): the stamp rides the stamped NoticeCard's SegmentedAnswers
        // group (answersAttrs → attrs on role=group); click its Not sure cell, never a text match.
        const seg = "[data-testid=ms-shelf-map] [data-testid=notice-card] [data-testid=segmented-answers][role=group][data-primary-move]";
        await h.need(seg, "the stamped Notice card's segmented answers on the shelf map");
        await h.click(`${seg} > button[data-answer=not_sure]`, [], "the first Notice card's Not sure (segmented cell)");
        await h.top(await h.need("[data-testid=ms-shelf-map] [data-testid=notice-thanks]", "the neutral Not-sure line with Undo"));
        return {
          undo: async () => {
            await h.page.locator("[data-testid=ms-shelf-map] [data-testid=notice-undo]").first().click({ timeout: 5_000 });
            await h.page.waitForTimeout(400);
            return (await h.page.locator("[data-testid=ms-shelf-map] [data-primary-move] [data-answer=yes]").count()) > 0;
          },
        };
      },
    },
    {
      name: "quiet-shelves",
      from: "milestones?view=list",
      run: async (h) => {
        await h.top(await h.need("[data-testid=ms-quiet-shelves]", "the quiet shelves (shelf-level practices)"));
      },
    },
    {
      name: "door-open",
      from: "milestones?view=list",
      run: async (h) => {
        const words = await h.first("[data-testid=ms-shelf][data-shelf=words] [data-testid=ms-shelf-door]", 3_000);
        if (words) await words.click({ timeout: 5_000 });
        else await h.click("[data-testid=ms-shelf-door]", [], "the first shelf door");
        await h.top(await h.need("[data-testid=ms-shelf-band]", "the shelf's bands (later bands titles only)"));
      },
    },
    {
      name: "search",
      from: "milestones?view=list",
      run: async (h) => {
        // V77 list: a desk shows the search field beside the area; a phone opens it from the icon leading the tiles.
        if (!(await h.first("[data-testid=ms-search]", 1_500))) await h.click("[data-testid=ms-search-open]", [], "the search icon");
        await (await h.need("[data-testid=ms-search]", "the milestone search")).fill(h.lang === "he" ? "כדור" : "ball");
        await h.page.waitForTimeout(400);
        await h.need("[data-testid=ms-search-results]", "the search results across shelves");
        return { via: h.lang === "he" ? 'query "כדור"' : 'query "ball"' };
      },
    },
    {
      // B-LOOP-17: a fresh child (0 observations) — every shelf in its empty-but-not-"0" form.
      name: "loop-first-open",
      from: "milestones?view=list",
      writes: FIRST_OPEN_WRITES,
      run: async (h) => {
        return firstOpen(h, "[data-testid=ms-shelf-map]", "the shelf map on first open");
      },
    },
  ],
  plans: [
    {
      name: "active-plan",
      run: async (h) => {
        const card = await h.first("[data-testid=plan-track-card], [data-module=plans-yours]", 5_000);
        if (!card) skip("no active plan in the seeded record");
        await h.top(card);
      },
    },
    {
      name: "weekly-checkin",
      run: async (h) => {
        const check = await h.first("[data-testid=plan-weekly-check]", 3_000);
        if (!check) skip("the weekly check-in is not due for the seeded plan (PlanTrackCard renders it only when due)");
        await h.top(check);
      },
    },
  ],
  behaviors: [
    {
      name: "guides",
      run: async (h) => {
        const door = await h.click("[data-testid=hard-moments-door]", [], "the All guides door");
        await h.page.waitForTimeout(300);
        if ((await door.getAttribute("aria-expanded").catch(() => null)) === "false") skip("the All guides door did not open");
        await h.top(await h.need("[data-testid=hard-moments-section]", "the guide shelf"));
      },
    },
  ],
  // B-LOOP-11 moved the day-grouped list to #/journal?view=all (#/journal is the shelf
  // grid now): search and hard-filter open there (B-LOOP-17). The loop states follow.
  journal: [
    // B-INF-14: moved from #/overview — Now carries no capture tiles since v4 (blueprint
    // decision 6: the launcher is the one door on Now); the capture bar lives on Journal
    // (JournalShelves) and Behaviors, so these two states open there.
    {
      name: "capture-reply",
      writes: "one text moment in the local record; the reply's Undo removes it after the shot (cell.undone = moment count back to before)",
      run: async (h) => {
        const before = await momentCount(h.page);
        await h.click("main [data-capture-tile=text]", [], "the Text capture tile");
        const input = await h.need("[role=dialog] #quick-log-moment, [role=dialog] input[type=text], [role=dialog] textarea", "the capture sheet");
        await input.fill(CAPTURE_TEXT[h.lang]);
        await h.click("[role=dialog] button[type=submit]", [], "the Save moment button");
        await h.need("[data-testid=quicklog-reply-undo]", "the capture reply (echo · next move · Undo)");
        return {
          undo: async () => {
            await h.page.locator("[data-testid=quicklog-reply-undo]").first().click({ timeout: 5_000 });
            await h.page.waitForTimeout(600);
            return (await momentCount(h.page)) === before;
          },
        };
      },
    },
    {
      name: "hard-moment",
      run: async (h) => {
        await h.click("main [data-capture-tile=hard-moment]", [], "the Hard moment tile");
        await h.need("[role=dialog]", "the Hard moment sheet");
      },
    },
    {
      // B-INF-08: the capture sheet open with a note typed — weighed in the sheet itself
      // (`measure: "dialog"`), so its buttons, hints and fills meet the weight caps.
      name: "capture-open",
      measure: "dialog",
      writes: "types a note into the capture sheet; nothing is saved (the sheet is never submitted)",
      run: async (h) => {
        await h.click("main [data-capture-tile=text]", [], "the Text capture tile");
        const input = await h.need("[role=dialog] #quick-log-moment, [role=dialog] textarea, [role=dialog] input[type=text]", "the capture sheet");
        await input.fill(CAPTURE_TEXT[h.lang]);
        await h.need("[role=dialog] button[type=submit]", "the capture sheet's Save");
      },
    },
    {
      name: "search",
      from: "journal?view=all",
      run: async (h) => {
        const word = SEED?.info ? journalWord(SEED.bundle) : null;
        if (!word) skip("no seeded moment text to search for");
        await (await h.need("[data-testid=journal-search]", "the journal search")).fill(word);
        await h.page.waitForTimeout(500);
        return { via: `query "${word}"` };
      },
    },
    {
      name: "hard-filter",
      from: "journal?view=all",
      run: async (h) => {
        await h.click("[data-testid=journal-filter-hard]", [], "the Hard moments filter");
        await h.page.waitForTimeout(300);
      },
    },
    {
      // B-LOOP-17: the shelf grid with its thin shelf (demo seed: Sleep holds zero entries).
      name: "loop-thin-shelf",
      run: async (h) => {
        await h.need("[data-testid=shelf-grid] [data-testid=shelf-tile][data-shelf=sleep]", "the Sleep tile on the shelf grid");
        await h.top(await h.need("[data-testid=shelf-grid]", "the shelf grid"));
        return { via: "grid · Sleep is the thin shelf" };
      },
    },
    {
      // B-LOOP-17: the thin shelf's own page — the Sleep tile opens #/journal?shelf=sleep.
      name: "loop-thin-shelf-page",
      run: async (h) => {
        await h.click("[data-testid=shelf-grid] [data-testid=shelf-tile][data-shelf=sleep]", [], "the Sleep tile on the shelf grid");
        await h.need("[data-testid=shelf-page-empty], [data-testid=shelf-page-count]", "the Sleep shelf page (#/journal?shelf=sleep)");
        const hash = await h.page.evaluate(() => window.location.hash);
        if (!/[?&]shelf=sleep\b/.test(hash)) throw new Error(`the Sleep tile opened ${hash}, not #/journal?shelf=sleep`);
        return { via: hash };
      },
    },
    {
      name: "loop-first-open",
      writes: FIRST_OPEN_WRITES,
      run: async (h) => {
        return firstOpen(h, "[data-testid=shelf-grid]", "the shelf grid on first open");
      },
    },
    {
      // Closure 7 Oct (73c926e2 owed this): the Words shelf page's Notice module mounts with
      // its three answers (Seen it · Not yet · Not sure), each a 44 px target. Read-only.
      // B-DESIGN-04 (0505a73b): the answers are ONE SegmentedAnswers control (role=group,
      // data-testid=segmented-answers, three buttons in NOTICE_ANSWER_ORDER), not the
      // notice-answers pills; ShelfPage passes no `selected`, so no cell may read pressed.
      name: "loop-shelf-page-notice",
      from: "journal?shelf=words",
      run: async (h) => {
        const notice = await h.need("[data-testid=shelf-notice] [data-testid=notice-card]", "the Notice module on #/journal?shelf=words", 12_000);
        const seg = await h.need("[data-testid=shelf-notice] [data-testid=notice-card] [data-testid=segmented-answers][role=group]", "the Notice card's segmented answers (role=group)");
        const pills = await h.page.locator("[data-testid=shelf-notice] [data-testid=notice-answers]").count();
        if (pills) throw new Error(`loop-shelf-page-notice: ${pills} notice-answers pill group(s) beside the segmented control`);
        const order = await seg.evaluate((g) => [...g.querySelectorAll(":scope > button[data-answer]")].map((b) => b.getAttribute("data-answer")));
        if (order.join(",") !== "yes,not_yet,not_sure") throw new Error(`loop-shelf-page-notice: the segmented cells read ${JSON.stringify(order)} (expected yes,not_yet,not_sure)`);
        const heights = [];
        for (const a of ["yes", "not_yet", "not_sure"]) {
          const btn = seg.locator(`:scope > button[data-answer=${a}]`).first();
          const box = await btn.boundingBox();
          heights.push(`${a} ${Math.round(box?.height ?? 0)}`);
          if (!box || box.height < 44) throw new Error(`loop-shelf-page-notice: the ${a} cell is ${Math.round(box?.height ?? 0)} px tall (< 44)`);
          if ((await btn.getAttribute("aria-pressed")) === "true") throw new Error(`loop-shelf-page-notice: the ${a} cell reads pressed before any answer`);
        }
        await h.top(notice);
        return { via: `#/journal?shelf=words · segmented ${heights.join(" · ")} px` };
      },
    },
    {
      // B-LOOP-17: the professional view with the Speech therapist chip selected (&for=slp).
      name: "loop-pro-view",
      from: "journal?view=pro&for=slp",
      run: async (h) => {
        await h.need('[data-testid=pro-chips] [data-profession=slp][aria-checked="true"]', "the professional view with the Speech therapist chip selected");
        return { via: "#/journal?view=pro&for=slp" };
      },
    },
  ],
  consult: [
    // H21 (Arbor 2.0 R2): #/consult is the circle and the visit screen; the
    // summary builder's states below run on #/handoff, its own address.
    {
      name: "room-open",
      writes: "none (the room is page state; closing it would add a device ledger row, so the sweep leaves it open)",
      run: async (h) => {
        // polish 2 Dec (AB-Care-Phone): on the phone the visit screen is its own step.
        if (await h.has("[data-testid=care-prepare-screen]")) await h.click("[data-testid=care-prepare-screen]", [], "Prepare the visit screen");
        const show = await h.need("[data-testid=care-show-room]", "Show it in the room");
        await show.click({ timeout: 5_000 });
        await h.need("[data-testid=care-room]", "the room (temporary full screen)");
        return { via: "#/consult · Show it in the room" };
      },
    },
    {
      name: "after",
      run: async (h) => {
        // CARE-01 (AB-Care-Phone): the phone reaches the outcome from the last visit, not a switch.
        if (await h.has("[data-testid=care-phase-after]")) {
          await h.click("[data-testid=care-phase-after]", [], "After the visit");
          await h.top(await h.need("[data-testid=care-phase-after][aria-pressed=\"true\"]", "After the visit pressed"));
        } else {
          if (await h.has("[data-testid=care-open-outcome]")) await h.click("[data-testid=care-open-outcome]", [], "Last visit · Visit outcome");
          // With no past visit there is no outcome step on the phone (AB-Care-Phone): the cell shows Before.
          if (await h.has("[data-testid=care-outcome-back]")) await h.top(await h.need("[data-testid=care-outcome-back]", "the visit outcome step"));
          else return { via: "#/consult · no last visit, so no outcome step on the phone" };
        }
      },
    },
    {
      name: "step2",
      from: "handoff",
      run: async (h) => {
        await consultPediatrician(h);
        // design v10.1: step 2 (What changed) is the reason section in Getting ready
        const step2 = await h.need("[data-module=consult-packet] [data-testid=consult-reason-section] #consult-reason", "step 2 (What changed)");
        await h.top(step2);
      },
    },
    {
      name: "step3",
      from: "handoff",
      run: async (h) => {
        await consultPediatrician(h);
        await h.click("[data-testid=consult-build]", [], "Build the one-page summary");
        // design v10.1: step 3 (What leaves) is the Share card of the visit summary
        await h.need("[data-module=consult-packet] #consult-review-export h2", "step 3 (What leaves)");
        await h.top(await h.need("[data-module=consult-packet] #consult-review-export h2", "step 3"));
      },
    },
    {
      name: "preview-open",
      from: "handoff",
      run: async (h) => {
        await consultPediatrician(h);
        await h.click("[data-testid=consult-build]", [], "Build the one-page summary");
        const label = h.tr("elev.carehonesty.consult.preview.toggle");
        const summary = await h.need(
          [
            "[data-module=consult-packet] details:has(.msr:text-is('visibility')) > summary",
            ...(label ? [h.page.locator("[data-module=consult-packet] summary", { hasText: label })] : []),
          ],
          "the Preview exactly what leaves disclosure",
        );
        await summary.click({ timeout: 5_000 });
        await h.page.waitForTimeout(300);
        await h.top(summary);
      },
    },
    {
      // B-LOOP-17: the SLP intake packet from the professional view (#/consult?intake=slp),
      // the reviewed gate ticked so PDF · Copy · Send are enabled. Nothing is sent.
      name: "loop-pro-packet",
      from: "consult?intake=slp",
      writes: "none (the reviewed toggle is page state; PDF · Copy · Send are never tapped)",
      run: async (h) => {
        const reviewed = await h.need("[data-testid=consult-reviewed]", "the intake packet's reviewed gate (step 3)", 12_000);
        if ((await reviewed.getAttribute("aria-pressed")) !== "true") await reviewed.click({ timeout: 5_000 });
        await h.need('[data-testid=consult-reviewed][aria-pressed="true"]', "the reviewed gate ticked");
        await h.top(reviewed);
        return { via: "#/consult?intake=slp · reviewed" };
      },
    },
  ],
  appointments: [
    {
      name: "upcoming-row",
      run: async (h) => {
        // Upcoming rows render inside [data-module=appt-upcoming]; an empty Upcoming shows the
        // profession chips instead. The demo family's one visit is in the past → past-visit.
        if (!(await h.has("[data-testid=appt-empty-professions]", 2_000))) {
          // V77 shell: lead with the section's Add appointment (the stamp, in
          // the head just above the rows) so the sticky pill row never hides it.
          await h.need("[data-module=appt-upcoming] > *", "the Upcoming section with its visit row");
          await h.top(await h.need("[data-primary-move=add-appointment]", "Add appointment"));
          return { name: "upcoming-row" };
        }
        await h.click("[data-module-disclosure=appointments-more] > summary", [h.tr("elev.learnCare.appt.more.title")], "Past visits and what to ask");
        const past = await h.need("[data-module=appt-past] > *", "the past visit row");
        await h.top(past);
        return { name: "past-visit" };
      },
    },
    {
      name: "prepare",
      run: async (h) => {
        const door = await h.first("[data-testid=appt-prepare]", 2_000);
        if (!door) skip("no Prepare door: it renders only on an upcoming visit within 14 days");
        await h.top(door);
      },
    },
  ],
  // B-PROG-12: the program seed states on #/development?view=program (the
  // program page) — Talk Together week 1 and week 5 (counts beside the
  // family's own first week), Steady Nights (routine taps + diary), and the
  // guided tier's booked first session. (`prog-video-consent` waits on the
  // video self-review build behind Guy's E4 gate: there is no surface yet.)
  development: [
    { name: "prog-week1", from: "development?view=program", writes: PROGRAM_STATE_WRITES, run: async (h) => { await programState(h, "prog-week1"); } },
    {
      name: "prog-week5",
      from: "development?view=program",
      writes: PROGRAM_STATE_WRITES,
      run: async (h) => {
        await programState(h, "prog-week5");
        await h.top(await h.need("[data-module=program-counts]", "the three counts beside the first week"));
      },
    },
    { name: "prog-steady-nights", from: "development?view=program", writes: PROGRAM_STATE_WRITES, run: async (h) => { await programState(h, "prog-steady-nights"); } },
    // H17 (Arbor 2.0): My child › an area — the six lanes (Talking first, full to its sources; Body with its story lane).
    { name: "area-talking", from: "development?view=area&area=talking", writes: "none", run: async (h) => { await h.top(await h.need("[data-testid=area-page] [data-lane=notice]", "the area page's Notice lane")); } },
    { name: "area-talking-full", from: "development?view=area&area=talking", writes: "none", run: async (h) => { await h.top(await h.need("#ar-full", "Do today, in full (H37)")); } },
    { name: "area-body", from: "development?view=area&area=body", writes: "none", run: async (h) => { await h.top(await h.need("[data-testid=area-page] [data-lane=notice]", "the Body area page")); } },
    {
      name: "prog-coach",
      from: "development?view=program",
      writes: PROGRAM_STATE_WRITES,
      run: async (h) => {
        await programState(h, "prog-coach");
        await h.top(await h.need('[data-testid=coach-slot][data-booked="yes"]', "the booked first session (guided tier)"));
      },
    },
  ],
  // B-CAREPRO-38: #/memory is retired into My child › About, which opens the
  // ledger in place (one home for approve, correct and forget).
  memory: [
    {
      name: "ledger",
      run: async (h) => {
        await h.top(await h.need("[data-testid=about-memory-ledger]", "the ledger, open in place on About (#/memory retired)"));
      },
    },
    {
      // r2 → v10.3: About asks the first proposals in Arbor's notebook: the
      // stage card (Remember · Not this · Edit) leads the selected area's
      // panel; the demo seed's pending facts land there.
      name: "pending-group",
      run: async (h) => {
        await h.need("[data-testid=about-memory-ledger]", "the ledger, open in place on About (#/memory retired)");
        const pending = await h.first("[data-testid=about-memory-pending]", 5_000);
        if (!pending) skip("no pending fact on the server memory ledger");
        await h.top(await h.need("[data-testid=about-memory-pending][data-stage]", "the notebook's stage card (the next proposal)"));
      },
    },
    {
      name: "after-approve",
      run: async () =>
        skip("not rendered by design: approving writes the server memory ledger and has no undo (Forget marks the fact deleted, not pending), so two runs would differ"),
    },
  ],
  sharing: [
    {
      name: "preview",
      writes: "types a placeholder address into the week card (no request; the grant button is never tapped)",
      run: async (h) => {
        const email = await h.need("[data-testid=share-week-email]", "the week card's email field");
        await email.fill(SHARE_EMAIL);
        await h.need("[data-testid=share-week-preview]", "the recipient week preview");
        // design v10.1: the shot opens on the field the parent just typed in —
        // the one tap below it and the recipient preview under that.
        await h.top(email);
      },
    },
  ],
  "school-brief": [
    {
      name: "draft",
      // V77 shell: the sticky pill row would hide the brief's Save as PDF (the
      // stamp, in the row just above the draft) if the draft itself were
      // scrolled to the top; the stamp's row leads and the draft follows it.
      run: async (h) => { await h.need("[data-module=brief-draft]", "the brief draft"); await h.top(await h.need("[data-testid=school-brief-actions]", "the brief's actions row")); },
    },
  ],
  // Arbor 2.0 R2 (H22/H33): For you's second tab, Your playbook, lives on the same route (`?view=playbook`).
  masterclasses: [
    {
      name: "playbook",
      from: "masterclasses?view=playbook",
      run: async (h) => { await h.need("[data-testid=your-playbook]", "For you › Your playbook"); },
    },
  ],
  // Arbor 2.0 R1 (H05/H06/H08): the Family plan's two new views live on the same route
  // (`?view=weeks`, `?view=inbox`); the default `#/family-plan` cell is unchanged.
  "family-plan": [
    {
      name: "weeks",
      from: "family-plan?view=weeks",
      run: async (h) => { await h.need("[data-module^=family-week]", "the Next two weeks view (desk lanes / phone list)"); },
    },
    {
      name: "inbox",
      from: "family-plan?view=inbox",
      run: async (h) => { await h.need("[data-module=family-inbox-list]", "the family inbox"); },
    },
    {
      name: "date-open",
      from: "family-plan?view=weeks",
      run: async (h) => {
        await h.need("[data-module^=family-week]", "the Next two weeks view");
        await h.click(["main [data-testid=family-week-row]", "main .fw-ev"], [], "the first date in the fortnight");
        const sel = await h.need(["[role=dialog]", "[data-testid=family-week-selected]"], "the date (sheet on the phone, the selected panel on desk)");
        await h.top(sel);
      },
    },
  ],
  [SHELL]: [
    {
      name: "settings",
      from: "overview",
      run: async (h) => { await openSettings(h); },
    },
    {
      name: "settings-your-data",
      from: "overview",
      run: async (h) => {
        await openSettings(h);
        await h.click("[data-testid=settings-open-your-data]", [], "the Your data door");
        await h.need("[data-testid=your-data-sheet]", "the Your data sheet");
      },
    },
    {
      name: "paywall",
      from: "overview",
      // The sandbox is Plus/beta_unenforced and Settings' upgrade buttons start CHECKOUT
      // (useCheckout.startCheckout), not the paywall — never tapped. This context instead
      // reads a free, enforced entitlement (one child) and opens the paywall from the
      // shell's own door: identity chip → Add a child → See Arbor Plus.
      setup: async (context) => {
        await context.route(/\/api\/entitlement(\?|$)/, (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              plan: "free", limits: { coachMessagesPerDay: 5, maxChildren: 1, professionalReports: false, advancedPlans: false, coParentSeats: 0 },
              source: "sweep_free_override", enforced: true, usage: { coachMessagesToday: 0 }, status: "active",
              provider: null, currentPeriodEnd: null, willRenew: null, isAdmin: false, cohort: "family",
            }),
          }),
        );
      },
      run: async (h) => {
        await openAccountMenu(h);
        await h.click("[data-testid=account-menu-add]", [], "the Add a child row");
        await h.click([], [h.tr("elev.storeshell.ac.seePlus")], "See Arbor Plus");
        await h.need("[data-testid=paywall-cta]", "the paywall");
        return { via: "identity chip → Add a child → See Arbor Plus (entitlement read as free/enforced in this context only)" };
      },
    },
    // H12 — the Plus moment (board AB-Plus). The entitlement is overridden in THIS context
    // only: a running trial on its day 11 (four calendar days left, trialDays 14), so Now
    // draws the day-11 card from the demo family's own record; the card's device ledger
    // starts empty in the throwaway context.
    {
      name: "plus-moment",
      from: "overview",
      setup: async (context) => { await context.route(/\/api\/entitlement(\?|$)/, (route) => route.fulfill(plusTrialEntitlement())); },
      writes: "one synthetic look-back row kept at the page clock, in this throwaway context only",
      run: async (h) => {
        await keepLookBackToday(h);
        await h.top(await h.need("[data-testid=plus-moment]", "the day-11 Plus moment"));
        return { via: "entitlement read as a running trial on day 11, under a look-back kept today (this context only)" };
      },
    },
    {
      name: "plus-sheet",
      from: "overview",
      setup: async (context) => { await context.route(/\/api\/entitlement(\?|$)/, (route) => route.fulfill(plusTrialEntitlement())); },
      writes: "one synthetic look-back row kept at the page clock, in this throwaway context only",
      run: async (h) => {
        await keepLookBackToday(h);
        await h.click("[data-testid=plus-moment-open]", [], "See what Plus adds");
        await h.need("[data-testid=plan-comparison]", "the What Arbor Plus adds sheet");
        return { via: "day-11 card → See what Plus adds" };
      },
    },
    {
      // H03: search folded into the Arbor Line — the one field at the foot of every adult
      // screen. Typing opens its results (the one result model) above the bar.
      name: "search",
      from: "overview",
      run: async (h) => {
        const input = await h.need("[data-testid=line-input]", "the Arbor Line");
        await input.click();
        await input.fill(SHELL_SEARCH[h.lang]);
        await h.need("[data-testid=line-results]", "the Line's results");
        await h.page.waitForTimeout(500);
      },
    },
    {
      // H03: the Line focused and empty offers Write · Say it · Photo (the old Keep menu).
      name: "line-keep",
      from: "overview",
      run: async (h) => {
        await h.click("[data-testid=line-input]", [], "the Arbor Line");
        await h.need("[data-testid=line-results] [data-line-quick=write]", "the Line's Keep rows");
      },
    },
    {
      // H07: the phone's five tabs (no Menu, no Talk) with the scope chip and Kids Studio above.
      name: "tabs",
      from: "overview",
      // SHELL-11 (DS-Spec §4): from 768 px the icon rail replaces the tab bar.
      only: (vp) => vp.w < 768,
      run: async (h) => {
        await h.need("[data-testid=phone-tabs]", "the five tabs");
        const n = await h.page.locator("[data-testid=phone-tabs] button").count();
        if (n !== 5) throw new StateTargetMissing(`the phone bar holds ${n} tabs, not five`);
        await h.need("[data-testid=account-menu-trigger]", "the scope chip");
        await h.need("[data-testid=kids-studio-button]", "the Kids Studio button");
      },
    },
    {
      // H07: the desktop rail — five places, a divider, Care, and Safety at the foot.
      name: "rail",
      from: "overview",
      // SHELL-11: the rail shows from 768 px (icons only below 1024).
      only: (vp) => vp.w >= 768,
      run: async (h) => {
        await h.need("[data-testid=app-sidebar]", "the rail");
        const homes = await h.page.locator("[data-testid=app-sidebar] nav [data-home]").evaluateAll((els) => els.map((e) => e.getAttribute("data-home")));
        if (homes.join(",") !== "now,family,child,together,learn,care") throw new StateTargetMissing(`the rail reads ${homes.join(",")}`);
        await h.need("[data-testid=rail-divider]", "the divider");
        await h.need("[data-testid=sidebar-safety]", "Safety at the foot of the rail");
      },
    },
    {
      // B-SHELL-35: the avatar menu open — the children, Add a child, Edit details, Reminders,
      // Your plan, Your data, Settings, Sign out (signed in only).
      name: "account-menu",
      from: "overview",
      run: async (h) => { await openAccountMenu(h); },
    },
    {
      // H13: the Kids Studio button, top right of every adult screen, opens the ONE sheet.
      // The demo's active child decides whether it holds Start playing (from 3) or the
      // "From 3, …" line.
      name: "kids-studio",
      from: "overview",
      run: async (h) => {
        await h.click("[data-testid=kids-studio-button]", [], "the Kids Studio button");
        await h.need("[role=dialog] [data-testid=kids-studio-sheet]", "the Kids Studio sheet");
        if (!(await h.has("[role=dialog] [data-testid=kids-studio-start]", 3_000))) h.skip("the active demo child is under three: the sheet shows the from-three line");
      },
    },
    {
      // H13 (re-pinned from B-SHELL-35): Together › Play's Start playing is the second door
      // to the same sheet; its Start playing hands over (hero-first or Kid Mode's dialog).
      name: "kid-door",
      from: "daily-play",
      run: async (h) => {
        if (!(await h.has("[data-testid=together-start-playing]", 6_000))) h.skip("the active demo child is under three: the hand-over shows the from-three line");
        await h.click("[data-testid=together-start-playing]", [], "Together's Start playing");
        await h.need("[role=dialog] [data-testid=kids-studio-start]", "the Kids Studio sheet");
        await h.click("[role=dialog] [data-testid=kids-studio-start]", [], "the sheet's Start playing");
        await h.need("[role=dialog]", "the Kid Mode door (hero-first step or Kid Mode)");
      },
    },
  ],
};

/** A searchable word from the seeded moments: the longest word of the first moment's text (`trigger`). */
function journalWord(bundle) {
  const logs = bundle?.collections?.behaviorLogs;
  if (!Array.isArray(logs)) return null;
  for (const l of logs) {
    const words = String(l?.trigger ?? l?.notes ?? "").split(/[^\p{L}]+/u).filter((w) => w.length >= 4);
    if (words.length) return words.sort((a, b) => b.length - a.length || a.localeCompare(b))[0].toLowerCase();
  }
  return null;
}

const statesFor = (route, vp) => (STATES[route] ?? []).filter((s) => !s.only || s.only(vp));

/* ── one route in one context ────────────────────────────────────────────── */
let cbCounter = Date.now();
/**
 * One cell. `run` (optional) = { state, seedCtx, tr }: after the route is ready the state's
 * script drives the page (15 s budget), the record + shot are taken, then its undo runs.
 * `loadRoute` is the hash actually loaded (shell states load #/overview).
 */
async function visit(context, base, route, vp, allowLatin, shotPath, run = null) {
  const loadRoute = run?.state.from ?? route;
  const conversationRoute = requiresConversationReadiness(loadRoute);
  const conversationComposer = '.companion-conversation:not([hidden]) [data-testid="companion-composer"] textarea';
  const conversationError = '.companion-conversation:not([hidden]) [role="alert"]';
  // B-LOOP-17: a state's page clock (`now`: "HH:MM" local or ISO) rides the query, before the
  // hash — lib/devClock honours it on the dev server only. B-DESIGN-05 R10: every other cell
  // loads at the pinned BASE_CLOCK (--clock; the seed's day at SWEEP_CLOCK by default).
  const clock = run?.state.now ?? BASE_CLOCK;
  const clockQuery = clock ? `&now=${encodeURIComponent(clock)}` : "";
  const page = await context.newPage();
  const errors = new Set();
  const api = [];
  let inflight = 0;
  let lastNet = Date.now();
  const diagnostics = createRuntimeDiagnostics();
  let rateLimited = 0;
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // Inspect only transiently. Neither the original message nor its stack,
    // embedded page text, query strings or request payload enter sweep.json.
    if (/status of 429\b/.test(message.text())) rateLimited++;
    else errors.add(diagnostics.record(message.text(), message.location()));
  });
  page.on("pageerror", (error) => errors.add(diagnostics.recordPageError(error)));
  page.on("request", () => { inflight++; lastNet = Date.now(); });
  const done = (req) => {
    inflight = Math.max(0, inflight - 1); lastNet = Date.now();
    try {
      const u = new URL(req.url());
      if (u.pathname.startsWith("/api/")) api.push(`${req.method()} ${u.pathname}${API_FROM_CACHE.has(req) ? " (cache)" : ""}`);
    } catch { /* non-URL */ }
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);

  const t0 = Date.now();
  let readyTimedOut = false;
  let fontsReady = false;
  let retried = false;
  let navError = null;
  try {
    try {
      await page.goto(`${base}/?cb=${++cbCounter}${clockQuery}#/${loadRoute}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    } catch {
      retried = true; // a cold Vite transform can outlast one load; one retry, then record the failure
      await page.goto(`${base}/?cb=${++cbCounter}${clockQuery}#/${loadRoute}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    }
    let deadline = Date.now() + READY_BUDGET_MS;
    let present = false;
    while (Date.now() < deadline) {
      // A read held for the /api limiter window extends the budget instead of failing the cell.
      if (limiterHoldUntil > Date.now()) deadline = Math.max(deadline, limiterHoldUntil + READY_BUDGET_MS);
      if (!present) present = conversationRoute
        ? await page.locator(conversationComposer).first().isVisible().catch(() => false) || await page.locator(conversationError).first().isVisible().catch(() => false)
        : await page.locator(READY_SELECTOR).count().then((n) => n > 0, () => false);
      if (present && inflight === 0 && Date.now() - lastNet >= QUIET_MS) break;
      await page.waitForTimeout(100);
    }
    readyTimedOut = !(present && inflight === 0 && Date.now() - lastNet >= QUIET_MS);
    // B-INF-11: ready includes the text faces — a shot taken before them is not the screen.
    fontsReady = await page
      .evaluate((ms) => Promise.race([document.fonts.ready.then(() => document.fonts.status === "loaded"), new Promise((r) => setTimeout(() => r(false), ms))]), Math.max(1_000, deadline - Date.now()))
      .catch(() => false);
    if (!fontsReady) readyTimedOut = true;
  } catch (err) {
    navError = classifyReleaseConsole(err?.message);
    readyTimedOut = true;
  }
  const loadMs = Date.now() - t0;

  const seedHydrated = await page
    .evaluate((k) => { try { return localStorage.getItem(k); } catch { return null; } }, DEMO_MARKER_KEY)
    .then((v) => v, () => null);
  const seedFields = SEED;
  const seedRec = seedFields
    ? { seed: seedFields.seed, seedHydrated: seedFields.info ? seedHydrated === expectedSeedMarker(seedFields.bundle, vp.lang) : seedHydrated !== null }
    : {};

  // ── the named state (v2) ──────────────────────────────────────────────────
  let stateRec = {};
  let undo = null;
  if (run) {
    const { state, tr } = run;
    const h = stateHelpers(page, vp, tr);
    let stateName = state.name;
    const tState = Date.now();
    try {
      if (readyTimedOut && !(await page.locator(READY_SELECTOR).count().catch(() => 0))) throw new StateRouteUnmounted(`route did not mount (${navError ?? "ready timeout"})`);
      let timer;
      const out = await Promise.race([
        state.run(h),
        new Promise((_, rej) => { timer = setTimeout(() => rej(new StateBudgetExceeded(`state budget ${STATE_BUDGET_MS / 1000}s exceeded`)), STATE_BUDGET_MS); }),
      ]).finally(() => clearTimeout(timer));
      if (out?.name) stateName = out.name;
      undo = out?.undo ?? null;
      // Settle: the state's own requests finish and the page is quiet before the record.
      const settle = Date.now() + 8_000;
      while (Date.now() < settle && !(inflight === 0 && Date.now() - lastNet >= QUIET_MS)) await page.waitForTimeout(100);
      stateRec = { state: stateName, reached: true, stateMs: Date.now() - tState, ...(state.now ? { clock: state.now } : {}), ...(state.from ? { opened: `#/${state.from}` } : {}), ...(state.writes ? { writes: state.writes } : {}), ...(out?.via ? { via: out.via } : {}) };
    } catch (err) {
      // B-INF-11: the category AND the thrown message (first line, bounded): an OTHER_ERROR with
      // no words sent the release to a Playwright probe to learn why a state failed. The
      // sweep's own messages name an authored target; page text in them is synthetic seed data.
      const reason = stateFailureReason(err);
      const message = stateMessage(err);
      await page.close();
      return {
        route, viewport: `${vp.w}x${vp.h}`, lang: vp.lang, ...seedRec,
        state: state.name, reached: false, reason, ...(message ? { message } : {}), retryable: !(err instanceof Unreached),
        consoleErrors: [...errors], runtimeDiagnostics: diagnostics.snapshot(), rateLimited, apiRequests: api.sort(), loadMs, shot: null,
      };
    }
  } else {
    stateRec = { state: "base" };
  }

  // B-INF-11: an overlay opens through a 0.95-scale/opacity transition; measure it settled.
  const geometry = await page.evaluate(settleOverlayGeometry, SETTLE_BUDGET_MS).catch(() => ({ settled: false }));
  let rec;
  try {
    rec = await page.evaluate(collect, { lang: vp.lang, allowLatin, verdict: VERDICT_TEXT_PATTERNS, region: run?.state.measure ?? "main" });
  } catch (err) {
    rec = { mounted: false, collectError: classifyReleaseConsole(err?.message) };
  }
  if (conversationRoute) {
    const composer = await page.locator(conversationComposer).first().isVisible().catch(() => false);
    const boundary = await page.locator(conversationError).first().isVisible().catch(() => false);
    rec.conversationReadiness = composer ? "composer" : boundary ? "error-boundary" : "pending";
    // Background Today modules cannot prove that the conversation route mounted.
    rec.mounted = composer;
    rec.errorBoundary = boundary;
  }
  let shot = null;
  const shotFile = typeof shotPath === "function" ? shotPath(stateRec.state) : shotPath;
  if (shotFile) {
    try {
      await captureScreenshot(page, { path: shotFile, fullPage: false, animations: "disabled", caret: "hide" });
      shot = path.relative(path.dirname(path.dirname(shotFile)), shotFile).split(path.sep).join("/");
    } catch (error) { shot = null; rec.fontFailure = /^FONT_[A-Z_]+$/.test(error?.message ?? "") ? error.message : "SCREENSHOT_FAILED"; }
    // Document extent only: fullPage does not expand the bounded #main
    // scrollport. Actual below-fold frames are separate focused states.
    if (!run && vp.w < 768) {
      try {
        const fullFile = shotFile.replace(/\.png$/, ".full.png");
        await captureScreenshot(page, { path: fullFile, fullPage: true, animations: "disabled", caret: "hide" });
        rec.fullShotScope = "document-extent-only-not-full-main-content";
        rec.mainScrollport = await page.locator("#main").evaluate(el => ({ scrollTop: el.scrollTop, clientHeight: el.clientHeight, scrollHeight: el.scrollHeight }));
        rec.fullShot = path.relative(path.dirname(path.dirname(fullFile)), fullFile).split(path.sep).join("/");
      } catch { /* the viewport shot stands */ }
    }
  }
  if (undo) {
    // The state wrote something local (capture): take it back in-page and say whether the
    // record is exactly as before. A failed undo is evidence, never a crash.
    try {
      stateRec.undone = await undo();
    } catch (err) {
      stateRec.undone = false;
      stateRec.undoError = classifyReleaseConsole(err?.message);
    }
  }
  const fixture = syntheticOnline ? await page.evaluate(() => ({ navigatorOnline: navigator.onLine, browserFixture: window.__arborCaptureFixture })).catch(() => ({})) : {};
  await page.close();
  return {
    ...fixture,
    route,
    viewport: `${vp.w}x${vp.h}`,
    lang: vp.lang,
    ...seedRec,
    ...(clock ? { clock } : {}),
    ...stateRec,
    ...rec,
    consoleErrors: [...errors],
    runtimeDiagnostics: diagnostics.snapshot(),
    rateLimited,
    apiRequests: api.sort(),
    loadMs,
    readyTimedOut,
    fontsReady,
    geometrySettled: geometry.settled === true,
    ...(retried ? { retried } : {}),
    ...(navError ? { navError } : {}),
    shot,
  };
}

/* ── determinism guards (per context) ─────────────────────────────────────── */
// Vite's HMR socket would push a concurrent builder's edits into a page mid-measure (stale
// lazy modules, "must be used within a Provider" crashes). Answer it with a silent mock
// socket: the client believes it is connected and never hot-swaps. Each FULL load still
// fetches the current files, which is the point of the sweep.
async function holdHmrSocket(context) {
  if (typeof context.routeWebSocket !== "function") return;
  await context.routeWebSocket(() => true, () => { /* never connectToServer() */ });
}

// The sandbox /api limiter allows 30 requests/min/IP and every page asks ~5–10 reads, so an
// uncached sweep turns half its cells into 429-degraded renders (Memory loses its pending
// module, Growth its record) that differ run to run. So: successful GET /api reads are cached
// for the run (shared by its three contexts — the server reads no Accept-Language), a 429 on
// an uncached read waits out the limiter window once and retries, and writes pass straight
// through. Every cell therefore renders against the same server reads. --no-api-cache = off.
const API_FROM_CACHE = new WeakSet();
const AI_READ_POSTS = /^\/api\/(todays-focus|digest)$/;
let limiterHoldUntil = 0;
async function cacheApiReads(context, cache) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await context.route(/\/api\//, async (route) => {
    const req = route.request();
    // v2: the two generation READS every Today load POSTs (no handler writes: api.ts
    // /todays-focus, /digest) are cached per run by exact body like a GET. Without this one
    // sweep spends the sandbox's per-uid hourly AI quota (aiQuota.ts, 80/h — mock calls
    // count too) and every later cell renders "didn't load" plus a starved Ask.
    const aiRead = req.method() === "POST" && AI_READ_POSTS.test(new URL(req.url()).pathname);
    if (req.method() !== "GET" && !aiRead) return route.continue();
    const key = `${aiRead ? `POST ${req.postData() ?? ""} ` : ""}${req.url().replace(/([?&])cb=\d+/g, "$1cb=N")}`;
    const hit = cache.get(key);
    if (hit) {
      API_FROM_CACHE.add(req);
      return route.fulfill({ status: hit.status, headers: hit.headers, body: hit.body });
    }
    try {
      if (limiterHoldUntil > Date.now()) await sleep(limiterHoldUntil - Date.now());
      let resp = await route.fetch();
      // The hourly AI quota's 429 (X-AI-Quota-Limit, Retry-After in minutes) is not the
      // 30/min IP limiter: waiting it out is not possible inside a cell — pass it through.
      if (resp.status() === 429 && resp.headers()["x-ai-quota-limit"]) return route.fulfill({ response: resp });
      if (resp.status() === 429) {
        const h = resp.headers();
        const resetS = Number(h["ratelimit-reset"] ?? h["retry-after"] ?? 60);
        const waitMs = Math.min(65, Math.max(1, Number.isFinite(resetS) ? resetS : 60) + 1) * 1000;
        limiterHoldUntil = Math.max(limiterHoldUntil, Date.now() + waitMs);
        await sleep(limiterHoldUntil - Date.now());
        resp = await route.fetch();
      }
      if (resp.status() === 200) cache.set(key, { status: 200, headers: resp.headers(), body: await resp.body() });
      return route.fulfill({ response: resp });
    } catch {
      return route.abort().catch(() => {});
    }
  });
}

/* ── warm-up: the first load of a Vite dev server compiles the module graph (≈60 s cold);
   absorb it once, unrecorded, so no cell's loadMs or mount verdict carries it. ──────────── */
async function warmUp(browser, base) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, serviceWorkers: "block", permissions: [], ...captureFontContextOptions() });
  await initializeCaptureContext(context, { lang: "en", base });
  await holdHmrSocket(context);
  await applySeed(context, SEED);
  await installOfflineFonts(context);
  const page = await context.newPage();
  // B-INF-11: name why a warm-up never reaches ready instead of sweeping blank pages.
  const refused = new Map();
  page.on("response", (res) => {
    try {
      if (new URL(res.url()).origin === base && res.status() >= 400) refused.set(res.status(), (refused.get(res.status()) ?? 0) + 1);
    } catch { /* non-URL */ }
  });
  let pageErrors = 0;
  page.on("pageerror", () => { pageErrors++; });
  const t0 = Date.now();
  let cause = null;
  try {
    await page.goto(`${base}/?cb=${++cbCounter}#/overview`, { waitUntil: "domcontentloaded", timeout: WARMUP_BOUND_MS });
    await page.waitForSelector(READY_SELECTOR, { timeout: Math.max(5_000, WARMUP_BOUND_MS - (Date.now() - t0)) });
  } catch (err) {
    cause = err?.name === "TimeoutError" ? "READY_TIMEOUT" : classifyReleaseConsole(err?.message);
  }
  await context.close();
  if (cause) {
    const statuses = [...refused].map(([status, n]) => `${n}× HTTP ${status}`).join(", ");
    fail(
      `warm-up did not reach ready at ${base}/#/overview within ${Math.round((Date.now() - t0) / 1000)} s (${cause}` +
        `${statuses ? `; same-origin answers: ${statuses}` : ""}${pageErrors ? `; ${pageErrors} page errors` : ""}). ` +
        "Nothing was swept: every cell would be a blank page. A 500 on the app's own scripts is usually CORS_ORIGINS not listing --base.",
      2,
    );
  }
  return Date.now() - t0;
}

/* ── one full sweep ──────────────────────────────────────────────────────── */
async function initializeCaptureContext(context, { lang, base }) {
  if (!syntheticOnline && process.env.ARBOR_CAPTURE_FONT_MODE !== "exact") return;
  // Register the general deny rule FIRST; seed/API/font handlers registered
  // later are still constrained by Docker's mandatory --network none boundary.
  await context.route("**/*", (route) => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  if (syntheticOnline) await context.addInitScript(initializeSyntheticOnline, { lang });
}

async function newSweepContext(browser, vp, opts, apiCache, setup = null) {
  const context = await browser.newContext({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    locale: vp.lang === "he" ? "he-IL" : "en-US",
    timezoneId: PAGE_TZ,
    serviceWorkers: "block",
    permissions: [],
    ...captureFontContextOptions(),
  });
  await initializeCaptureContext(context, { lang: vp.lang, base: opts.base });
  await context.addInitScript(initScript, { lang: vp.lang });
  await holdHmrSocket(context);
  if (opts.apiCache) await cacheApiReads(context, apiCache);
  await applySeed(context, SEED);
  // Registered last = matched first (Playwright): a state's own overrides beat the cache.
  if (setup) await setup(context);
  await installOfflineFonts(context);
  return context;
}

/** One state cell in its own throwaway context; one fresh retry unless the precondition is absent. */
async function stateCell(browser, opts, apiCache, route, vp, state, allowLatin, shotPath, tr) {
  const once = async () => {
    const context = await newSweepContext(browser, vp, opts, apiCache, state.setup ?? null);
    try {
      return await visit(context, opts.base, route, vp, allowLatin, shotPath, { state, tr });
    } finally {
      await context.close();
    }
  };
  let cell = await once();
  if ((cell.reached === false && cell.retryable) || (cell.reached && !cell.mounted)) {
    const first = { reached: cell.reached, reason: cell.reason ?? null, mounted: cell.mounted ?? false };
    cell = { ...(await once()), firstAttempt: first };
  }
  return cell;
}

async function sweep(browser, opts, routes, outDir, withShots, allowLatin, tr) {
  mkdirSync(outDir, { recursive: true });
  if (withShots) mkdirSync(path.join(outDir, "shots"), { recursive: true });
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const sha = gitSha(); // the dev server serves the working tree; HEAD can move mid-run
  const cells = [];
  const apiCache = new Map(); // one per run: run 2 re-reads the server
  const pageRoutes = routes.filter((r) => r !== SHELL);
  // B-INF-11: the matrix this run sets out to render, and the bound it must finish inside.
  const expected = expectedBaseCells(pageRoutes, opts.viewports);
  const stateTotal = opts.states ? opts.viewports.reduce((n, vp) => n + routes.reduce((m, r) => m + statesFor(r, vp).length, 0), 0) : 0;
  const deadlineMs = sweepDeadlineMs({ baseCells: expected.length, stateCells: stateTotal, minutes: opts.deadline });
  let deadlineExpired = false;
  const overDeadline = () => (deadlineExpired ||= Date.now() - t0 > deadlineMs);
  const checkpoint = (completed = false) => {
    const isBase = (c) => (c.state ?? "base") === "base";
    const reached = cells.filter((c) => isBase(c) || c.reached);
    const baseCells = cells.filter(isBase);
    const count = (list, fn) => list.filter(fn).length;
    const doc = {
      runId: path.basename(outDir),
      base: opts.base,
      sha,
      ...(process.env.ARBOR_CAPTURE_SOURCE_TREE_SHA ? { sourceTreeSha: captureRevision(process.env.ARBOR_CAPTURE_SOURCE_TREE_SHA) } : {}),
      ...(gitSha() !== sha ? { shaEnd: gitSha() } : {}),
      seed: SEED.seed,
      ...(SEED.info ? { seedBundle: SEED.info } : {}),
      clock: BASE_CLOCK ?? "real",
      states: opts.states,
      shots: withShots,
      expected: { routes: pageRoutes, viewports: opts.viewports.map((vp) => vp.id), cells: expected },
      deadlineMs,
      ...(deadlineExpired ? { deadlineExpired: true } : {}),
      startedAt,
      completed,
      ...(completed ? { finishedAt: new Date().toISOString() } : {}),
      totals: {
        routes: pageRoutes.length,
        cells: baseCells.length,
        mounted: count(baseCells, (c) => c.mounted),
        // The law totals read every rendered cell: base + reached states.
        consoleErrorCells: count(reached, (c) => c.consoleErrors.length > 0),
        pctCells: count(reached, (c) => (c.pctCount ?? 0) > 0),
        latinHECells: count(reached, (c) => (c.latinChromeHECount ?? 0) > 0),
        sub44Cells: count(reached, (c) => (c.sub44Count ?? 0) > 0),
        occludedCells: count(reached, (c) => c.primaryMoveOccluded === true),
        overflowCells: count(reached, (c) => c.overflow && c.overflow.scrollWidth > c.overflow.clientWidth),
        rateLimitedCells: count(cells, (c) => (c.rateLimited ?? 0) > 0),
        retriedCells: count(cells, (c) => !!c.firstAttempt),
        seedHydratedCells: count(reached, (c) => c.seedHydrated === true),
        stateCells: count(cells, (c) => !isBase(c) && c.reached),
        statesUnreached: count(cells, (c) => !isBase(c) && !c.reached),
        stateUndoFailed: count(cells, (c) => c.undone === false),
        // B-INF-09: the chrome block per mounted base cell, its worst values and cells over a cap.
        chrome: chromeWeightTotals(baseCells),
      },
      cells,
    };
    writeFileSync(path.join(outDir, "sweep.json"), JSON.stringify(doc, null, 2));
    return doc;
  };
  checkpoint();
  // B-INF-11: one cell never holds the run. A cell past CELL_BOUND_MS is recorded unmounted
  // and unready, its context is closed (that ends the stuck page) and the next cell gets a fresh one.
  const boundCell = (route, vp, state) => ({
    route, viewport: `${vp.w}x${vp.h}`, lang: vp.lang, ...(state ? { state: state.name, reached: false, reason: "CELL_BOUND_EXCEEDED", retryable: true } : { state: "base" }),
    mounted: false, readyTimedOut: true, cellBoundExceeded: true, consoleErrors: [], apiRequests: [], shot: null,
  });
  outer: for (const vp of opts.viewports) {
    let context = await newSweepContext(browser, vp, opts, apiCache);
    const boundedVisit = async (route, shotPath) => {
      const result = await raceBound(visit(context, opts.base, route, vp, allowLatin, shotPath), CELL_BOUND_MS);
      if (!result.timedOut) return result.value;
      await context.close().catch(() => {});
      context = await newSweepContext(browser, vp, opts, apiCache);
      return boundCell(route, vp, null);
    };
    for (const route of routes) {
      if (route !== SHELL) {
        if (overDeadline()) break outer;
        const shotPath = withShots ? path.join(outDir, "shots", `${route}.${vp.w}x${vp.h}.${vp.lang}.png`) : null;
        let cell = await boundedVisit(route, shotPath);
        if ((!cell.mounted || cell.readyTimedOut) && !overDeadline()) {
          // One fresh retry: a dev server under a concurrent builder's edits (or a browser
          // short of memory) can drop one load; a route that is really broken fails twice.
          const first = { mounted: cell.mounted, loadMs: cell.loadMs, readyTimedOut: cell.readyTimedOut, consoleErrors: cell.consoleErrors };
          cell = { ...(await boundedVisit(route, shotPath)), firstAttempt: first };
        }
        cells.push(cell);
        checkpoint();
        console.log(`Release cell: ${route}/${vp.id}; cells=${cells.length}.`);
      }
      if (!opts.states) continue;
      for (const state of statesFor(route, vp)) {
        if (overDeadline()) break outer;
        const shotFor = withShots ? (name) => path.join(outDir, "shots", `${route}.${vp.w}x${vp.h}.${vp.lang}.${name}.png`) : null;
        const result = await raceBound(stateCell(browser, opts, apiCache, route, vp, state, allowLatin, shotFor, tr), CELL_BOUND_MS * 2);
        cells.push(result.timedOut ? boundCell(route, vp, state) : result.value);
        checkpoint();
      }
    }
    await context.close().catch(() => {});
  }
  if (deadlineExpired) {
    const missing = expected.length - cells.filter((c) => (c.state ?? "base") === "base").length;
    console.error(`sweep: deadline ${Math.round(deadlineMs / 60_000)} min reached; ${missing} base cells never rendered (recorded as missing)`);
  }
  // A run that hit its deadline did not complete: the law fails its missing cells.
  const doc = checkpoint(!deadlineExpired);
  return doc;
}

function summaryLine(doc, outDir) {
  const t = doc.totals;
  // "routes" = routes mounted in EVERY cell / routes swept.
  const byRoute = new Map();
  for (const c of doc.cells) {
    if ((c.state ?? "base") !== "base") continue;
    byRoute.set(c.route, (byRoute.get(c.route) ?? true) && !!c.mounted);
  }
  const mountedRoutes = [...byRoute.values()].filter(Boolean).length;
  return (
    `SWEEP sha=${doc.sha.slice(0, 7)} routes=${mountedRoutes}/${t.routes} cells=${t.cells} ` +
    `consoleErr=${t.consoleErrorCells} pct=${t.pctCells} latinHE=${t.latinHECells} sub44=${t.sub44Cells} occluded=${t.occludedCells ?? 0} ` +
    `overflow=${t.overflowCells} seed=${doc.seed ?? "day0"} stateCells=${t.stateCells ?? 0} ` +
    `statesUnreached=${t.statesUnreached ?? 0} ${t.chrome ? chromeSummary(t.chrome) : "chrome=-"} out=${outDir}`
  );
}

/* ── diff (same fields for --diff and --runs) ────────────────────────────── */
// scope: "all" (--diff) · "base" · "state" (--runs reports the two apart). A v1 cell has no
// `state` and keys as base, so a v1 sweep.json diffs against v2 base cells.
function diffSweeps(prev, next, scope = "all") {
  const stateOf = (c) => c.state ?? "base";
  const inScope = (c) => scope === "all" || (scope === "base") === (stateOf(c) === "base");
  const key = (c) => `${c.route} ${c.viewport} ${c.lang}${stateOf(c) === "base" ? "" : ` ${stateOf(c)}`}`;
  const prevMap = new Map(prev.cells.filter(inScope).map((c) => [key(c), c]));
  const nextMap = new Map(next.cells.filter(inScope).map((c) => [key(c), c]));
  const lines = [];
  const changedCells = new Set();
  const vhOf = (c) => Number(String(c.viewport).split("x")[1]);
  const fields = [
    ["reached", (c) => (stateOf(c) === "base" ? null : !!c.reached)],
    ["mounted", (c) => !!c.mounted],
    ["h1", (c) => c.h1 ?? null],
    ["modules", (c) => [...new Set(c.modules ?? [])].sort().join(",")],
    ["primaryMove.id", (c) => c.primaryMove?.id ?? null],
    ["primaryMove.aboveFold", (c) => (c.primaryMove ? c.primaryMove.aboveFold ?? c.primaryMove.y <= vhOf(c) : null)],
    ["pctStrings", (c) => c.pctCount ?? (c.pctStrings ?? []).length],
    ["latinChromeHE", (c) => c.latinChromeHECount ?? (c.latinChromeHE ? c.latinChromeHE.length : null)],
    ["sub44AboveFold", (c) => c.sub44Count ?? (c.sub44AboveFold ?? []).length],
    ["primaryMoveOccluded", (c) => c.primaryMoveOccluded ?? null],
    ["consoleErrors", (c) => (c.consoleErrors ?? []).length],
  ];
  for (const k of new Set([...prevMap.keys(), ...nextMap.keys()])) {
    const a = prevMap.get(k);
    const b = nextMap.get(k);
    if (!a || !b) {
      lines.push(`${k}: cell ${a ? "present" : "absent"} -> ${b ? "present" : "absent"}`);
      changedCells.add(k);
      continue;
    }
    for (const [name, get] of fields) {
      const va = get(a);
      const vb = get(b);
      if (JSON.stringify(va) === JSON.stringify(vb)) continue;
      const show = (v) => (name === "primaryMove.aboveFold" && v !== null ? (v ? "above-fold" : `below-fold`) : JSON.stringify(v));
      const extra = name === "primaryMove.aboveFold" ? ` (y ${a.primaryMove?.y} -> ${b.primaryMove?.y})` : "";
      lines.push(`${k}: ${name} ${show(va)} -> ${show(vb)}${extra}`);
      changedCells.add(k);
    }
  }
  return { changed: changedCells.size, lines };
}

/* ── main ────────────────────────────────────────────────────────────────── */
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let routes = await loadRoutes();
  if (opts.routes) {
    const unknown = opts.routes.filter((r) => r !== SHELL && !routes.includes(r));
    if (unknown.length) fail(`unknown route ids: ${unknown.join(",")}`);
    routes = routes.filter((r) => opts.routes.includes(r));
    if (opts.states && opts.routes.includes(SHELL)) routes.push(SHELL);
  } else if (opts.states) {
    routes.push(SHELL); // the non-route surfaces, rendered from #/overview
  }
  let prevDoc = null;
  if (opts.diff) {
    if (!existsSync(opts.diff)) fail(`--diff file not found: ${opts.diff}`);
    prevDoc = JSON.parse(readFileSync(opts.diff, "utf8"));
    // --routes narrows the comparison too; otherwise every unswept route reads as "absent".
    if (opts.routes) prevDoc = { ...prevDoc, cells: prevDoc.cells.filter((c) => routes.includes(c.route)) };
  }
  if (opts.seed === "demo") checkSeedFresh();
  await waitForServer(opts.base);
  SEED = await loadSeed(opts.base, opts.seed);
  BASE_CLOCK = sweepClock(opts.clock, SEED.info?.seededAt);
  const allowLatin = [...new Set(["Arbor", seededChildName(), SEED.info?.childName].filter(Boolean))];
  const tr = opts.states ? await loadTranslate() : () => null;
  const { browser, channel } = await launchBrowser();
  const warmMs = await warmUp(browser, opts.base);
  const pageRoutes = routes.filter((r) => r !== SHELL);
  const stateCount = opts.states ? opts.viewports.reduce((n, vp) => n + routes.reduce((m, r) => m + statesFor(r, vp).length, 0), 0) : 0;
  console.error(
    `sweep: browser=${channel} warm-up=${warmMs}ms seed=${SEED.seed}${SEED.info ? ` (${SEED.info.marker})` : ""} ` +
      `routes=${pageRoutes.length} cells/run=${pageRoutes.length * opts.viewports.length} stateCells/run=${stateCount}`,
  );
  const docs = [];
  try {
    for (let r = 1; r <= opts.runs; r++) {
      const dir = r === 1 ? opts.out : path.join(opts.out, `run${r}`);
      const doc = await sweep(browser, opts, routes, dir, opts.shots && r === 1, allowLatin, tr);
      doc.browser = channel;
      writeFileSync(path.join(dir, "sweep.json"), JSON.stringify(doc, null, 2));
      docs.push(doc);
      console.log(summaryLine(doc, dir));
    }
  } finally {
    await browser.close();
  }
  if (prevDoc) {
    const d = diffSweeps(prevDoc, docs[0]);
    console.log(`DIFF changed=${d.changed} cells`);
    for (const l of d.lines) console.log(l);
  }
  if (docs.length > 1) {
    const report = (scope, okWord, badWord) => {
      const all = [];
      for (let r = 1; r < docs.length; r++) {
        const d = diffSweeps(docs[0], docs[r], scope);
        for (const l of d.lines) all.push(`run1->run${r + 1} ${l}`);
      }
      if (all.length === 0) console.log(okWord);
      else {
        console.log(`${badWord} ${all.length}`);
        for (const l of all) console.log(l);
      }
    };
    report("base", "STABLE", "UNSTABLE");
    if (opts.states) report("state", "STATE-STABLE", "STATE-UNSTABLE");
  }
  // AR-REL-1: the law decides the exit code (run 1 is the recorded run).
  const lawFailures = sweepLawFailures(docs[0]);
  // B-INF-14: nothing passes silently — every explained diagnostic is printed with its reason.
  const explainedHits = sweepLawExplained(docs[0]);
  if (explainedHits.length) {
    console.log(`SWEEP-LAW EXPLAINED ${explainedHits.length}`);
    for (const line of sweepLawExplainedLines(explainedHits)) console.log(line);
  }
  if (lawFailures.length === 0) console.log("SWEEP-LAW PASS");
  else {
    console.log(`SWEEP-LAW FAIL ${lawFailures.length} cells${opts.reportOnly ? " (report only)" : ""}`);
    for (const line of sweepLawLines(lawFailures)) console.log(line);
    if (!opts.reportOnly) process.exitCode = SWEEP_LAW_EXIT;
  }
}

main().catch((err) => fail(err?.stack ?? String(err)));
