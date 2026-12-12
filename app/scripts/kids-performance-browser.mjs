/** Actual game components with synthetic records; no cloud writes or private avatars. */
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { RELEASE_VIEWPORTS, DEVICE_VIEWPORTS } from './capture/release-config.mjs';
import { verifyBookPictureRecovery } from './kids-book-browser.mjs';
import { verifyMountedBookIdentity } from './kids-book-identity-browser.mjs';
import { verifyStudioWorldPlates } from './kids-stage-art-browser.mjs';
import { verifyDefaultGameCycles } from './kids-game-cycle-browser.mjs';
import { verifyJosephStory } from './kids-joseph-browser.mjs';
import { verifyStoryCatalogue } from './kids-story-catalogue-browser.mjs';
import { verifyAdditionalActivities } from './kids-additional-activities-browser.mjs';
import { makerStage390Scope, verifyMakerGameCycles } from './kids-maker-cycle-browser.mjs';
const output = path.resolve('output/kids-performance');
await mkdir(output, { recursive: true });
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.aac': 'audio/aac' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('..') || pathname.startsWith('/_proof') || pathname.startsWith('/api')) { res.statusCode = 404; res.end('{}'); return; }
    const root = pathname.startsWith('/visuals/') || pathname.startsWith('/fonts/') || pathname.startsWith('/audio/') ? 'public' : 'dist-studio-preview';
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const games = [
  { id: 'river-rescue', world: 'playbank', chunk: 'RiverRescue', en: 'Canal Quest', he: 'מסע בתעלות' },
  { id: 'feelings-forest', world: 'feelings', chunk: 'FeelingsForest', en: 'Story Theater', he: 'תיאטרון הסיפורים' },
  { id: 'rhythm-garden', world: 'studio', chunk: 'RhythmGarden', en: 'Sound Orbit', he: 'מסלול הצלילים' },
];
const MAKER_CHUNKS = /\/assets\/(?:MendBowl|StitchGarden|PaperBoat|SeasonDial|CrankWorks|WindupRace|ClayTheatre|BottleLab|IceAgeFriend|TinyBuilders|FoxTrail|MakerDesk)\w*-/;
let browser; const results = [];
try {
  browser = await chromium.launch({ headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  for (const width of [375, 1280]) for (const lang of ['en', 'he']) for (const game of games) {
    const context = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 800 }, reducedMotion: 'reduce' }); await context.addInitScript(() => { try { localStorage.setItem('arbor.flags.studio3', '0'); } catch {} }); /* Studio 3.0 is on by default (Guy, 2 Dec); these checks pin the legacy home they were written for */
    await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await context.addInitScript(() => {
      Math.random = () => 0;
      window.qa = { audio: [], captures: 0 };
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { window.qa.captures++; throw new Error('Capture forbidden in fixture'); };
      const original = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function(...args) {
        const node = original.apply(this, args), record = { starts: [], stops: [], ended: false };
        window.qa.audio.push(record);
        node.addEventListener('ended', () => { record.ended = true; });
        const start = node.start.bind(node), stop = node.stop.bind(node);
        node.start = when => { record.starts.push(when); return start(when); };
        node.stop = when => { record.stops.push(when ?? null); return stop(when); };
        return node;
      };
    });
    const page = await context.newPage(), errors = [], brokenArt = [], browserLog = [], chunks = new Set();
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) browserLog.push(message.text()); });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', res => {
      const url = res.url();
      if (url.includes('/assets/')) chunks.add(url);
      if (url.includes('/visuals/') && res.status() >= 400) brokenArt.push(url);
    });
    try {
      // The makers (and their covers and previews) never load on Home, also with the next-games switch on.
      if (game === games[0]) {
        await page.goto(`${base}/?lang=${lang}&studioNext=1`);
        await page.locator('[data-studio-home]').waitFor();
        await page.waitForTimeout(450);
        assert.ok(![...chunks].some(url => MAKER_CHUNKS.test(url)), 'Home does not fetch maker modules');
        await page.goto(`${base}/?lang=${lang}&studioNext=0`);
      }
      // These checks measure the legacy games, so the next-games switch (on by default) is turned off.
      await page.goto(`${base}/?lang=${lang}&studioNext=0`);
      await page.locator('[data-studio-home]').waitFor();
      await page.waitForTimeout(450);
      assert.ok(![...chunks].some(url => /RiverRescue-|RhythmGarden-|FeelingsForest-|SneakFreeze-/.test(url) || MAKER_CHUNKS.test(url)), 'Home does not fetch unrelated game modules');
      await page.locator(`button.studio-v2__door[data-world="${game.world}"]`).click();
      await page.locator('button.studio-v2__activity').filter({ hasText: game[lang] }).click();
      await page.locator('[data-studio-phase="intro"]').waitFor();
      await page.waitForFunction(chunk => performance.getEntriesByType('resource').some(entry => entry.name.includes('/assets/' + chunk + '-')), game.chunk);
      const start = Date.now();
      await page.locator('[data-studio-start]').click();
      await page.locator(`[data-adventure="${game.id}"]`).waitFor();
      const warmPlayMs = Date.now() - start;
      assert.equal(await page.locator(`[data-adventure="${game.id}"]`).getAttribute('dir'), lang === 'he' ? 'rtl' : 'ltr');
      if (game.id === 'river-rescue') {
        const sail = page.getByRole('button', { name: lang === 'he' ? 'יוצאים לשיט' : 'Set sail', exact: true });
        assert.ok(await sail.isDisabled());
        for (const cell of [3, 4, 1, 2]) await page.locator(`button[data-cell="${cell}"]`).click();
        assert.ok(await sail.isEnabled()); await sail.click();
        await page.locator('.river-landscape[data-phase="arrived"]').waitFor();
      } else if (game.id === 'feelings-forest') {
        const choices = page.locator('button[data-feeling]');
        const count = await choices.count();
        for (let index = 0; index < count && await choices.count(); index++) await choices.nth(index).click();
        await page.locator('.forest-choices--support button').first().click();
        await page.locator('.forest-stage[data-phase="outcome"]').waitFor();
      } else {
        await page.getByRole('button', { name: lang === 'he' ? 'להראות את המנגינה' : 'Show the tune', exact: true }).click();
        // Instrument envelopes are 350ms; do not count the independent 70ms UI tap cue.
        const schedule = await page.evaluate(() => window.qa.audio.filter(record => record.starts.length && Math.abs(record.stops[0] - record.starts[0] - .35) < .00001));
        assert.equal(schedule.length, 2, 'Two notes scheduled synchronously: ' + JSON.stringify(await page.evaluate(() => ({ audio: window.qa.audio, hidden: document.visibilityState, mute: document.querySelector('[data-kid-sound]')?.getAttribute('aria-pressed'), quiet: document.querySelector('.adventure-quiet')?.textContent, phase: document.querySelector('.rhythm-stage')?.getAttribute('data-phase'), activated: navigator.userActivation?.hasBeenActive }))));
        assert.ok(Math.abs(schedule[1].starts[0] - schedule[0].starts[0] - .760) < .00001, 'One audio-clock tempo');
        await page.getByRole('button', { name: lang === 'he' ? 'הפסקה' : 'Pause', exact: true }).click();
        assert.ok(await page.evaluate(() => window.qa.audio.filter(record => record.starts.length && Math.abs(record.stops[0] - record.starts[0] - .35) < .00001).every(record => record.ended || record.stops.length >= 2)), 'Pause cancels even future notes');
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      await page.screenshot({ path: path.join(output, `${game.id}-${lang}-${width}.png`), fullPage: true });
      assert.equal(await page.evaluate(() => window.qa.captures), 0);
      assert.deepEqual(errors, []); assert.deepEqual(brokenArt, []); assert.equal(overflow, false, 'No horizontal document overflow');
      results.push({ game: game.id, lang, width, warmPlayMs, passed: true, overflow, pageErrors: errors, brokenArt });
    } catch (error) {
      await page.screenshot({ path: path.join(output, `failed-${game.id}-${lang}-${width}.png`), fullPage: true }).catch(() => {});
      const details = { game: game.id, lang, width, error: String(error), pageErrors: errors, browserLog, body: await page.locator('body').innerText().catch(() => '') };
      console.error(JSON.stringify(details, null, 2));
      await writeFile(path.join(output, 'failure.json'), JSON.stringify(details, null, 2));
      throw error;
    } finally { await context.close(); }
  }
  // Sneak's positioned layers need a definite height in an auto-height host.
  // Exercise the actual preview, reproduce the old percentage chain in an
  // isolated negative control, then check the live scene after a resize.
  const sneakCells = [...RELEASE_VIEWPORTS, ...DEVICE_VIEWPORTS.filter(cell => cell.id.startsWith('landscape-'))];
  for (const { id, w: width, h: height, lang } of sneakCells) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }); await context.addInitScript(() => { try { localStorage.setItem('arbor.flags.studio3', '0'); } catch {} }); /* Studio 3.0 is on by default (Guy, 2 Dec); these checks pin the legacy home they were written for */
    await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await context.addInitScript(() => {
      localStorage.setItem('arbor.flags.sneakFreeze', '1');
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(`${base}/?lang=${lang}`);
      await page.locator('button.studio-v2__door[data-world="playbank"]').click();
      await page.locator('button.studio-v2__activity').filter({ hasText: lang === 'he' ? 'דג מלוח' : 'Sneak & Freeze' }).click();
      await page.locator('[data-studio-start]').click();
      const stage = page.locator('[data-sneak-stage]');
      await stage.waitFor({ state: 'visible' });
      await page.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; });
      await page.waitForFunction(() => {
        const field = document.querySelector('[data-sneak-stage]')?.getBoundingClientRect();
        const bar = document.querySelector('.review-bar')?.getBoundingClientRect();
        return field && bar && field.width > 200 && field.height > 200
          && field.top >= bar.bottom - 1 && Math.abs(field.bottom - innerHeight) <= 2;
      });
      const box = await stage.boundingBox();
      assert.ok(box && box.width > 200 && box.height > 200, 'Sneak owns a usable playfield');
      assert.ok(box.x >= -1 && box.x + box.width <= width + 1, 'Field stays inside the viewport width');
      assert.ok(box.y + box.height <= height + 2, 'Field fits below the actual review header');
      const oldHeight = await page.evaluate(() => {
        const source = document.querySelector('.studio-game-view--full');
        const host = document.createElement('div');
        host.style.cssText = `position:absolute;left:0;top:0;width:${source.getBoundingClientRect().width}px;height:auto;visibility:hidden;pointer-events:none`;
        const clone = source.cloneNode(true);
        clone.style.setProperty('block-size', '100%', 'important');
        clone.style.setProperty('height', '100%', 'important');
        host.append(clone); document.body.append(host);
        const measured = clone.querySelector('[data-sneak-stage]').getBoundingClientRect().height;
        host.remove(); return measured;
      });
      assert.equal(oldHeight, 0, 'The old percentage chain reproduces the empty embedded scene');
      await stage.focus();
      await page.keyboard.down('Space');
      await page.waitForFunction(() => document.querySelector('[data-sneak-stage]')?.getAttribute('aria-pressed') === 'true');
      assert.equal(await stage.getAttribute('aria-pressed'), 'true', 'Holding the real field reaches the game');
      await page.keyboard.up('Space');
      await page.waitForFunction(() => document.querySelector('[data-sneak-stage]')?.getAttribute('aria-pressed') === 'false');
      assert.equal(await stage.getAttribute('aria-pressed'), 'false', 'Letting go freezes the hero');
      await page.screenshot({ path: path.join(output, `sneak-${id}.png`), fullPage: true });
      await page.setViewportSize({ width, height: height + 80 });
      await page.waitForFunction(previousHeight => {
        const field = document.querySelector('[data-sneak-stage]')?.getBoundingClientRect();
        return field && field.height > previousHeight && Math.abs(field.bottom - innerHeight) <= 2;
      }, box.height);
      const resized = await stage.boundingBox();
      assert.ok(resized && resized.height > box.height, 'Viewport resize grows the actual scene');
      assert.deepEqual(errors, []);
      results.push({ game: 'sneak', viewport: id, passed: true, oldHeight, fieldHeight: box.height, resizedHeight: resized.height, pageErrors: errors });
    } catch (error) {
      await page.screenshot({ path: path.join(output, `failed-sneak-${id}.png`), fullPage: true }).catch(() => {});
      throw error;
    } finally { await context.close(); }
  }
  // These suites own separate contexts and evidence folders. Preserve both
  // results when either fails, so one playthrough cannot hide reader evidence.
  const stage390 = makerStage390Scope();
  const completeFlows = await Promise.allSettled([
    verifyStudioWorldPlates({ browser, base, output }),
    verifyBookPictureRecovery({ browser, base, output }),
    verifyMountedBookIdentity({ browser, base, output }),
    verifyDefaultGameCycles({ browser, base, output }),
    verifyJosephStory({ browser, base, output }),
    verifyStoryCatalogue({ browser, base, output }),
    verifyAdditionalActivities({ browser, base, output }),
    verifyMakerGameCycles({ browser, base, output }),
    verifyMakerGameCycles({ browser, base, output, ...stage390, evidenceSubdirectory: 'maker-stage-390' }),
  ]);
  const failures = [];
  for (const flow of completeFlows) {
    if (flow.status === 'fulfilled') results.push(...flow.value);
    else failures.push(flow.reason);
  }
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ fixture: 'synthetic-preview; actual game and book components and assets', passed: failures.length === 0, results, failures: failures.map(error => String(error)) }, null, 2));
  if (failures.length) throw new AggregateError(failures, 'Complete game and story verification failed');
  console.log(JSON.stringify({ passed: true, cases: results.length, results }, null, 2));
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
