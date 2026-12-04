/** KS3-I Stream B: the one game voice is heard, through the real Studio routes, with Sound ON.
 * The other kid browser checks run muted and prove silence (speech 0); this one proves the
 * same path speaks when the child's Sound is on:
 *   1. Game openings: Oops Button (puzzle), Sound Explorer and How Things Move (crank-works)
 *      say their opening at least once after the child opens them.
 *   2. Game finishes: Oops Button and Sound Explorer, played to the end with real input, say
 *      their finish at least once more (the shared StudioGame result voice every game uses).
 *   3. Room entry: a Studio 3.0 room says its host line on arrival.
 *   4. Back hushes: leaving a room cancels the voice.
 * Speech is a recording stub of window.speechSynthesis (no audio device in CI); the app's own
 * gates (per-child Sound, user gesture, hidden tab) are real. Synthetic child, no API or
 * external request, no microphone. Chromium, not a physical device or audible-audio claim.
 *
 * Run (after the preview build):
 *   npx vite build --config scripts/studio-v2-preview/vite.config.ts
 *   node scripts/kids-game-voice-browser.mjs
 * Evidence: output/kids-game-voice/results.json */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { GAMES as DEFAULT_GAMES, playCycle } from './kids-game-cycle-browser.mjs';

const output = path.resolve(process.env.KIDS_GAME_VOICE_EVIDENCE_DIR || 'output/kids-game-voice');
await mkdir(output, { recursive: true });

const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('..') || pathname.startsWith('/_proof') || pathname.startsWith('/api')) { res.statusCode = 404; res.end('{}'); return; }
    const root = /^\/(visuals|fonts|audio)\//.test(pathname) ? 'public' : 'dist-studio-preview';
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

/** A recording speechSynthesis: each utterance starts at once and ends shortly after, so a
 *  queued opening (instruction, then its beats) runs through. Installed before app code. */
function installSpeechRecorder() {
  const record = window.voiceCheck = { spoken: [], cancels: 0, events: [] };
  const phase = () => document.querySelector('[data-studio-phase]')?.getAttribute('data-studio-phase') ?? null;
  let active = null, timer = 0;
  const end = () => { const u = active; active = null; synth.speaking = false; u?.onend?.(new Event('end')); };
  const synth = {
    speaking: false, pending: false, paused: false,
    getVoices: () => [], addEventListener() {}, removeEventListener() {}, onvoiceschanged: null,
    pause() {}, resume() {},
    cancel() { synth.speaking = false; record.cancels++; record.events.push(`cancel@${phase()}@${Math.round(performance.now())}`); clearTimeout(timer); active = null; },
    speak(utterance) {
      record.spoken.push({ text: utterance.text, lang: utterance.lang, at: document.querySelector('[data-studio-phase]')?.getAttribute('data-studio-phase') ?? document.querySelector('[data-kid-view]')?.getAttribute('data-kid-view') ?? null });
      record.events.push(`speak:${utterance.text.slice(0, 20)}@${phase()}@${Math.round(performance.now())}`);
      active = utterance; synth.speaking = true; utterance.onstart?.(new Event('start'));
      clearTimeout(timer); timer = setTimeout(end, 400);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new Error('No microphone in the game voice check'); };
}

const VIEWPORTS = [{ id: 'desktop-en', w: 1280, h: 800, lang: 'en' }, { id: 'mobile-he', w: 375, h: 812, lang: 'he' }];

async function openCell(browser, viewport, { studio3 = false } = {}) {
  const phone = viewport.id.startsWith('mobile');
  const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, reducedMotion: 'reduce', hasTouch: phone, isMobile: phone });
  const problems = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base && (url.pathname === '/_proof/hero/sheet.json' || url.pathname === '/_proof/scene/art.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (url.origin === base && !url.pathname.startsWith('/api/')) return route.continue();
    problems.push(`unexpected request ${url.href}`);
    return route.abort();
  });
  // Sound ON: the per-child mute key is deliberately absent.
  await context.addInitScript(legacy => {
    localStorage.removeItem('arbor.kid.readAloud.muted.studio-v2-synthetic-review');
    if (legacy) localStorage.setItem('arbor.flags.studio3', '0');
    Math.random = () => 0;
  }, !studio3);
  await context.addInitScript(installSpeechRecorder);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', error => problems.push(`page error: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
  const press = async locator => { if (phone) await locator.tap(); else await locator.click(); };
  const spoken = () => page.evaluate(() => window.voiceCheck.spoken.length);
  const waitSpoken = async (atLeast, message) => {
    await page.waitForFunction(n => window.voiceCheck.spoken.length >= n, atLeast, { timeout: 5_000 })
      .catch(async () => assert.fail(`${message}: expected at least ${atLeast} spoken line(s), heard ${await spoken()}`));
  };
  return { context, page, problems, phone, viewport, press, spoken, waitSpoken };
}

