/** Kids Studio 3.0 browser check: the default-on kid home (valley, five rooms, Chaos Garage)
 * driven through the REAL Kid Mode overlay (KidModeOverlay) on the synthetic preview adapters
 * (`dist-studio-preview`, `?studio3Overlay`). It covers parts 1-7 of the KS3 plan, Stream B:
 *
 *   1. Valley: five portals open their rooms; the dock's Play, Make, Read, My creations and
 *      All games land on the right views.
 *   2. Rooms: every object is hit-testable (not occluded); the first tap reacts and offers
 *      "Play"; the second opens the activity; Back returns to the same room. All 20 menu
 *      activities are reached. Age-gated activities are absent at 38 months, present at 74.
 *   3. Chaos Garage: build, Undo, test drive, result, Try again keeps parts, back to the
 *      Toybox; the 5-tap ball secret; the under-60-month variant; reduced motion skips the run.
 *   4. Hold-to-exit reachable above the valley, every room, the garage and the garage run.
 *   5. Reload restores the room / garage; `?studio3=0` returns the legacy home.
 *   6. The default game cycles (kids-game-cycle drivers) and the Studio world plates
 *      (kids-stage-art expectations) re-run on the 3.0 path: rooms and All games.
 *   7. Plan rail and quest entry on the 3.0 home. Guarded: until the home renders
 *      [data-kid-plan-rail] (Stream A) the part logs a skip line and passes.
 *   8. Room-path finishes (KS3 Stream E): makers and the non-Bop games opened from their
 *      room object (valley → portal → spot → open), played to their finish with the
 *      kids-maker-cycle drivers, and Back returns to the same room. Part 6 covers the Bops.
 *   9. Valley home finish (Stream G): the Continue card for a confirmed creation opens its
 *      maker; Sprout's "Take me"; every dock button carries its word; the valley and a room
 *      are full bleed; All games tiles show the child's hero; a kept activity's pin says Kept,
 *      and its Play button carries the shelf's one-line description.
 *
 * Objects are targeted by their data attributes (spot key, activity id from the overlay's
 * `data-kid-view`), never by coordinates, so re-measured rooms keep passing.
 * Synthetic child, no API or external request, no microphone, sound muted.
 *
 * Run (CI, after the preview build):
 *   npx vite build --config scripts/studio-v2-preview/vite.config.ts
 *   node scripts/kids-studio3-browser.mjs            # all parts, release viewports
 *   node scripts/kids-studio3-browser.mjs --part 2,3 # a subset while developing
 * Evidence: output/kids-studio3 (screenshots of each surface and results.json). */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { RELEASE_VIEWPORTS } from './capture/release-config.mjs';
import { GAMES, installGameCycleAudioProbe, playCycle } from './kids-game-cycle-browser.mjs';
import { WORLDS } from './kids-stage-art-browser.mjs';
import { GAMES as MAKER_GAMES, pauseMakerClock, play as playMaker } from './kids-maker-cycle-browser.mjs';

const output = path.resolve(process.env.KIDS_STUDIO3_EVIDENCE_DIR || 'output/kids-studio3');
await mkdir(output, { recursive: true });
const partArg = process.argv.indexOf('--part');
const PARTS = new Set(partArg > 0 ? process.argv[partArg + 1].split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7, 8, 9]);

/** The menu the rooms must reach: STUDIO_GAME_SELECTION (8) + STUDIO_MAKERS (12) in
 *  src/components/kidmode/studioV2/studioCatalog.ts. A room may add more; none may go missing. */
const MENU_ACTIVITIES = [
  'river-rescue', 'memory', 'pattern', 'puzzle', 'sneak', 'feelings-forest', 'calm-builder', 'rhythm-garden',
  'mend-bowl', 'stitch-garden', 'paper-boat', 'season-dial', 'crank-works', 'windup-race',
  'clay-theatre', 'bottle-lab', 'ice-age-friend', 'tiny-builders', 'fox-trail', 'maker-desk',
];
const ROOMS = ['toybox', 'story', 'sound', 'trail', 'cozy'];
/** Activities a 38-month-old is not offered (catalogue age bands start at 48m). */
const GATED_AT_38_MONTHS = ['pattern'];
/** The default games and the object that opens each one on the 3.0 path. */
const ROOM_PATH = { memory: ['trail', 'bush'], pattern: ['trail', 'barrel'], puzzle: ['trail', 'crate'], 'river-rescue': ['trail', 'canal'], 'rhythm-garden': ['sound', 'drum'] };

const LAYER = '[data-kid-mode-layer][role="dialog"]';
const BAR_BACK = `${LAYER} > header > button:first-child`;
/** Stream C (one place model): the names a Back can land on, written out here (not read from
 *  the source) so a renamed place or a pill naming the wrong one fails. Hebrew drops the
 *  definite ה after ל ("חזרה לעולם הנעים"). */
const PLACE_NAMES = {
  en: { toybox: 'Toybox Mayhem', story: 'Story Stage', sound: 'Sound Workshop', trail: 'Mystery Trail', cozy: 'Cozy World', playbank: 'Playbank', stories: 'Hero Stories', studio: 'Studio', feelings: 'Feelings', valley: 'Home', books: 'My books' },
  he: { toybox: 'בלגן בארגז הצעצועים', story: 'במת הסיפור', sound: 'סדנת הצלילים', trail: 'שביל התעלומה', cozy: 'העולם הנעים', playbank: 'עולם המשחקים', stories: 'סיפורי גיבורים', studio: 'הסטודיו', feelings: 'עולם הרגשות', valley: 'בית', books: 'הספרים שלי' },
};
const backTo = (lang, name) => (lang === 'he' ? `חזרה ל${name.startsWith('ה') ? name.slice(1) : name}` : `Back to ${name}`);
/** The bar's Back pill names its destination: its label text is the place's own name (shown
 *  from the sm breakpoint; icon-only on phones, where the accessible name carries it) and its
 *  accessible name is "Back to <place>". */
async function expectBackTo(cell, place, where) {
  const lang = cell.viewport.lang === 'he' ? 'he' : 'en';
  const name = PLACE_NAMES[lang][place];
  const pill = cell.page.locator(BAR_BACK);
  const label = pill.locator('[data-kid-back-label]');
  assert.equal((await label.textContent())?.trim(), name, `${where}: the Back pill names ${place} (${lang})`);
  assert.equal(await pill.getAttribute('aria-label'), backTo(lang, name), `${where}: the Back pill's accessible name (${lang})`);
  if (cell.viewport.w >= 640) assert.ok(await label.isVisible(), `${where}: the Back pill's label is visible at ${cell.viewport.w} px`);
}

// ── Static server for the preview build (same layout as kids-performance) ──────────────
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

