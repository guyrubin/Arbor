#!/usr/bin/env node
/** Arbor 3.0 V15 · visual-fidelity QA harness (Lane E).
 *
 * For each registered case it OPERATES the screen in a real browser (clicks, not just goto),
 * captures 1440 and 390 px in EN and HE (then 320/360/768, 720 = 200 % zoom, short landscape,
 * dark, reduced motion and keyboard-only), and asserts STRUCTURAL visual facts:
 *   - the case's pattern has its distinctive structure (human figure + five named links that
 *     navigate; landscape region grid + selected inspector; relationship labelled edges + graph/list
 *     toggle; timeline dated vertical axis + filters + compare; sequence numbered connected nodes +
 *     selected-step inspector; journey stage grid + inspector; board ≥ 2 columns of dated cards +
 *     inspector; comparison 2-column table with "Not recorded"/"Not established" rows);
 *   - a pattern rendered only as a stack of identical cards FAILS (generic-card substitute);
 *   - no horizontal page overflow, every target ≥ 44 px, no clipped text, contrast, visible focus,
 *     named controls, html lang/dir, no console errors, exact return on browser Back.
 * A case whose surface does not exist is MISSING: a FAIL that says "not implemented". Nothing is
 * skipped silently. Absence of errors is never treated as proof of design: a case passes only when
 * its pattern structure is observed.
 *
 *   npm run check:v15-visual                                   # own dev server (mock models, seeded demo)
 *   BASE_URL=http://localhost:4818 node scripts/v15-visual-browser.mjs
 *   CASES=atlas-r1,timeline EXTENDED=0 node scripts/v15-visual-browser.mjs
 *   BASELINE_DIR=output/v15-visual-main  # adds the baseline capture as a middle column of each contact sheet
 *   OUT=output/v15-visual-atlas  V15_VISUAL_SOFT=1 (exit 0 even with failures)
 *
 * Evidence: output/v15-visual/ (per-case captures, <case>.contact.png contact sheets, results.json).
 * Synthetic demo family only; local sandbox URLs only.
 *
 * ─────────────────────────────────────────────────────────────────────────────────────────────
 * CASE REGISTRY — the only part the lead should need to edit after lanes merge.
 * Locator spec: 'css'  |  { role, name }  |  { text }   (name/text: regex source, or { en, he }).
 * A list of specs means "the first one that is present".
 * Steps: { goto }  { hash }  { click: [specs], fallbackHash?, optional? }  { wait: [specs] }
 *        { fill: [specs], text: {en,he} }  { press: 'Enter' }  { ifAbsent: [specs], then: [steps] }  { sleep }
 * root:  the pattern's container (missing → "not implemented").  probe: where to look for a
 *        generic-card substitute when root is missing.  existing: true → a broken step is FAIL, not MISSING.
 * Convention offered to the lanes: mark a pattern container `data-v15-pattern="<pattern>"`, the atlas
 * levels `data-atlas-resolution="R1".."R5"`, an inspector `data-v15-inspector`, selectable objects with
 * aria-pressed / aria-selected / aria-current.
 * ───────────────────────────────────────────────────────────────────────────────────────────── */
const DEEP = 'Arbor_V13_Deep_Objects.png'; const MOBILE = 'Arbor_V13_Mobile_Objects.png';
const mob = (i) => ({ file: MOBILE, crop: [30 + i * 412, 120, 392, 845] });
const ATLAS_ENTRY = [
  { goto: '#/masterclasses' },
  { click: ['[data-testid="foryou-view-atlas"]', { role: 'tab', name: { en: 'Knowledge (map|atlas)', he: 'מפת|אטלס' } }, { role: 'button', name: { en: 'Knowledge (map|atlas)', he: 'מפת|אטלס' } }, { role: 'link', name: { en: 'Knowledge (map|atlas)', he: 'מפת|אטלס' } }, '[data-testid="foryou-atlas-tab"]'],
    fallbackHash: '#/masterclasses?view=atlas' },
];
const ATLAS_ROOT = (r) => [`[data-atlas-resolution="${r}"]`, `[data-testid="knowledge-atlas"][data-level="${r.slice(1)}"]`];
const ATLAS_CRUMBS = '[data-testid="knowledge-atlas"] nav[aria-label]';
const TO_R2 = { click: ['[data-testid="atlas-figure"] ol a[href*="d=emotion"]', { role: 'link', name: { en: 'emotion', he: 'רגש' } }, { role: 'button', name: { en: 'emotion', he: 'רגש' } }, '[data-atlas-domain]'] };
const TO_R3 = { click: ['[data-testid="atlas-regions"] a', '[data-atlas-resolution="R2"] [data-atlas-family]'] };
const TO_R4 = { click: ['[data-testid="knowledge-atlas"][data-level="3"] a[href*="c="]', '[data-atlas-resolution="R3"] [data-atlas-mechanism]'] };
const TO_R5 = { click: ['[data-testid="knowledge-atlas"][data-level="4"] a[href*="step=do"]', '[data-atlas-resolution="R4"] [data-atlas-application]'] };
const AREA_ENTRY = [
  { goto: '#/development' },
  { click: ['[data-testid="dev-map-tile"]'], optional: true }, // first tile = Talking (opens the portrait's area panel)
  { click: ['[data-testid="ms-open-area"] [data-v15-open-area]', { role: 'link', name: { en: 'open (the )?area|all about', he: 'פתיחת התחום' } }], optional: true },
  { ifAbsent: ['[data-testid="area-page"]'], then: [{ hash: '#/development?view=area&area=talking', note: 'no click path from My child to the area page; opened #/development?view=area&area=talking by URL' }] },
  { wait: ['[data-testid="area-page"]'] },
];
const TIMELINE_DOOR = { click: ['[data-testid="area-timeline-door"]', { role: 'button', name: { en: 'timeline|over time', he: 'ציר|לאורך זמן' } }, { role: 'tab', name: { en: 'timeline|over time', he: 'ציר|לאורך זמן' } }, { role: 'link', name: { en: 'timeline|over time', he: 'ציר|לאורך זמן' } }] };
const ASK = (wait) => [{ goto: '#/overview' }, { click: ['[data-testid^="ask-button-"]:visible'] },
  { fill: ['[data-testid="line-input"]', '.companion-conversation textarea'], text: { en: 'How do I handle bedtime tantrums?', he: 'איך להתמודד עם התקפי זעם לפני השינה?' } }, { press: 'Enter' }, { sleep: wait }];
