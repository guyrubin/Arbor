#!/usr/bin/env node
/**
 * B-GA-34 rehearsal. Follow the visible shell from Now to Atlas, Today and
 * Week, never deep-linking between them. Use the local seed and mock server
 * from v16-parent-browser.mjs with ARBOR_ENV=local. Run from app/ with
 * BASE_URL=http://localhost:3000 node scripts/v16-continuity-browser.mjs
 * Synthetic, unsigned Chromium evidence only. No production mode.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkClosedAndReplay } from './v16-practice-replay.mjs';
import { practiceOutcome } from './capture/practice-states.mjs';
import { RELEASE_VIEWPORTS } from './capture/release-config.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/);
async function local(path) {
  const response = await fetch(base + path, { redirect: 'error' });
  assert(response.ok, 'Missing local sandbox fixture');
  return response.json();
}
assert.equal((await local('/api/health')).env, 'local');
const bundle = await local('/sandbox/demo-family.json');
assert(bundle.parent.demo && bundle.child.demo);
const out = resolve(process.env.OUT ?? 'sweeps/v16-continuity');
await mkdir(out, { recursive: true });
const mobile = RELEASE_VIEWPORTS.find(v => v.id === 'mobile-en');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--disable-dev-shm-usage'],
});
const report = { chromium: browser.version(), reducedMotion: 'reduce', results: [] };

async function journey(context, cell) {
  const { lang } = cell;
  const he = lang === 'he';
  const { child, siblings } = bundle.locales[lang];
  assert(child.demo && siblings[0].child.demo);
  const key = 'arbor.actionLoops.' + child.id;
  const query = 'zxqvcontinuity849';
  const problems = [];
  await context.routeWebSocket(() => true, () => {});
  await context.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.url().includes(query) || req.postData()?.includes(query)) problems.push('search leaked');
    if (url.origin !== base) return route.abort();
    if (req.method() === 'POST' && /^\/api\/(chat|tts|voice|live)(\/|$)/.test(url.pathname)) {
      problems.push('unexpected conversation or voice request');
      return route.abort();
    }
    return route.continue();
  });
  await checkClosedAndReplay(context, base, lang, bundle);
  await context.addInitScript(({ lang, id }) => {
    localStorage.setItem('arbor.uiLang', lang);
    localStorage.setItem('arbor.aiLang', lang);
    if (!localStorage.getItem('arbor.demoFamily.seeded')) localStorage.setItem('arbor.actionPlans.' + id, '[]');
    window.mediaAttempts = 0;
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
      window.mediaAttempts++;
      throw new DOMException('Sandbox denies media', 'NotAllowedError');
    };
  }, { lang, id: child.id });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', () => problems.push('page error'));
  page.on('console', msg => { if (msg.type() === 'error') problems.push('console error'); });
  const byId = id => page.getByTestId(id);
  const home = id => page.locator('button[data-home="' + id + '"]:visible');
  const switchView = async name => {
    if (cell.viewport.width === mobile.w) await byId('strip-place').click();
    await byId('secondary-sibling-nav').getByRole('tab', { name }).click();
  };
  const week = () => switchView(he ? /^שבוע/ : /^Week/);
  const today = () => switchView(he ? /^היום/ : /^Today/);
  const ledger = () => page.evaluate(key => localStorage.getItem(key), key);
  const count = async () => {
    const text = (await page.locator('[data-place=care] .wk14-tile-n').innerText()).trim();
    assert.match(text, /^\d+$/);
    return Number(text);
  };
  const audit = async (name, root, active) => {
    await root.waitFor({ state: 'visible' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    // PLAT-5 retains finite fades under reduced motion. Wait for their
    // actual end so screenshots cannot pass on a half-transparent shell.
    await root.evaluate(el => new Promise((done, reject) => {
      const deadline = performance.now() + 2000;
      function settled() {
        for (let node = el; node; node = node.parentElement) {
          if (Number(getComputedStyle(node).opacity) < 1) {
            if (performance.now() >= deadline) return reject(new Error('Shell stayed translucent'));
            return requestAnimationFrame(settled);
          }
        }
        done();
      }
      settled();
    }));
    await page.screenshot({ path: resolve(out, cell.id + '-' + name + '.png') });
    const frame = await root.evaluate((el, childId) => {
      const html = document.documentElement;
      const visible = node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible';
      const buttons = [...document.querySelectorAll('button[data-home]:not([data-home=care])')].filter(visible);
      const broken = [...document.images].filter(img => visible(img) && (!img.complete || !img.naturalWidth));
      return {
        lang: html.lang, dir: html.dir, direction: getComputedStyle(el).direction,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        continuousMotion: el.getAnimations({ subtree: true }).filter(a =>
          a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length,
        child: localStorage.getItem('arbor.activeChildId') === childId,
        overflow: [html, el].some(box => box.scrollWidth > box.clientWidth + 1),
        icons: buttons.map(b => b.querySelector('svg')?.dataset.placeIcon),
        current: buttons.filter(b => b.getAttribute('aria-current') === 'page').map(b => b.dataset.home),
        usable: buttons.every(b => b.innerText.trim() && b.offsetHeight >= 44 && b.offsetWidth >= 44),
        broken: broken.length, media: window.mediaAttempts,
      };
    }, child.id);
    const dir = he ? 'rtl' : 'ltr';
    assert.deepEqual(frame, {
      lang, dir, direction: dir, reduced: true, continuousMotion: 0, child: true, overflow: false,
      icons: ['now', 'family', 'child', 'together', 'foryou'], current: [active],
      usable: true, broken: 0, media: 0,
    }, name);
    // The open conversation takes the launcher's place.
    assert.equal(await byId('arbor-line').count(), name === 'ask' ? 0 : 1);
    assert(!decodeURIComponent(page.url()).includes(query));
    assert.deepEqual(problems, []);
    cell.checked.push(name);
  };

  await page.goto(base + '/?capturePractice=1#/overview', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await byId('practice-card').waitFor();
  await week();
  await byId('week-glance').waitFor();
  cell.practiceDaysBefore = await count();
  const original = await ledger();
  const siblingKey = 'arbor.actionLoops.' + siblings[0].child.id;
  const siblingLedger = () => page.evaluate(k => localStorage.getItem(k), siblingKey);
  const other = await siblingLedger();
  await home('learn').click();
  await byId('foryou-view-atlas').click();
  await byId('atlas-lens-child').click();
  const atlas = byId('knowledge-atlas');
  await byId('atlas-node-area-talking').waitFor();
  await audit('atlas', atlas, 'learn');
  await byId('atlas-search').fill(query);
  await byId('atlas-search-none').waitFor();
  await audit('empty', atlas, 'learn');
  await byId('atlas-search').press('Escape');
  for (const id of ['atlas-node-area-talking', 'atlas-region-area-talking.language',
    'atlas-concept-reading-aloud', 'atlas-try']) await byId(id).click();

  // The editable question must contain exactly the public reading topic.
  const add = byId('atlas-add-today');
  await add.waitFor();
  await byId('atlas-ask-read').click();
  const panel = page.locator('.companion-conversation:not([hidden])');
  const draft = panel.getByTestId('companion-composer').locator('textarea');
  await draft.waitFor();
  assert.equal(await panel.getByTestId('about-chip').getAttribute('data-object'), 'learn.reading-aloud');
  const title = await panel.locator('.about-chip-t').innerText();
  assert.match(title, he ? /הקראה בקול/ : /reading aloud/);
  const question = he ? 'קראתי את „' + title + '”. איך זה יכול להתאים לימים שלנו?' : 'I read “' + title + '”. How could it fit our days?';
  assert(await draft.isEditable());
  assert(await draft.inputValue() === question, 'Unexpected text in topic-only draft');
  await audit('ask', panel, 'learn');
  await panel.getByTestId('about-chip-remove').click();
  await panel.getByTestId('about-chip').waitFor({ state: 'hidden' });
  await draft.fill('');
  await panel.locator('.companion-conversation-heading > button').last().click();
  await panel.waitFor({ state: 'hidden' });
  await byId('arbor-line').waitFor();
  assert(await ledger() === original, 'Preview or Ask wrote a step');

  // Reject one local write. Hold the retry behind a Web Lock and verify
  // the pending lifecycle without sleeps, component mocks or real accounts.
  await page.evaluate(key => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) {
        Storage.prototype.setItem = set;
        throw new DOMException('Synthetic rejection', 'QuotaExceededError');
      }
      return set.call(this, k, v);
    };
  }, key);
  const holdLedger = () => page.evaluate(key => new Promise(held => {
    navigator.locks.request(key, () => new Promise(release => {
      window.releaseLedger = release;
      held();
    }));
  }), key);
  const phone = cell.viewport.width === mobile.w;
  const activate = async button => {
    if (phone) return button.tap();
    await button.focus();
    await page.keyboard.press('Enter');
  };
  // Delay the failure by a real render. A disabled button loses keyboard
  // focus in Chromium, which synchronous rejection can mask.
  await holdLedger();
  try {
    await activate(add);
    await page.locator('[data-testid=atlas-add-today]:disabled').waitFor();
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
  } finally {
    await page.evaluate(() => window.releaseLedger());
  }
  await page.locator('[data-testid=atlas-save-status].atl-note').waitFor();
  assert(await ledger() === original, 'Failed write changed the ledger');
  await audit('offline', atlas, 'learn');
  const status = byId('atlas-save-status');
  assert.match(await status.innerText(), he ? /אין חיבור לאינטרנט/ : /offline/);
  assert.equal(await add.getAttribute('aria-describedby'), await status.getAttribute('id'));
  cell.retryFocused = await add.evaluate(el => document.activeElement === el);
  if (!phone) assert(cell.retryFocused, 'Retry lost keyboard focus after rejection');
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine);
  await audit('error', atlas, 'learn');
  assert.doesNotMatch(await status.innerText(), he ? /אין חיבור לאינטרנט/ : /offline/);
  assert(await ledger() === original, 'Reconnection silently retried the save');
  await holdLedger();
  try {
    if (phone) await add.tap();
    else await page.keyboard.press('Enter');
    await page.locator('[data-testid=atlas-add-today]:disabled').waitFor();
    assert.equal(await byId('atlas-actions').getAttribute('aria-busy'), 'true');
    assert(await ledger() === original, 'Premature persistence');
    assert.equal(await byId('atlas-view-today').count(), 0);
    await audit('pending', atlas, 'learn');
  } finally {
    await page.evaluate(() => window.releaseLedger());
  }
  const receipt = byId('atlas-save-status').filter({ hasText: he ? 'נוסף להיום' : 'Added to today' });
  await receipt.waitFor();
  assert.equal(await page.evaluate(() => window.mediaAttempts), 0);
  const saved = await ledger();
  const rows = JSON.parse(saved).filter(row => row.source === 'learn-read' && row.status === 'accepted');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].learnCardId, 'reading-aloud');
  const label = atlas.locator('.atl-idea .atl-eyebrow');
  const activeLabel = he ? /הצעד הנוכחי/ : /current step/i;
  assert.match(await label.innerText(), activeLabel);
  assert.equal(await receipt.getAttribute('data-state'), 'ack');
  if (!phone) assert(await byId('atlas-view-today').evaluate(el => el === document.activeElement), 'Missing View Today focus');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await receipt.waitFor();
  assert.equal(await receipt.count(), 1);
  assert.match(await label.innerText(), activeLabel);
  assert.equal(await add.count(), 0);
  // Bring the receipt itself above the phone dock for the evidence frame.
  await receipt.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await audit('reloaded', atlas, 'learn');
  await activate(byId('atlas-view-today'));
  const step = page.locator('[data-module=now-step]');
  await step.waitFor();
  assert(await page.locator('h2.now-plan-title').innerText() === rows[0].recommendation, 'Today shows a different idea');
  await audit('today', step, 'now');
  await week();
  await audit('week', byId('week-glance'), 'now');
  cell.practiceDaysAfter = await count();
  assert.equal(cell.practiceDaysAfter, cell.practiceDaysBefore, 'Choosing a read counted as a completed practice day');
  await today();
  await step.waitFor();
  assert.equal(await page.evaluate(practiceOutcome), null);
  assert(await ledger() === saved, 'Navigation changed the saved step');
  await audit('return', step, 'now');
  assert(await siblingLedger() === other, 'Sibling ledger changed');
  cell.passed = true;
}

try {
  for (const lang of ['en', 'he']) {
    for (const viewport of [{ width: mobile.w, height: mobile.h }, { width: 1440, height: 900 }]) {
      const cell = { id: lang + '-' + viewport.width, lang, viewport, checked: [], passed: false };
      report.results.push(cell);
      const context = await browser.newContext({
        viewport, locale: lang === 'he' ? 'he-IL' : 'en-GB', timezoneId: 'Asia/Jerusalem',
        reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: viewport.width === mobile.w,
      });
      try {
        await journey(context, cell);
        console.log(cell.id, 'PASS');
      } catch (error) {
        process.exitCode = 1;
        console.error(cell.id, error);
        await context.pages()[0]?.screenshot({ path: resolve(out, cell.id + '-failure.png') }).catch(() => {});
      } finally {
        await context.close();
        await writeFile(resolve(out, 'results.json'), JSON.stringify(report, null, 2) + '\n');
      }
    }
  }
} finally {
  await browser.close();
}