// ── One browser context per cell and part: synthetic, muted, offline ───────────────────
async function openCell(browser, viewport, { months = 74, motion = 'reduce', plan = false, clock = true, made = false } = {}) {
  const phone = viewport.id.startsWith('mobile-');
  const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, reducedMotion: motion, hasTouch: phone, isMobile: phone });
  const problems = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    // The preview probes the optional sandbox hero sheet; the synthetic child has none.
    if (url.origin === base && url.pathname === '/_proof/hero/sheet.json') return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (url.origin === base && !url.pathname.startsWith('/api/')) return route.continue();
    problems.push(`unexpected request ${url.href}`);
    return route.abort();
  });
  await context.addInitScript(({ plan, made }) => {
    localStorage.setItem('arbor.kid.readAloud.muted.studio-v2-synthetic-review', '1');
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    // Every media play() and its source: only the overlay's silent iOS voice unlock may play muted.
    window.studio3Media = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) { window.studio3Media.push(String(this.currentSrc || this.src).slice(0, 30)); return play.apply(this, args); };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new Error('No microphone in the Kids Studio 3.0 check'); };
    if (plan && !localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.books')) {
      // The same synthetic Everyday Plan row kids-plan-save-browser uses.
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.books', JSON.stringify([{ id: 'plan-poo-sit.synthetic', bookId: 'plan-poo-sit.synthetic', kind: 'plan', pattern: 'plan-poo-sit', lang: 'en', stepMenuIds: ['sit-after-meal', 'the-box', 'just-try'], minutes: 5, time: 'evening', boxItemIds: ['song'], durationDays: 14, approvedAt: new Date().toISOString(), approvedBy: 'synthetic', createdAt: 't', updatedAt: 't', status: 'active' }]));
    }
    if (made && !localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations')) {
      // Stream G: one synthetic cloth (Stitch Garden, which reopens it; the shape studioCreations
      // validates) and one earned souvenir (Memory, in the Mystery Trail's bush).
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations', JSON.stringify([{ id: 'textile', ownerId: 'local-sandbox', childId: 'studio-v2-synthetic-review', creation: { kind: 'textile', cloth: 'linen', motifs: [{ flower: 'daisy', cell: 0, thread: 0 }] } }]));
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.kidSouvenirs', JSON.stringify([{ id: 'world:memory', kind: 'world', refId: 'memory', earnedAt: '2026-11-17T10:00:00.000Z' }]));
    }
  }, { plan, made });
  await context.addInitScript(installGameCycleAudioProbe);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', error => problems.push(`page error: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
  page.on('response', response => { if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${response.url()}`); });
  if (clock) await page.clock.install({ time: new Date('2026-11-18T10:30:00Z') });
  const press = async locator => { if (phone) await locator.tap(); else await locator.click(); };
  const cell = { context, page, problems, phone, viewport, press, months };
  cell.go = async (query = '') => {
    await page.goto(`${base}/?studio3Overlay&lang=${viewport.lang}&months=${months}${query}`);
    await page.locator(LAYER).waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  return cell;
}

const view = page => page.locator('[data-kid-view]').getAttribute('data-kid-view');
async function waitView(page, expected, message) {
  await page.waitForFunction(want => document.querySelector('[data-kid-view]')?.getAttribute('data-kid-view') === want, expected, { timeout: 10_000 })
    .catch(async () => assert.fail(`${message}: expected view ${expected}, saw ${await view(page).catch(() => 'none')}`));
}
async function atValley(page) {
  await page.locator('[data-studio3-home]').waitFor({ timeout: 10_000 })
    .catch(async () => assert.fail(`Expected the valley, saw view ${await view(page).catch(() => 'none')}`));
}
async function atRoom(page, room) {
  await page.locator(`[data-studio3-room="${room}"]`).waitFor({ timeout: 10_000 })
    .catch(async () => assert.fail(`Expected the ${room} room, saw view ${await view(page).catch(() => 'none')}`));
}
async function noOverflow(page, where) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  assert.equal(overflow, false, `${where}: no horizontal document overflow`);
}
async function minTarget(locator, where) {
  const boxes = await locator.evaluateAll(elements => elements.map(element => { const box = element.getBoundingClientRect(); return { w: box.width, h: box.height, name: element.getAttribute('aria-label') || element.textContent.trim() }; }));
  for (const box of boxes) assert.ok(box.w >= 44 && box.h >= 44, `${where}: "${box.name}" is at least 44 px (${Math.round(box.w)}x${Math.round(box.h)})`);
}
async function shot(cell, name) {
  await cell.page.screenshot({ path: path.join(output, `${cell.viewport.id}-${name}.png`), animations: 'disabled' });
}
async function portal(cell, room) {
  await cell.press(cell.page.locator(`[data-studio3-portal="${room}"]`));
  await atRoom(cell.page, room);
  await waitView(cell.page, `studio-room:${room}`, `portal ${room}`);
}
async function barBack(cell) { await cell.press(cell.page.locator(BAR_BACK)); }

/** Bring a spot to the middle of the room's sideways scroller, then hit-test five points. */
async function hitTest(page, key) {
  await page.locator(`[data-studio3-spot="${key}"]`).evaluate(element => {
    const scroller = element.closest('.s3-room__scroll'), box = element.getBoundingClientRect();
    scroller.scrollBy({ left: box.x + box.width / 2 - innerWidth / 2, behavior: 'instant' });
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page.locator(`[data-studio3-spot="${key}"]`).evaluate(element => {
    const box = element.getBoundingClientRect(), blockers = [];
    let hits = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7]]) {
      const x = box.x + box.width * fx, y = box.y + box.height * fy;
      const target = x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight ? document.elementFromPoint(x, y) : null;
      if (target && (target === element || element.contains(target))) hits++;
      else blockers.push(target ? String(target.className?.baseVal ?? target.className ?? target.tagName) : 'offscreen');
    }
    const centre = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return { hits, centre: !!centre && (centre === element || element.contains(centre)), blockers };
  });
}

// ── The hold-to-exit gate ─────────────────────────────────────────────────────────────
async function holdExit(cell) {
  const { page } = cell;
  const button = page.locator('[data-kid-exit-caption]:visible').locator('xpath=preceding-sibling::button');
  assert.equal(await button.count(), 1, 'Exactly one hold-to-exit control is visible');
  const box = await button.boundingBox();
  assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= cell.viewport.w && box.y + box.height <= cell.viewport.h, 'The hold-to-exit control is on screen');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.fastForward(3100);
  await page.mouse.up();
  const gate = page.locator('[data-kid-parent-gate]');
  await gate.waitFor();
  const reachable = await gate.locator('input').evaluate(input => { const b = input.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === input; });
  assert.equal(reachable, true, 'The grown-up question receives real pointer input above the surface');
  assert.equal(await page.locator(`${LAYER} [data-kid-parent-gate]`).count(), 1, 'The gate stays inside the locked Kids layer');
  return gate;
}
async function stayInKids(cell) {
  const gate = cell.page.locator('[data-kid-parent-gate]');
  await gate.locator('[role="dialog"] > button').first().click();
  await gate.waitFor({ state: 'detached' });
  assert.equal(await cell.page.locator('#parent').count(), 0, 'Dismissing the gate stays in Kid Mode');
}

// ── Parts ───────────────────────────────────────────────────────────────────────────────
async function part1Valley(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await waitView(page, 'home', 'Kids Studio 3.0 is the default home');
  await noOverflow(page, 'valley');
  await minTarget(page.locator('[data-studio3-portal], .s3-dock button'), 'valley');
  assert.deepEqual(await page.locator('[data-studio3-portal]').evaluateAll(els => els.map(el => el.dataset.studio3Portal)), ROOMS, 'The valley shows the five places');
  await shot(cell, 'valley');
  for (const room of ROOMS) {
    await portal(cell, room);
    await barBack(cell);
    await atValley(page);
  }
  const dock = [
    ['play', '[data-studio3-play]', 'studio-room:toybox'],
    ['make', '[data-studio3-make]', 'studio-garage'],
    ['read', '.s3-dock button:not([data-studio3-play]):not([data-studio3-make]):not([data-studio-open-collection]):not([aria-controls])', 'journeys'],
    ['mine', '.s3-dock [data-studio-open-collection]', 'studio-collection'],
  ];
  for (const [name, selector, expected] of dock) {
    await cell.press(page.locator(selector));
    await waitView(page, expected, `dock ${name}`);
    await shot(cell, `dock-${name}`);
    for (let i = 0; i < 3 && !(await page.locator('[data-studio3-home]').count()); i++) await barBack(cell);
    await atValley(page);
  }
  await cell.press(page.locator('.s3-dock [aria-controls="s3-all-games"]'));
  const worlds = await page.locator('#s3-all-games [data-studio3-world]').evaluateAll(els => els.map(el => el.dataset.studio3World));
  assert.deepEqual([...worlds].sort(), WORLDS.map(world => world.id).sort(), 'All games lists the four world doors');
  await shot(cell, 'dock-all-games');
  await cell.press(page.locator('#s3-all-games [data-studio3-world="playbank"]'));
  await waitView(page, 'studio-world:playbank', 'All games → Playbank');
  await barBack(cell);
  await atValley(page);
  record.part1 = { portals: ROOMS.length, dock: dock.map(([name]) => name).concat('all-games'), worlds };
}

async function part2Rooms(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const reached = new Set(), rooms = {};
  for (const room of ROOMS) {
    await portal(cell, room);
    await noOverflow(page, `room ${room}`);
    await shot(cell, `room-${room}`);
    const spots = await page.locator('[data-studio3-spot]').evaluateAll(els => els.map(el => ({ key: el.dataset.studio3Spot, opens: el.hasAttribute('aria-expanded') })));
    assert.equal(await page.locator('[data-studio3-spot][disabled], [data-studio3-spot][aria-disabled="true"]').count(), 0, `${room}: nothing is shown locked`);
    rooms[room] = [];
    for (const spot of spots) {
      const hit = await hitTest(page, spot.key);
      assert.ok(hit.centre && hit.hits >= 3, `${room}/${spot.key}: object is not occluded (${hit.hits}/5 hits; ${hit.blockers.join(', ')})`);
      // The Toybox ball is part 3's secret; five taps would leave the room.
      if (!spot.opens) {
        if (spot.key === 'ball') { rooms[room].push({ spot: spot.key, toy: true, hits: hit.hits }); continue; }
        await page.locator(`[data-studio3-spot="${spot.key}"]`).click({ force: true });
        assert.ok(await page.locator(`[data-studio3-spot="${spot.key}"][data-react]`).count(), `${room}/${spot.key}: a toy reacts to a tap`);
        assert.equal(await view(page), `studio-room:${room}`, `${room}/${spot.key}: a toy tap never leaves the room`);
        rooms[room].push({ spot: spot.key, toy: true, hits: hit.hits });
        continue;
      }
      // First tap: the object reacts and offers Play; the child stays in the room.
      await page.locator(`[data-studio3-spot="${spot.key}"]`).click({ force: true });
      assert.ok(await page.locator(`[data-studio3-spot="${spot.key}"][data-react]`).count(), `${room}/${spot.key}: the first tap reacts`);
      assert.equal(await page.locator(`[data-studio3-spot="${spot.key}"]`).getAttribute('aria-expanded'), 'true', `${room}/${spot.key}: the first tap offers Play`);
      assert.equal(await view(page), `studio-room:${room}`, `${room}/${spot.key}: the first tap does not navigate`);
      const play = page.locator(`[data-studio3-open="${spot.key}"]`);
      await play.waitFor();
      await minTarget(play, `${room}/${spot.key} Play`);
      // Second choice: Play opens the activity (or the garage / the books).
      await play.click();
      await page.waitForFunction(room => !document.querySelector(`[data-studio3-room="${room}"]`), room);
      const opened = await view(page);
      if (opened.startsWith('studio-game:')) {
        const id = opened.slice('studio-game:'.length);
        reached.add(id);
        // The real Studio game mounts for this activity (its intro or, for makers, its own play view).
        await page.locator(`[data-studio-game="${id}"][data-studio-phase]`).waitFor();
        assert.equal(await page.locator('[data-studio-game-unavailable]').count(), 0, `${id}: the activity is offered to this child`);
        await expectBackTo(cell, room, `${room}/${id}`);
        await barBack(cell);
        await atRoom(page, room);
        await waitView(page, `studio-room:${room}`, `Back from ${id}`);
        rooms[room].push({ spot: spot.key, activity: id, back: room, hits: hit.hits });
      } else if (opened === 'studio-garage') {
        await page.locator('[data-studio3-garage]').waitFor();
        await expectBackTo(cell, 'toybox', 'garage');
        await barBack(cell);
        await atRoom(page, 'toybox');
        rooms[room].push({ spot: spot.key, garage: true, back: 'toybox', hits: hit.hits });
      } else if (opened === 'journeys') {
        // My books names the room it was opened from; inside an open book Back returns to My books.
        await expectBackTo(cell, room, `${room}/books`);
        const cover = page.locator('[data-kid-library-grid] button').first();
        let bookBack = null;
        if (await cover.count()) {
          await cell.press(cover);
          const booksName = PLACE_NAMES[cell.viewport.lang === 'he' ? 'he' : 'en'].books;
          await page.waitForFunction(want => document.querySelector('[data-kid-back-label]')?.textContent === want, booksName, { timeout: 10_000 });
          await expectBackTo(cell, 'books', `${room}/books/open book`);
          await barBack(cell);
          await page.locator('[data-kid-library-grid]').waitFor();
          await expectBackTo(cell, room, `${room}/books after closing the book`);
          bookBack = 'books';
        }
        await barBack(cell);
        await atRoom(page, room);
        await waitView(page, `studio-room:${room}`, `Back from My books (${room})`);
        rooms[room].push({ spot: spot.key, books: true, back: room, bookBack, hits: hit.hits });
      } else assert.fail(`${room}/${spot.key}: Play opened an unexpected view ${opened}`);
    }
    await barBack(cell);
    await atValley(page);
  }
  const expected = MENU_ACTIVITIES.filter(id => cell.months >= 48 || !GATED_AT_38_MONTHS.includes(id));
  assert.deepEqual(expected.filter(id => !reached.has(id)), [], `Every menu activity a ${cell.months}-month-old is offered opens from a room`);
  if (cell.months < 48) assert.deepEqual(GATED_AT_38_MONTHS.filter(id => reached.has(id)), [], 'Age-gated activities are absent for a 38-month-old');
  record.part2 = { months: cell.months, reached: [...reached].sort(), rooms };
}

async function part3Garage(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await portal(cell, 'toybox');
  // Enter by the Toybox's garage door so the header back target is the Toybox in every design.
  await page.locator('[data-studio3-spot="chaosGarage"]').click({ force: true });
  await cell.press(page.locator('[data-studio3-open="chaosGarage"]'));
  const garage = page.locator('[data-studio3-garage]');
  await garage.waitFor();
  const young = cell.months < 60;
  assert.equal(await garage.getAttribute('data-young'), String(young), 'The garage knows the child\'s age band');
  const addons = await page.locator('[data-studio3-addon]').evaluateAll(els => els.map(el => el.dataset.studio3Addon));
  const rover = () => page.locator('.s3-garage [data-studio3-rover]').getAttribute('data-studio3-rover');
  if (young) {
    assert.deepEqual(addons, ['wing', 'bumper'], 'Ages 3-5 build with two add-ons');
    assert.equal(await page.locator('.s3-garage .s3-mission').count(), 0, 'Ages 3-5 see no mission line');
    record.part3 = { months: cell.months, young, addons };
    await barBack(cell);
    await atRoom(page, 'toybox');
    return;
  }
  assert.deepEqual(addons, ['wing', 'bumper', 'flag'], 'Ages 5-8 build with three add-ons');
  assert.equal(await page.locator('.s3-garage .s3-mission').count(), 1, 'Ages 5-8 see the mission line');
  await noOverflow(page, 'garage');
  await minTarget(page.locator('.s3-tray button'), 'garage tray');
  const undo = page.locator('.s3-tray__go .s3-tray__undo');
  assert.equal(await undo.isDisabled(), true, 'Undo starts disabled');
  assert.equal(await rover(), 'small:1:wing');
  await cell.press(page.locator('[data-studio3-wheels="big"]'));
  assert.equal(await rover(), 'big:1:wing', 'A part changes the rover at once');
  await cell.press(undo);
  assert.equal(await rover(), 'small:1:wing', 'Undo restores the previous build');
  assert.equal(await undo.isDisabled(), true, 'Undo is spent');
  await cell.press(page.locator('[data-studio3-wheels="bouncy"]'));
  await cell.press(page.locator('[data-studio3-wind]'));
  await cell.press(page.locator('[data-studio3-wind]'));
  assert.equal(await rover(), 'bouncy:3:wing');
  await shot(cell, 'garage-built');
  await cell.press(page.locator('[data-studio3-test]'));
  await page.locator('[data-studio3-run="ready"]').waitFor();
  await cell.press(page.locator('[data-studio3-go]'));
  // Reduced motion skips the authored run: the result follows at once.
  await page.clock.runFor(400);
  await page.locator('[data-studio3-run="done"] [data-studio3-outcome="loop"]').waitFor({ timeout: 2_000 });
  assert.equal(await page.locator('.s3-result .s3-mission[data-done="true"]').count(), 1, 'The secret loop crosses the water');
  await noOverflow(page, 'garage result');
  await shot(cell, 'garage-result');
  await cell.press(page.locator('[data-studio3-again]'));
  await garage.waitFor();
  assert.equal(await rover(), 'bouncy:3:wing', 'Try again keeps the parts');
  await cell.press(page.locator('[data-studio3-test]'));
  await cell.press(page.locator('[data-studio3-go]'));
  await page.clock.runFor(400);
  await page.locator('[data-studio3-run="done"]').waitFor({ timeout: 2_000 });
  await cell.press(page.locator('.s3-result .s3-tray__undo'));
  await atRoom(page, 'toybox');
  // The ball secret: five taps bounce the ball into the garage with bouncy wheels.
  for (let tap = 0; tap < 5; tap++) await page.locator('[data-studio3-spot="ball"]').click({ force: true });
  await garage.waitFor();
  assert.match(await rover(), /^bouncy:/, 'The secret arrives with bouncy wheels fitted');
  await barBack(cell);
  await atRoom(page, 'toybox');
  record.part3 = { months: cell.months, young, addons, loop: true, tryAgainKeepsParts: true, secret: true };
}

/** Normal motion plays the authored run; reduced motion (part 3) skips it. */
async function part3RunMotion(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await cell.press(page.locator('[data-studio3-make]'));
  await page.locator('[data-studio3-garage]').waitFor();
  await cell.press(page.locator('[data-studio3-test]'));
  await cell.press(page.locator('[data-studio3-go]'));
  await page.clock.runFor(600);
  assert.equal(await page.locator('[data-studio3-run="driving"]').count(), 1, 'With motion the authored run is still playing after 600 ms');
  await page.clock.runFor(4_000);
  await page.locator('[data-studio3-run="done"]').waitFor({ timeout: 3_000 });
  record.part3Motion = { authoredRunPlays: true };
}

async function part4Exit(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const surfaces = [];
  await holdExit(cell); await shot(cell, 'exit-valley'); await stayInKids(cell); surfaces.push('valley');
  for (const room of ROOMS) {
    await portal(cell, room);
    await holdExit(cell); await stayInKids(cell); surfaces.push(`room:${room}`);
    await barBack(cell);
    await atValley(page);
  }
  await cell.press(page.locator('[data-studio3-make]'));
  await page.locator('[data-studio3-garage]').waitFor();
  await holdExit(cell); await shot(cell, 'exit-garage'); await stayInKids(cell); surfaces.push('garage');
  await cell.press(page.locator('[data-studio3-test]'));
  await page.locator('[data-studio3-run="ready"]').waitFor();
  await holdExit(cell); await stayInKids(cell); surfaces.push('garage-run:ready');
  await cell.press(page.locator('[data-studio3-go]'));
  await page.locator('[data-studio3-run="done"]').waitFor({ timeout: 3_000 });
  await holdExit(cell); await shot(cell, 'exit-garage-run'); await stayInKids(cell); surfaces.push('garage-run:result');
  // From the run, the real answer: a wrong sum stays in Kids, the right one hands back.
  const gate = await holdExit(cell);
  await gate.locator('input').fill('0');
  await gate.locator('button[type="submit"]').click();
  assert.equal(await page.locator('#parent').count(), 0, 'A wrong answer cannot exit');
  const sum = (await gate.locator('[dir="ltr"] > span').textContent()).match(/\d+/g).map(Number).reduce((a, b) => a + b, 0);
  await gate.locator('input').fill(String(sum));
  await gate.locator('button[type="submit"]').click();
  await page.locator('#parent').waitFor();
  // The overlay's exit fade runs on the real animation timeline, which the fake clock does
  // not drive; part4ExitRealTime proves the layer leaves with the real clock.
  record.part4 = { surfaces, exitedWithAnswer: true };
}

/** One real-time hand-back (no fake clock): hold three seconds, answer, the Kids layer is gone. */
async function part4ExitRealTime(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await portal(cell, 'cozy');
  const button = page.locator('[data-kid-exit-caption]:visible').locator('xpath=preceding-sibling::button');
  const box = await button.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(3_200);
  await page.mouse.up();
  const gate = page.locator('[data-kid-parent-gate]');
  await gate.waitFor();
  const sum = (await gate.locator('[dir="ltr"] > span').textContent()).match(/\d+/g).map(Number).reduce((a, b) => a + b, 0);
  await gate.locator('input').fill(String(sum));
  await gate.locator('button[type="submit"]').click();
  await page.locator('#parent').waitFor();
  await page.locator(LAYER).waitFor({ state: 'detached', timeout: 3_000 });
  assert.equal(await page.evaluate(() => localStorage.getItem('arbor.kidmode.active')), null, 'Closing clears the persisted Kid Mode state');
  record.part4RealTime = { from: 'room:cozy', layerDetached: true };
}

async function part5Restore(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await portal(cell, 'trail');
  await page.reload();
  await atRoom(page, 'trail');
  await waitView(page, 'studio-room:trail', 'Reload inside a room');
  await barBack(cell);
  await atValley(page);
  await cell.press(page.locator('[data-studio3-make]'));
  await page.locator('[data-studio3-garage]').waitFor();
  await page.reload();
  await page.locator('[data-studio3-garage]').waitFor();
  await waitView(page, 'studio-garage', 'Reload inside the garage');
  // The device opt-out returns the legacy home (and its four world doors) …
  await cell.go('&studio3=0');
  await page.locator('[data-studio-home]').waitFor();
  assert.equal(await page.locator('[data-studio3-home]').count(), 0, '?studio3=0 shows the legacy home');
  assert.equal(await page.locator('button.studio-v2__door').count(), 4, 'The legacy home keeps its four world doors');
  await shot(cell, 'legacy-home');
  // … and it sticks across a reload; ?studio3=1 opts back in.
  await page.reload();
  await page.locator('[data-studio-home]').waitFor();
  assert.equal(await page.locator('[data-studio3-home]').count(), 0, 'The opt-out is remembered by the device');
  await cell.go('&studio3=1');
  await atValley(page);
  record.part5 = { roomRestored: true, garageRestored: true, legacyHome: true, optBackIn: true };
}

async function part6Paths(cell, record) {
  const { page, phone } = cell;
  const press = async locator => { if (phone) await locator.tap(); else await locator.click(); await page.clock.runFor(32); };
  await cell.go();
  await atValley(page);
  const cycles = [];
  // a) The five default games through their rooms, played to the real Studio result.
  for (const game of GAMES) {
    const [room, spot] = ROOM_PATH[game.id];
    if (cell.months < 48 && GATED_AT_38_MONTHS.includes(game.id)) continue;
    await portal(cell, room);
    await page.locator(`[data-studio3-spot="${spot}"]`).click({ force: true });
    await press(page.locator(`[data-studio3-open="${spot}"]`));
    await waitView(page, `studio-game:${game.id}`, `${room}/${spot}`);
    await page.locator('[data-studio-phase="intro"]').waitFor();
    await press(page.locator('[data-studio-start]'));
    await page.locator(`[data-adventure="${game.adventure}"]`).waitFor();
    // One tap to play (KS3 E): the opening was the start. Rover's ready beat is already its
    // planning floor; the others must not wait on a second Start.
    if (game.adventure !== 'rover') {
      const stage = page.locator(`[data-adventure="${game.adventure}"]`);
      let first = await stage.getAttribute('data-phase');
      for (let beat = 0; beat < 20 && first === 'ready'; beat++) { await page.clock.runFor(50); first = await stage.getAttribute('data-phase'); }
      assert.notEqual(first, 'ready', `${game.id}: the game still waits on its own Start after the Studio opening`);
    }
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1_000));
    const trace = [];
    const session = await playCycle(page, game, press, trace);
    const result = page.locator('[data-studio-phase="result"]');
    await result.waitFor();
    assert.ok((await result.innerText()).trim().length > 0, `${game.id}: the result card has readable content`);
    await noOverflow(page, `${game.id} result`);
    await shot(cell, `cycle-${game.id}-result`);
    const lang = cell.viewport.lang === 'he' ? 'he' : 'en';
    // The finish names the room: its kicker, its picture and "Back to <room>" above the fold.
    assert.equal((await result.locator('[data-studio-place]').textContent())?.trim(), PLACE_NAMES[lang][room], `${game.id}: the finish kicker names the room`);
    assert.equal(await result.locator(`[data-studio3-plate="${room}"]`).count() > 0, true, `${game.id}: the finish shows the room's plate`);
    const primary = result.locator('.studio-game-card__actions .studio-game-button-v2--primary');
    assert.equal((await primary.textContent())?.trim(), backTo(lang, PLACE_NAMES[lang][room]), `${game.id}: the finish button says Back to the room`);
    const bottom = await primary.evaluate(el => el.getBoundingClientRect().bottom);
    assert.ok(bottom <= cell.viewport.h, `${game.id}: the finish's way back is above the fold (${Math.round(bottom)} <= ${cell.viewport.h})`);
    await expectBackTo(cell, room, `${game.id} result`);
    await press(primary);
    await atRoom(page, room);
    await page.clock.resume();
    cycles.push({ game: game.id, path: `${room}/${spot}`, session, backTo: room });
    await barBack(cell);
    await atValley(page);
  }
  // b) All games: every world door renders its approved plate and returns to the valley.
  const worlds = [];
  for (const world of WORLDS) {
    await cell.press(page.locator('.s3-dock [aria-controls="s3-all-games"]'));
    await cell.press(page.locator(`#s3-all-games [data-studio3-world="${world.id}"]`));
    const scene = page.locator(`.studio-v2--world[data-world="${world.id}"]`);
    await scene.waitFor();
    const heading = (await scene.getByRole('heading', { level: 1 }).innerText()).trim();
    assert.ok(heading, `${world.id}: the world heading is readable`);
    const plate = scene.locator(`img[data-studio-plate="${world.id}"]:visible`).first();
    await plate.waitFor();
    const src = await plate.evaluate(async image => { await image.decode(); return new URL(image.currentSrc || image.src).pathname; });
    assert.match(src, new RegExp(`^/visuals/studio-v2/${world.folder}/${world.asset}-(800|${world.largeWidth})\\.webp$`), `${world.id}: the approved environment`);
    await noOverflow(page, `world ${world.id}`);
    await shot(cell, `world-${world.id}`);
    worlds.push({ world: world.id, heading, src });
    await barBack(cell);
    await atValley(page);
  }
  // c) One game opened through All games → a world, played to its result.
  const game = GAMES.find(item => item.id === 'memory');
  await cell.press(page.locator('.s3-dock [aria-controls="s3-all-games"]'));
  await cell.press(page.locator(`#s3-all-games [data-studio3-world="${game.world}"]`));
  await press(page.locator(`[data-studio-activity="${game.id}"]`));
  await waitView(page, `studio-game:${game.id}`, 'All games → world → game');
  await page.locator('[data-studio-phase="intro"]').waitFor();
  await expectBackTo(cell, game.world, `All games ${game.world}/${game.id}`);
  await press(page.locator('[data-studio-start]'));
  await page.locator(`[data-adventure="${game.adventure}"]`).waitFor();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1_000));
  await playCycle(page, game, press, []);
  await page.locator('[data-studio-phase="result"]').waitFor();
  const lang = cell.viewport.lang === 'he' ? 'he' : 'en';
  const worldPrimary = page.locator('[data-studio-phase="result"] .studio-game-card__actions .studio-game-button-v2--primary');
  assert.equal((await worldPrimary.textContent())?.trim(), backTo(lang, PLACE_NAMES[lang][game.world]), `All games ${game.id}: the finish button says Back to the world`);
  await press(worldPrimary);
  // Origin-aware back (Stream C): a game opened through All games returns to that world.
  await waitView(page, `studio-world:${game.world}`, `All games ${game.id} finish`);
  const allGamesBack = await view(page);
  await page.clock.resume();
  const audio = await page.evaluate(() => window.gameCycleAudio);
  assert.deepEqual({ audibleSources: audio.audibleSources, speech: audio.speech, captures: audio.captures }, { audibleSources: 0, speech: 0, captures: 0 }, 'With Sound off, rooms and games start no audible Web Audio source, speech or capture');
  const media = await page.evaluate(() => window.studio3Media);
  assert.ok(media.every(src => src.startsWith('data:audio/wav')), `With Sound off only the silent voice unlock plays media (saw ${media.join(', ')})`);
  record.part6 = { cycles, worlds, allGames: { game: game.id, backTo: allGamesBack }, audio, media };
}