const CASES = [
  // ── Atlas R1–R5 (Lane A · atlas) ──────────────────────────────────────────────────────────
  { id: 'atlas-r1', title: 'Knowledge Atlas R1 — whole system and the person', pattern: 'figure', criteria: ['KN-01', 'KN-02', 'VS-01', 'VS-02', 'VS-04', 'VS-05'],
    steps: ATLAS_ENTRY, root: [...ATLAS_ROOT('R1'), '[data-v15-pattern="atlas"]'], probe: ['[data-testid="foryou-week"]', 'main'],
    params: { overview: ['[data-testid="atlas-overview"]', '[data-atlas-overview]'], figure: '[data-testid="atlas-figure"] svg', figureBox: '[data-testid="atlas-figure"]',
      lenses: { en: ['body|state', 'emotion|regulation', 'cognition|learning|thinking', 'self|identity', 'relationship|context'],
        he: ['גוף|מצב', 'רגש|ויסות', 'חשיב|למיד|קוגני|תפיס', 'עצמי|זהות', 'קשר|יחס|הקשר'] } },
    ref: { desktop: { file: 'Arbor_V14_Atlas.png' }, mobile: { file: 'Arbor_V14_Mobile_Art_atlas.png' } } },
  { id: 'atlas-r2', title: 'Atlas R2 — domain workspace (landscape)', pattern: 'landscape', criteria: ['KN-02', 'VS-01', 'VS-03', 'IA-04'], breadcrumb: 2, returnCheck: true,
    steps: [...ATLAS_ENTRY, TO_R2, { wait: ATLAS_ROOT('R2') }], root: ['[data-testid="atlas-domain"]', ...ATLAS_ROOT('R2')],
    params: { items: '[data-testid="atlas-regions"] a', crumbs: ATLAS_CRUMBS },
    ref: { desktop: { file: 'Arbor_V12_Reg_expanded_atlas.png', crop: [234, 244, 840, 640] }, mobile: mob(0) } },
  { id: 'atlas-r3', title: 'Atlas R3 — concept family / sub-area selected', pattern: 'landscape', criteria: ['KN-02', 'VS-01', 'IA-04'], breadcrumb: 3, returnCheck: true,
    steps: [...ATLAS_ENTRY, TO_R2, TO_R3], root: ATLAS_ROOT('R3'), params: { items: '[data-testid="atlas-regions"] a', crumbs: ATLAS_CRUMBS },
    ref: { desktop: { file: DEEP, crop: [30, 120, 722, 500] }, mobile: mob(0) } },
  { id: 'atlas-r4', title: 'Atlas R4 — mechanism and labelled connections (relationship)', pattern: 'relationship', criteria: ['KN-02', 'VS-01', 'IA-04'], breadcrumb: 4, returnCheck: true,
    steps: [...ATLAS_ENTRY, TO_R2, TO_R3, TO_R4], root: ATLAS_ROOT('R4'), params: { crumbs: ATLAS_CRUMBS, edgeLabel: '[data-testid="atlas-conn-map"] .atl-node-k', listToggle: ['[data-testid="atlas-view-list"]'], graphToggle: ['[data-testid="atlas-view-map"]'] },
    ref: { desktop: { file: 'Arbor_V14_Mechanism.png' }, mobile: mob(2) } },
  { id: 'atlas-r5', title: 'Atlas R5 — eligible application', pattern: 'application', criteria: ['KN-02', 'VS-03', 'IA-04', 'CC-01'], breadcrumb: 5, returnCheck: true,
    steps: [...ATLAS_ENTRY, TO_R2, TO_R3, TO_R4, TO_R5], root: ATLAS_ROOT('R5'), params: { crumbs: ATLAS_CRUMBS },
    ref: { desktop: { file: 'Arbor_V14_Mechanism.png' }, mobile: mob(2) } },
  // ── Seven patterns (Lane B · records / routine / journey / board) ──────────────────────────
  { id: 'landscape', title: 'My child area — Landscape (sub-area grid + selected inspector)', pattern: 'landscape', criteria: ['VS-01', 'VS-03', 'IA-02', 'IA-04', 'CC-01'],
    steps: [...AREA_ENTRY, { click: ['[data-testid="landscape-toggle"][aria-expanded="false"]'], optional: true }],
    root: ['[data-testid="area-landscape"]', '[data-v15-pattern="landscape"]'], probe: ['[data-testid="area-page"]'],
    params: { items: '[data-testid="landscape-region"]', inspector: '[data-testid="landscape-inspector"]' },
    ref: { desktop: { file: DEEP, crop: [30, 120, 722, 500] }, mobile: { file: 'V15_Child_390.png' } } },
  { id: 'relationship', title: 'Knowledge mechanism — Relationship (labelled edges + graph/list)', pattern: 'relationship', criteria: ['VS-01', 'KN-02'],
    steps: [...ATLAS_ENTRY, TO_R2, TO_R3, TO_R4], root: ['[data-testid="atlas-connections"]', '[data-v15-pattern="relationship"]'], params: { crumbs: ATLAS_CRUMBS, edgeLabel: '[data-testid="atlas-conn-map"] .atl-node-k', listToggle: ['[data-testid="atlas-view-list"]'], graphToggle: ['[data-testid="atlas-view-map"]'] },
    ref: { desktop: { file: DEEP, crop: [30, 686, 722, 500] }, mobile: mob(2) } },
  { id: 'timeline', title: 'My child area — Timeline (dated axis + filters + compare)', pattern: 'timeline', criteria: ['VS-01', 'VS-03', 'IA-04', 'CC-02'],
    steps: [...AREA_ENTRY, TIMELINE_DOOR], root: ['[data-object="timeline"]', '[data-v15-pattern="timeline"]'], probe: ['[data-testid="area-page"] .ar-record', '[data-testid="area-page"]'],
    ref: { desktop: { file: DEEP, crop: [772, 686, 722, 500] }, mobile: mob(2) } },
  { id: 'comparison', title: 'My child — Comparison of two records', pattern: 'comparison', criteria: ['VS-01', 'VS-03', 'CC-02'],
    steps: [...AREA_ENTRY, { ...TIMELINE_DOOR, optional: true },
      { click: ['[data-testid="timeline-pick"][aria-pressed="false"]', '[data-v15-compare]:not([aria-pressed="true"])', { role: 'checkbox', name: { en: 'compare', he: 'השוו|השוואה' } }] },
      { click: ['[data-testid="timeline-pick"][aria-pressed="false"]', '[data-v15-compare]:not([aria-pressed="true"])', { role: 'checkbox', name: { en: 'compare', he: 'השוו|השוואה' } }] },
      { click: ['[data-testid="tray-compare"]', { role: 'button', name: { en: '^compare', he: 'השוו|השוואה' } }] }],
    root: ['[data-object="comparison"]', '[data-v15-pattern="comparison"]'], probe: ['[data-testid="area-page"]'],
    params: { notRecorded: { en: 'Not recorded', he: 'לא (נרשם|תועד|רשום)' }, notEstablished: { en: 'Not established', he: 'לא (נקבע|הוכח|ידוע|מבוסס|בוסס)' } },
    ref: { desktop: { file: DEEP, crop: [772, 1252, 722, 500] }, mobile: mob(4) } },
  { id: 'sequence', title: 'Routine — Sequence (numbered connected steps + selected step)', pattern: 'sequence', criteria: ['VS-01', 'VS-03', 'IA-04', 'CC-02'],
    steps: [{ goto: '#/practice' }, { click: [{ role: 'tab', name: { en: '^Routines', he: 'שגרות' } }], optional: true },
      { click: ['[data-routine-open="bedtime"]', '[data-testid="together-card-routine"][data-routine="bedtime"]'], optional: true },
      { ifAbsent: ['[data-testid="together-routine-sheet"]'], then: [{ hash: '#/practice?routine=bedtime', note: 'no addressable click to the bedtime sheet; opened #/practice?routine=bedtime by URL' }] },
      { wait: ['[data-testid="together-routine-sheet"]'] },
      { ifAbsent: ['[data-testid="routine-run-board"]'], then: [{ click: ['[data-testid="together-routine-start"]'] }] }],
    root: ['[data-testid="routine-run-board"]:has([data-testid^="routine-seq-node-"])', '[data-v15-pattern="sequence"]'], probe: ['[data-testid="routine-run-board"]', '[data-testid="together-routine-sheet"]'],
    params: { items: '[data-testid^="routine-seq-pick-"]', inspector: '[data-testid="routine-seq-inspector"], [data-testid="routine-run-current"]' },
    ref: { desktop: { file: DEEP, crop: [772, 120, 722, 500] }, mobile: { file: 'V15_Routine_390.png' } } },
  { id: 'journey', title: 'Program — Journey (stage grid + selected stage)', pattern: 'journey', criteria: ['VS-01', 'VS-03', 'CC-01', 'CC-02'],
    steps: [{ goto: '#/practice' }, { click: [{ role: 'tab', name: { en: '^Programs', he: 'תוכניות' } }], optional: true },
      { click: ['[data-program-open]'], optional: true },
      { ifAbsent: ['[data-testid="program-page"]'], then: [{ hash: '#/development?view=program', note: 'no addressable click to the program page; opened #/development?view=program by URL' }] },
      { wait: ['[data-testid="program-page"]'] },
      { ifAbsent: ['[data-testid="program-journey-stages"]'], then: [{ click: ['[data-testid="journey-switch"] button', '[data-testid="journey-switch"] a', { role: 'button', name: { en: 'see the weeks', he: 'השבועות' } }, { role: 'link', name: { en: 'see the weeks', he: 'השבועות' } }], optional: true }] }],
    root: ['[data-testid="program-page"]:has([data-testid="program-journey-stages"])', '[data-v15-pattern="journey"]'], probe: ['[data-testid="program-page"]'],
    params: { items: '[data-testid="program-journey-stages"] button, [data-testid="program-journey-stages"] a' },
    ref: { desktop: { file: DEEP, crop: [30, 1252, 722, 500] }, mobile: mob(3) } },
  { id: 'board', title: 'Family coordination — Board (dated columns + inspector)', pattern: 'board', criteria: ['VS-01', 'IA-02', 'CC-02'],
    steps: [{ goto: '#/overview' }, { click: [{ role: 'button', name: { en: '^Family$', he: '^משפחה$' } }, { role: 'link', name: { en: '^Family$', he: '^משפחה$' } }], fallbackHash: '#/family-plan' },
      { click: [{ role: 'tab', name: { en: 'board', he: 'לוח' } }, { role: 'button', name: { en: '^board', he: '^לוח' } }], optional: true }],
    root: ['[data-testid="family-board"]', '[data-v15-pattern="board"]'], probe: ['main'],
    params: { items: '[data-testid="family-board-card"]', inspector: '[data-testid="family-board-inspector"]' }, ref: null },
  // ── AI states (Lane D · airecover, ainative) ───────────────────────────────────────────────
  { id: 'ai-recovery', title: 'Ask Arbor — provider failure: honest state, retry, non-AI fallback', pattern: 'ai-recovery', criteria: ['VS-03', 'VS-05', 'IA-04'], existing: true,
    fault: { url: '**/api/chat**', status: 503 }, steps: ASK(2500),
    root: ['[data-v15-pattern="ai-recovery"]', '.companion-conversation'], params: { question: { en: 'bedtime tantrums', he: 'התקפי זעם' } }, ref: null },
  { id: 'ai-objects', title: 'Ask Arbor — typed objects in the answer', pattern: 'typed-objects', criteria: ['VS-01', 'IA-02', 'CC-01'],
    steps: ASK(6000), root: ['[data-testid="answer-objects"]', '[data-v15-pattern="ai-object"]', '[data-ai-object]'], probe: ['.companion-conversation'],
    params: { objects: '[data-testid="answer-object"], [data-ai-object]', kindAttr: 'data-kind' }, ref: null },
  // ── The two existing V15 journey slices (baseline must hold) ──────────────────────────────
  { id: 'slice-kb04', title: 'Existing slice KB-04 — area record → source view', pattern: 'none', criteria: ['IA-04', 'VS-04', 'VS-05'], existing: true, returnCheck: true,
    steps: [...AREA_ENTRY, { click: ['[data-testid="area-record-item"][data-leaf^="langObs:"]', '[data-testid="area-record-item"]'] }],
    root: ['[data-testid="leaf-source"]'], ref: null },
  { id: 'slice-ia04', title: 'Existing slice IA-04 — routine step → why read → back to the same step', pattern: 'return-focus', criteria: ['IA-03', 'IA-04', 'VS-03', 'VS-05'], existing: true,
    steps: [{ goto: '#/practice?routine=bedtime' }, { wait: ['[data-testid="together-routine-sheet"]'] },
      { ifAbsent: ['[data-testid="routine-run-board"]'], then: [{ click: ['[data-testid="together-routine-start"]'] }] },
      { click: ['[data-testid="routine-run-current"] [data-testid="routine-why-link"]'] }, { wait: ['[data-testid="learn-reader-heading"]'] }, { back: true }, { sleep: 1200 }],
    root: ['[data-testid="routine-run-current"]'], ref: { desktop: { file: DEEP, crop: [772, 120, 722, 500] }, mobile: { file: 'V15_Routine_390.png' } } },
];
// ─────────────────────────────────────────────────────────────────────────────────────────────

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { atlasOpening, atlasOpeningFailures } from './capture/atlas-opening.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(APP, process.env.OUT ?? 'output/v15-visual');
const REF_DIR = process.env.REF_DIR ?? '/tmp/claude-0/s/465805934903/scratchpad/v15vis/ref';
const BASELINE = process.env.BASELINE_DIR ? path.resolve(APP, process.env.BASELINE_DIR) : null;
const ONLY = process.env.CASES ? new Set(process.env.CASES.split(',')) : null;
const EXTENDED = process.env.EXTENDED !== '0';
await mkdir(OUT, { recursive: true });
const started = Date.now();

