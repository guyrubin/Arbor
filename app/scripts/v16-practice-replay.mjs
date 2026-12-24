/** Distinct local-only controls. Check the closed product on a hydrated,
 * current family first. Exercise historical interactions only in a second
 * disposable context, with records generated for that same historical day.
 * Never change a publication date, a product flag or a server response in production. */
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
import { practiceClockScript } from './capture/practice-states.mjs';

export async function checkClosedAndReplay(context, base, lang, bundle) {
  const url = base + '/sandbox/demo-family.json';
  assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/);
  assert(bundle.parent?.demo && bundle.child?.demo && bundle.locales[lang].child?.demo);
  const { PILOT_ORIGINAL_EXPIRY, LEARN_PILOT_UNTIL } = await tsImport('../src/content/pilotWindow.ts', import.meta.url);
  assert.equal(PILOT_ORIGINAL_EXPIRY, '2026-12-03T00:00:00.000Z');
  assert.equal(LEARN_PILOT_UNTIL, '2026-12-03T00:00:00.000+02:00');
  const { buildDemoFamily } = await tsImport('../src/demo/demoFamily.ts', import.meta.url);
  const sample = now => {
    const family = buildDemoFamily({ now, lang, childId: bundle.locales[lang].child.id });
    assert(family.child.demo && family.siblings[0].child.demo);
    return { ...family, locales: { [lang]: { child: family.child, collections: family.collections, siblings: family.siblings } } };
  };
  const closed = sample(Math.max(Date.parse(bundle.seededAt), Date.parse(PILOT_ORIGINAL_EXPIRY)));
  const options = await context.newPage();
  const viewport = options.viewportSize();
  await options.close();
  const isolated = await context.browser().newContext({ viewport, reducedMotion: 'reduce',
    serviceWorkers: 'block', timezoneId: 'Asia/Jerusalem', locale: lang === 'he' ? 'he-IL' : 'en-GB' });
  try {
    await isolated.routeWebSocket(() => true, () => {});
    await isolated.route('**/*', route => {
      const target = new URL(route.request().url());
      if (target.origin !== base) return route.abort();
      if (target.href === url) return route.fulfill({ json: closed });
      return route.continue();
    });
    await isolated.addInitScript({ content: practiceClockScript(closed) });
    await isolated.addInitScript(({ lang, id }) => {
      localStorage.setItem('arbor.uiLang', lang);
      localStorage.setItem('arbor.aiLang', lang);
      localStorage.setItem('arbor.actionPlans.' + id, '[]');
    }, { lang, id: closed.child.id });
    const page = await isolated.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(base + '/?capturePractice=1#/overview', { waitUntil: 'domcontentloaded', timeout: 90000 });
    for (const reload of [false, true]) {
      if (reload) await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByTestId('now-kicker').waitFor({ timeout: 45000 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => localStorage.getItem('arbor.activeChildId')), closed.child.id);
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert(await page.evaluate(() => Date.now()) >= Date.parse(PILOT_ORIGINAL_EXPIRY));
      for (const name of ['practice-card', 'practice-try', 'practice-guide', 'practice-answers']) {
        assert.equal(await page.getByTestId(name).count(), 0, 'Expired practice surfaced on Now');
      }
      assert.deepEqual(errors, []);
    }
    console.log(lang, viewport.width, 'post-cutoff practice closed on entry and reload');
  } finally { await isolated.close(); }

  const historical = sample(Date.parse('2026-11-26T06:00:00.000Z'));
  await context.route(url, route => route.fulfill({ json: historical }));
  await context.addInitScript({ content: practiceClockScript(historical) });
  console.log(lang, viewport.width, 'historical practice and Learn fixtures', historical.seededAt);
}