async function part7Plan(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const rail = page.locator('[data-studio3-home] [data-kid-plan-rail]');
  if (!(await rail.count())) {
    console.log(`Kids Studio 3.0 part 7 (${cell.viewport.id}): SKIPPED, the 3.0 home has no [data-kid-plan-rail] yet (lands with Stream A).`);
    record.part7 = { skipped: 'no [data-kid-plan-rail] on the 3.0 home yet' };
    return;
  }
  const box = await rail.boundingBox();
  assert.ok(box && box.y + box.height <= cell.viewport.h, 'The plan card is on the first screen');
  assert.ok((await rail.innerText()).trim(), 'The plan card names the plan');
  const tried = rail.locator('[data-kid-plan-tried]');
  await tried.waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-kid-plan-tried]')?.disabled);
  await cell.press(tried);
  await page.waitForFunction(() => document.querySelector('[data-kid-plan-tried]')?.getAttribute('aria-pressed') === 'true');
  const rows = await page.evaluate(() => JSON.parse(localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.books') || '[]'));
  const tries = rows.find(row => row.id === 'plan-poo-sit.synthetic')?.tries;
  assert.ok(Array.isArray(tries) && tries.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(tries[0]), `"I tried tonight!" writes one day key on the plan row, the legacy shape (saw ${JSON.stringify(tries)})`);
  assert.equal(rows.find(row => row.id === 'plan-poo-sit.synthetic')?.pattern, 'plan-poo-sit', 'The try merges into the plan row; the plan itself is kept');
  await noOverflow(page, 'valley with plan card');
  await shot(cell, 'plan-rail');
  const open = rail.locator('[data-kid-plan-open]');
  let bookOpened = false;
  if (await open.count()) {
    await cell.press(open.first());
    await page.waitForFunction(() => document.querySelector('[data-kid-library-book], .studio-v2--world[data-world="stories"]'));
    bookOpened = true;
  }
  record.part7 = { tries, bookOpened };
}

/** Quest entry on the 3.0 home for a child without a plan (no quest keepsake yet). Guarded like part 7. */
async function part7Quest(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const quest = page.locator('[data-studio3-home] [data-studio-open-quest]');
  if (!(await quest.count())) {
    console.log(`Kids Studio 3.0 part 7 (${cell.viewport.id}): quest entry SKIPPED, the 3.0 home has no [data-studio-open-quest] yet (lands with Stream A).`);
    record.part7Quest = { skipped: 'no [data-studio-open-quest] on the 3.0 home yet' };
    return;
  }
  await minTarget(quest, 'quest entry');
  await cell.press(quest.first());
  await waitView(page, 'studio-quest', 'Quest entry on the 3.0 home');
  await page.locator('[data-studio-quest]').waitFor();
  await barBack(cell);
  await atValley(page);
  record.part7Quest = { opened: true };
}
/** Part 8: one maker (and the room's non-Bop game, where it has one) per room, from its
 *  room object to the real finish, then Back to the same room. The sound room's only
 *  activity is a Bop game (part 6). Controlled-clock makers only: the native-clock ones
 *  (Crank Works, Woolly Mammoth, Bottle Lab) keep their own legacy-path cells. */
const ROOM_FINISHES = [
  ['toybox', 'blocks', 'tiny-builders'], ['story', 'clay', 'clay-theatre'], ['story', 'stage', 'feelings-forest'],
  ['trail', 'path', 'fox-trail'], ['cozy', 'cushion-amber', 'calm-builder'], ['cozy', 'cushion-teal', 'mend-bowl'],
];
async function part8RoomFinishes(cell, record) {
  const { page, phone, viewport, context } = cell;
  await cell.go();
  await atValley(page);
  const finishes = [];
  for (const [room, spot, id] of ROOM_FINISHES) {
    const game = MAKER_GAMES.find(item => item.id === id);
    assert.ok(game, `${id} has a kids-maker-cycle driver`);
    await portal(cell, room);
    await page.locator(`[data-studio3-spot="${spot}"]`).click({ force: true });
    await cell.press(page.locator(`[data-studio3-open="${spot}"]`));
    await waitView(page, `studio-game:${id}`, `${room}/${spot}`);
    const session = page.locator('[data-studio-phase]');
    await session.waitFor();
    if (await page.locator('[data-studio-start]').count()) await cell.press(page.locator('[data-studio-start]'));
    const root = page.locator(game.selector ?? `[data-adventure="${id}"]`);
    await root.waitFor({ state: 'visible' });
    // One place model: a maker's opening shot names the room it was opened from.
    const openingPlace = page.locator('.play-opening__place');
    const opened = await openingPlace.count() ? ((await openingPlace.first().textContent()) ?? '').trim() : null;
    await pauseMakerClock(page);
    const inputs = { pointer: 0, keyboard: 0, held: 0 }, trace = [], metrics = {};
    const attrs = () => root.evaluate(element => ({ ...element.dataset })).catch(() => ({}));
    const advance = async ms => { await page.clock.runFor(ms); if (trace.length < 80) trace.push(await attrs()); };
    const exists = async selector => { const loc = page.locator(selector); return await loc.count() > 0 && await loc.first().isVisible(); };
    const press = async (loc, options = {}) => { if (phone) await loc.tap(options); else await loc.click(options); inputs.pointer++; await advance(32); };
    const key = async (loc, name) => { await loc.focus(); await loc.press(name); inputs.keyboard++; await advance(32); };
    const until = async (condition, budget, label) => {
      for (let elapsed = 0; elapsed <= budget; elapsed += 250) { if (await condition()) return; await advance(250); }
      assert.fail(`${id} (room path): ${label} did not complete within ${budget}ms of controlled game time`);
    };
    const snapshot = async label => { if (label === 'ready' || label === 'result') await shot(cell, `room-${id}-${label}`); };
    const hold = async (loc, ms) => {
      await loc.scrollIntoViewIfNeeded(); const box = await loc.boundingBox(); assert.ok(box, `${id}: the held object is rendered`);
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }; inputs.held++;
      if (phone) {
        const cdp = await context.newCDPSession(page);
        try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, radiusX: 4, radiusY: 4 }] }); await advance(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
        finally { await cdp.detach(); }
      } else { await page.mouse.move(point.x, point.y); await page.mouse.down(); try { await advance(ms); } finally { await page.mouse.up(); } }
    };
    await snapshot('ready');
    const h = { page, root, phone, inputs, lang: viewport.lang, press, key, advance, until, exists, attrs, snapshot, hold, metrics, trace };
    const played = await playMaker(h, game);
    const result = page.locator('[data-studio-phase="result"]');
    await result.waitFor({ state: 'visible' });
    const finishPlace = ((await page.locator('[data-studio-place]').first().textContent()) ?? '').trim();
    if (opened !== null) assert.equal(opened, finishPlace, `${id}: the opening shot names the room it was opened from`);
    if (game.creation) assert.equal(await page.locator('[data-studio-created]').getAttribute('data-studio-created'), game.creation, `${id}: the room-path finish shows the made ${game.creation}`);
    await noOverflow(page, `${id} room-path result`);
    await page.clock.resume();
    await shot(cell, `room-${id}-result`);
    await barBack(cell);
    await atRoom(page, room);
    finishes.push({ id, path: `${room}/${spot}`, place: finishPlace, openingPlace: opened, inputs, backTo: room, played: Object.keys(played ?? {}).length });
    await barBack(cell);
    await atValley(page);
  }
  record.part8 = finishes;
}