const PRIMARY = [
  { id: '1440-en', w: 1440, h: 900, lang: 'en', primary: true }, { id: '1440-he', w: 1440, h: 900, lang: 'he', primary: true },
  { id: '390-en', w: 390, h: 844, lang: 'en', primary: true }, { id: '390-he', w: 390, h: 844, lang: 'he', primary: true },
];
const EXTRA = [
  { id: '320-en', w: 320, h: 640, lang: 'en' }, { id: '360-he', w: 360, h: 760, lang: 'he' }, { id: '768-en', w: 768, h: 1024, lang: 'en' },
  { id: 'zoom200-en', w: 720, h: 450, lang: 'en', note: '1440×900 at 200 % zoom' }, { id: 'landscape-he', w: 844, h: 390, lang: 'he', note: 'short landscape phone' },
  { id: 'dark-1440-en', w: 1440, h: 900, lang: 'en', dark: true }, { id: 'reduced-390-en', w: 390, h: 844, lang: 'en', reduced: true },
  { id: 'keyboard-1440-en', w: 1440, h: 900, lang: 'en', keyboard: true },
];
const CELLS = EXTENDED ? [...PRIMARY, ...EXTRA] : PRIMARY;

// ── Server: BASE_URL, or our own dev server (mock models, seeded synthetic demo family).
let server = null;
let base = process.env.BASE_URL?.replace(/\/$/, '');
const health = (url) => fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
async function startServer() {
  const envLocal = path.join(APP, '.env.local');
  const localPort = existsSync(envLocal) ? readFileSync(envLocal, 'utf8').match(/^PORT="?(\d+)"?/m)?.[1] : undefined;
  const port = localPort ?? process.env.PORT ?? '4818';
  const url = `http://localhost:${port}`;
  if (await health(url)) throw new Error(`Port ${port} already answers: stop that server or pass BASE_URL=${url}.`);
  spawnSync(process.execPath, ['scripts/copy-mediapipe-wasm.mjs'], { cwd: APP, stdio: 'ignore' });
  const seed = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-demo-family.mjs', '--apply'], { cwd: APP, encoding: 'utf8' });
  if (seed.status !== 0) throw new Error(`seed:demo failed: ${seed.stderr || seed.stdout}`);
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITE_FIREBASE_') && k !== 'GEMINI_API_KEY'));
  server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], { cwd: APP, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...clean, PORT: port, MODEL_PROVIDER: 'mock', MEMORY_ADAPTER: 'local', ENABLE_LOCAL_MEMORY_ADAPTER: 'true', REQUIRE_AUTH: 'false',
      ARBOR_ENV: 'local', NODE_ENV: 'development', TTS_PROVIDER: '', APP_URL: url, CORS_ORIGINS: `${url},http://127.0.0.1:${port}` } });
  const until = Date.now() + 120_000;
  while (!(await health(url))) {
    if (Date.now() > until || server.exitCode !== null) throw new Error(`The dev server did not answer at ${url}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  return url;
}
const stop = () => { if (server && server.exitCode === null) server.kill('SIGTERM'); };
process.on('exit', stop);
const watchdog = setTimeout(() => { console.error('v15-visual-browser: timed out'); stop(); process.exit(1); }, 40 * 60_000);

// ── Locators from data.
const rx = (v, lang) => (v == null ? undefined : v instanceof RegExp ? v : typeof v === 'string' ? new RegExp(v, 'i') : rx(v[lang] ?? v.en, lang));
function loc(scope, spec, lang) {
  if (typeof spec === 'string') return scope.locator(spec);
  if (spec.role) return scope.getByRole(spec.role, spec.name ? { name: rx(spec.name, lang) } : {});
  if (spec.text) return scope.getByText(rx(spec.text, lang));
  throw new Error(`bad spec ${JSON.stringify(spec)}`);
}
async function firstVisible(scope, specs, lang, timeout = 0) {
  const until = Date.now() + timeout;
  do {
    for (const s of specs) {
      const l = loc(scope, s, lang);
      const n = await l.count().catch(() => 0);
      for (let i = 0; i < Math.min(n, 12); i++) if (await l.nth(i).isVisible().catch(() => false)) return { locator: l.nth(i), spec: s };
    }
    if (Date.now() < until) await new Promise((r) => setTimeout(r, 300));
  } while (Date.now() < until);
  return null;
}
const specText = (specs) => specs.map((s) => (typeof s === 'string' ? s : JSON.stringify(s))).join(' | ');

async function runSteps(page, steps, lang, ctx) {
  for (const st of steps) {
    if (st.goto) { await page.goto(`${base}/${st.goto}`); await page.locator('main, #root > *').first().waitFor({ timeout: 60_000 }).catch(() => {}); await page.waitForTimeout(600); }
    else if (st.hash) { if (st.note) ctx.notes.push(st.note); await page.evaluate((h) => { location.hash = h; }, st.hash); await page.waitForTimeout(500); }
    else if (st.back) { await page.goBack(); }
    else if (st.sleep) { await page.waitForTimeout(st.sleep); }
    else if (st.press) { await page.keyboard.press(st.press); }
    else if (st.wait) { if (!(await firstVisible(page, st.wait, lang, 15_000))) return `waited for ${specText(st.wait)}: not present`; }
    else if (st.fill) {
      const hit = await firstVisible(page, st.fill, lang, 8_000);
      if (!hit) return `field ${specText(st.fill)} not present`;
      await hit.locator.fill(st.text[lang] ?? st.text.en);
    } else if (st.ifAbsent) {
      if (!(await firstVisible(page, st.ifAbsent, lang, 1_500))) { const r = await runSteps(page, st.then, lang, ctx); if (r) return r; await page.waitForTimeout(600); }
    } else if (st.click) {
      const hit = await firstVisible(page, st.click, lang, 6_000);
      if (hit) {
        ctx.hashBeforeLastClick = await page.evaluate(() => location.hash);
        await hit.locator.scrollIntoViewIfNeeded().catch(() => {});
        await hit.locator.click();
        ctx.clicks.push(typeof hit.spec === 'string' ? hit.spec : JSON.stringify(hit.spec));
        await page.waitForTimeout(700);
      } else if (st.fallbackHash) {
        ctx.notes.push(`entry control ${specText(st.click)} not found; opened ${st.fallbackHash} by URL`);
        await page.evaluate((h) => { location.hash = h; }, st.fallbackHash); await page.waitForTimeout(900);
      } else if (!st.optional) return `control ${specText(st.click)} not present`;
    }
  }
  return null;
}

// ── In-page structural inspection of the pattern root (pure DOM geometry, no app knowledge).
function inspect(root, args) {
  const { lang, itemsSel, inspectorSel, crumbsSel, figureSel } = args;
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05 && !e.closest('[aria-hidden="true"]'); };
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right) }; };
  const txt = (e) => (e.innerText ?? e.textContent ?? '').replace(/\s+/g, ' ').trim();
  const nameOf = (e) => {
    const lb = e.getAttribute('aria-labelledby');
    if (lb) return lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim();
    return (e.getAttribute('aria-label') ?? e.querySelector?.(':scope > title')?.textContent ?? txt(e) ?? '').trim();
  };
  const all = [...root.querySelectorAll('*')].filter(vis);
  const selectedState = (e) => (e.closest('[data-selected="true"]') && root.contains(e.closest('[data-selected="true"]'))) || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || (e.hasAttribute('aria-current') && e.getAttribute('aria-current') !== 'false') || e.getAttribute('data-selected') === 'true';
  const out = { rootBox: box(root), text: txt(root).slice(0, 400) };

  // Selectable items (never switches/checkboxes: those write).
  const items = [...root.querySelectorAll(itemsSel || '[aria-pressed],[aria-selected],[aria-current],[role="option"],[role="radio"]')]
    .filter(vis).filter((e) => !e.closest('nav') && !/switch|checkbox/.test(e.getAttribute('role') ?? '') && e.type !== 'checkbox');
  const groups = new Map();
  for (const e of items) { const p = e.parentElement?.closest('ul,ol,[role="list"],[role="listbox"],[role="radiogroup"],[role="grid"],[role="group"],div') ?? root; const k = groups.get(p) ?? []; k.push(e); groups.set(p, k); }
  const gridOf = (list) => {
    const xs = new Map(); const rows = new Set();
    for (const e of list) { const b = box(e); const x = Math.round((lang === 'he' ? b.r : b.x) / 6); xs.set(x, (xs.get(x) ?? 0) + 1); rows.add(Math.round(b.y / 6)); }
    return { aligned: [...xs.values()].filter((n) => n >= 2).length, cols: xs.size, rows: rows.size };
  };
  let best = null;
  for (const [, list] of groups) { const g = gridOf(list); const score = (g.aligned >= 2 && g.rows >= 2 ? 1000 : 0) + list.length; if (!best || score > best.score) best = { list, g, score }; }
  if (best) {
    const sel = best.list.filter(selectedState);
    out.items = { count: best.list.length, ...best.g, selected: sel.length, labels: best.list.slice(0, 12).map((e) => nameOf(e).slice(0, 60)),
      selectedLabel: sel[0] ? ((sel[0].getAttribute('aria-label') ?? '').split(/[,،]/)[0].replace(/[\u2066-\u2069]/g, '').trim() || (sel[0].innerText ?? '').split('\n').map((x) => x.trim()).find(Boolean) || nameOf(sel[0])).slice(0, 60) : null };
    // Inspector: an element outside the group holding the selected label plus explanation.
    const group = best.list[0].parentElement;
    const label = out.items.selectedLabel;
    const cands = inspectorSel ? [...root.querySelectorAll(inspectorSel), ...document.querySelectorAll(inspectorSel)].filter(vis)
      : all.filter((e) => /^(SECTION|ASIDE|ARTICLE|DIV|DL|FIGURE)$/.test(e.tagName) && !e.contains(group) && !group.contains(e) && !best.list.some((i) => i.contains(e) || e.contains(i)));
    const hits = cands.filter((e) => label && txt(e).toLowerCase().includes(label.toLowerCase().slice(0, 24)) && txt(e).length >= label.length + 20).sort((a, b) => txt(a).length - txt(b).length);
    out.inspector = hits[0] ? { box: box(hits[0]), text: txt(hits[0]).slice(0, 200), marked: hits[0].hasAttribute('data-v15-inspector') } : (inspectorSel && cands[0] ? { box: box(cands[0]), text: txt(cands[0]).slice(0, 200), labelMissing: true } : null);
  }

  // Figures (the person).
  out.figures = [...root.querySelectorAll('svg[role="img"], [role="img"]')].filter(vis).map((e) => ({ name: nameOf(e).slice(0, 120), ...box(e), tag: e.tagName.toLowerCase(), exposed: true }));
  // The drawn person even when it is not exposed (aria-hidden svg): measured, and reported as unexposed.
  const drawn = (figureSel ? [...document.querySelectorAll(figureSel)] : [...root.querySelectorAll('svg')]).filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; })
    .sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0];
  if (drawn && !out.figures.some((x) => x.h === box(drawn).h && x.x === box(drawn).x)) {
    const role = drawn.getAttribute('role'); const name = role === 'img' ? nameOf(drawn) : '';
    out.figures.push({ name: name.slice(0, 120), ...box(drawn), tag: drawn.tagName.toLowerCase(), exposed: role === 'img' && !!name && !drawn.closest('[aria-hidden="true"]'), ariaHidden: !!drawn.closest('[aria-hidden="true"]'), drawnOnly: true });
  }
  // SVG geometry (edges and their labels).
  const drawnVis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const svgs = [...root.querySelectorAll('svg')].filter(drawnVis); // decorative (aria-hidden) drawings count as geometry
  out.svg = svgs.map((s) => ({ shapes: s.querySelectorAll('line,path,polyline').length, labels: [...s.querySelectorAll('text')].filter((t) => t.textContent.trim()).length, ...box(s) }));
  out.edgeLabels = [...root.querySelectorAll(args.edgeLabelSel || '[data-edge-label],[data-v15-edge]')].filter(drawnVis).length;
  // Lists (for list alternatives).
  out.lists = [...root.querySelectorAll('ul,ol,[role="list"]')].filter(vis).map((l) => [...l.children].filter(vis).length);
  // Breadcrumb.
  const bc = (crumbsSel && document.querySelector(crumbsSel)) || ([...root.querySelectorAll('nav, [data-breadcrumb], ol')].find((n) => /breadcrumb|path|trail|נתיב|מיקום|ניווט/i.test(n.getAttribute('aria-label') ?? '') || n.hasAttribute('data-breadcrumb'))
    ?? [...document.querySelectorAll('main nav[aria-label]')].find((n) => /breadcrumb|path|נתיב|מיקום/i.test(n.getAttribute('aria-label'))));
  out.breadcrumb = bc && vis(bc) ? [...bc.querySelectorAll('a,button,[aria-current],li')].filter((e) => !e.querySelector('a,button,[aria-current]')).map((e) => txt(e).slice(0, 40)).filter(Boolean) : null;

  // Dates, axis, numbered nodes.
  const DATE = lang === 'he' ? /(יום [א-ו]|ינו|פבר|מרץ|מרס|אפר|מאי|יוני|יולי|אוג|ספט|אוק|נוב|דצמ|היום|אתמול|\b\d{1,2}[./]\d{1,2}\b)/
    : /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}\b|\btoday\b|\byesterday\b|\b\d{1,2}[./]\d{1,2}\b/i;
  const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim();
  const dated = all.filter((e) => e.tagName === 'TIME' || (DATE.test(ownText(e)) && ownText(e).length < 40));
  out.dated = dated.map((e) => ({ ...box(e), t: ownText(e) || txt(e).slice(0, 30) }));
  const allDrawn = [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; });
  const nums = allDrawn.filter((e) => /^0?\d{1,2}$/.test(ownText(e)) && e.children.length === 0).map((e) => ({ n: Number(ownText(e)), ...box(e) }));
  out.numbered = nums;
  const thin = [];
  for (const e of all) {
    const b = e.getBoundingClientRect();
    if (b.width > 0 && b.width <= 4 && b.height >= 24) thin.push({ x: Math.round(b.left), y: Math.round(b.top + scrollY), h: Math.round(b.height), kind: 'el' });
    for (const ps of ['::before', '::after']) {
      const cs = getComputedStyle(e, ps);
      if (cs.content === 'none' || cs.display === 'none') continue;
      const w = parseFloat(cs.width); const h = parseFloat(cs.height); const bw = Math.max(parseFloat(cs.borderInlineStartWidth) || 0, parseFloat(cs.borderLeftWidth) || 0);
      if ((w <= 4 || (w <= 1 && bw > 0)) && h >= 12 && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || bw > 0)) thin.push({ x: Math.round(b.left), y: Math.round(b.top + scrollY), h: Math.round(h), kind: 'pseudo' });
    }
    const cs = getComputedStyle(e); const bs = parseFloat(lang === 'he' ? cs.borderRightWidth : cs.borderLeftWidth);
    if (bs >= 1 && bs <= 4 && b.height >= 60 && cs.borderStyle !== 'none') thin.push({ x: Math.round(b.left), y: Math.round(b.top + scrollY), h: Math.round(b.height), kind: 'border' });
  }
  for (const s of svgs) for (const l of s.querySelectorAll('line,path')) { const b = l.getBoundingClientRect(); if (b.width <= 6 && b.height >= 24) thin.push({ x: Math.round(b.left), y: Math.round(b.top + scrollY), h: Math.round(b.height), kind: 'svg' }); }
  out.thin = thin.slice(0, 60);
  // Connector strokes drawn in CSS (vertical or horizontal, element or pseudo-element), for tree/graph layouts without svg.
  let connectors = thin.length;
  for (const e of all) for (const ps of ['', '::before', '::after']) {
    const cs = getComputedStyle(e, ps || null);
    if (ps && (cs.content === 'none' || cs.display === 'none')) continue;
    const w = ps ? parseFloat(cs.width) : e.getBoundingClientRect().width; const h = ps ? parseFloat(cs.height) : e.getBoundingClientRect().height;
    const bt = parseFloat(cs.borderTopWidth) || 0; const painted = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || bt > 0;
    if (painted && h <= 4 && w >= 10 && w <= 400) connectors++;
  }
  out.connectors = connectors;

  // Controls.
  const controls = [...root.querySelectorAll('button,a[href],select,input,[role="button"],[role="tab"],[role="radio"],[role="checkbox"],[role="switch"]')].filter(vis);
  out.controls = controls.map((e) => ({ tag: e.tagName.toLowerCase(), role: e.getAttribute('role') ?? '', name: nameOf(e).slice(0, 60), pressed: e.getAttribute('aria-pressed'), type: e.type ?? '' })).slice(0, 120);
  out.selects = root.querySelectorAll('select').length;
  // Tables.
  const table = root.querySelector('table,[role="table"],[role="grid"]');
  if (table && vis(table)) {
    const rows = [...table.querySelectorAll('tr,[role="row"]')].filter(vis);
    out.table = { rows: rows.length, cols: Math.max(0, ...rows.map((r) => r.querySelectorAll('th,td,[role="cell"],[role="columnheader"],[role="rowheader"]').length)), text: txt(table).slice(0, 600), overflow: table.scrollWidth - table.parentElement.clientWidth };
  }
  // Generic-card substitute: ≥3 identical siblings stacked in one column.
  out.genericStacks = [];
  for (const p of [root, ...all]) {
    const kids = [...p.children].filter(vis);
    if (kids.length < 3) continue;
    const sig = (e) => `${e.tagName}.${[...e.classList].sort().join('.')}`;
    const counts = new Map(); for (const k of kids) counts.set(sig(k), (counts.get(sig(k)) ?? 0) + 1);
    for (const [s, n] of counts) {
      if (n < 3) continue;
      const same = kids.filter((k) => sig(k) === s).map(box);
      const oneCol = same.every((b) => Math.abs(b.x - same[0].x) <= 2 && Math.abs(b.w - same[0].w) <= 2);
      const stacked = same.every((b, i) => i === 0 || b.y >= same[i - 1].y + same[i - 1].h - 2);
      if (oneCol && stacked && same[0].h >= 28) out.genericStacks.push({ sig: s.slice(0, 60), n, w: same[0].w });
    }
  }
  out.genericStacks.sort((a, b) => b.n - a.n);
  out.genericStacks = out.genericStacks.slice(0, 3);

  // Targets ≥ 44 px (inline links in running text are exempt, as WCAG 2.5.8).
  out.smallTargets = [];
  for (const e of controls.concat([...root.querySelectorAll('[tabindex]:not([tabindex="-1"])')].filter(vis))) {
    if (e.disabled) continue;
    let t = e; if (e.tagName === 'INPUT' && /checkbox|radio/.test(e.type) && e.closest('label')) t = e.closest('label');
    const r = t.getBoundingClientRect();
    if (getComputedStyle(e).display === 'inline' && e.tagName === 'A' && e.parentElement && txt(e.parentElement).length > txt(e).length + 8) continue;
    if (r.width < 44 - 0.5 || r.height < 44 - 0.5) out.smallTargets.push(`${e.tagName.toLowerCase()} "${nameOf(e).slice(0, 40)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  // Clipped text.
  out.clipped = []; out.truncated = [];
  for (const e of all) {
    if (!ownText(e) || /^(INPUT|TEXTAREA|SELECT|svg|text|tspan)$/i.test(e.tagName)) continue;
    const cs = getComputedStyle(e);
    if (cs.display === 'inline' || /auto|scroll/.test(cs.overflowX)) continue;
    if (e.clientWidth <= 2 || (cs.position === 'absolute' && (/rect\(0/.test(cs.clip) || /inset\(50%|inset\(100%/.test(cs.clipPath)))) continue; // visually hidden (sr-only) text
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) {
      // A designed one-line ellipsis that keeps most of the text is a warning; a hard clip, a spill or an ellipsis that hides most of it is a defect.
      const ell = cs.textOverflow === 'ellipsis'; const kept = e.clientWidth / e.scrollWidth;
      const msg = `${e.tagName.toLowerCase()} "${ownText(e).slice(0, 40)}" ${e.scrollWidth}>${e.clientWidth}${ell ? ' (ellipsis)' : cs.overflowX === 'visible' ? ' (spills)' : ''}`;
      (ell && kept >= 0.5 && e.clientWidth >= 40 ? out.truncated : out.clipped).push(msg);
    }
  }
  // Contrast (text against the first opaque ancestor background; skipped over images/gradients).
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  out.lowContrast = []; let checked = 0;
  for (const e of all) {
    if (!ownText(e) || e.closest('[disabled],[aria-disabled="true"]')) continue;
    const cs = getComputedStyle(e); const fg = parse(cs.color); if (!fg) continue;
    let bg = null; let n = e; let unknown = false;
    while (n && n.nodeType === 1) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') { unknown = true; break; } const c = parse(s.backgroundColor); if (c && c.a >= 0.95) { bg = c; break; } n = n.parentElement; }
    if (unknown) continue; bg ??= { r: 255, g: 255, b: 255, a: 1 };
    const blend = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const L1 = lum(blend); const L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    checked++;
    if (ratio < (large ? 3 : 4.5)) out.lowContrast.push(`"${ownText(e).slice(0, 30)}" ${ratio.toFixed(2)}:1 @${size}px`);
  }
  out.contrastChecked = checked;
  // Motion still running inside the root.
  out.runningAnimations = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target && root.contains(a.effect.target) && (a.effect.getTiming().duration > 20 || a.effect.getTiming().iterations === Infinity)).length;
  return out;
}

// ── Accessibility tree (names, ligatures) — the KN-05 reader from v15-journey-browser.
const INTERACTIVE = /^(button|link|checkbox|switch|textbox|searchbox|combobox|menuitem|tab|radio|option|slider|spinbutton)$/;
const LIGATURE = /\b(?:[a-z]+_)+[a-z]+\b|^(?:forum|bookmark|search|close|school|route|extension|groups|favorite|schedule|tune)\s/;
const parseAria = (yaml) => yaml.split('\n').map((l) => l.replace(/''/g, "'").match(/^\s*- '?(\w+)(?: "((?:[^"\\]|\\.)*)")?/)).filter(Boolean).map((m) => ({ role: m[1], name: (m[2] ?? '').trim() }));

const isTall = (cell) => cell.w >= 768;
function judge(c, cell, f, lang) {
  const fail = []; const core = []; const L = (v) => rx(v, lang); // core = the pattern's own geometry is absent
  const needItems = (min, label) => {
    const it = f.items;
    if (!it || it.count < min) return core.push(`${label}: fewer than ${min} selectable objects (aria-pressed/selected/current) — found ${it?.count ?? 0}`);
    const colsNeeded = cell.w <= 360 ? 1 : 2;
    if (it.cols < colsNeeded) core.push(`${label}: objects form a single column of ${it.count} (want a ≥ 2-column region layout at ${cell.w}px, as the reference)`);
    if (it.selected > 1) fail.push(`${label}: ${it.selected} selected objects (want one)`);
    if (it.selected === 1 && !f.inspector) fail.push(`${label}: no inspector showing the selected object ("${it.selectedLabel ?? '—'}") with an explanation`);
  };
  const axis = (pts) => {
    if (pts.length < 2) return false;
    const span = pts.at(-1).y - pts[0].y;
    const long = f.thin.filter((t) => t.h >= span * 0.6).length > 0;
    const segs = f.thin.filter((t) => t.y >= pts[0].y - 40 && t.y <= pts.at(-1).y + 40).length >= pts.length - 1;
    return long || segs;
  };
  switch (c.pattern) {
    case 'figure': {
      const minH = isTall(cell) ? 200 : 160;
      const fig = [...f.figures].sort((a, b) => (b.exposed - a.exposed) || (b.h - a.h))[0];
      if (!fig) core.push('MISSING PERSON: no human figure drawn in the atlas');
      else {
        if (!fig.exposed) fail.push(`the person is drawn (${fig.w}×${fig.h}px) but not exposed as role="img" with an accessible name${fig.ariaHidden ? ' (svg is aria-hidden)' : ''}`);
        if (fig.h < minH) fail.push(`human figure ${fig.h}px tall (< ${minH})`);
        if (fig.x < 0 || fig.x + fig.w > cell.w + 1) fail.push(`human figure outside the viewport horizontally (${fig.x}..${fig.x + fig.w})`);
      }
      if (!f.overviewBox) fail.push(`atlas overview not found (${specText(c.params.overview)})`);
      fail.push(...atlasOpeningFailures(f.opening, cell.w === 390 && cell.h >= 844));
      break;
    }
    case 'landscape': needItems(3, 'landscape'); break;
    case 'journey': needItems(4, 'journey stage grid'); break;
    case 'relationship': {
      const g = f.svg.filter((s) => s.shapes >= 2).sort((a, b) => b.shapes - a.shapes)[0];
      if (!g && f.connectors < 3) core.push(`no graph: no svg with ≥ 2 connection lines and no drawn connectors (${f.connectors})`);
      const labels = (g?.labels ?? 0) + f.edgeLabels;
      if (labels < 2) fail.push(`connections are not labelled (${labels} edge labels)`);
      if (!f.controls.some((x) => L({ en: 'list', he: 'רשימה' }).test(x.name))) fail.push('no graph/list toggle (a control named "list")');
      break;
    }
    case 'timeline': {
      const ds = f.dated;
      const key = (d) => Math.round((lang === 'he' ? d.x + d.w : d.x) / 6);
      const byX = new Map(); for (const d of ds) byX.set(key(d), [...(byX.get(key(d)) ?? []), d]);
      const col = [...byX.values()].sort((a, b) => b.length - a.length)[0] ?? [];
      const desc = col.every((d, i) => i === 0 || d.y > col[i - 1].y + 16);
      if (col.length < 3 || !desc) core.push(`no dated vertical axis: ${col.length} aligned dated entries (want ≥ 3, top to bottom)`);
      else if (!axis(col)) fail.push('dated entries are not on a drawn axis (no vertical line/connector spanning them)');
      const chips = f.controls.filter((x) => x.pressed != null).length;
      if (f.selects < 1 && chips < 2) fail.push('no filters (a select or ≥ 2 pressable chips)');
      if (!f.controls.some((x) => L({ en: 'compare', he: 'השוו|השוואה' }).test(x.name))) fail.push('no compare control');
      break;
    }
    case 'sequence': {
      const ns = f.numbered.filter((n, i, a) => a.findIndex((m) => m.n === n.n) === i).sort((a, b) => a.n - b.n);
      const seq = ns.length >= 3 && ns.every((n, i) => i === 0 || n.n === ns[i - 1].n + 1); // a done step may show a check instead of its number
      if (!seq) core.push(`no consecutive numbered steps (found ${ns.map((n) => n.n).join(',') || 'none'})`);
      else if (!axis(ns)) fail.push('numbered steps are not visually connected (no connector line)');
      if (!f.items || f.items.selected > 1) fail.push(`no selectable steps, or ${f.items?.selected} selected at once`);
      if (f.items?.selected === 1 && !f.inspector) fail.push('no selected-step inspector');
      break;
    }
    case 'board': {
      const cols = new Map(); for (const d of f.dated) { const k = Math.round(d.x / 120); cols.set(k, (cols.get(k) ?? 0) + 1); }
      if (f.dated.length < 2) fail.push(`fewer than 2 dated cards (${f.dated.length})`);
      if (isTall(cell) && cols.size < 2) core.push('dated cards are not in ≥ 2 columns');
      if (f.items?.selected === 1 && !f.inspector) fail.push('no inspector for the selected card');
      if (!f.items?.count) fail.push('cards are not selectable');
      break;
    }
    case 'comparison': {
      const t = f.table;
      if (!t) core.push('no comparison table');
      else {
        if (t.cols < 3) fail.push(`comparison table has ${t.cols} columns (want a label column + 2 compared records)`);
        if (t.rows < 4) fail.push(`comparison table has ${t.rows} rows`);
        if (!L(c.params.notRecorded).test(t.text)) fail.push(`no "${c.params.notRecorded[lang] ?? c.params.notRecorded.en}" row`);
        if (!L(c.params.notEstablished).test(t.text)) fail.push(`no "${c.params.notEstablished[lang] ?? c.params.notEstablished.en}" row`);
        if (t.overflow > 1) fail.push(`table overflows its container by ${t.overflow}px`);
      }
      break;
    }
    case 'application': {
      if (!f.controls.some((x) => x.tag === 'button' || x.tag === 'a')) fail.push('no eligible action on the application');
      break;
    }
    case 'typed-objects': {
      if (f.controls.length < 1) fail.push('typed object has no action');
      break;
    }
    default: break;
  }
  if (c.breadcrumb) {
    if (!f.breadcrumb) fail.push('no breadcrumb / up path (nav[aria-label~="breadcrumb|path"])');
    else if (f.breadcrumb.length < c.breadcrumb) fail.push(`breadcrumb has ${f.breadcrumb.length} levels (want ${c.breadcrumb})`);
  }
  if (core.length && f.genericStacks.length && !['none', 'return-focus', 'ai-recovery', 'application'].includes(c.pattern)) core.push(`GENERIC_CARD_SUBSTITUTE: the ${c.pattern} geometry is absent and the surface is ${f.genericStacks[0].n} identical stacked cards (${f.genericStacks[0].sig})`);
  return [...core, ...fail];
}

const innerHeightOf = (cell) => cell.h ?? 900;
// ── Interactions that prove the structure is operable (primary + keyboard cells).
async function operate(page, c, cell, root, f, lang, rec) {
  const fail = [];
  const itemsSel = c.params?.items ?? '[aria-pressed],[aria-selected],[aria-current],[role="option"],[role="radio"]';
  if (['landscape', 'journey', 'sequence', 'board'].includes(c.pattern) && f.items?.count >= 2) {
    // pick an unselected object in the same group as the first label and select it
    const target = root.locator(itemsSel).filter({ hasNot: page.locator('[role="switch"]') });
    const n = await target.count(); let done = false;
    for (let i = 0; i < n && !done; i++) {
      const it = target.nth(i);
      if (!(await it.isVisible()) || (await it.getAttribute('role')) === 'switch') continue;
      const sel = await it.evaluate((e) => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || (e.hasAttribute('aria-current') && e.getAttribute('aria-current') !== 'false'));
      if (sel || (await it.evaluate((e) => !!e.closest('nav')))) continue;
      const label = ((await it.getAttribute('aria-label'))?.split(/[,،]/)[0] || (await it.innerText()).split('\n').map((x) => x.trim()).find(Boolean) || '').replace(/[\u2066-\u2069]/g, '').trim().slice(0, 24);
      if (cell.keyboard) {
        let reached = false;
        for (let k = 0; k < 120 && !reached; k++) { await page.keyboard.press('Tab'); reached = await it.evaluate((e) => e === document.activeElement || e.contains(document.activeElement)); }
        if (!reached) { fail.push(`keyboard: could not Tab to "${label}"`); done = true; break; }
        await page.keyboard.press('Enter');
      } else await it.click();
      await page.waitForTimeout(600);
      const now = await it.evaluate((e) => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || (e.hasAttribute('aria-current') && e.getAttribute('aria-current') !== 'false')).catch(() => null);
      const rootStill = (await root.count()) > 0;
      const insp = rootStill ? await root.evaluate(inspect, { lang, itemsSel: c.params?.items, inspectorSel: c.params?.inspector, crumbsSel: c.params?.crumbs, figureSel: c.params?.figure, edgeLabelSel: c.params?.edgeLabel }).catch(() => null) : null;
      rec.operated.push(`${cell.keyboard ? 'keyboard ' : ''}select "${label}"`);
      if (now === false && !(insp?.items?.selectedLabel ?? '').toLowerCase().startsWith(label.toLowerCase().slice(0, 12))) fail.push(`selecting "${label}" did not mark it selected`);
      // Phone drill-in: the selection may replace the list with its inspector (with a way back). Accept that when
      // the inspector named in the registry is on screen and names the selected object.
      if (c.params?.inspector && !insp?.inspector) {
        const drill = await page.locator(c.params.inspector).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { text: e.innerText, top: r.top, h: r.height }; }).catch(() => null);
        if (drill && drill.h > 0 && drill.top < innerHeightOf(cell) && drill.text.toLowerCase().includes(label.toLowerCase().slice(0, 16))) { rec.operated.push(`drill-in inspector for "${label}"`); done = true; continue; }
      }
      if (insp && !insp.inspector) fail.push(`after selecting "${label}" no inspector shows it`);
      else if (insp && label && !(insp.inspector?.text ?? '').toLowerCase().includes(label.toLowerCase().slice(0, 16))) fail.push(`inspector did not follow the selection to "${label}"`);
      done = true;
    }
  }
  if (c.pattern === 'relationship' && !cell.keyboard) {
    const list = await firstVisible(root, [...(c.params?.listToggle ?? []), { role: 'link', name: { en: 'list', he: 'רשימה' } }, { role: 'button', name: { en: 'list', he: 'רשימה' } }, { role: 'tab', name: { en: 'list', he: 'רשימה' } }, { role: 'radio', name: { en: 'list', he: 'רשימה' } }], lang, 1000);
    if (list) {
      await list.locator.click(); await page.waitForTimeout(500); rec.operated.push('graph → list');
      const lists = await root.evaluate((r) => [...r.querySelectorAll('ul,ol,[role="list"]')].filter((l) => l.getBoundingClientRect().height > 0).map((l) => l.children.length));
      if (!lists.some((n) => n >= 2)) fail.push('list view shows no list of ≥ 2 connections');
      const graph = await firstVisible(root, [...(c.params?.graphToggle ?? []), { role: 'link', name: { en: 'graph|map|diagram', he: 'גרף|מפה|תרשים' } }, { role: 'button', name: { en: 'graph|map|diagram', he: 'גרף|מפה|תרשים' } }, { role: 'tab', name: { en: 'graph|map|diagram', he: 'גרף|מפה|תרשים' } }, { role: 'radio', name: { en: 'graph|map|diagram', he: 'גרף|מפה|תרשים' } }], lang, 1000);
      if (graph) { await graph.locator.click(); await page.waitForTimeout(400); rec.operated.push('list → graph'); } else fail.push('no way back from list to graph');
    }
  }
  if (c.pattern === 'figure' && !cell.keyboard && f.figureLinks) {
    const lenses = c.params.lenses[lang] ?? c.params.lenses.en;
    const names = f.figureLinks.map((l) => l.name);
    const covered = lenses.filter((re) => names.some((n) => new RegExp(re, 'i').test(n)));
    if (f.figureLinks.length < 5) fail.push(`human figure has ${f.figureLinks.length} named links (want 5)`);
    if (covered.length < 5) fail.push(`figure links cover ${covered.length}/5 lenses (${names.join(' · ')})`);
    for (let i = 0; i < Math.min(5, f.figureLinks.length); i++) {
      const before = await page.evaluate(() => location.hash);
      const link = root.locator('[data-v15-figure-link], [data-figure-link]').nth(i);
      const l = (await link.count()) ? link : page.locator(`[data-v15-tmp-figlink="${i}"]`);
      if (!(await l.count())) { fail.push(`figure link ${i + 1} not addressable`); continue; }
      await l.scrollIntoViewIfNeeded(); await l.click(); await page.waitForTimeout(800);
      const after = await page.evaluate(() => location.hash);
      if (after === before) fail.push(`figure link "${f.figureLinks[i].name}" did not navigate`);
      else {
        rec.operated.push(`figure → ${f.figureLinks[i].name}`);
        await page.goBack(); await page.waitForTimeout(800);
        if ((await page.evaluate(() => location.hash)) !== before) fail.push(`Back after "${f.figureLinks[i].name}" did not return to the atlas`);
        await page.evaluate(() => { const svg = [...document.querySelectorAll('svg[role="img"],[role="img"]')]; void svg; });
        await relabelFigureLinks(page, root, c.params?.figureBox);
      }
    }
  }
  return fail;
}
async function relabelFigureLinks(page, root, boxSel) {
  if (!(await root.count())) return [];
  return root.evaluate((r, boxSel) => {
    let box = boxSel ? document.querySelector(boxSel) : null;
    if (!box) {
      const fig = [...r.querySelectorAll('svg[role="img"],[role="img"],svg')].filter((e) => e.getBoundingClientRect().height > 0).sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0];
      if (!fig) return [];
      box = fig.closest('figure,[data-v15-figure],section,[role="group"],[role="region"]') ?? fig.parentElement;
    }
    const links = [...box.querySelectorAll('a[href],button,[role="link"],[role="button"]')].filter((e) => e.getBoundingClientRect().height > 0 && !e.closest('[aria-hidden="true"]') && e.getAttribute('tabindex') !== '-1');
    links.forEach((e, i) => e.setAttribute('data-v15-tmp-figlink', String(i)));
    return links.map((e) => ({ name: (e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) }));
  }, boxSel ?? null);
}

async function focusCheck(page, root) {
  for (let k = 0; k < 80; k++) {
    await page.keyboard.press('Tab');
    const inRoot = await root.evaluate((r) => r.contains(document.activeElement) && document.activeElement !== r).catch(() => false);
    if (!inRoot) continue;
    return page.evaluate(() => {
      const e = document.activeElement; const s = (x) => { const c = getComputedStyle(x); return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.backgroundColor, c.borderColor].join('|'); };
      const cs = getComputedStyle(e);
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1 && !/rgba\(0, 0, 0, 0\)/.test(cs.outlineColor)) || cs.boxShadow !== 'none';
      const on = s(e); e.blur(); const off = s(e); e.focus();
      return { el: `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)}"`, visible: ring || on !== off, focusVisible: e.matches(':focus-visible') };
    });
  }
  return { el: null, visible: false, unreachable: true };
}

