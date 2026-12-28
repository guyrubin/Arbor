#!/usr/bin/env node
/**
 * V16 parent journeys in a fresh Chromium context, using the local synthetic
 * family and mock provider only. No account, external requests or model calls.
 *
 * From app/: npm run seed:demo -- --apply --target sandbox
 * DISABLE_HMR=true MODEL_PROVIDER=mock MEMORY_ADAPTER=local ENABLE_LOCAL_MEMORY_ADAPTER=true REQUIRE_AUTH=false npm run dev
 * BASE_URL=http://localhost:3000 node scripts/v16-parent-browser.mjs
 *
 * Optional OUT, CHROMIUM_EXECUTABLE_PATH. V16_CASES=today,week,atlas,mapping,handoff,reflow
 * and V16_LANGS=en select a diagnostic subset. The default runs both locales.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { practiceClockScript, practiceLayout, practiceOutcome } from './capture/practice-states.mjs';
import { atlasOpening, atlasOpeningFailures } from './capture/atlas-opening.mjs';
import { launcher as askLauncher, openLine } from './lib/ask-line.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, 'local sandbox required');
const local = async path => {
  const response = await fetch(base + path, { redirect: 'error' });
  assert(response.ok, 'missing local sandbox ' + path);
  return response.json();
};
assert.equal((await local('/api/health')).env, 'local');
const bundle = await local('/sandbox/demo-family.json');
assert(bundle.parent?.demo && bundle.child?.demo && bundle.siblings[0]?.child?.demo, 'seed the sandbox demo family');
const out = resolve(process.env.OUT ?? 'output/v16-parent');
await mkdir(out, { recursive: true });

const viewports = [[390, 846], [390, 664], [375, 812], [1024, 768], [1280, 800], [1440, 900]];
const atlas = 'masterclasses?view=atlas';
const read = atlas + '&lens=child&d=area-talking&f=area-talking.language&c=reading-aloud&step=do';
const results = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--disable-dev-shm-usage'] });
try {
  for (const lang of (process.env.V16_LANGS ?? 'en,he').split(',')) {
    assert(['en', 'he'].includes(lang));
    const fixture = bundle.locales[lang];
    const { id: childId } = fixture.child;
    const context = await browser.newContext({
      timezoneId: 'Asia/Jerusalem', reducedMotion: 'reduce', serviceWorkers: 'block',
      viewport: { width: 390, height: 846 }, locale: lang === 'he' ? 'he-IL' : 'en-GB',
    });
    try {
      await context.routeWebSocket(() => true, () => {});
      await context.route('**/*', route =>
        new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      await context.addInitScript({ content: practiceClockScript(bundle) });
      await context.addInitScript(({ locale, child }) => {
        localStorage.setItem('arbor.uiLang', locale);
        localStorage.setItem('arbor.aiLang', locale);
        // Same empty plan as preparePracticePlan, before the sandbox picks its
        // initial lead. The ordinary hydrator still owns profiles and history.
        if (!localStorage.getItem('arbor.demoFamily.seeded')) localStorage.setItem('arbor.actionPlans.' + child, '[]');
        window.micAttempts = 0;
        if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
          window.micAttempts++;
          throw new DOMException('Synthetic runs do not grant media access', 'NotAllowedError');
        };
      }, { locale: lang, child: childId });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      const errors = [];
      let sends = 0;
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 100)); });
      page.on('request', r => { if (/\/api\/(chat|tts|voice|live)(\/|\?|$)/.test(r.url()) && r.method() === 'POST') sends++; });
      const byId = id => page.getByTestId(id);
      const visible = locator => locator.waitFor({ state: 'visible', timeout: 20000 });
      const hidden = locator => locator.waitFor({ state: 'hidden' });
      const ready = () => page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const at = async (route, id) => {
        await page.goto(base + '/?capturePractice=1#/' + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await visible(byId(id));
        await ready();
      };
      const size = async (width, height) => {
        await page.setViewportSize({ width, height });
        await ready();
      };
      const focused = async locator => {
        await locator.evaluate(el => new Promise((resolve, reject) => {
          const until = performance.now() + 2000;
          function test() {
            if (document.activeElement === el) return resolve();
            if (performance.now() > until) {
              const { dataset, id, tagName } = document.activeElement;
              return reject(new Error('focus did not return to ' + el.dataset.testid + ' from ' + (dataset.testid || id || tagName)));
            }
            requestAnimationFrame(test);
          }
          test();
        }));
      };
      const shot = async name => {
        await ready();
        const { width, height } = page.viewportSize();
        await page.screenshot({ path: resolve(out, [lang, width + 'x' + height, name].join('-') + '.png') });
      };
      const runs = (process.env.V16_CASES ?? 'today,week,atlas,mapping,handoff,reflow').split(',');
      const run = async (name, fn) => {
        if (!runs.includes(name)) return;
        const entry = { lang, name, passed: false };
        results.push(entry);
        try {
          await fn();
          assert.deepEqual(errors.splice(0), [], 'browser errors');
          entry.passed = true;
        } catch (e) {
          entry.error = e.message;
          entry.browserErrors = errors.splice(0);
          await shot(name + '-failure').catch(() => {});
          console.error(e);
          process.exitCode = 1;
        }
        console.log(lang, name, entry.passed ? 'PASS' : 'FAIL');
        await writeFile(resolve(out, 'results.json'), JSON.stringify(results, null, 2));
      };
      const checkFrame = async root => {
        assert.equal(await page.locator('html').getAttribute('dir'), lang === 'he' ? 'rtl' : 'ltr');
        assert.equal(await page.locator('html').getAttribute('lang'), lang);
        assert.equal(await byId('arbor-line').count(), 1);
        assert.deepEqual(await root.evaluate(el => {
          const failures = [];
          for (const box of [document.documentElement, el.closest('main'), el]) {
            if (box.scrollWidth > box.clientWidth + 1) failures.push('overflow in ' + box.tagName);
          }
          for (const node of el.querySelectorAll('button,a[href],summary,input[type=search]')) {
            const rect = node.getBoundingClientRect();
            if (!rect.height || !rect.width) continue;
            const key = node.dataset.testid ?? node.tagName;
            if (rect.left < -1 || rect.right > innerWidth + 1) failures.push('outside viewport ' + key);
            if (rect.width < 43.9 || rect.height < 43.9) failures.push('small target ' + key + ' ' + rect.width + '×' + rect.height);
          }
          return failures;
        }), []);
      };
      const checkLayouts = async (name, id, validate) => {
        const root = byId(id);
        const failures = [];
        for (const [width, height] of viewports) {
          await size(width, height);
          await visible(root);
          await shot(name);
          try {
            await checkFrame(root);
            await validate(root, width, height);
          } catch (e) { failures.push(width + '×' + height + ' ' + e.message); }
        }
        await size(390, 846);
        assert.deepEqual(failures, []);
      };
      const switchChild = async (index, id) => {
        await page.locator('[data-testid="account-menu-trigger"]:visible').click();
        await byId('switcher-list').getByRole('option').nth(index).click();
        await page.waitForFunction(id => localStorage.getItem('arbor.activeChildId') === id, id);
        await ready();
      };
      const count = async () => Number(await page.locator('[data-place=care] .wk14-tile-n').innerText());
      const measure = async () => {
        await at('weekly', 'week-glance');
        return count();
      };
      const ledger = () => page.evaluate(id => localStorage.getItem('arbor.actionLoops.' + id), childId);
      // Reject exactly the next write to the sandbox ledger. All chooser,
      // comparison, retry and receipt logic continues through the application.
      const rejectNextWrite = () => page.evaluate(id => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'arbor.actionLoops.' + id) {
            Storage.prototype.setItem = set;
            throw new DOMException('Synthetic storage rejection', 'QuotaExceededError');
          }
          return set.call(this, key, value);
        };
      }, childId);
      const card = byId('practice-card');
      const checkCard = async () => {
        assert.deepEqual(await card.evaluate(practiceLayout), { instruction: true, example: true, order: true, primary: true });
      };

      await at('overview', 'practice-card');
      assert.equal(await page.evaluate(() => localStorage.getItem('arbor.activeChildId')), childId);
      await run('today', async () => {
        await checkLayouts('today', 'practice-card', async (_, width) => {
          await checkCard();
          if (width < 1024) return;
          // One sun: the place scene follows the hour, and the day's facts read as one line on it.
          const scene = page.locator('[data-testid="now-scene"]');
          assert.match(await scene.getAttribute('data-scene') ?? '', /^now-(morning|midday|afternoon|evening)$/);
          await visible(scene.locator('[data-testid="now-day-line"]'));
        });
        const before = await measure();
        const original = await ledger();
        await at('overview', 'practice-try');
        await byId('practice-details').locator('summary').click();
        await checkCard();
        await byId('practice-details').locator('summary').click();
        const calls = sends;
        await byId('practice-try').press('Enter');
        await visible(byId('practice-guide'));
        await shot('guide');
        await page.keyboard.press('Escape');
        await hidden(byId('practice-guide'));
        await focused(byId('practice-try'));
        assert.equal(sends, calls);
        assert.equal(await page.evaluate(() => window.micAttempts), 0);
        assert.equal(await ledger(), original);
        const tried = card.locator('[data-answer="did"]');
        await rejectNextWrite();
        await tried.click();
        await visible(byId('practice-save-error'));
        assert.equal(await tried.getAttribute('aria-pressed'), 'true');
        assert.equal(await byId('practice-receipt').count(), 0);
        assert.equal(await ledger(), original);
        await shot('practice-retry');
        for (const answer of ['did', 'not_today']) {
          // Hold a real sandbox write lock so the unacknowledged state can be
          // tested without faking timers or reaching into component state.
          await page.evaluate(id => new Promise(resolve => {
            navigator.locks.request('arbor.actionLoops.' + id, () => new Promise(release => {
              window.releasePracticeLock = release;
              resolve();
            }));
          }), childId);
          try {
            await card.locator('[data-answer="' + answer + '"]').click();
            await visible(byId('practice-saving'));
            assert.equal(await card.locator('[data-answer]:enabled').count(), 0);
            assert.equal(await byId('practice-receipt').count(), 0);
            assert.equal(await page.evaluate(practiceOutcome), null);
          } finally {
            await page.evaluate(() => window.releasePracticeLock());
          }
          await visible(byId('practice-receipt'));
          assert.equal(await page.evaluate(practiceOutcome), answer);
          await shot('receipt-' + answer);
          assert.equal(await measure(), before + Number(answer === 'did'));
          await at('overview', 'practice-undo');
          await byId('practice-undo').click();
          await visible(byId('practice-answers'));
          assert.equal(await page.evaluate(practiceOutcome), null);
          assert.equal(await measure(), before);
          await at('overview', 'practice-try');
        }
        await byId('practice-try').click();
        await visible(byId('practice-guide'));
        await switchChild(1, fixture.siblings[0].child.id);
        await hidden(byId('practice-guide'));
        await switchChild(0, childId);
        await visible(byId('practice-try'));
        await hidden(byId('practice-guide'));
      });
      await run('week', async () => {
        await at('weekly', 'week-glance');
        const need = kind => page.locator('[data-testid=week-need][data-kind="' + kind + '"]');
        const act = kind => need(kind).getByTestId('week-need-act');
        const dates = () => page.evaluate(() => JSON.parse(localStorage.getItem('arbor.householdPlanDates.@household')));
        await visible(need('change'));
        await visible(need('notes'));
        await checkLayouts('week', 'week-glance', async root => {
          assert(await root.evaluate(el => {
            const needs = el.querySelector('[data-testid=week-needs]');
            return !!(needs.compareDocumentPosition(el.querySelector('[data-testid=week-brief]')) & Node.DOCUMENT_POSITION_FOLLOWING);
          }));
        });
        const original = await dates();
        const originalDate = original.find(d => d.pendingChange);
        assert(originalDate);
        const row = async () => (await dates()).find(d => d.id === originalDate.id);
        await act('change').press('Enter');
        const detail = byId('week-change-detail');
        await visible(detail);
        assert((await detail.innerText()).includes(originalDate.pendingChange.time));
        await shot('change');
        await page.keyboard.press('Escape');
        await hidden(detail);
        await focused(act('change'));
        assert.deepEqual(await dates(), original);
        await act('change').click();
        for (const w of [1023, 1024, 1440]) {
          await size(w, 800);
          await visible(detail);
          assert.equal(await byId('week-apply-change').count(), 1);
          await checkFrame(detail);
        }
        await shot('change');
        await byId('week-apply-change').click();
        await visible(byId('week-undo'));
        assert.equal((await row()).time, originalDate.pendingChange.time);
        assert((await byId('week-coming').innerText()).includes(originalDate.pendingChange.time));
        await byId('week-undo').click();
        await visible(need('change'));
        assert.equal((await row()).time, originalDate.time);
        await size(390, 846);
        assert((await need('notes').innerText()).includes(fixture.child.name.split(' ')[0]));
        await act('notes').click();
        await visible(byId('week-notes'));
        assert.equal(await byId('profile-about').getByRole('heading', { level: 1 }).count(), 1);
        assert.equal(await byId('profile-about').locator('#about-title').count(), 1);
        await focused(byId('week-notes').getByRole('heading', { level: 1 }));
        assert(page.url().endsWith('#/profile?section=pending'));
        await byId('week-notes-back').click();
        await visible(byId('week-glance'));
        await focused(byId('week-need-act').first());
      });
      await run('atlas', async () => {
        await at(atlas, 'atlas-figure');
        const root = byId('knowledge-atlas');
        await checkLayouts('atlas', 'knowledge-atlas', async (root, w, h) => {
          const opening = await root.evaluate(atlasOpening);
          assert.deepEqual(atlasOpeningFailures(opening, w === 390 && h === 846), []);
        });
        const topic = byId('atlas-node-area-talking');
        const catalogue = byId('atlas-catalogue-area-talking');
        const result = byId('atlas-result-area-talking');
        const input = byId('atlas-search');
        for (const width of [390, 1440]) {
          await size(width, width === 390 ? 846 : 900);
          for (const lens of ['family', 'child']) {
            await byId('atlas-lens-' + lens).click();
            await visible(byId(lens === 'child' ? 'atlas-node-area-talking' : 'atlas-node-caregiver'));
            assert.equal(await root.getAttribute('data-lens'), lens);
            assert.equal(await byId('atlas-figure').count(), 0);
            const ids = await root.locator('.atl-tiles a').evaluateAll(nodes => nodes.map(n => n.dataset.testid.slice('atlas-node-'.length)));
            const known = lens === 'family' ? ['caregiver', 'responsive', 'daily', 'dynamics', 'media'] :
              ['talking', 'moving', 'hands', 'thinking', 'playing', 'feelings', 'body', 'family'].map(id => 'area-' + id);
            assert.deepEqual(ids, known);
            await checkFrame(root);
            await shot('atlas-' + lens);
          }
          await topic.click();
          await visible(byId('atlas-domain'));
          const target = page.url();
          await page.goBack();
          await focused(topic);
          await byId('atlas-all-topics').click();
          await catalogue.scrollIntoViewIfNeeded();
          const before = await page.locator('main').evaluate(el => el.scrollTop);
          await catalogue.click();
          await visible(byId('atlas-domain'));
          assert.equal(page.url(), target);
          await page.goBack();
          await focused(catalogue);
          assert(Math.abs(await page.locator('main').evaluate(el => el.scrollTop) - before) <= 2, 'catalogue scroll not restored: ' + before + ' -> ' + await page.locator('main').evaluate(el => el.scrollTop + '/' + el.scrollHeight));
          await page.keyboard.press('Escape');
          await hidden(catalogue);
          const query = lang === 'he' ? 'דיבור' : 'Talking';
          await input.fill(query);
          await visible(result);
          assert(!decodeURIComponent(page.url()).includes(query));
          await input.press('Enter');
          await visible(byId('atlas-domain'));
          assert.equal(page.url(), target);
          await page.keyboard.press('Escape');
          await focused(result);
          assert.equal(await input.inputValue(), query);
          await page.keyboard.press('Escape');
          await visible(topic);
        }
        const path = [topic, byId('atlas-region-area-talking.language'), byId('atlas-concept-reading-aloud'), byId('atlas-try')];
        for (let index = 0; index < path.length; index++) {
          await path[index].click();
          await visible(page.locator('[data-testid="knowledge-atlas"][data-level="' + (index + 2) + '"]'));
        }
        for (const opener of path.reverse()) {
          await page.goBack();
          await focused(opener);
        }
        await at(read.replace('reading-aloud', 'withdrawn-demo-read'), 'atlas-withdrawn');
        assert.equal(await byId('atlas-add-today').count(), 0);
      });
      await run('mapping', async () => {
        await size(390, 846);
        const before = await ledger();
        const calls = sends;
        await at(read, 'atlas-apply');
        await visible(byId('atlas-open-practice'));
        assert.equal(await ledger(), before);
        assert.equal(sends, calls);
        await byId('atlas-open-practice').click();
        await visible(byId('practice-guide'));
        assert.equal(await ledger(), before);
        await page.goBack();
        await focused(byId('atlas-open-practice'));
      });
      await run('handoff', async () => {
        await size(390, 846);
        await at(read, 'atlas-apply');
        const add = byId('atlas-add-today');
        const applied = byId('atlas-view-today');
        const state = byId('atlas-save-status');
        const planned = async () => JSON.parse(await ledger()).filter(row => row.source === 'learn-read' && row.status === 'accepted');
        await add.click();
        await visible(applied);
        assert.equal((await planned()).length, 1);
        assert.equal((await planned())[0].learnCardId, 'reading-aloud');
        const saved = await ledger();
        await at(read.replace('reading-aloud', 'questions-that-open'), 'atlas-add-today');
        await add.click();
        await focused(byId('atlas-keep-current'));
        await shot('compare');
        await page.keyboard.press('Escape');
        await hidden(byId('atlas-replace-today'));
        assert.equal(await ledger(), saved);
        await size(1440, 900);
        await add.click();
        const replace = byId('atlas-replace-today');
        await visible(replace);
        await rejectNextWrite();
        await replace.click();
        await visible(page.locator('[data-testid="atlas-save-status"].atl-note'));
        assert((await state.innerText()).length > 0);
        assert.equal(await ledger(), saved);
        await shot('save-failed');
        await replace.click();
        await hidden(replace);
        await visible(applied);
        assert.equal((await planned()).length, 1);
        assert.equal((await planned())[0].learnCardId, 'questions-that-open');
        assert.equal(await page.evaluate(practiceOutcome), null);
        await shot('save-confirmed');
        await switchChild(1, fixture.siblings[0].child.id);
        await hidden(applied);
        assert.equal(await page.evaluate(practiceOutcome), null);
        await switchChild(0, childId);
      });
      await run('reflow', async () => {
        await size(1280, 800);
        await at(atlas + '&lens=child', 'atlas-node-area-talking');
        const search = byId('atlas-search');
        await search.focus();
        for (const w of [1023, 1024, 1280]) {
          await size(w, 800);
          await focused(search);
          await checkFrame(byId('knowledge-atlas'));
        }
        const calls = sends;
        await (await openLine(page)).press('Enter');
        const conversation = page.locator('.companion-conversation:not([hidden])');
        await visible(conversation.getByTestId('companion-composer'));
        for (const w of [1280, 1023, 1024, 1280]) {
          await size(w, 800);
          assert.equal(await byId('atlas-search').count(), 1);
          assert.equal(await byId('knowledge-atlas').getAttribute('data-lens'), 'child');
          await visible(conversation.getByTestId('companion-composer'));
          await shot('ask');
        }
        await conversation.locator('.companion-conversation-heading > button').last().click();
        await visible(askLauncher(page));
        // Closing Ask focuses the launcher and may open its quick actions.
        // Return to the topics before measuring or photographing their text.
        await page.keyboard.press('Escape');
        assert.equal(sends, calls);
        await size(390, 664);
        const topic = byId('atlas-node-area-talking');
        const root = byId('knowledge-atlas');
        await topic.focus();
        await hidden(byId('line-results'));
        // Arbor uses both rem and fixed-pixel type tokens. Scaling html alone
        // does not exercise the latter, so double those tokens as well.
        const topicSize = () => topic.locator('b').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
        const original = await topicSize();
        await root.evaluate(el => {
          for (const token of ['--fs-cap', '--fs-sm', '--fs-body', '--fs-lede', '--fs-h3', '--fs-h2']) {
            const value = getComputedStyle(el).getPropertyValue(token).trim();
            if (value.endsWith('px')) el.style.setProperty(token, parseFloat(value) * 2 + 'px');
          }
        });
        await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
        await ready();
        assert(await topicSize() >= original * 2, 'topic label did not enlarge');
        await topic.scrollIntoViewIfNeeded();
        await shot('large-text');
        await checkFrame(root);
      });
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
assert(results.length, 'empty selection');