/** Part 8: the bush's Kept pin offset per screen size, so EN and HE cells compare. */
const keptPinAt = new Map();
async function part9HomeFinish(cell, record) {
  const { page, viewport } = cell;
  await cell.go();
  await atValley(page);
  // Full bleed: no frame, no grey margins (the 1180 px frame is the legacy home's).
  const bleed = await page.locator('[data-studio3-home]').evaluate(el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width) }; });
  assert.deepEqual(bleed, { x: 0, w: viewport.w }, 'The valley is full bleed');
  // Every dock button carries its word, not an icon alone.
  const dock = await page.locator('.s3-dock button').evaluateAll(els => els.map(el => el.innerText.trim()));
  assert.equal(dock.length, 5, 'The dock has five buttons');
  for (const word of dock) assert.ok(word.length > 0, `Every dock button shows a word (${JSON.stringify(dock)})`);
  await minTarget(page.locator('.s3-dock button'), 'labelled dock');
  // The today card holds the confirmed creation (no plan here) and opens its maker.
  const card = page.locator('[data-studio3-continue="textile"]');
  await card.waitFor();
  await minTarget(card, 'Continue card');
  assert.ok(!/saved|נשמר/i.test(await card.innerText()), 'The Continue card never says "saved"');
  // Sprout's hint carries "Take me" from the first paint, hero or not (the quest, which the
  // Continue card displaced, comes first).
  const take = page.locator('[data-studio3-take-me]');
  assert.equal(await take.count(), 1, '"Take me" is there from the first paint');
  await minTarget(take, 'Take me');
  assert.equal(await take.getAttribute('data-studio3-take-me'), 'quest', "Sprout's first hint is the displaced quest");
  await shot(cell, 'home-continue');
  await cell.press(page.locator('.s3-dock [aria-controls="s3-all-games"]'));
  const doors = await page.locator('#s3-all-games [data-studio3-world]').evaluateAll(els => els.map(el => ({ id: el.dataset.studio3World, hero: !!el.querySelector('.s3-door__hero > *') })));
  assert.equal(doors.length, 4, 'All games keeps the four world doors');
  for (const door of doors) assert.ok(door.hero, `All games ${door.id} shows the child's hero`);
  await shot(cell, 'home-all-games');
  await cell.press(page.locator('.s3-sheet .s3-door--close'));
  await cell.press(card);
  await waitView(page, 'studio-game:stitch-garden', 'Continue my creation opens Stitch Garden');
  // The maker offers the saved cloth back ("Keep stitching my garden") once its opening ends.
  const reopen = page.getByRole('button', { name: /Keep stitching my garden|להמשיך לרקום את הגינה/ });
  for (let i = 0; i < 40 && !(await reopen.count()); i++) await page.clock.runFor(500);
  assert.equal(await reopen.count(), 1, 'Stitch Garden offers the saved cloth back');
  await shot(cell, 'continue-reopen');
  // One Back from the maker is the valley (C's origin: opened from home).
  await barBack(cell);
  await atValley(page);
  await cell.press(take);
  await waitView(page, 'studio-quest', 'Take me opens the hint');
  // One Back from the hint's place is the valley too.
  await barBack(cell);
  await atValley(page);
  // A kept activity: the Mystery Trail's bush (Memory) wears "Kept"; its Play button reads the description.
  await portal(cell, 'trail');
  const roomBleed = await page.locator('[data-studio3-room]').evaluate(el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width) }; });
  assert.deepEqual(roomBleed, { x: 0, w: viewport.w }, 'The room is full bleed');
  assert.equal(await page.locator('[data-studio3-spot="bush"]').getAttribute('data-kept'), 'true', 'The kept activity is marked');
  assert.equal(await page.locator('[data-studio3-kept="bush"]').count(), 1, 'Its pin says Kept');
  // The Kept pin sits where the EN one does in either language (the plate is LTR; a dir on the
  // pin box would flip its insets): centred on a zone spot, past the inline-end corner otherwise.
  const pin = await page.evaluate(() => {
    const spot = document.querySelector('[data-studio3-spot="bush"]'), pill = document.querySelector('[data-studio3-kept="bush"]');
    const a = spot.getBoundingClientRect(), b = pill.getBoundingClientRect();
    return { zone: spot.hasAttribute('data-zone'), dx: Math.round(b.x + b.width / 2 - (a.x + a.width / 2)), dy: Math.round(b.y + b.height / 2 - (a.y + a.height / 2)), right: Math.round(b.right - a.right), dir: getComputedStyle(pill).direction };
  });
  assert.equal(pin.dir, 'ltr', 'The Kept pin box stays LTR with the plate');
  if (pin.zone) assert.ok(Math.abs(pin.dx) <= 3 && Math.abs(pin.dy) <= 3, `The Kept pin is centred on its zone (${JSON.stringify(pin)})`);
  else assert.ok(pin.right >= 0, `The Kept pin sits past the spot's right corner (${JSON.stringify(pin)})`);
  const seen = keptPinAt.get(`${viewport.w}x${viewport.h}`);
  if (seen) assert.ok(Math.abs(seen.dx - pin.dx) <= 3 && Math.abs(seen.dy - pin.dy) <= 3, `The Kept pin matches the other language's position (${JSON.stringify({ seen, pin })})`);
  else keptPinAt.set(`${viewport.w}x${viewport.h}`, pin);
  assert.equal(await page.locator('[data-studio3-spot="barrel"]').getAttribute('data-kept'), 'false', 'An unplayed activity is not marked');
  await hitTest(page, 'bush');
  await shot(cell, 'room-kept');
  await page.locator('[data-studio3-spot="bush"]').click({ force: true });
  const line = page.locator('[data-studio3-open="bush"] [data-studio3-play-line]');
  await line.waitFor();
  assert.ok((await line.innerText()).trim().length > 0, 'The Play button carries a one-line description');
  const play = await page.locator('[data-studio3-open="bush"]').boundingBox();
  assert.ok(play && play.y >= 0 && play.y + play.height <= viewport.h + 1 && play.x >= 0 && play.x + play.width <= viewport.w + 1, `The Play button stays on the screen (${JSON.stringify(play)})`);
  await shot(cell, 'room-play-line');
  await noOverflow(page, 'room with the Play line');
  record.part8 = { dock, doors: doors.map(d => d.id), bleed: bleed.w };
}