// ── Run.
const results = [];
let browser;
const exists = (p) => p && existsSync(p);
const launch = () => chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  base ??= await startServer();
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('Local sandbox runs only (synthetic demo family, mock models).');
  browser = await launch();
  { // warm the Vite compile once
    const p = await browser.newPage(); await p.goto(`${base}/#/overview`); await p.locator('main').first().waitFor({ timeout: 90_000 }).catch(() => {}); await p.waitForTimeout(3000).catch(() => {}); await p.close().catch(() => {});
  }
  // The served build: our own checkout when we started the server; otherwise SERVED_DIR (a worktree) or SERVED_SHA.
  const shaOf = (dir) => { const h = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim(); const dirty = spawnSync('git', ['status', '--porcelain', '--', 'src'], { cwd: dir, encoding: 'utf8' }).stdout.trim(); return h ? `${h}${dirty ? '+uncommitted' : ''}` : 'unknown'; };
  const servedSha = server ? shaOf(APP) : process.env.SERVED_SHA ?? (process.env.SERVED_DIR ? shaOf(path.resolve(process.env.SERVED_DIR)) : 'unknown (BASE_URL; pass SERVED_DIR or SERVED_SHA)');
  for (const c of CASES) {
    if (ONLY && !ONLY.has(c.id)) continue;
    const t0 = Date.now(); const dir = path.join(OUT, c.id); await mkdir(dir, { recursive: true });
    const rec = { id: c.id, title: c.title, pattern: c.pattern, criteria: c.criteria, status: 'pass', reasons: [], cells: [] };
    for (let ci = 0, retried = false; ci < CELLS.length; ci++) {
      const cell = CELLS[ci];
      let context;
      try {
      if (!(await health(base))) throw new Error(`HARNESS: the server at ${base} does not answer /api/health — results would be meaningless`);
      if (!browser.isConnected()) browser = await launch(); // the renderer can be killed under memory pressure
      context = await browser.newContext({ viewport: { width: cell.w, height: cell.h }, deviceScaleFactor: 1, colorScheme: cell.dark ? 'dark' : 'light', reducedMotion: cell.reduced ? 'reduce' : 'no-preference' });
      await context.addInitScript((lang) => { try { localStorage.setItem('arbor.uiLang', lang); localStorage.setItem('arbor.aiLang', lang); localStorage.setItem('arbor.kidmode.active', JSON.stringify({ open: false })); } catch { /* storage */ } }, cell.lang);
      if (typeof context.routeWebSocket === 'function') await context.routeWebSocket(() => true, () => {});
      const page = await context.newPage();
      const errors = []; const chatCalls = [];
      page.on('console', (m) => { if (m.type() === 'error' && !(c.fault && /503|Service Unavailable|Failed to load resource/.test(m.text()))) errors.push(m.text().slice(0, 200)); });
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
      if (c.fault) await page.route(c.fault.url, (r) => { chatCalls.push(r.request().method()); return r.fulfill({ status: c.fault.status, contentType: 'application/json', body: JSON.stringify({ error: 'upstream unavailable (fault injected by v15-visual-browser)' }) }); });
      const ctx = { clicks: [], notes: [], hashBeforeLastClick: null };
      const cr = { cell: cell.id, w: cell.w, lang: cell.lang, ok: true, failures: [], notes: ctx.notes, operated: [], clicks: ctx.clicks };
      const stepErr = await runSteps(page, c.steps, cell.lang, ctx).catch((e) => { if (/crash|closed|ERR_CONNECTION/i.test(e.message)) throw e; return `step error: ${e.message.split('\n')[0]}`; });
      const rootHit = stepErr ? null : await firstVisible(page, c.root, cell.lang, cell === CELLS[0] ? 20_000 : 10_000);
      const shot = path.join(dir, `${cell.id}.png`);
      if (!rootHit) {
        const why = stepErr ?? `pattern root ${specText(c.root)} not present`;
        await page.screenshot({ path: shot }).catch(() => {});
        let probe = null;
        if (c.probe) { const ph = await firstVisible(page, c.probe, cell.lang, 2000); if (ph) probe = await ph.locator.evaluate(inspect, { lang: cell.lang }).catch(() => null); }
        if (c.existing) { cr.ok = false; cr.failures.push(`existing surface broken: ${why}`); }
        else {
          const at = await page.evaluate(() => location.hash).catch(() => '?');
          rec.status = 'missing';
          rec.reasons.push(`NOT IMPLEMENTED — ${why} (at ${cell.id}, hash ${at})`);
          if (probe?.genericStacks?.length) rec.reasons.push(`GENERIC_CARD_SUBSTITUTE on the current page: ${probe.genericStacks[0].n} identical stacked cards (${probe.genericStacks[0].sig}) where the ${c.pattern} pattern belongs`);
          if (c.pattern === 'figure') rec.reasons.push('MISSING PERSON: no human figure in the Myself overview');
          if (/^atlas-r[2-5]$|^landscape$/.test(c.id)) rec.reasons.push('MISSING R2 DOMAIN WORKSPACE / pattern not rendered');
        }
        cr.screenshot = path.relative(OUT, shot); cr.ok = false; rec.cells.push(cr);
        await context.close();
        if (!c.existing) { rec.notRun = CELLS.filter((x) => x !== cell).map((x) => x.id); break; } // reported once; remaining cells listed as not run
        continue;
      }
      const root = rootHit.locator;
      if (c.pattern !== 'figure') await root.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(cell.reduced ? 300 : 900);
      const f = await root.evaluate(inspect, { lang: cell.lang, itemsSel: c.params?.items, inspectorSel: c.params?.inspector, crumbsSel: c.params?.crumbs, figureSel: c.params?.figure, edgeLabelSel: c.params?.edgeLabel });
      if (c.pattern === 'figure') {
        f.opening = cr.opening = await root.evaluate(atlasOpening);
        const ov = await firstVisible(page, c.params.overview, cell.lang, 500);
        f.overviewBox = ov ? await ov.locator.evaluate((e) => { const r = e.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), h: Math.round(r.height) }; }) : null;
        f.figureLinks = await relabelFigureLinks(page, root, c.params?.figureBox);
      }
      cr.facts = { items: f.items, inspector: f.inspector && { ...f.inspector, text: f.inspector.text.slice(0, 80) }, figures: f.figures.slice(0, 3), figureLinks: f.figureLinks, svg: f.svg.slice(0, 3), dated: f.dated.length, numbered: f.numbered.length, thin: f.thin.length, table: f.table && { rows: f.table.rows, cols: f.table.cols }, breadcrumb: f.breadcrumb, genericStacks: f.genericStacks, contrastChecked: f.contrastChecked };
      // Structure.
      cr.failures.push(...judge(c, cell, f, cell.lang));
      // Generic visual checks.
      const doc = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, lang: document.documentElement.lang, dir: document.documentElement.dir || getComputedStyle(document.documentElement).direction }));
      if (doc.over > 0) cr.failures.push(`horizontal page overflow ${doc.over}px`);
      if (doc.lang !== cell.lang) cr.failures.push(`html lang="${doc.lang}" (want ${cell.lang})`);
      if (doc.dir !== (cell.lang === 'he' ? 'rtl' : 'ltr')) cr.failures.push(`html dir="${doc.dir}"`);
      if (f.smallTargets.length) cr.failures.push(`${f.smallTargets.length} targets < 44px: ${f.smallTargets.slice(0, 5).join('; ')}`);
      if (f.clipped.length) cr.failures.push(`${f.clipped.length} clipped text: ${f.clipped.slice(0, 4).join('; ')}`);
      cr.warnings = f.truncated.length ? [`${f.truncated.length} one-line ellipsis truncations: ${f.truncated.slice(0, 3).join('; ')}`] : [];
      if (f.lowContrast.length) cr.failures.push(`${f.lowContrast.length} low-contrast text: ${f.lowContrast.slice(0, 4).join('; ')}`);
      if (cell.reduced && f.runningAnimations) cr.failures.push(`reduced motion: ${f.runningAnimations} animations still running in the pattern`);
      // Names (accessibility tree) on primary cells.
      if (cell.primary) {
        const nodes = parseAria(await root.ariaSnapshot().catch(() => ''));
        const unnamed = nodes.filter((n) => INTERACTIVE.test(n.role) && !n.name).length;
        const lig = nodes.filter((n) => (INTERACTIVE.test(n.role) || n.role === 'img') && LIGATURE.test(n.name)).map((n) => n.name);
        if (unnamed) cr.failures.push(`${unnamed} unnamed controls`);
        if (lig.length) cr.failures.push(`names carry icon ligatures: ${lig.slice(0, 3).join(' · ')}`);
      }
      // Screenshots (viewport at the pattern, and the pattern itself).
      if (c.params?.shotAt) await page.locator(c.params.shotAt).first().evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => {}); // frame the part the reviewer must see
      await page.screenshot({ path: shot });
      await root.screenshot({ path: path.join(dir, `${cell.id}.root.png`), timeout: 8000 }).catch(() => {});
      cr.screenshot = path.relative(OUT, shot);
      // Exact return: Back lands on the previous level, Forward restores this one.
      if (c.returnCheck && cell.primary && ctx.hashBeforeLastClick != null) {
        await page.goBack(); await page.waitForTimeout(900);
        const h = await page.evaluate(() => location.hash);
        cr.returnTo = h;
        if (h !== ctx.hashBeforeLastClick) cr.failures.push(`Back returned to ${h} (want ${ctx.hashBeforeLastClick})`);
        await page.goForward(); await page.waitForTimeout(900);
        if (!(await firstVisible(page, c.root, cell.lang, 5000))) cr.failures.push('Forward did not restore the same object');
      }
      // Operation, focus.
      if (cell.primary || cell.keyboard) cr.failures.push(...await operate(page, c, cell, root, f, cell.lang, cr).catch((e) => [`operation error: ${e.message.split('\n')[0]}`]));
      if (c.pattern === 'ai-recovery') {
        const text = (await root.innerText().catch(() => '')).replace(/[⁦-⁩]/g, '');
        const live = await root.locator('[role="status"],[role="alert"],[aria-live]').count();
        if (!live) cr.failures.push('no status/alert region announcing the failure');
        if (!rx(c.params.question, cell.lang).test(text) && !(await page.locator('textarea, [data-testid="line-input"]').evaluateAll((els, q) => els.some((e) => e.value.includes(q)), c.params.question[cell.lang]))) cr.failures.push('the question was not kept after the failure');
        if (chatCalls.length > 1) cr.failures.push(`${chatCalls.length} automatic /api/chat requests before any retry (duplicate costly request)`);
        const retry = await firstVisible(root, [{ role: 'button', name: { en: 'try again|retry', he: 'שוב|נסו' } }], cell.lang, 1500);
        if (!retry) cr.failures.push('no explicit retry');
        else if (cell.primary) { const n0 = chatCalls.length; await retry.locator.click(); await page.waitForTimeout(1500); cr.operated.push('retry'); if (chatCalls.length !== n0 + 1) cr.failures.push(`retry sent ${chatCalls.length - n0} requests (want exactly 1)`); }
        if (!(await firstVisible(root, [{ role: 'link', name: { en: 'read|learn|library|guide', he: 'קרא|קריא|ספרי|מדריך|למיד' } }, { role: 'button', name: { en: 'read|learn|library|guide', he: 'קרא|קריא|ספרי|מדריך|למיד' } }], cell.lang, 500))) cr.failures.push('no approved non-AI fallback (read/library) offered');
      }
      if (c.pattern === 'typed-objects') {
        const objs = await root.evaluate((r, p) => [...r.querySelectorAll(p.objects)].filter((e) => e.getBoundingClientRect().height > 0).map((e) => ({
          kind: e.getAttribute(p.kindAttr) ?? '', actions: e.querySelectorAll('a[href],button').length + (e.matches('a[href],button,[role="link"],[role="button"]') ? 1 : 0), text: (e.innerText ?? '').trim().slice(0, 40) })), c.params);
        cr.facts.objects = objs;
        if (!objs.length) cr.failures.push('no typed object in the answer');
        for (const o of objs) { if (!o.kind) cr.failures.push(`object "${o.text}" has no type`); if (!o.actions) cr.failures.push(`object "${o.text}" has no action`); }
        if (objs.length && new Set(objs.map((o) => o.kind)).size === 1 && objs.length >= 3) cr.warnings.push(`all ${objs.length} objects are the same type (${objs[0].kind})`);
      }
      if (c.pattern === 'return-focus') {
        const inCur = await root.evaluate((r) => r.contains(document.activeElement));
        if (!inCur) cr.failures.push('after Back the focus is not on the current step');
      }
      if (cell.primary || cell.keyboard) {
        const fc = await focusCheck(page, root);
        cr.focus = fc;
        if (fc.unreachable) cr.failures.push('keyboard: no focusable control in the pattern reachable by Tab');
        else if (!fc.visible) cr.failures.push(`focus not visible on ${fc.el}`);
      }
      if (errors.length) cr.failures.push(`${errors.length} console errors: ${errors.slice(0, 2).join(' | ')}`);
      cr.ok = cr.failures.length === 0;
      rec.cells.push(cr);
      await context.close();
      } catch (e) { // a crashed renderer (memory) or harness error: retried once, then reported, never swallowed
        await context?.close().catch(() => {});
        if (/HARNESS: the server/.test(e.message)) throw e;
        if (!retried) { retried = true; ci--; await new Promise((r) => setTimeout(r, 5000)); continue; }
        rec.cells.push({ cell: cell.id, ok: false, failures: [`harness error: ${String(e.message).split('\n')[0]}`] });
      }
      retried = false;
    }
    if (rec.status !== 'missing' && rec.cells.some((x) => !x.ok)) { rec.status = 'fail'; rec.reasons.push(...new Set(rec.cells.flatMap((x) => x.failures.map((m) => `${x.cell}: ${m}`)).slice(0, 30))); }
    rec.evidences = rec.status === 'pass' ? c.criteria : [];
    rec.seconds = (Date.now() - t0) / 1000;
    if (!browser.isConnected()) browser = await launch();
    rec.contactSheet = await contactSheet(c, rec).catch((e) => `contact sheet failed: ${e.message}`);
    results.push(rec);
    console.log(`  ${rec.status.toUpperCase().padEnd(7)} ${c.id.padEnd(14)} ${rec.reasons[0] ?? `all ${rec.cells.length} cells`}  (${rec.seconds.toFixed(0)} s)`);
  }
  await writeFile(path.join(OUT, 'results.json'), JSON.stringify({ base, servedSha, generated: new Date().toISOString(), seconds: (Date.now() - started) / 1000,
    cells: CELLS.map((x) => x.id), summary: Object.fromEntries(['pass', 'fail', 'missing'].map((s) => [s, results.filter((r) => r.status === s).map((r) => r.id)])),
    evidenced: [...new Set(results.flatMap((r) => r.evidences))].sort(), results }, null, 2));
} finally {
  clearTimeout(watchdog);
  await browser?.close();
  stop();
}