async function openFromLegacyHome(cell, world, id) {
  const { page, press, viewport } = cell;
  const url = new URL(base); url.searchParams.set('lang', viewport.lang); url.searchParams.set('studioNext', '1');
  await page.goto(url.href);
  await page.locator('[data-studio-home]').waitFor({ state: 'visible' });
  await press(page.locator(`button.studio-v2__door[data-world="${world}"]`));
  await press(page.locator(`[data-studio-activity="${id}"]`));
  await page.locator('[data-studio-phase]').waitFor({ state: 'visible' });
}

/** Oops Button: opening said, then the real cycle, then the finish said. */
async function oopsButton(cell) {
  const { page, press, spoken, waitSpoken } = cell;
  const game = DEFAULT_GAMES.find(entry => entry.id === 'puzzle');
  await page.clock.install({ time: new Date('2026-11-18T12:00:00Z') });
  await openFromLegacyHome(cell, game.world, game.id);
  assert.equal(await page.locator('[data-studio-phase]').getAttribute('data-studio-phase'), 'intro', 'Oops Button opens on its Studio opening');
  await waitSpoken(1, 'Oops Button opening');
  const opening = await spoken();
  // The opening's beats are on screen; Start must stop the rest of that queue.
  const beats = await page.locator('[data-studio-beats] li').allInnerTexts().then(list => list.map(text => text.trim()));
  assert.ok(beats.length > 0, 'Oops Button shows its beats');
  await press(page.locator('[data-studio-start]'));
  await page.locator(`[data-adventure="${game.adventure}"]`).waitFor({ state: 'visible' });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1_000));
  await playCycle(page, game, async locator => { await press(locator); await page.clock.runFor(32); }, []);
  await page.locator('[data-studio-phase="result"]').waitFor({ state: 'visible' });
  const leaked = await page.evaluate(list => window.voiceCheck.spoken.filter(line => line.at !== 'intro' && list.includes(line.text.trim())).map(line => line.text), beats);
  assert.deepEqual(leaked, [], 'Start stops the opening queue: no opening beat is said once play begins');
  const beforeFinish = await spoken();
  await page.clock.runFor(400);
  await waitSpoken(beforeFinish + 1, 'Oops Button finish');
  return { opening, finish: (await spoken()) - beforeFinish };
}

/** Sound Explorer: opening said; each answer is said (wrong then right); the finish is said. */
async function soundExplorer(cell) {
  const { page, press, spoken, waitSpoken } = cell;
  await openFromLegacyHome(cell, 'studio', 'sound-explorer');
  assert.equal(await page.locator('[data-studio-phase]').getAttribute('data-studio-phase'), 'intro', 'Sound Explorer opens on its Studio opening');
  await waitSpoken(1, 'Sound Explorer opening');
  const opening = await spoken();
  await press(page.locator('[data-studio-start]'));
  const root = page.locator('[data-game-shell="sound-explorer"]').first();
  await root.locator('.studio-sound-choices').waitFor({ state: 'visible' });
  let answers = 0;
  for (let round = 0; round < 3; round++) {
    // With Sound on the picture clue is behind its own button (the sound plays first).
    if (!await root.locator('.studio-sound-clue').count()) await press(root.locator('button[aria-expanded="false"]').first());
    const clue = (await root.locator('.studio-sound-clue').innerText()).trim();
    const target = /tiptoe|קצות האצבעות/.test(clue) ? 0 : /metal bell|פעמון מתכת/.test(clue) ? 1 : /lands softly|נוחת ברכות/.test(clue) ? 2 : -1;
    assert.ok(target >= 0, `Sound Explorer round ${round + 1}: the clue names a playable source`);
    const choices = root.locator('.studio-sound-choice');
    let before = await spoken();
    await press(choices.nth((target + 1) % 3));
    await waitSpoken(before + 1, `Sound Explorer round ${round + 1}: a wrong answer is said`);
    before = await spoken();
    await press(choices.nth(target));
    await waitSpoken(before + 1, `Sound Explorer round ${round + 1}: a right answer is said`);
    answers += 2;
    await press(root.locator('.studio-game-button--go:enabled'));
  }
  await page.locator('[data-studio-phase="result"]').waitFor({ state: 'visible' });
  const beforeFinish = await spoken();
  await waitSpoken(beforeFinish + 1, 'Sound Explorer finish');
  return { opening, answers, finish: (await spoken()) - beforeFinish };
}