// ── Matrix ──────────────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const results = [], failures = [], started = Date.now();
const runs = [
  [1, 'valley', part1Valley, {}],
  [2, 'rooms-74m', part2Rooms, { months: 74 }],
  [2, 'rooms-38m', part2Rooms, { months: 38 }, ['mobile-en', 'desktop-he']],
  [3, 'garage-74m', part3Garage, { months: 74 }],
  [3, 'garage-38m', part3Garage, { months: 38 }, ['mobile-he']],
  [3, 'garage-motion', part3RunMotion, { motion: 'no-preference' }, ['desktop-en']],
  [4, 'exit', part4Exit, {}],
  [4, 'exit-real-time', part4ExitRealTime, { clock: false }, ['mobile-he']],
  [5, 'restore', part5Restore, {}],
  [6, 'paths', part6Paths, {}],
  [7, 'plan', part7Plan, { plan: true }],
  [7, 'quest', part7Quest, {}],
  [8, 'room-finishes', part8RoomFinishes, {}, ['desktop-en', 'mobile-en', 'mobile-he']],
  [9, 'home-finish', part9HomeFinish, { made: true }],
];
try {
  for (const viewport of RELEASE_VIEWPORTS) for (const [part, name, run, options, only] of runs) {
    if (!PARTS.has(part) || (only && !only.includes(viewport.id))) continue;
    const cell = await openCell(browser, viewport, options);
    const record = { part, name, viewport: viewport.id, lang: viewport.lang };
    const t0 = Date.now();
    try {
      await run(cell, record);
      const problems = cell.problems.filter(problem => !problem.includes('/_proof/hero/sheet.json'));
      assert.deepEqual(problems, [], 'No page error, console error, failed resource or outside request');
      record.passed = true;
    } catch (error) {
      record.passed = false;
      record.error = String(error?.message ?? error);
      record.problems = cell.problems;
      await cell.page.screenshot({ path: path.join(output, `failed-${viewport.id}-${name}.png`) }).catch(() => {});
      failures.push(`${viewport.id} part ${part} ${name}: ${record.error}`);
    } finally {
      record.ms = Date.now() - t0;
      results.push(record);
      await cell.context.close();
    }
    console.log(`Kids Studio 3.0 ${record.passed ? 'ok  ' : 'FAIL'} ${viewport.id} part ${part} ${name} (${(record.ms / 1000).toFixed(1)} s)${record.passed ? '' : `: ${record.error}`}`);
  }
} finally {
  await browser.close();
  server.close();
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: !failures.length, seconds: Math.round((Date.now() - started) / 1000), scope: 'real KidModeOverlay on synthetic preview adapters; Chromium, not a physical device; sound muted', results }, null, 2));
}
if (failures.length) {
  console.error(`Kids Studio 3.0: ${failures.length} failed\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`Kids Studio 3.0: ${results.length} cells passed in ${Math.round((Date.now() - started) / 1000)} s (valley, rooms, garage, exits, restore, 3.0 paths, plan rail).`);