// ── Contact sheet: reference | (baseline) | candidate 1440 EN/HE | 390 EN/HE.
async function contactSheet(c, rec) {
  const assets = path.join(OUT, '_ref'); await mkdir(assets, { recursive: true });
  const refImg = async (r) => { if (!r) return null; const src = path.join(REF_DIR, r.file); if (!existsSync(src)) return null; const dst = path.join(assets, r.file); if (!existsSync(dst)) await copyFile(src, dst); return { url: pathToFileURL(dst).href, crop: r.crop }; };
  const refs = [await refImg(c.ref?.desktop), await refImg(c.ref?.mobile)];
  const cand = (id) => { const p = path.join(OUT, c.id, `${id}.png`); return existsSync(p) ? pathToFileURL(p).href : null; };
  const basel = (id) => { const p = BASELINE && path.join(BASELINE, c.id, `${id}.png`); return exists(p) ? pathToFileURL(p).href : null; };
  const color = { pass: '#1f7a3a', fail: '#b3261e', missing: '#8a4b00' }[rec.status];
  const panel = (title, url, w, crop) => url
    ? `<figure><figcaption>${title}</figcaption><div class="frame" style="width:${w}px"><img data-crop="${crop ? crop.join(',') : ''}" data-w="${w}" src="${url}"></div></figure>`
    : `<figure><figcaption>${title}</figcaption><div class="frame empty" style="width:${w}px">${/ref/.test(title) ? 'no archived reference for this pattern' : 'no capture'}</div></figure>`;
  const row = (label, ref, ids, w) => `<div class="row"><h3>${label}</h3>${panel('reference (archived, not production)', ref?.url, w, ref?.crop)}${BASELINE ? ids.map((id) => panel(`baseline ${id}`, basel(id), w)).join('') : ''}${ids.map((id) => panel(`candidate ${id}`, cand(id), w)).join('')}</div>`;
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{font:14px system-ui,sans-serif;margin:24px;background:#f4f4f2;color:#1b1b1b} h1{font-size:22px;margin:0 0 4px} h3{writing-mode:vertical-rl;transform:rotate(180deg);margin:0;font-size:13px;color:#555}
    .st{display:inline-block;padding:3px 10px;border-radius:12px;color:#fff;background:${color};font-weight:700;margin-inline-end:8px}
    .row{display:flex;gap:16px;align-items:flex-start;margin:18px 0} figure{margin:0} figcaption{font-size:12px;color:#444;margin-bottom:4px}
    .frame{max-height:900px;overflow:hidden;border:1px solid #ccc;background:#fff;position:relative} .frame img{display:block;width:100%} .empty{height:200px;display:grid;place-items:center;color:#999}
    ul{margin:6px 0 0;padding-inline-start:18px;font-size:12px;max-width:1500px} li{margin:2px 0}</style>
    <h1><span class="st">${rec.status.toUpperCase()}</span>${c.title}</h1><div>${c.id} · pattern ${c.pattern} · criteria ${c.criteria.join(', ')}</div>
    <ul>${(rec.reasons.length ? rec.reasons : ['All structural checks passed in every cell.']).slice(0, 12).map((r) => `<li>${r.replace(/</g, '&lt;')}</li>`).join('')}</ul>
    ${row('Desktop 1440', refs[0], ['1440-en', '1440-he'], 560)}${row('Phone 390', refs[1], ['390-en', '390-he'], 300)}
    <script>for (const i of document.querySelectorAll('img[data-crop]')) { const c = i.dataset.crop; if (!c) continue; const [x, y, w, h] = c.split(',').map(Number); const s = Number(i.dataset.w) / w;
      const f = i.parentElement; f.style.height = (h * s) + 'px'; i.onload = () => { i.style.position = 'absolute'; i.style.width = (i.naturalWidth * s) + 'px'; i.style.maxWidth = 'none'; i.style.left = (-x * s) + 'px'; i.style.top = (-y * s) + 'px'; }; if (i.complete) i.onload(); }</script>`;
  const file = path.join(OUT, `${c.id}.contact.html`); await writeFile(file, html);
  const p = await browser.newPage({ viewport: { width: BASELINE ? 2600 : 2000, height: 1000 } });
  await p.goto(pathToFileURL(file).href); await p.waitForLoadState('load'); await p.waitForTimeout(300);
  const png = path.join(OUT, `${c.id}.contact.png`); await p.screenshot({ path: png, fullPage: true }); await p.close();
  return path.relative(OUT, png);
}

const sum = (s) => results.filter((r) => r.status === s).length;
console.log(`V15 visual: ${sum('pass')} pass · ${sum('fail')} fail · ${sum('missing')} missing (not implemented) of ${results.length} cases · ${((Date.now() - started) / 1000).toFixed(0)} s · ${path.relative(APP, OUT)}/results.json`);
if ((sum('fail') || sum('missing')) && process.env.V15_VISUAL_SOFT !== '1') process.exitCode = 1;
