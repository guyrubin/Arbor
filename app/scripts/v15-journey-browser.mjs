#!/usr/bin/env node
/** Arbor 3.0 V15 · KB-04 — the end-to-end journey record → knowledge → owner action,
 * in a real browser against the running DEV app (not a fixture), plus KN-05's automated
 * screen-reader pass over the V15 surfaces that journey crosses.
 *
 * Journey, per cell (390 and 1440 px × EN and HE, one fresh browser context each):
 *   1. My child › Talking (`#/development?view=area&area=talking`) → open a kept word
 *      record → its source view.
 *   2. "Ask Arbor about this": the composer opens PREFILLED with the record's words and
 *      nothing is sent (no non-GET request leaves the page). Close it.
 *   3. The app search (the Arbor line) with a question → an APPROVED Learn card (KN-01)
 *      → that card opens (not the Library's front page).
 *   4. The card's own owner action ("Add to today"): the owner write lands in the
 *      child's action loop, the receipt ("Added to today") shows only after it, and the
 *      new step is visible where it lives (Now › Your next small step).
 *   5. IA-04: Together's bedtime sheet (`#/practice?routine=bedtime`; "Start as a plan"
 *      first if it is not running), step 1 marked so step 2 is current → the step's
 *      "why" link → the bedtime Learn read → back, twice: browser Back, then the read's
 *      own "Back to library". Each time the sheet reopens on the same step and text,
 *      focus is on the current-step block, the child-scoped return marker is consumed.
 *      Potty has no read: "Ask Arbor about this step" prefills the composer, sends nothing.
 *   No console errors, no horizontal overflow, at every step.
 *
 * KN-05 (automated part): axe-core is not a dependency (`npm ls axe-core` is empty), so
 * the pass reads Playwright's accessibility tree (`locator.ariaSnapshot()`) of the area
 * page, source view, program page, routine sheet and Challenge plan, in EN and HE, and
 * asserts: every interactive control has a name; no name leaks an icon ligature
 * ("chevron_left"); images are named or presentational; every aria id reference
 * resolves; html lang/dir match the locale; and the V15 controls carry their roles and
 * names. Not a screen-reader session: VoiceOver/TalkBack listening stays manual.
 *
 *   node scripts/v15-journey-browser.mjs                 # starts its own dev server (mock models)
 *   BASE_URL=http://localhost:4805 node scripts/v15-journey-browser.mjs   # a running, seeded sandbox
 *
 * When it starts its own server it first seeds the synthetic demo family
 * (`npm run seed:demo -- --apply`, writes app/.data) and stops the server at the end.
 * Synthetic data only. Evidence: output/v15-journey/ (screens + results.json).
 * Runs in Arbor CI after the V15 slices (about 1 min here: a cold Vite start, then ~12 s a cell).
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { openLine } from './lib/ask-line.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(APP, 'output/v15-journey');
await mkdir(output, { recursive: true });
const started = Date.now();

// ── Copy the journey reads (src/lib/i18n.ts, src/lib/i18nCompanion.ts, learn/learnCardsCore.ts).
const COPY = {
  en: { query: 'tantrums', card: 'Tantrums are development, not defiance', close: 'Close conversation and return to the page',
    add: 'Add to today', added: 'Added to today', view: 'View Today', tryToday: 'Next storm, try saying almost nothing.', readerBack: 'Back to library' },
  he: { query: 'התקפי זעם', card: 'התקפי זעם הם התפתחות, לא התרסה', close: 'סגירת השיחה וחזרה למסך',
    add: 'הוספה להיום', added: 'נוסף להיום', view: 'למסך היום', tryToday: 'בסערה הבאה, נסו לומר כמעט כלום.', readerBack: 'חזרה לספרייה' },
};
const CELLS = [390, 1440].flatMap((w) => ['en', 'he'].map((lang) => ({ w, h: w < 768 ? 844 : 900, lang })));

// ── Server: BASE_URL, or our own dev server on a free local port.
let server = null;
let base = process.env.BASE_URL?.replace(/\/$/, '');
const health = (url) => fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
async function startServer() {
  // server.ts loads .env.local with override, so a local file's PORT wins over ours.
  const envLocal = path.join(APP, '.env.local');
  const localPort = existsSync(envLocal) ? readFileSync(envLocal, 'utf8').match(/^PORT="?(\d+)"?/m)?.[1] : undefined;
  const port = localPort ?? process.env.PORT ?? '4805';
  const url = `http://localhost:${port}`;
  if (await health(url)) throw new Error(`Port ${port} already answers: stop that server or pass BASE_URL=${url}.`);
  spawnSync(process.execPath, ['scripts/copy-mediapipe-wasm.mjs'], { cwd: APP, stdio: 'ignore' }); // what `npm run dev` runs first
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
const watchdog = setTimeout(() => { console.error('v15-journey-browser: timed out'); stop(); process.exit(1); }, 10 * 60_000);

// ── KN-05: the accessibility tree of one surface.
const INTERACTIVE = /^(button|link|checkbox|switch|textbox|searchbox|combobox|menuitem|menuitemcheckbox|menuitemradio|tab|radio|option|slider|spinbutton)$/;
// A Material Symbols ligature read out as text: a snake_case token, or a known one-word glyph leading the name.
const LIGATURE = /\b(?:[a-z]+_)+[a-z]+\b|^(?:forum|bookmark|search|close|school|route|extension|groups|favorite|schedule|tune)\s/;
function parseAria(yaml) {
  // `- role "name" [attrs]` / `- role [attrs]` / `- role "name": text`
  // (a line holding a colon is YAML-quoted: `- 'link "Open: …"':`, quotes inside doubled)
  return yaml.split('\n').map((line) => line.replace(/''/g, "'").match(/^\s*- '?(\w+)(?: "((?:[^"\\]|\\.)*)")?/)).filter(Boolean).map((m) => ({ role: m[1], name: (m[2] ?? '').replace(/\\"/g, '"').trim() }));
}
async function a11y(page, id, surface, root, required) {
  const loc = page.locator(root).first();
  await loc.waitFor();
  const nodes = parseAria(await loc.ariaSnapshot());
  const violations = [];
  for (const n of nodes) {
    if (INTERACTIVE.test(n.role) && !n.name) violations.push(`critical · ${n.role} without a name`);
    if (INTERACTIVE.test(n.role) && n.name && LIGATURE.test(n.name)) violations.push(`serious · ${n.role} "${n.name}" carries an icon ligature`);
    if (n.role === 'img' && n.name && LIGATURE.test(n.name)) violations.push(`serious · img "${n.name}" named by a ligature`);
  }
  const dom = await loc.evaluate((el) => {
    const out = [];
    const ids = (s) => (s ?? '').split(/\s+/).filter(Boolean);
    for (const e of el.querySelectorAll('[aria-labelledby],[aria-describedby],[aria-controls],[aria-activedescendant]')) {
      // As axe: a collapsed control (aria-expanded="false") may point at a panel not yet rendered.
      const attrs = e.getAttribute('aria-expanded') === 'false' ? ['aria-labelledby', 'aria-describedby'] : ['aria-labelledby', 'aria-describedby', 'aria-controls'];
      for (const attr of attrs) for (const ref of ids(e.getAttribute(attr))) if (!document.getElementById(ref)) out.push(`critical · ${attr}="${ref}" resolves to nothing (${e.tagName.toLowerCase()})`);
      const ad = e.getAttribute('aria-activedescendant'); if (ad && !document.getElementById(ad)) out.push(`critical · aria-activedescendant="${ad}" resolves to nothing`);
    }
    for (const img of el.querySelectorAll('img')) {
      if (!img.hasAttribute('alt') && img.getAttribute('role') !== 'presentation' && img.getAttribute('aria-hidden') !== 'true' && !img.closest('[aria-hidden="true"]')) out.push(`critical · <img src=${(img.getAttribute('src') ?? '').slice(0, 40)}> has no alt`);
    }
    const seen = new Map();
    for (const e of el.querySelectorAll('[id]')) seen.set(e.id, (seen.get(e.id) ?? 0) + 1);
    for (const [k, v] of seen) if (v > 1 && document.querySelector(`[aria-labelledby~="${CSS.escape(k)}"],[aria-describedby~="${CSS.escape(k)}"],[aria-controls~="${CSS.escape(k)}"],label[for="${CSS.escape(k)}"]`)) out.push(`critical · id "${k}" is referenced and used ${v}×`);
    // Interactive inside interactive (axe nested-interactive, serious).
    for (const e of el.querySelectorAll('button a[href], button button, a[href] button, a[href] a[href]')) out.push(`serious · nested interactive <${e.tagName.toLowerCase()}> in <${e.parentElement?.closest('button,a')?.tagName.toLowerCase()}>`);
    return out;
  });
  violations.push(...dom);
  for (const [role, name] of required) {
    const hit = nodes.some((n) => n.role === role && (name instanceof RegExp ? name.test(n.name) : n.name === name));
    if (!hit) violations.push(`serious · expected ${role} ${name} on ${surface}`);
  }
  assert.deepEqual(violations, [], `${id} ${surface}: accessibility`);
  return { surface, nodes: nodes.length, interactive: nodes.filter((n) => INTERACTIVE.test(n.role)).length };
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const results = [];
let browser;
try {
  base ??= await startServer();
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('Local sandbox runs only (synthetic demo family, mock models).');
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const cell of CELLS) {
    const id = `${cell.w}-${cell.lang}`; const L = COPY[cell.lang]; const t0 = Date.now();
    const context = await browser.newContext({ viewport: { width: cell.w, height: cell.h }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    await context.addInitScript((lang) => {
      try { localStorage.setItem('arbor.uiLang', lang); localStorage.setItem('arbor.aiLang', lang); localStorage.setItem('arbor.kidmode.active', JSON.stringify({ open: false })); } catch { /* storage */ }
    }, cell.lang);
    // Vite's HMR socket is held silent so a file save elsewhere cannot reload a cell.
    if (typeof context.routeWebSocket === 'function') await context.routeWebSocket(() => true, () => {});
    const page = await context.newPage();
    const errors = []; const writes = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && r.method() !== 'OPTIONS') writes.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    const surfaces = [];
    const noOverflow = async (step) => { const o = await overflow(page); assert.ok(o <= 0, `${id} ${step}: horizontal overflow ${o}px`); };

    // ── 1 · area page → a kept record → its source view
    await page.goto(`${base}/#/development?view=area&area=talking`);
    await page.locator('[data-testid="area-record-item"]').first().waitFor({ timeout: 60_000 });
    assert.equal(await page.evaluate(() => document.documentElement.lang), cell.lang, `${id} html lang`);
    assert.equal(await page.evaluate(() => document.documentElement.dir || getComputedStyle(document.documentElement).direction), cell.lang === 'he' ? 'rtl' : 'ltr', `${id} html dir`);
    await noOverflow('area page');
    surfaces.push(await a11y(page, id, 'area page', '[data-testid="area-page"]', [
      ['button', /./], ['link', /./],
    ]));
    const record = page.locator('[data-testid="area-record-item"][data-leaf^="langObs:"]').first();
    const leaf = await record.getAttribute('data-leaf');
    await record.click();
    const source = page.locator('[data-testid="leaf-source"]');
    await source.waitFor();
    assert.equal(await source.getAttribute('data-leaf'), leaf, `${id} the opened record`);
    assert.match(await page.evaluate(() => location.hash), /[?&]leaf=/, `${id} source view route`);
    const words = (await page.locator('[data-testid="leaf-words"]').innerText()).replace(/[“”"«»״„⁦-⁩]/g, '').trim();
    assert.ok(words, `${id} the record has words`);
    await noOverflow('source view');
    const askName = (await page.locator('[data-testid="leaf-ask"]').innerText()).replace(/^forum\s*/, '').trim();
    surfaces.push(await a11y(page, id, 'source view', '[data-testid="leaf-source"]', [
      ['button', askName], ['article', /./],
    ]));

    // ── 2 · Ask Arbor about this: prefilled, nothing sent
    const before = writes.length;
    await page.locator('[data-testid="leaf-ask"]').click();
    const composer = page.locator('.companion-conversation textarea');
    await composer.waitFor();
    const draft = (await composer.inputValue()).replace(/[⁦-⁩]/g, '');
    assert.ok(draft.includes(words), `${id} composer prefilled with the record's words ("${words}" in "${draft}")`);
    await page.waitForTimeout(800);
    assert.deepEqual(writes.slice(before), [], `${id} Ask sent nothing`);
    await noOverflow('composer');
    await page.getByRole('button', { name: L.close, exact: true }).click();
    await page.locator('.companion-conversation').waitFor({ state: 'hidden' });
    assert.deepEqual(writes.slice(before), [], `${id} closing sent nothing`);

    // ── 3 · the app search → an approved Learn card → that card
    const line = await openLine(page);
    await line.click();
    await line.fill(L.query);
    const row = page.getByRole('option').filter({ hasText: L.card }).first();
    await row.waitFor();
    await noOverflow('search results');
    await row.click();
    const title = page.getByRole('heading', { name: L.card });
    await title.first().waitFor();
    assert.match(await page.evaluate(() => location.hash), /^#\/learn/, `${id} Learn route`);
    await noOverflow('Learn card');

    // ── 4 · the card's owner action: write → receipt → visible where it lives
    const loops = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('arbor.actionLoops.')).flatMap(([, v]) => { try { return JSON.parse(v); } catch { return []; } }));
    const mine = (rows) => rows.filter((r) => r.source === 'learn-read' && (r.learnCardId === 'tantrums-development' || String(r.recommendation).startsWith(L.tryToday)));
    const receipt = page.getByRole('status').filter({ hasText: L.added });
    const viewToday = page.getByRole('button', { name: L.view, exact: true });
    assert.equal(mine(await loops()).length, 0, `${id} not on today before`);
    assert.equal(await receipt.count(), 0, `${id} no receipt before the write`);
    const addButtons = page.getByRole('button', { name: L.add, exact: true });
    assert.ok(await addButtons.count() >= 1, `${id} the card offers its owner action`);
    await addButtons.last().click();
    await receipt.waitFor({ state: 'visible' });
    assert.equal(await receipt.count(), 1, `${id} one live receipt`);
    assert.equal((await receipt.innerText()).trim(), L.added);
    const written = mine(await loops());
    assert.equal(written.length, 1, `${id} one owner write in the action loop`);
    assert.equal(written[0].status, 'accepted', `${id} accepted today`);
    assert.equal(written[0].learnCardId, 'tantrums-development', `${id} stable Learn identity`);
    assert.ok(written[0].recommendation.startsWith(L.tryToday), `${id} localized recommendation`);
    const activeRows = await page.evaluate(() => JSON.parse(localStorage.getItem('arbor.actionLoops.' + localStorage.getItem('arbor.activeChildId')) ?? '[]'));
    assert.deepEqual(mine(activeRows), written, `${id} written for the active child`);
    assert.equal(await addButtons.count(), 0, `${id} no second add control`);
    await viewToday.last().click();
    await page.waitForURL(/#\/overview$/);
    const there = page.locator('main').getByText(L.tryToday, { exact: false }).first();
    await there.waitFor();
    assert.ok(await there.isVisible(), `${id} the new step is visible on Now`);
    assert.deepEqual(mine(await loops()), written, `${id} viewing the step never writes it again`);
    await noOverflow('Now');
    await page.screenshot({ path: path.join(output, `${id}-now.png`) });

    // ── KN-05 · the remaining V15 surfaces
    await page.evaluate(() => { location.hash = '#/development?view=program'; });
    surfaces.push(await a11y(page, id, 'program page', '[data-testid="program-page"]', [['button', /./]]));
    await noOverflow('program page');
    await page.evaluate(() => { location.hash = '#/practice?f=routines&routine=bedtime'; });
    surfaces.push(await a11y(page, id, 'routine sheet', '[data-testid="together-routine-sheet"]', [['button', /./]]));
    await noOverflow('routine sheet');
    await page.evaluate(() => { location.hash = '#/plans'; });
    await page.locator('[data-testid="plan-today-step"]').first().waitFor();
    surfaces.push(await a11y(page, id, 'Challenge plan', 'main', [['button', /./]]));
    await noOverflow('Challenge plan');
    await page.screenshot({ path: path.join(output, `${id}-plan.png`) });

    // ── IA-04 · a routine step's "why" door and the trip back (browser Back, then the reader's own back)
    const sheet = page.locator('[data-testid="together-routine-sheet"][data-routine="bedtime"]');
    const current = page.locator('[data-testid="routine-run-current"]');
    const currentText = page.locator('[data-testid="routine-run-current-text"]');
    const marker = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('arbor.routineWhy.return.')));
    const focusInCurrent = () => page.evaluate(() => { const c = document.querySelector('[data-testid="routine-run-current"]'); return !!c && !!document.activeElement && c.contains(document.activeElement); });
    const openIndex = () => page.locator('[data-testid="routine-run-board"] ol button[role="switch"]').evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-checked') !== 'true'));
    await page.evaluate(() => { location.hash = '#/practice?routine=bedtime'; });
    await sheet.waitFor();
    if (await page.locator('[data-testid="routine-run-board"]').count() === 0) {
      await sheet.locator('[data-testid="together-routine-start"]').click(); // the app's own "Start as a plan"
      await page.locator('[data-testid="routine-run-board"]').waitFor();
    }
    if (await openIndex() === 0) {
      await page.locator('[data-testid="routine-run-current-done"]').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="routine-run-step-0"]')?.getAttribute('aria-checked') === 'true');
      await page.locator('[data-testid="routine-run-current-done"]:not([disabled])').waitFor();
    }
    const stepIdx = await openIndex();
    assert.equal(stepIdx, 1, `${id} IA-04 step 2 is current`);
    const stepText = (await currentText.innerText()).trim();
    const why = current.locator('[data-testid="routine-why-link"]');
    assert.equal(await why.getAttribute('data-card'), 'bedtime-routine', `${id} IA-04 the why link names the bedtime read`);
    await noOverflow('routine sheet, step 2');
    const trips = [];
    for (const via of ['browser-back', 'reader-back']) {
      await why.click();
      const heading = page.locator('[data-testid="learn-reader-heading"]');
      await heading.waitFor();
      assert.match(await page.evaluate(() => location.hash), /^#\/learn/, `${id} IA-04 ${via}: Learn route`);
      assert.ok((await why.count()) === 0 || !(await why.isVisible()), `${id} IA-04 ${via}: left the sheet`);
      assert.ok((await page.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith('arbor.routineWhy.return.')))), `${id} IA-04 ${via}: marker written`);
      await noOverflow(`Learn read (${via})`);
      if (via === 'browser-back') await page.goBack();
      else await page.getByRole('button', { name: L.readerBack, exact: true }).click();
      await sheet.waitFor({ timeout: 10_000 });
      await page.waitForFunction(() => { const c = document.querySelector('[data-testid="routine-run-current"]'); return !!c && c.contains(document.activeElement); }, null, { timeout: 5_000 }).catch(() => {});
      assert.equal(await openIndex(), stepIdx, `${id} IA-04 ${via}: same step current`);
      assert.equal((await currentText.innerText()).trim(), stepText, `${id} IA-04 ${via}: same step text`);
      assert.ok(await focusInCurrent(), `${id} IA-04 ${via}: focus on the current step (got ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))})`);
      assert.deepEqual(await marker(), [], `${id} IA-04 ${via}: marker consumed`);
      await noOverflow(`routine sheet after ${via}`);
      trips.push(via);
    }
    await page.screenshot({ path: path.join(output, `${id}-ia04-return.png`) });

    // ── IA-04 · potty has no read: Ask Arbor prefilled, nothing sent
    await page.evaluate(() => { location.hash = '#/practice'; });
    await page.evaluate(() => { location.hash = '#/practice?routine=potty'; });
    const potty = page.locator('[data-testid="together-routine-sheet"][data-routine="potty"]');
    await potty.waitFor();
    if (await potty.locator('[data-testid="routine-run-board"]').count() === 0) {
      await potty.locator('[data-testid="together-routine-start"]').click();
      await potty.locator('[data-testid="routine-run-board"]').waitFor();
    }
    assert.equal(await potty.locator('[data-testid="routine-why-link"]').count(), 0, `${id} IA-04 potty: no read link`);
    const pottyStep = (await potty.locator('[data-testid="routine-run-current-text"]').innerText()).trim();
    const beforeAsk = writes.length;
    await potty.locator('[data-testid="routine-why-ask"]').click();
    const pottyComposer = page.locator('.companion-conversation textarea');
    await pottyComposer.waitFor();
    const pottyDraft = (await pottyComposer.inputValue()).replace(/[⁦-⁩]/g, '');
    assert.ok(pottyDraft.includes(pottyStep), `${id} IA-04 potty: composer prefilled with the step ("${pottyStep}" in "${pottyDraft}")`);
    await page.waitForTimeout(800);
    assert.deepEqual(writes.slice(beforeAsk), [], `${id} IA-04 potty: Ask sent nothing`);
    await noOverflow('potty Ask');
    await page.getByRole('button', { name: L.close, exact: true }).click();
    await page.locator('.companion-conversation').waitFor({ state: 'hidden' });
    assert.deepEqual(writes.slice(beforeAsk), [], `${id} IA-04 potty: closing sent nothing`);

    assert.deepEqual(errors, [], `${id} console errors`);
    results.push({ cell: id, ok: true, ms: Date.now() - t0, record: leaf, draft, writesBeforeOwnerAction: 0, surfaces, ia04: { step: stepIdx + 1, trips, pottyDraft } });
    await context.close();
    console.log(`  ${id}: journey ok · IA-04 ${trips.join('+')} + potty ok · a11y ${surfaces.map((s) => `${s.surface} ${s.interactive}`).join(', ')} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
} finally {
  clearTimeout(watchdog);
  await browser?.close();
  stop();
}
await writeFile(path.join(output, 'results.json'), JSON.stringify({ base, seconds: (Date.now() - started) / 1000, results }, null, 2));
console.log(`V15 KB-04 journey: ${results.length}/${CELLS.length} cells passed (${results.map((r) => r.cell).join(', ')}) in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
console.log('KN-05 automated: area page, source view, program page, routine sheet, Challenge plan — names, roles, ligature-free names, alt, aria references, lang/dir.');
