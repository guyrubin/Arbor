/** B-BOOK-31: exercise the real mounted shared-cover and page components with
 * distinct synthetic identities, including a deliberately delayed A response.
 * This is component-prop isolation, not authenticated child/account switching,
 * private-book ownership, likeness approval or live production acceptance. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { RELEASE_VIEWPORTS } from './capture/release-config.mjs';

const prefix = '/synthetic-book-identity/';
function svg(identity, kind) {
  const color = identity === 'A' ? '#184e77' : '#e76f51';
  const shape = kind === 'figure' ? '<rect x="24" y="12" width="32" height="72" rx="10"/>' : '<circle cx="40" cy="40" r="30"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="96" viewBox="0 0 80 96"><g fill="' + color + '">' + shape + '</g></svg>';
}
export async function verifyMountedBookIdentity({ browser, base, output }) {
  const folder = path.join(output, 'book-identity');
  await mkdir(folder, { recursive: true });
  const results = [];
  for (const cell of RELEASE_VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: cell.w, height: cell.h }, reducedMotion: 'reduce' });
    let releaseA, noteA, noteSettled;
    const settled = new Promise(resolve => { noteSettled = resolve; });
    const delayed = new Promise(resolve => { releaseA = resolve; });
    const requested = new Promise(resolve => { noteA = resolve; });
    let holdFirst = true;
    const errors = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      const match = /^\/synthetic-book-identity\/([AB])-(portrait|figure)\.svg$/.exec(url.pathname);
      if (!match) return route.continue();
      const [, identity, kind] = match;
      if (identity === 'A' && kind === 'portrait' && holdFirst) {
        holdFirst = false;
        noteA();
        await delayed;
        // The old browser request may have been cancelled on prop replacement.
        try {
          await route.fulfill({ contentType: 'image/svg+xml', body: svg(identity, kind) });
          noteSettled('fulfilled');
        } catch { noteSettled('cancelled'); }
        return;
      }
      return route.fulfill({ contentType: 'image/svg+xml', body: svg(identity, kind) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    const inspect = async (identity, decoded) => {
      await page.waitForFunction(({ identity, prefix, decoded }) => {
        const root = document.querySelector('[data-identity-review]');
        if (!root || root.getAttribute('data-identity-review') !== identity) return false;
        const images = [...root.querySelectorAll('img')].filter(img => (img.getAttribute('src') || '').startsWith(prefix));
        if (identity === 'none') return images.length === 0 && root.querySelector('[data-story-own-hero="mascot"]');
        const own = prefix + identity;
        const counts = images.filter(img => img.getAttribute('src') === own + '-portrait.svg').length === 3
          && images.filter(img => img.getAttribute('src') === own + '-figure.svg').length === 2;
        return images.length === 5 && counts && root.querySelector('[data-story-own-hero="approved"]')
          && (!decoded || images.every(img => img.complete && img.naturalWidth > 0 && img.currentSrc === new URL(img.getAttribute('src'), document.baseURI).href));
      }, { identity, prefix, decoded });
    };
    const select = id => page.locator('[data-identity-select="' + id + '"]').click();
    const decode = async () => {
      const images = page.locator('img[src^="' + prefix + '"]');
      for (let index = 0; index < await images.count(); index++) await images.nth(index).scrollIntoViewIfNeeded();
    };
    try {
      const url = new URL(base); url.searchParams.set('bookIdentityReview', '1'); url.searchParams.set('lang', cell.lang);
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await inspect('A', false);
      // Verify the request is in flight before switching; a time-based race is not evidence.
      await Promise.race([requested, page.waitForTimeout(10000).then(() => { throw new Error('A portrait request never started'); })]);
      await select('B'); await inspect('B', false); await decode(); await inspect('B', true);
      releaseA();
      const delayedOutcome = await Promise.race([settled, page.waitForTimeout(10000).then(() => { throw new Error('Delayed request did not settle'); })]);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await inspect('B', true);
      await page.screenshot({ path: path.join(folder, cell.id + '-B.png'), fullPage: true, animations: 'disabled' });
      await select('A'); await inspect('A', false); await decode(); await inspect('A', true);
      await select('none'); await inspect('none', false);
      await page.screenshot({ path: path.join(folder, cell.id + '-none.png'), fullPage: true, animations: 'disabled' });
      assert.deepEqual(errors, []);
      results.push({ case: 'mounted-book-identity', viewport: cell.id, lang: cell.lang, passed: true, delayedOutcome, transitions: ['A-pending', 'B-decoded', 'A-released-while-B', 'A-decoded', 'none'] });
    } finally {
      releaseA();
      await context.close();
    }
  }
  await writeFile(path.join(folder, 'results.json'), JSON.stringify(results, null, 2));
  return results;
}