/** How Things Move: its authored opening is said when the child opens it. */
async function howThingsMove(cell) {
  const { page, spoken, waitSpoken } = cell;
  await openFromLegacyHome(cell, 'playbank', 'crank-works');
  await page.locator('[data-adventure="crank-works"], [data-play-skip]').first().waitFor({ state: 'visible' });
  await waitSpoken(1, 'How Things Move opening');
  return { opening: await spoken() };
}

/** Studio 3.0: a room says its host line on arrival; Back hushes it. */
async function roomEntry(cell) {
  const { page, press, spoken, waitSpoken, viewport } = cell;
  await page.goto(`${base}/?studio3Overlay&lang=${viewport.lang}&months=74`);
  await page.locator('[data-studio3-home]').waitFor({ timeout: 10_000 });
  const before = await spoken();
  await press(page.locator('[data-studio3-portal="trail"]'));
  await page.locator('[data-studio3-room="trail"]').waitFor({ timeout: 10_000 });
  await waitSpoken(before + 1, 'Room entry');
  const cancels = await page.evaluate(() => window.voiceCheck.cancels);
  const back = page.locator('[data-kid-mode-layer][role="dialog"] > header > button:first-child');
  await press(back);
  await page.locator('[data-studio3-home]').waitFor({ timeout: 10_000 });
  assert.ok(await page.evaluate(() => window.voiceCheck.cancels) > cancels, 'Back from the room hushes the voice');
  return { entry: (await spoken()) - before };
}

const CHECKS = [
  ['oops-button', oopsButton, {}],
  ['sound-explorer', soundExplorer, {}],
  ['how-things-move', howThingsMove, {}],
  ['room-entry', roomEntry, { studio3: true }],
];

const browser = await chromium.launch({ headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const results = [], failures = [];
try {
  for (const viewport of VIEWPORTS) for (const [name, run, options] of CHECKS) {
    const cell = await openCell(browser, viewport, options);
    const record = { check: name, viewport: viewport.id, lang: viewport.lang, sound: 'on' };
    try {
      Object.assign(record, await run(cell));
      record.spoken = await cell.page.evaluate(() => window.voiceCheck.spoken);
      assert.ok(record.spoken.every(line => line.lang?.startsWith(viewport.lang === 'he' ? 'he' : 'en')), `${name}: every line is said in the child's language`);
      const errors = cell.problems.filter(problem => problem.startsWith('page error'));
      assert.deepEqual(errors, [], `${name}: no page errors`);
      record.passed = true;
      console.log(`PASS ${name} ${viewport.id}`);
    } catch (error) {
      record.passed = false; record.error = String(error); record.problems = cell.problems;
      record.events = await cell.page.evaluate(() => window.voiceCheck?.events).catch(() => null);
      record.spoken ??= await cell.page.evaluate(() => window.voiceCheck?.spoken).catch(() => null);
      await cell.page.screenshot({ path: path.join(output, `${name}-${viewport.id}-failed.png`) }).catch(() => {});
      failures.push(`${name} ${viewport.id}: ${error instanceof Error ? error.message : String(error)}`);
      console.log(`FAIL ${name} ${viewport.id}: ${error instanceof Error ? error.message : String(error)}`);
    } finally { await cell.context.close(); }
    results.push(record);
  }
} finally {
  await browser.close();
  server.close();
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: !failures.length, scope: 'Sound on; recording speechSynthesis stub; Chromium on the synthetic preview build', results }, null, 2));
}
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
