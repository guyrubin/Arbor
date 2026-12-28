/** Kids Studio waves 5–6 guard (W7 gap 4): rendered asserts that lock in what waves 5 and 6
 * shipped, so none of it can regress silently. Driven through the REAL Kid Mode overlay on the
 * synthetic preview adapters (`dist-studio-preview`, `?studio3Overlay`), like kids-studio3-browser.
 *
 *   A. Sound room (W6 gap 5): every beat pad and control (Play, Mix it up, speeds, Sound off) is
 *      at least 48 x 48 CSS px, and no two pads' hit areas overlap.
 *   B. Wind-up Racer focus (W6 gap 3): keyboard only, from the Chaos Garage's Big track through
 *      opening → wind → crouch → run → rest → wind again → arrival, focus is never left on <body>
 *      or outside the Kid Mode dialog after a phase change (beyond a brief hand-over), and the
 *      arrival card takes it. The same walk checks E on the drive (winding, rest, arrival).
 *   C. The Festival of Many Flowers (W6 gap 1): on the smallest phone box (se, 375 x 667) the
 *      cover, every page and THE END fit without the text sheet scrolling, nothing of the
 *      reader below the fold, EN and HE. (W9 gap 4) Sewing each flower on leaves the picture's
 *      window and plate exactly where they were.
 *   D. Escape (W6 gap 2): Escape closes the Kid Mode book reader, Kid Mode stays open, and focus
 *      returns to the book tile that opened it.
 *   E. Under the kid bar (W5 D2/D5/D7): on the wave-4/5 mission surfaces (The Lost Tune, The
 *      Bottle Post; the Garage → Big track drive and its arrival card in B) no control or text sits
 *      under the kid bar, at the top of each state and scrolled to its end.
 *   F. Room spots on tablets (W8 gap 1): in every room, at each of the four tablet boxes (768 x
 *      1024, 820 x 1180, 1024 x 768, 1180 x 820; the tablet cell is resized, EN and HE), no spot,
 *      cast member or mission door on the plate sits under the kid bar, no two hit areas overlap,
 *      each is at least 48 x 48 CSS px, and the Play pill of a spot near the top opens below the bar.
 *   G. Games behind All games (W8 gap 2): Hero Band's move pads sit inside its stage (not
 *      clipped), and on the tablet its pads and controls and Calm Builder's HUD buttons are 48 px.
 *   I. Phones (W9): on the smallest phone box (se) Hero Band fits the screen in its first beat,
 *      while building your own dance and in the show: nothing scrolls, every pad, step and button
 *      is on screen below the kid bar, at least 48 x 48 and clear of the others. Every kid bar
 *      button is at least 48 x 48 in a game, in each room and in My creations.
 *   B is 0 ms since W8 gap 3: no 40 ms sample and no painted frame has focus off the dialog.
 *   H. Room spots on phones (W9 gaps 1-3): the same as F at every phone box of record
 *      (DEVICE_VIEWPORTS se, mobile, safari, plus and landscape; the se cell is resized, EN and HE),
 *      plus: the scroll arrows never sit over a spot, its pin, the crew, a mission door or the
 *      guide's button (start, quarters and end of the pan), and a chosen spot's Play pill follows
 *      a turn of the phone (upright → on its side → upright): below the bar, on screen, off its spot.
 *   J. The book picture on landscape tablets (W11): at 1024 x 768 and 1180 x 820 (the tablet cell is
 *      resized) the open book's picture keeps its size and place while every piece of a repair page
 *      is put back by keyboard (Five Smooth Stones p7b, Festival p3a, Abram p7b, EN and HE), cast whole, at
 *      its own aspect, the words fit, and keyboard focus on a piece never scrolls the picture.
 *   K. W11 rooms: on the tablet cells the Toybox shelf toys stand on the shelf as tall as fits
 *      below the kid bar (up to their own height; never under W8's 8 %); on the phone cells every
 *      room's, the garage's and My creations' name takes one line (14 px or more) at every phone
 *      box, the bar keeps its height and its 48 px buttons.
 *   L. W11 desk: on desktop and laptop screens (DEVICE_VIEWPORTS desktop 1280 x 800 and wide
 *      1920 x 1080, and laptops 1280 x 720, 1366 x 768, 1440 x 900; the tablet cell is resized, EN
 *      and HE) every room passes F's rules (nothing under the kid bar, no overlapping hit areas,
 *      48 px, Play pill of a door near the top below the bar), the scroll arrows are clear of every
 *      spot, and the Toybox shelf toys stand on the shelf as tall as fits below the bar (up to
 *      their own height).
 *
 * Cells: the smallest phone box (DEVICE_VIEWPORTS `se`, read only) and ONE tablet box
 * (768 x 1024, defined here, not in the shared release config), EN and HE, reduced motion
 * (B and F run on se-en and tablet768-he; C on the phone box only). About 3.7 min.
 * Objects are found by their existing data attributes, never by coordinates.
 * Synthetic child, no API or external request, no speech, no microphone.
 *
 * Run (CI, after the preview build):
 *   npx vite build --config scripts/studio-v2-preview/vite.config.ts
 *   node scripts/kids-wave-guard-browser.mjs               # all checks, all cells
 *   node scripts/kids-wave-guard-browser.mjs --check A,D   # a subset while developing
 * Evidence: output/kids-wave-guard (screenshots and results.json). */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { DEVICE_VIEWPORTS } from './capture/release-config.mjs';

const output = path.resolve(process.env.KIDS_WAVE_GUARD_EVIDENCE_DIR || 'output/kids-wave-guard');
await mkdir(output, { recursive: true });
const checkArg = process.argv.indexOf('--check');
const CHECKS = new Set(checkArg > 0 ? process.argv[checkArg + 1].split(',') : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']);
const cellArg = process.argv.indexOf('--cell');

/** The smallest phone box of record (read from the shared config, never changed here) and one
 *  tablet held upright, defined locally. */
const PHONE = DEVICE_VIEWPORTS.filter(viewport => viewport.id.startsWith('se-'));
assert.equal(PHONE.length, 2, 'The release config still names the se phone box (EN and HE)');
const TABLET = [{ id: 'tablet768-en', w: 768, h: 1024, lang: 'en' }, { id: 'tablet768-he', w: 768, h: 1024, lang: 'he' }];
const CELLS = [...PHONE, ...TABLET].filter(cell => cellArg < 0 || process.argv[cellArg + 1].split(',').includes(cell.id));
const MIN_TARGET = 48;
const LAYER = '[data-kid-mode-layer][role="dialog"]';
const KID_BAR = 'header:has([data-kid-bar-title])';

// ── Static server for the preview build (same layout as kids-studio3-browser) ──────────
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

/** One browser context per cell and check: synthetic, muted, offline, reduced motion. */
async function openCell(browser, viewport, { months = 86 } = {}) {
  const phone = viewport.w < 500;
  const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, reducedMotion: 'reduce', hasTouch: true, isMobile: phone });
  const problems = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    // The preview probes the optional sandbox proof art; the synthetic child has none.
    if (url.origin === base && url.pathname.startsWith('/_proof/')) return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (url.origin === base && !url.pathname.startsWith('/api/')) return route.continue();
    problems.push(`unexpected request ${url.href}`);
    return route.abort();
  });
  await context.addInitScript(() => {
    localStorage.setItem('arbor.kid.readAloud.muted.studio-v2-synthetic-review', '1');
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new Error('No microphone in the wave guard'); };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', error => problems.push(`page error: ${error.message}`));
  const press = async selector => { const locator = page.locator(selector).first(); await locator.scrollIntoViewIfNeeded().catch(() => {}); await (phone ? locator.tap() : locator.click()); };
  const cell = { context, page, problems, viewport, press, phone, months, tag: viewport.id };
  cell.go = async () => {
    // Start each surface from the valley: forget the restored Kid Mode place from a previous visit.
    if (page.url().startsWith(base)) await page.evaluate(() => { localStorage.removeItem('arbor.kidmode.active'); sessionStorage.clear(); });
    await page.goto(`${base}/?studio3Overlay&lang=${viewport.lang}&months=${months}`);
    await page.locator(LAYER).waitFor();
    await page.locator('[data-studio3-home]').waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  cell.shot = name => page.screenshot({ path: path.join(output, `${viewport.id}-${name}.png`), animations: 'disabled' });
  return cell;
}
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

// ── A. Sound room targets ────────────────────────────────────────────────────────────
/** Every button the room draws: its spots, cast, the mission door, the scroll arrows, the guide's
 *  replay, the beat pads and the beat controls (Play, Mix it up, the speeds). */
const SOUND_TARGETS = '[data-studio3-room="sound"] button, [data-studio3-room="sound"] [role="button"]';
async function checkSound(cell, record) {
  const { page } = cell;
  await cell.go();
  await cell.press('[data-studio3-portal="sound"]');
  await page.locator('[data-studio3-room="sound"]').waitFor();
  await page.locator('[data-beat-pad]').first().waitFor();
  await page.locator('[data-beat-pad]').first().scrollIntoViewIfNeeded();
  await settle(page);
  const measured = await page.locator(SOUND_TARGETS).evaluateAll(elements => elements.filter(element => {
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length;
  }).map(element => {
    const box = element.getBoundingClientRect();
    const key = [...element.attributes].filter(attribute => attribute.name.startsWith('data-')).slice(0, 1).map(attribute => `${attribute.name}=${attribute.value}`).join('');
    return { pad: element.hasAttribute('data-beat-pad'), name: `${key} ${(element.getAttribute('aria-label') || element.textContent).trim().slice(0, 24)}`, x: box.x, y: box.y, w: box.width, h: box.height };
  }));
  const pads = measured.filter(target => target.pad);
  assert.ok(pads.length >= 24, `${cell.tag} Sound room: the beat grid shows its pads (${pads.length})`);
  assert.ok(measured.some(target => !target.pad), `${cell.tag} Sound room: the beat controls are drawn`);
  for (const target of measured) assert.ok(target.w >= MIN_TARGET - 0.5 && target.h >= MIN_TARGET - 0.5, `${cell.tag} Sound room: "${target.name}" is at least ${MIN_TARGET} x ${MIN_TARGET} (${target.w.toFixed(1)} x ${target.h.toFixed(1)})`);
  for (let i = 0; i < pads.length; i++) for (let j = i + 1; j < pads.length; j++) {
    const a = pads[i], b = pads[j];
    const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    assert.ok(overlapX <= 0.5 || overlapY <= 0.5, `${cell.tag} Sound room: pads "${a.name}" and "${b.name}" do not overlap (${overlapX.toFixed(1)} x ${overlapY.toFixed(1)})`);
  }
  await cell.shot('sound-room-pads');
  record.sound = { targets: measured.length, pads: pads.length, smallest: Math.min(...measured.map(target => Math.min(target.w, target.h))).toFixed(1) };
}

// ── B. Wind-up Racer focus across phases (keyboard only, Garage → Big track) ──────────
async function watchFocus(page) {
  await page.evaluate(() => {
    window.__guardFocus = [];
    let last = '';
    window.__guardFocusTimer = setInterval(() => {
      const racer = document.querySelector('[data-adventure="windup-race"]');
      const drive = document.querySelector('[data-garage-drive-stage]');
      const phase = `${drive ? `${drive.getAttribute('data-garage-drive-stage')}/` : ''}${racer?.getAttribute('data-phase') ?? (racer ? 'finished' : '-')}`;
      const active = document.activeElement;
      const where = !active || active === document.body ? 'BODY' : active.closest('[data-kid-mode-layer][role="dialog"]') ? 'dialog' : 'OUTSIDE';
      const name = !active || active === document.body ? 'body' : `${active.tagName.toLowerCase()}${[...active.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}]`).slice(0, 2).join('')}`;
      const line = `${phase} -> ${name} ${where}`;
      if (line !== last) { window.__guardFocus.push({ line, at: performance.now() }); last = line; }
    }, 40);
    // W8 gap 3: also every painted frame (rAF runs before each paint), so a hand-over shorter than
    // the 40 ms sample above is still seen if focus sits on <body> or outside the dialog for a paint.
    window.__guardFocusFrames = [];
    const frame = () => {
      const active = document.activeElement;
      if (!active || active === document.body || !active.closest('[data-kid-mode-layer][role="dialog"]')) {
        const racer = document.querySelector('[data-adventure="windup-race"]');
        const drive = document.querySelector('[data-garage-drive-stage]');
        window.__guardFocusFrames.push(`${drive?.getAttribute('data-garage-drive-stage') ?? '-'}/${racer?.getAttribute('data-phase') ?? '-'} -> ${!active || active === document.body ? 'body' : active.tagName.toLowerCase()}`);
      }
      if (window.__guardFocusTimer) window.__guardFocusRaf = requestAnimationFrame(frame);
    };
    window.__guardFocusRaf = requestAnimationFrame(frame);
  });
}
async function keyOn(page, selector, times = 1) {
  await page.locator(selector).first().focus();
  for (let i = 0; i < times; i++) await page.keyboard.press('Enter');
}
/** A phase swap may blur focus for a frame or two while the new phase mounts and takes it
 *  (useStepFocus runs after paint; 10–130 ms measured on 10 Dec 2026). Before wave 6 it stayed on
 *  <body> for whole phases (seconds). Anything left outside the dialog this long is a regression.
 *  W8 gap 3: the racer and the big track now hand focus on in the same commit as the swap (a
 *  layout effect), so the walk asserts 0 ms: no sample and no painted frame off the dialog. */
const FOCUS_HANDOVER_MS = 500;
async function checkRacerFocus(cell, record) {
  const { page } = cell;
  record.underBar = {};
  await cell.go();
  await cell.press('[data-studio3-all][aria-controls="s3-all-games"]');
  await cell.press('#s3-all-games [data-studio3-sheet-tile="chaos-garage"]');
  await page.locator('[data-studio3-garage]').waitFor();
  await keyOn(page, '[data-garage-track]');
  await page.locator('[data-garage-drive-stage="drive"] [data-adventure="windup-race"]').waitFor();
  await watchFocus(page);
  await page.locator('[data-play-skip]').waitFor({ timeout: 10_000 }).catch(() => {});
  if (await page.locator('[data-play-skip]').count()) await keyOn(page, '[data-play-skip]');
  await page.locator('[data-adventure="windup-race"][data-phase="winding"]').waitFor({ timeout: 20_000 });
  // E (W5 D2): the drive's bar and Back keep clear of the kid bar.
  await clearOfBar(cell, record, '[data-garage-drive-stage]', 'Big track winding');
  await cell.shot('big-track-winding');
  // A short wind first (one turn): the racer stops short and rests; then full winds to the flower.
  await keyOn(page, '[data-wr-wind]');
  await keyOn(page, '[data-wr-go]');
  let arrived = false;
  for (let leg = 0; leg < 6 && !arrived; leg++) {
    const stage = await Promise.race([
      page.locator('[data-garage-drive-stage="arrival"]').waitFor({ timeout: 60_000 }).then(() => 'arrival'),
      page.locator('[data-garage-drive-stage="rest"]').waitFor({ timeout: 60_000 }).then(() => 'rest'),
    ]);
    if (stage === 'arrival') { arrived = true; break; }
    await page.waitForTimeout(400);
    if (leg === 0) await clearOfBar(cell, record, '[data-garage-drive-stage]', 'Big track rest');
    await keyOn(page, '[data-garage-drive-wind]');
    await page.locator('[data-adventure="windup-race"][data-phase="winding"]').waitFor({ timeout: 20_000 });
    await keyOn(page, '[data-wr-wind]', 12);
    await keyOn(page, '[data-wr-go]');
  }
  assert.ok(arrived, `${cell.tag} Wind-up Racer: the Big track reaches its arrival card by keyboard`);
  await page.waitForTimeout(FOCUS_HANDOVER_MS + 200);
  const trail = await page.evaluate(() => { clearInterval(window.__guardFocusTimer); window.__guardFocusTimer = 0; cancelAnimationFrame(window.__guardFocusRaf); const now = performance.now(); return window.__guardFocus.map((entry, i, all) => ({ line: entry.line, ms: Math.round((all[i + 1]?.at ?? now) - entry.at) })); });
  const offFrames = await page.evaluate(() => window.__guardFocusFrames);
  record.racerFocus = trail;
  const phases = new Set(trail.map(({ line }) => line.split(' -> ')[0].split('/').pop()));
  for (const phase of ['winding', 'crouching', 'running']) assert.ok(phases.has(phase), `${cell.tag} Wind-up Racer: the walk passed through ${phase} (${[...phases].join(', ')})`);
  assert.ok(trail.some(({ line }) => line.startsWith('rest/')), `${cell.tag} Wind-up Racer: the walk passed through a rest`);
  const dropped = trail.filter(({ line, ms }) => !line.endsWith(' dialog') && ms >= FOCUS_HANDOVER_MS);
  assert.deepEqual(dropped, [], `${cell.tag} Wind-up Racer: after each phase change focus is on a control inside the Kid Mode dialog within ${FOCUS_HANDOVER_MS} ms`);
  record.focusBlurs = trail.filter(({ line }) => !line.endsWith(' dialog'));
  record.focusOffFrames = offFrames;
  assert.deepEqual(record.focusBlurs, [], `${cell.tag} Wind-up Racer: focus is never sampled off the Kid Mode dialog at a phase change (0 ms hand-over, W8)`);
  assert.deepEqual(offFrames, [], `${cell.tag} Wind-up Racer: no painted frame has focus off the Kid Mode dialog at a phase change (0 ms hand-over, W8)`);
  assert.equal(await page.evaluate(() => document.activeElement?.closest('[data-garage-drive-stage="arrival"]') ? 'arrival' : document.activeElement?.tagName), 'arrival', `${cell.tag} Wind-up Racer: the arrival card takes focus`);
  await clearOfBar(cell, record, '[data-garage-drive-stage]', 'Big track arrival');
  await cell.shot('big-track-arrival');
}

// ── C/D. The Festival of Many Flowers in the Kid Mode reader ─────────────────────────
const FESTIVAL_TILE = 'button[data-kid-library-book="festival-of-many-flowers"]';
async function openFestival(cell) {
  const { page } = cell;
  await cell.press('[data-studio3-read]');
  const tile = page.locator(FESTIVAL_TILE).first();
  await tile.waitFor();
  await tile.scrollIntoViewIfNeeded();
  await tile.focus();
  await tile.press('Enter');
  await page.locator('[data-book-reader]').waitFor();
  await page.waitForTimeout(700);
  return tile;
}
async function readerFits(cell, where) {
  const { page } = cell;
  await page.waitForTimeout(350);
  const audit = await page.evaluate(() => {
    const sheet = document.querySelector('section[data-book-text]');
    const below = [];
    for (const element of document.querySelectorAll('[data-book-reader] button, [data-book-reader] [data-book-para]')) {
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (box.bottom > innerHeight + 0.5) below.push(`${(element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 24)} @${Math.round(box.bottom)}`);
    }
    return { scrolls: sheet ? sheet.scrollHeight - sheet.clientHeight : 0, below, docScroll: document.scrollingElement.scrollHeight - innerHeight };
  });
  assert.ok(audit.scrolls <= 1, `${cell.tag} Festival ${where}: the text sheet fits without scrolling (${audit.scrolls} px more)`);
  assert.deepEqual(audit.below, [], `${cell.tag} Festival ${where}: nothing of the reader sits below the fold`);
  assert.ok(audit.docScroll <= 1, `${cell.tag} Festival ${where}: the page itself does not scroll`);
  return audit;
}
/** W8 gap 4: no cast cut-out (Gobgob on p1/p4/p5) is cut at the picture's edge — each one is whole in
 *  the picture or wholly out of it — and the picture is drawn at its own aspect (never stretched). */
async function castWhole(cell, where) {
  const { page } = cell;
  const audit = await page.evaluate(() => {
    const art = document.querySelector('[data-book-reader] [data-book-art]');
    const ar = art?.getBoundingClientRect();
    const cut = [];
    if (ar && ar.width && ar.height) for (const el of art.querySelectorAll('[data-book-overlay] .bk-overlay')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const inside = Math.min(r.right, ar.right) - Math.max(r.left, ar.left);
      if (inside > 1 && inside < r.width - 1 && r.width < ar.width - 1) cut.push(`${el.closest('[data-book-overlay]').getAttribute('data-book-overlay')} ${Math.round(inside)}/${Math.round(r.width)}`);
    }
    const img = document.querySelector('[data-book-reader] .bk-plate img');
    const pr = document.querySelector('[data-book-reader] .bk-plate')?.getBoundingClientRect();
    const stretch = img?.naturalWidth && pr?.height ? (pr.width / pr.height) / (img.naturalWidth / img.naturalHeight) : 1;
    return { cut, stretch };
  });
  assert.deepEqual(audit.cut, [], `${cell.tag} Festival ${where}: every character is whole in the picture (none cut at its edge)`);
  assert.ok(Math.abs(audit.stretch - 1) <= 0.02, `${cell.tag} Festival ${where}: the picture keeps its own aspect (${audit.stretch.toFixed(3)})`);
}
async function checkFestivalFit(cell, record) {
  const { page } = cell;
  await cell.go();
  await openFestival(cell);
  const seen = ['cover'];
  await readerFits(cell, 'cover');
  await cell.shot('festival-00-cover');
  await cell.press('[data-book-open]');
  for (let step = 0; step < 30; step++) {
    await page.waitForTimeout(700);
    if (await page.locator('[data-book-end-screen]').count()) break;
    const at = await page.locator('[data-book-page]').first().getAttribute('data-book-page');
    if (await page.locator('[data-book-choose]').count()) {
      await readerFits(cell, `page ${at}`);
      if (!seen.includes(at)) { seen.push(at); await cell.shot(`festival-${String(seen.length).padStart(2, '0')}-${at}`); }
      await cell.press('[data-book-choose]');
      await page.locator('[data-choice-card]').first().waitFor();
      await cell.press('[data-choice-card="a"]');
      await cell.press('[data-book-go]');
      continue;
    }
    const items = page.locator('[data-book-item]:not([data-done])');
    // W9 gap 4: sewing a flower on never moves or resizes the picture (its window and the plate in it).
    // The plate is read where the layout puts it (the harness's click scrolls an edge item into view).
    const picture = () => page.evaluate(() => {
      const art = document.querySelector('[data-book-reader] [data-book-art]');
      return ['[data-book-art]', '.bk-plate'].map(sel => {
        const r = document.querySelector(`[data-book-reader] ${sel}`)?.getBoundingClientRect();
        const dx = sel === '.bk-plate' && art ? art.scrollLeft : 0, dy = sel === '.bk-plate' && art ? art.scrollTop : 0;
        return r ? [r.x + dx, r.y + dy, r.width, r.height].map(v => Math.round(v)).join(',') : '-';
      }).join(' ');
    });
    const unrepaired = await items.count() ? await picture() : null;
    for (let n = 0; n < 8 && await items.count(); n++) {
      await items.first().click({ force: true });
      await page.waitForTimeout(400);
      assert.equal(await picture(), unrepaired, `${cell.tag} Festival page ${at}: the picture stays put when piece ${n + 1} is sewn on`);
    }
    await readerFits(cell, `page ${at}`);
    await castWhole(cell, `page ${at}`);
    if (!seen.includes(at)) { seen.push(at); await cell.shot(`festival-${String(seen.length).padStart(2, '0')}-${at}`); }
    const next = page.locator('[data-book-next]:not([disabled])').first();
    await next.waitFor({ timeout: 10_000 });
    await (cell.phone ? next.tap() : next.click());
  }
  await page.locator('[data-book-end-screen]').waitFor();
  await page.waitForTimeout(600);
  await readerFits(cell, 'THE END');
  seen.push('end');
  await cell.shot('festival-99-end');
  assert.ok(seen.length >= 9, `${cell.tag} Festival: the walk read the whole book (${seen.join(', ')})`);
  record.festival = seen;
}
async function checkEscape(cell, record) {
  const { page } = cell;
  await cell.go();
  await openFestival(cell);
  assert.equal(await page.evaluate(() => !!document.activeElement?.closest('[data-book-reader]')), true, `${cell.tag} Reader: focus moves into the book reader`);
  await page.keyboard.press('Escape');
  await page.locator('[data-book-reader]').waitFor({ state: 'detached', timeout: 5_000 }).catch(() => assert.fail(`${cell.tag} Reader: Escape closes the Kid Mode book reader`));
  await page.waitForTimeout(300);
  assert.equal(await page.locator(LAYER).count(), 1, `${cell.tag} Reader: Escape leaves Kid Mode open`);
  assert.equal(await page.locator(FESTIVAL_TILE).count(), 1, `${cell.tag} Reader: the book shelf is back`);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-kid-library-book')), 'festival-of-many-flowers', `${cell.tag} Reader: focus returns to the book that opened it`);
  await cell.shot('reader-escape-returned');
  record.escape = 'closed, focus on the opener';
}

// ── E. Nothing under the kid bar on the mission surfaces ───────────────────────────────
/** Every visible control and text line in `scope` that overlaps the kid bar and is covered by it
 *  there. The surface's top, then each of its scrollers moved to the end. */
async function underBar(page, scope) {
  return page.evaluate(({ scope, KID_BAR }) => {
    const bar = document.querySelector(KID_BAR);
    if (!bar) return ['(no kid bar)'];
    const barBox = bar.getBoundingClientRect();
    const roots = [...document.querySelectorAll(scope)];
    const label = element => (element.getAttribute('aria-label') || element.textContent || element.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
    const visible = element => { const style = getComputedStyle(element), box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && Number(style.opacity) > 0.05; };
    const out = new Set();
    for (const root of roots) {
      const candidates = [...root.querySelectorAll('button, a[href], input, [tabindex="0"], h1, h2, h3, p, li')];
      for (const element of candidates) {
        if (!visible(element) || element.closest(KID_BAR)) continue;
        const box = element.getBoundingClientRect();
        if (!(box.top < barBox.bottom - 2 && box.bottom > barBox.top && box.left < barBox.right && box.right > barBox.left)) continue;
        const x = Math.min(Math.max(box.left + box.width / 2, barBox.left + 1), barBox.right - 1);
        const y = Math.max(box.top + 2, barBox.bottom - 4);
        const hit = document.elementFromPoint(x, y);
        if (hit && bar.contains(hit)) out.add(label(element));
      }
    }
    return [...out];
  }, { scope, KID_BAR });
}
async function scrollEnd(page, scope) {
  await page.evaluate(scope => {
    for (const root of document.querySelectorAll(scope)) for (const element of [root, ...root.querySelectorAll('*')]) {
      if (element.scrollHeight > element.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(element).overflowY)) element.scrollTop = element.scrollHeight;
    }
  }, scope);
  await settle(page);
}
async function scrollTop(page, scope) {
  await page.evaluate(scope => { for (const root of document.querySelectorAll(scope)) for (const element of [root, ...root.querySelectorAll('*')]) if (element.scrollTop) element.scrollTop = 0; }, scope);
  await settle(page);
}
async function clearOfBar(cell, record, scope, state) {
  const { page } = cell;
  await page.waitForTimeout(350);
  await scrollTop(page, scope);
  const top = await underBar(page, scope);
  await scrollEnd(page, scope);
  const end = await underBar(page, scope);
  await scrollTop(page, scope);
  record.underBar[state] = { top, end };
  assert.deepEqual(top, [], `${cell.tag} ${state}: nothing under the kid bar`);
  assert.deepEqual(end, [], `${cell.tag} ${state} (scrolled to its end): nothing under the kid bar`);
}
async function checkUnderBar(cell, record) {
  const { page, press } = cell;
  record.underBar = {};
  // (The Big track drive and its arrival card are checked in B, on the same keyboard walk.)
  // The Lost Tune (sound room).
  await cell.go();
  await press('[data-studio3-portal="sound"]');
  await page.locator('[data-studio3-room="sound"]').waitFor();
  await press('[data-band-entry]');
  await press('[data-band-open]');
  await page.locator('[data-band="invite"]').waitFor();
  await clearOfBar(cell, record, '.band', 'Lost Tune invite');
  await press('[data-band-go="build"]');
  await page.locator('[data-band="build"]').waitFor();
  for (const layer of ['beat', 'bass', 'melody']) { await press(`[data-band-layer="${layer}"]`); await page.waitForTimeout(300); }
  await clearOfBar(cell, record, '.band', 'Lost Tune build');
  await cell.shot('lost-tune-build');
  await press('[data-band-go="perform"]');
  await page.locator('[data-band="finish"]').waitFor({ timeout: 25_000 });
  await clearOfBar(cell, record, '.band', 'Lost Tune finish');
  await press('[data-band-close]');
  // The Bottle Post (trail room, no kept bottle: the ready path).
  await cell.go();
  await press('[data-studio3-portal="trail"]');
  await page.locator('[data-studio3-room="trail"]').waitFor();
  await press('[data-bottle-post-door]');
  await page.locator('[data-bottle-post="invite"]').waitFor();
  await clearOfBar(cell, record, '.bp', 'Bottle Post invite');
  await press('[data-bottle-post-go="ready"]');
  await page.locator('[data-bottle-post="ready"]').waitFor();
  await press('[data-bottle-post-go="pick"]');
  await page.locator('[data-bottle-post="pick"]').waitFor();
  await press('button[data-bottle-post-note="sun"]');
  await clearOfBar(cell, record, '.bp', 'Bottle Post pick');
  await cell.shot('bottle-post-pick');
  await press('[data-bottle-post-cap]');
  await press('[data-bottle-post-go="float"]');
  await page.locator('[data-bottle-post="float"]').waitFor();
  await press('[data-bottle-post-go="finish"]');
  await page.locator('[data-bottle-post="finish"]').waitFor();
  await clearOfBar(cell, record, '.bp', 'Bottle Post finish');
  await press('[data-bottle-post-close]');
}

// ── F. Room spots on tablets ─────────────────────────────────────────────────────────────
/** The four tablet boxes (defined here, like TABLET; the release config is not changed). */
const TABLET_BOXES = [[768, 1024], [820, 1180], [1024, 768], [1180, 820]];
const ROOMS = ['toybox', 'story', 'sound', 'trail', 'cozy'];
/** Every tappable thing on the plate (spots, cast, mission doors; not the Play pill), in plate
 *  coordinates (the plate scrolls sideways, so its own box is the frame), and the bar's bottom. */
async function plateTargets(page) {
  return page.evaluate(KID_BAR => {
    const plate = document.querySelector('.s3-room__plate'), p = plate.getBoundingClientRect();
    const bar = document.querySelector(KID_BAR).getBoundingClientRect();
    const name = element => element.getAttribute('data-studio3-spot') || (element.getAttribute('data-studio3-cast') && `cast ${element.getAttribute('data-studio3-cast')}`) || element.getAttribute('aria-label') || element.className;
    const targets = [...plate.querySelectorAll('button, [role="button"]')].filter(element => {
      const style = getComputedStyle(element), box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && !element.closest('.s3-play');
    }).map(element => { const box = element.getBoundingClientRect(); return { name: name(element), x: box.left - p.left, y: box.top - p.top, w: box.width, h: box.height }; });
    return { barBottom: bar.bottom - p.top, targets };
  }, KID_BAR);
}
async function checkTabletRooms(cell, record) {
  const { page, press } = cell;
  record.rooms = {};
  for (const room of ROOMS) {
    await page.setViewportSize({ width: TABLET_BOXES[0][0], height: TABLET_BOXES[0][1] });
    await cell.go();
    await press(`[data-studio3-portal="${room}"]`);
    await page.locator(`[data-studio3-room="${room}"]`).waitFor();
    for (const [w, h] of TABLET_BOXES) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page); await settle(page);
      const where = `${cell.tag} ${room} at ${w}x${h}`;
      const { barBottom, targets } = await plateTargets(page);
      record.rooms[`${room} ${w}x${h}`] = targets.length;
      for (const t of targets) {
        assert.ok(t.y >= barBottom - 1, `${where}: "${t.name}" is clear of the kid bar (top ${t.y.toFixed(1)} < ${barBottom.toFixed(1)})`);
        assert.ok(t.w >= MIN_TARGET - 0.5 && t.h >= MIN_TARGET - 0.5, `${where}: "${t.name}" is at least ${MIN_TARGET} px (${t.w.toFixed(1)} x ${t.h.toFixed(1)})`);
      }
      for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i], b = targets[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        assert.ok(overlapX <= 0.5 || overlapY <= 0.5, `${where}: "${a.name}" and "${b.name}" do not overlap (${overlapX.toFixed(1)} x ${overlapY.toFixed(1)})`);
      }
      // A door near the top: its Play pill would fit above it on the plate, but not below the bar.
      const high = await page.locator('.s3-room__plate [data-studio3-spot][aria-expanded]').evaluateAll((elements, bar) => elements
        .filter(element => element.getBoundingClientRect().top < bar + 160).map(element => [element.getAttribute('data-studio3-spot')]), barBottom);
      for (const [key] of high) {
        const spot = page.locator(`.s3-room__plate [data-studio3-spot="${key}"]`);
        await spot.evaluate(element => { const box = element.getBoundingClientRect(); element.closest('.s3-room__scroll').scrollBy({ left: box.x + box.width / 2 - innerWidth / 2, behavior: 'instant' }); });
        await spot.tap(); // a first tap chooses it (a second would open it)
        const pill = page.locator(`[data-studio3-open="${key}"]`);
        await pill.waitFor();
        await settle(page);
        const pillTop = await pill.evaluate(element => element.getBoundingClientRect().top);
        const barNow = await page.locator(KID_BAR).evaluate(element => element.getBoundingClientRect().bottom);
        assert.ok(pillTop >= barNow - 1, `${where}: the Play pill of "${key}" opens below the kid bar (top ${pillTop.toFixed(1)} < ${barNow.toFixed(1)})`);
        // A cast member's tap lets go of the chosen door (a second tap on the door would open it).
        await page.locator('.s3-room__plate [data-studio3-cast]').first().evaluate(element => element.click());
        await page.locator(`[data-studio3-open="${key}"]`).waitFor({ state: 'detached' });
      }
    }
    await cell.shot(`tablet-${room}`);
  }
}

// ── G. Games behind All games (W8 gap 2) ───────────────────────────────────────────────
/** Hero Band: every move pad is inside its stage, not clipped off (The Lost Tune's 1600:893
 *  .band-stage once reached it and hid the pads on every screen); on the tablet each pad, Pause
 *  and the guide's "Hear it again" are 48 px targets. Calm Builder: its HUD buttons are 48 px on
 *  the tablet. */
async function checkGames(cell, record) {
  const { page } = cell;
  const tablet = !cell.phone;
  await cell.go();
  // The same gated tiles in Games and Make have an invitation and can be
  // explored physically left/right. Escape closes the sheet, never Kid Mode.
  for (const kind of ['all', 'make']) {
    const trigger = `[data-studio3-${kind}]`;
    await cell.press(trigger);
    const tiles = page.locator('.s3-sheet button.s3-tile');
    await tiles.first().waitFor();
    const valid = await tiles.evaluateAll(list => list.every(tile =>
      tile.getAttribute('aria-label')?.trim() && tile.getAttribute('aria-description')?.trim()
      && tile.querySelector('.s3-tile__title')?.textContent?.trim() === tile.getAttribute('aria-label').trim()
      && tile.querySelector('.s3-tile__title').scrollWidth <= tile.querySelector('.s3-tile__title').clientWidth + 2
      && tile.scrollWidth <= tile.clientWidth + 2));
    assert.ok(valid, `${cell.tag} ${kind}: every card has a title and invitation that fit`);
    const row = page.locator('.s3-sheet__tiles:has(button.s3-tile:nth-child(2))').first();
    await row.locator('button.s3-tile').first().focus();
    await page.keyboard.press(cell.viewport.lang === 'he' ? 'ArrowLeft' : 'ArrowRight');
    assert.ok(await row.locator('button.s3-tile').nth(1).evaluate(tile => tile === document.activeElement),
      `${cell.tag} ${kind}: focus follows the visual row`);
    await page.keyboard.press('Escape');
    await tiles.first().waitFor({ state: 'detached' });
    assert.ok(await page.locator(LAYER).isVisible(), `${cell.tag}: parent gate stays locked`);
    await page.locator(`${trigger}:focus`).waitFor();
  }
  await cell.press('[data-studio3-all][aria-controls="s3-all-games"]');
  await cell.press('#s3-all-games [data-studio3-sheet-tile="rhythm-garden"]');
  await page.locator('[data-studio-start]').waitFor();
  await cell.press('[data-studio-start]');
  await page.locator('.adventure--band .band-pad').first().waitFor({ state: 'attached' });
  await settle(page);
  const band = await page.evaluate(() => {
    const stage = document.querySelector('.adventure--band .band-stage').getBoundingClientRect();
    const box = el => { const r = el.getBoundingClientRect(); return { name: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 24), x: r.x, y: r.y, w: r.width, h: r.height }; };
    return { stage: { x: stage.x, y: stage.y, w: stage.width, h: stage.height }, pads: [...document.querySelectorAll('.adventure--band .band-pad')].map(box), controls: [...document.querySelectorAll('.adventure--band .adventure-guide-replay, .adventure--band .adventure-actions button')].filter(el => el.getClientRects().length).map(box) };
  });
  assert.ok(band.pads.length >= 3, `${cell.tag} Hero Band: the move pads are drawn (${band.pads.length})`);
  for (const pad of band.pads) assert.ok(pad.y >= band.stage.y - 0.5 && pad.y + pad.h <= band.stage.y + band.stage.h + 0.5 && pad.x >= band.stage.x - 0.5 && pad.x + pad.w <= band.stage.x + band.stage.w + 0.5,
    `${cell.tag} Hero Band: pad "${pad.name}" sits inside its stage, not clipped (pad ${pad.y.toFixed(0)}..${(pad.y + pad.h).toFixed(0)}, stage ${band.stage.y.toFixed(0)}..${(band.stage.y + band.stage.h).toFixed(0)})`);
  if (tablet) for (const target of [...band.pads, ...band.controls]) assert.ok(target.w >= MIN_TARGET - 0.5 && target.h >= MIN_TARGET - 0.5, `${cell.tag} Hero Band: "${target.name}" is at least ${MIN_TARGET} x ${MIN_TARGET} (${target.w.toFixed(1)} x ${target.h.toFixed(1)})`);
  await cell.shot('hero-band');
  record.heroBand = { pads: band.pads.length, stageH: Math.round(band.stage.h) };
  if (!tablet) return;
  await cell.go();
  await cell.press('[data-studio3-all][aria-controls="s3-all-games"]');
  await cell.press('#s3-all-games [data-studio3-sheet-tile="calm-builder"]');
  await page.locator('[data-studio-start], [data-cc-undo]').first().waitFor();
  if (await page.locator('[data-studio-start]').count()) await cell.press('[data-studio-start]');
  await page.locator('[data-cc-undo]').waitFor();
  await settle(page);
  const hud = await page.locator('.cc-actions .play-button').evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { name: el.getAttribute('aria-label') || el.textContent.trim(), w: r.width, h: r.height }; }));
  assert.ok(hud.length >= 3, `${cell.tag} Calm Builder: its HUD buttons are drawn (${hud.length})`);
  for (const target of hud) assert.ok(target.w >= MIN_TARGET - 0.5 && target.h >= MIN_TARGET - 0.5, `${cell.tag} Calm Builder: "${target.name}" is at least ${MIN_TARGET} x ${MIN_TARGET} (${target.w.toFixed(1)} x ${target.h.toFixed(1)})`);
  record.calmHud = hud.length;
}

// ── H. Room spots on phones ──────────────────────────────────────────────────────────────
/** The phone boxes of record, read from the shared config (never changed here). */
const PHONE_BOXES = [...new Map(DEVICE_VIEWPORTS.filter(viewport => /^(se|mobile|safari|plus|landscape)-/.test(viewport.id)).map(viewport => [`${viewport.w}x${viewport.h}`, [viewport.w, viewport.h]])).values()];
assert.equal(PHONE_BOXES.length, 5, 'The release config still names the five phone boxes');
const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
/** Every visible pan arrow and whatever tappable thing it sits over (screen boxes). */
async function arrowsOver(page) {
  return page.evaluate(KID_BAR => {
    const bar = document.querySelector(KID_BAR).getBoundingClientRect(), out = [];
    const things = [...document.querySelectorAll('.s3-room__plate button, .s3-room__plate [role="button"], .s3-room__plate .s3-pin, .s3-room .s3-host button')]
      .filter(element => !element.closest('.s3-play')).map(element => [element, element.getBoundingClientRect()]).filter(([, box]) => box.width > 0);
    for (const arrow of document.querySelectorAll('.s3-pan')) {
      if (getComputedStyle(arrow).visibility === 'hidden') continue;
      const a = arrow.getBoundingClientRect();
      if (a.top < bar.bottom - 1) out.push(`${arrow.dataset.side} arrow under the kid bar`);
      for (const [element, t] of things) if (Math.min(a.right, t.right) - Math.max(a.left, t.left) > 0.5 && Math.min(a.bottom, t.bottom) - Math.max(a.top, t.top) > 0.5)
        out.push(`${arrow.dataset.side} arrow over "${element.getAttribute('data-studio3-spot') || element.getAttribute('data-studio3-cast') || element.getAttribute('aria-label') || element.className}"`);
    }
    return out;
  }, KID_BAR);
}
async function checkPhoneRooms(cell, record) {
  const { page } = cell;
  record.rooms = {};
  for (const room of ROOMS) {
    await page.setViewportSize({ width: cell.viewport.w, height: cell.viewport.h });
    await cell.go();
    await cell.press(`[data-studio3-portal="${room}"]`);
    await page.locator(`[data-studio3-room="${room}"]`).waitFor();
    for (const [w, h] of PHONE_BOXES) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page); await settle(page);
      const where = `${cell.tag} ${room} at ${w}x${h}`;
      const { barBottom, targets } = await plateTargets(page);
      record.rooms[`${room} ${w}x${h}`] = targets.length;
      for (const t of targets) {
        assert.ok(t.y >= barBottom - 1, `${where}: "${t.name}" is clear of the kid bar (top ${t.y.toFixed(1)} < ${barBottom.toFixed(1)})`);
        assert.ok(t.w >= MIN_TARGET - 0.5 && t.h >= MIN_TARGET - 0.5, `${where}: "${t.name}" is at least ${MIN_TARGET} px (${t.w.toFixed(1)} x ${t.h.toFixed(1)})`);
      }
      for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i], b = targets[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        assert.ok(overlapX <= 0.5 || overlapY <= 0.5, `${where}: "${a.name}" and "${b.name}" do not overlap (${overlapX.toFixed(1)} x ${overlapY.toFixed(1)})`);
      }
      // The arrows, at the start, the quarters and the end of the pan.
      for (const at of [0, 0.25, 0.5, 0.75, 1]) {
        await page.locator('.s3-room__scroll').evaluate((element, f) => {
          const max = element.scrollWidth - element.clientWidth;
          element.scrollTo({ left: (getComputedStyle(element).direction === 'rtl' ? -1 : 1) * max * f, behavior: 'instant' });
        }, at);
        await settle(page); await settle(page);
        assert.deepEqual(await arrowsOver(page), [], `${where}: the scroll arrows are clear of every spot at ${at * 100}% of the pan`);
      }
      // A door near the top: its Play pill opens below the bar.
      const high = await page.locator('.s3-room__plate [data-studio3-spot][aria-expanded]').evaluateAll((elements, bar) => elements
        .filter(element => element.getBoundingClientRect().top < bar + 160).map(element => element.getAttribute('data-studio3-spot')), barBottom);
      for (const key of high) {
        const spot = page.locator(`.s3-room__plate [data-studio3-spot="${key}"]`);
        await spot.evaluate(element => { const box = element.getBoundingClientRect(); element.closest('.s3-room__scroll').scrollBy({ left: box.x + box.width / 2 - innerWidth / 2, behavior: 'instant' }); });
        await spot.tap();
        const pill = page.locator(`[data-studio3-open="${key}"]`);
        await pill.waitFor();
        await settle(page);
        const pillTop = await pill.evaluate(element => element.getBoundingClientRect().top);
        const barNow = await page.locator(KID_BAR).evaluate(element => element.getBoundingClientRect().bottom);
        assert.ok(pillTop >= barNow - 1, `${where}: the Play pill of "${key}" opens below the kid bar (top ${pillTop.toFixed(1)} < ${barNow.toFixed(1)})`);
        await page.locator('.s3-room__plate [data-studio3-cast]').first().evaluate(element => element.click());
        await page.locator(`[data-studio3-open="${key}"]`).waitFor({ state: 'detached' });
      }
    }
    await cell.shot(`phone-${room}`);
  }
  // A turn of the phone while a spot is chosen: the Play pill follows (the Toybox's garage door).
  await page.setViewportSize({ width: cell.viewport.w, height: cell.viewport.h });
  await cell.go();
  await cell.press('[data-studio3-portal="toybox"]');
  await page.locator('[data-studio3-room="toybox"]').waitFor();
  const door = page.locator('.s3-room__plate [data-studio3-spot="chaosGarage"]');
  await door.evaluate(element => { const box = element.getBoundingClientRect(); element.closest('.s3-room__scroll').scrollBy({ left: box.x + box.width / 2 - innerWidth / 2, behavior: 'instant' }); });
  await door.tap();
  const pill = page.locator('[data-studio3-open="chaosGarage"]');
  await pill.waitFor();
  const landscape = PHONE_BOXES.find(([w, h]) => w > h);
  for (const [w, h] of [landscape, [cell.viewport.w, cell.viewport.h]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(450); // the chosen spot's smooth scroll back into view lands
    await settle(page);
    const placed = await page.evaluate(KID_BAR => {
      const p = document.querySelector('[data-studio3-open="chaosGarage"]').getBoundingClientRect(), s = document.querySelector('[data-studio3-spot="chaosGarage"]').getBoundingClientRect();
      return { pill: p.toJSON(), spot: s.toJSON(), bar: document.querySelector(KID_BAR).getBoundingClientRect().bottom, vw: innerWidth, vh: innerHeight };
    }, KID_BAR);
    const where = `${cell.tag} toybox turned to ${w}x${h}`;
    assert.ok(placed.pill.top >= placed.bar - 1, `${where}: the Play pill stays below the kid bar (${placed.pill.top.toFixed(1)} < ${placed.bar.toFixed(1)})`);
    assert.ok(placed.pill.left >= -0.5 && placed.pill.right <= placed.vw + 0.5 && placed.pill.bottom <= placed.vh + 0.5, `${where}: the Play pill is on screen (${placed.pill.left.toFixed(0)}..${placed.pill.right.toFixed(0)} x ${placed.pill.top.toFixed(0)}..${placed.pill.bottom.toFixed(0)})`);
    assert.ok(!overlaps(placed.pill, placed.spot), `${where}: the Play pill does not cover its door`);
    assert.ok((placed.spot.left + placed.spot.right) / 2 >= 0 && (placed.spot.left + placed.spot.right) / 2 <= placed.vw, `${where}: the chosen door is back in view`);
    assert.ok(Math.abs((placed.pill.left + placed.pill.right) / 2 - (placed.spot.left + placed.spot.right) / 2) <= placed.vw / 2, `${where}: the Play pill stands by its door`);
  }
  record.turned = true;
}

// ── I. Hero Band and the kid bar on the smallest phone (W9) ───────────────────────────────
/** Self-contained (W9): Hero Band in three phases and the kid bar in a game, each room and My
 *  creations, on the se phone box. Targets are read by their data attributes and classes. */
async function checkPhoneFit(cell, record) {
  const { page, press } = cell;
  const overlapping = targets => {
    const pairs = [];
    for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
      const a = targets[i], b = targets[j];
      const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (x > 0.5 && y > 0.5) pairs.push(`${a.name} / ${b.name}`);
    }
    return pairs;
  };
  const barButtons = async where => {
    const found = await page.evaluate(bar => [...document.querySelector(bar).querySelectorAll('button')].filter(el => el.getClientRects().length).map(el => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label') || Object.keys(el.dataset).join(' '), x: r.x, y: r.y, w: r.width, h: r.height, inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 };
    }), KID_BAR);
    assert.ok(found.length >= 3, `${cell.tag} ${where}: the kid bar's buttons are drawn (${found.length})`);
    for (const b of found) {
      assert.ok(b.w >= MIN_TARGET - 0.5 && b.h >= MIN_TARGET - 0.5, `${cell.tag} ${where}: kid bar "${b.name}" is at least ${MIN_TARGET} x ${MIN_TARGET} (${b.w.toFixed(1)} x ${b.h.toFixed(1)})`);
      assert.ok(b.inside, `${cell.tag} ${where}: kid bar "${b.name}" is on the screen`);
    }
    assert.deepEqual(overlapping(found), [], `${cell.tag} ${where}: no two kid bar buttons overlap`);
    record.bar[where] = found.length;
  };
  const bandFits = async state => {
    await settle(page); await settle(page);
    const fit = await page.evaluate(bar => {
      const band = document.querySelector('.adventure--band');
      let scroller = band.parentElement;
      while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      const barBottom = document.querySelector(bar).getBoundingClientRect().bottom;
      const targets = [...band.querySelectorAll('button')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden').map(el => {
        const r = el.getBoundingClientRect();
        return { name: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 28), x: r.x, y: r.y, w: r.width, h: r.height };
      });
      return { overflow: scroller ? scroller.scrollHeight - scroller.clientHeight : 0, barBottom, vh: innerHeight, targets };
    }, KID_BAR);
    assert.ok(fit.overflow <= 1, `${cell.tag} Hero Band ${state}: fits the screen without scrolling (${fit.overflow} px more)`);
    assert.ok(fit.targets.length >= 2, `${cell.tag} Hero Band ${state}: its controls are drawn (${fit.targets.length})`);
    for (const t of fit.targets) {
      assert.ok(t.y >= fit.barBottom - 0.5 && t.y + t.h <= fit.vh + 0.5, `${cell.tag} Hero Band ${state}: "${t.name}" is on the screen below the kid bar (${t.y.toFixed(0)}..${(t.y + t.h).toFixed(0)}, bar ${fit.barBottom.toFixed(0)}, screen ${fit.vh})`);
      assert.ok(t.w >= MIN_TARGET - 0.5 && t.h >= MIN_TARGET - 0.5, `${cell.tag} Hero Band ${state}: "${t.name}" is at least ${MIN_TARGET} x ${MIN_TARGET} (${t.w.toFixed(1)} x ${t.h.toFixed(1)})`);
    }
    assert.deepEqual(overlapping(fit.targets), [], `${cell.tag} Hero Band ${state}: no two targets overlap`);
    record.heroBandFit[state] = fit.targets.length;
  };
  record.heroBandFit = {}; record.bar = {};
  await cell.go();
  await press('[data-studio3-all][aria-controls="s3-all-games"]');
  await press('#s3-all-games [data-studio3-sheet-tile="rhythm-garden"]');
  await page.locator('[data-studio-start]').waitFor();
  await press('[data-studio-start]');
  await page.locator('.adventure--band .band-pad').first().waitFor();
  // The first beat: the dance shows itself at once (quick start), or waits on Show me.
  await bandFits('first beat');
  await cell.shot('hero-band-phone');
  await barButtons('Hero Band');
  // Building your own dance: pause the showing if it runs, then Make my own dance.
  if (await page.locator('.adventure--band[data-phase="show"]').count()) {
    await press('.adventure--band .adventure-actions button');
    await page.locator('.adventure--band[data-phase="ready"]').waitFor();
  }
  await page.locator('.adventure--band .adventure-actions button:not([data-band-open])').last().evaluate(el => el.click());
  await page.locator('.adventure--band[data-phase="jam"]').waitFor();
  await press('.adventure--band .band-pad');
  await bandFits('own dance');
  await cell.shot('hero-band-phone-own');
  await press('.adventure--band .adventure-go');
  await page.locator('.adventure--band[data-phase="stage"]').waitFor();
  await bandFits('show');
  // The kid bar in each room (the frosted overlay bar) and in My creations.
  for (const room of ROOMS) {
    await cell.go();
    await press(`[data-studio3-portal="${room}"]`);
    await page.locator(`[data-studio3-room="${room}"]`).waitFor();
    await page.locator(`${KID_BAR} [data-kid-bar-creations]`).waitFor();
    await barButtons(`room ${room}`);
  }
  await press(`${KID_BAR} [data-kid-bar-creations]`);
  await page.locator(`${KID_BAR} [data-kid-bar-creations]`).waitFor({ state: 'detached' });
  await settle(page);
  await barButtons('My creations');
  await cell.shot('kid-bar-creations');
}

// ── J. The book picture on landscape tablets (W11) ─────────────────────────────────────────
/** W11 gap 1: on a landscape tablet (1024 x 768, 1180 x 820) the open book's picture keeps its size
 *  and place through a repair page — every piece put back by keyboard — the whole plate in it (cast
 *  whole, its own aspect) and the words fit. W11 gap 2: keyboard focus on a repair item, even one at
 *  the picture's edge, never scrolls the picture. Five Smooth Stones p7b and the Festival's p3a (EN
 *  and HE cells; each has a piece at the picture's edge), read through the real reader
 *  (storyCatalogue preview route: synthetic child, geometric hero, narration off). Self-contained. */
async function checkTabletBookRepair(cell, record) {
  const { page, viewport } = cell;
  // Abram's Long Road opens only through the synthetic book review. No fixture
  // enters the child catalogue. Exercise all four goats of p7b in EN and HE.
  // The Festival's p3a: its second flower sits at the picture's edge (focus scrolled it 3 px at 1024 x 768).
  const READS = [['five-smooth-stones', 'p7b', 'b'], ['festival-of-many-flowers', 'p3a', 'a'], ['abrams-long-road', 'p7b', 'b']];
  record.bookRepair = {};
  const picture = () => page.evaluate(() => {
    const art = document.querySelector('[data-book-reader] [data-book-art]');
    const rect = element => { const r = element?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(v => Math.round(v)).join(',') : '-'; };
    const plate = art?.querySelector('.bk-plate'), img = plate?.querySelector('img');
    const ar = art?.getBoundingClientRect(), pr = plate?.getBoundingClientRect();
    const cut = [];
    if (ar) for (const element of art.querySelectorAll('[data-book-overlay] .bk-overlay, [data-book-hero]')) {
      const r = element.getBoundingClientRect();
      if (r.width && (r.left < ar.left - 1 || r.right > ar.right + 1 || r.top < ar.top - 1 || r.bottom > ar.bottom + 1)) cut.push(element.closest('[data-book-overlay]')?.getAttribute('data-book-overlay') ?? 'hero');
    }
    const sheet = document.querySelector('section[data-book-text]');
    // the words inside their own box (centred: an overflow runs past its top AND bottom)
    const words = document.querySelector('[data-book-reader] .bk-words'), wr = words?.getBoundingClientRect();
    const paras = words ? [...words.querySelectorAll('[data-book-para]')].map(element => element.getBoundingClientRect()) : [];
    const wordsOver = wr && paras.length ? Math.max(words.scrollHeight - words.clientHeight, wr.top - paras[0].top, paras[paras.length - 1].bottom - wr.bottom) : 0;
    const off = [];
    for (const element of document.querySelectorAll('[data-book-reader] button, [data-book-reader] [data-book-para]')) {
      const r = element.getBoundingClientRect();
      if (r.width && (r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5 || r.left < -0.5 || r.top < -0.5)) off.push((element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 24));
    }
    return {
      window: `${rect(art)} ${rect(plate)}`,
      scroll: art ? art.scrollLeft + art.scrollTop : 0,
      stretch: img?.naturalWidth && pr?.height ? (pr.width / pr.height) / (img.naturalWidth / img.naturalHeight) : 1,
      cut, off, wordsOver,
      sheetOver: sheet ? sheet.scrollHeight - sheet.clientHeight : 0,
      docOver: document.scrollingElement.scrollHeight - innerHeight,
    };
  });
  for (const [w, h] of [[1024, 768], [1180, 820]]) for (const [bookId, target, choice] of READS) {
    const box = `${w}x${h}`;
    await page.setViewportSize({ width: w, height: h });
    const route = bookId === 'abrams-long-road' ? 'bookReview=abrams-long-road&cover=1' : `storyCatalogue=book&id=${bookId}`;
    await page.goto(`${base}/?${route}&lang=${viewport.lang}&gender=girl`);
    await page.locator('[data-book-reader]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.locator('[data-book-open]').click();
    let at = null;
    for (let step = 0; step < 30 && at !== target; step++) {
      await page.waitForTimeout(450);
      assert.equal(await page.locator('[data-book-end-screen]').count(), 0, `${cell.tag} ${box} ${bookId}: the read reached ${target} before the end`);
      at = await page.locator('[data-book-page]').first().getAttribute('data-book-page');
      if (at === target) break;
      if (await page.locator('[data-book-choose]').count()) await page.locator('[data-book-choose]').click();
      if (await page.locator('[data-choice-card]').count()) {
        await page.locator(`[data-choice-card="${choice}"]`).click();
        await page.locator('[data-book-go]').click();
        continue;
      }
      const items = page.locator('[data-book-item]:not([data-done])');
      for (let n = 0; n < 8 && await items.count(); n++) { await items.first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
      const next = page.locator('[data-book-next]:not([disabled])').first();
      await next.waitFor({ timeout: 10_000 });
      await next.click();
    }
    assert.equal(at, target, `${cell.tag} ${box} ${bookId}: the read reached ${target}`);
    await page.waitForTimeout(450);
    const items = page.locator('[data-book-item]:not([data-done])');
    assert.ok(await items.count() > 0, `${cell.tag} ${box} ${bookId} ${target}: the page has pieces to put back`);
    if (bookId === 'abrams-long-road') assert.equal(await items.count(), 4, 'All four goats are present before repair');
    const states = [await picture()];
    for (let n = 0; n < 8 && await items.count(); n++) {
      await items.first().focus();
      await page.waitForTimeout(120);
      const focused = await picture();
      assert.equal(focused.scroll, 0, `${cell.tag} ${box} ${bookId} ${target}: keyboard focus on piece ${n + 1} does not scroll the picture`);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(450);
      states.push(await picture());
    }
    assert.equal(await items.count(), 0, `${cell.tag} ${box} ${bookId} ${target}: every piece went back by keyboard`);
    for (const [k, state] of states.entries()) {
      const where = `${cell.tag} ${box} ${bookId} ${target} state ${k}`;
      assert.equal(state.window, states[0].window, `${where}: the picture keeps its size and place when a piece is put back`);
      assert.deepEqual(state.cut, [], `${where}: every character is whole in the picture`);
      assert.ok(Math.abs(state.stretch - 1) <= 0.02, `${where}: the picture keeps its own aspect (${state.stretch.toFixed(3)})`);
      assert.ok(state.sheetOver <= 1, `${where}: the words fit without scrolling (${state.sheetOver} px more)`);
      assert.ok(state.wordsOver <= 1, `${where}: every line of the words is inside its page (${state.wordsOver.toFixed(1)} px past it)`);
      assert.deepEqual(state.off, [], `${where}: nothing of the reader is off screen`);
      assert.ok(state.docOver <= 1, `${where}: the page itself does not scroll`);
    }
    record.bookRepair[`${box} ${bookId}`] = { book: bookId, page: target, states: states.length, window: states[0].window };
    await cell.shot(`book-${bookId}-${target}-${box}-repaired`);
  }
}

// ── K. Toybox shelf toys on tablets and the kid bar's place name on phones (W11 rooms) ──
/** Tablet cells: in the Toybox at each of the four tablet boxes the shelf toys (jack, crank and
 *  the lantern's door when it is up) stand on the shelf (foot at 18.6 % of the plate) as tall as
 *  fits below the kid bar, up to their own height (16 %, 15 %, 13 %): never under W8's 8 %, at
 *  least 1.3x it on a tablet held upright, clear of the bar and 48 px. Phone cells (EN and HE):
 *  in every room, Chaos Garage and My creations, at each phone box of record (the se cell is
 *  resized), the place's name takes ONE line at 14 px or more, the bar keeps its height,
 *  every bar button stays 48 x 48 on the screen and nothing in the bar overflows. */
async function checkShelfAndBarTitle(cell, record) {
  const { page, press } = cell;
  const FOOT = 18.6, CLEAR = 80, OWN = { jack: 16, crank: 15, lantern: 13 };
  if (cell.viewport.id.startsWith('tablet')) {
    record.shelf = {};
    await cell.go();
    await press('[data-studio3-portal="toybox"]');
    await page.locator('[data-studio3-room="toybox"]').waitFor();
    for (const [w, h] of TABLET_BOXES) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page); await settle(page);
      const where = `${cell.tag} toybox shelf at ${w}x${h}`;
      const m = await page.evaluate(KID_BAR => {
        const plate = document.querySelector('.s3-room__plate').getBoundingClientRect();
        const bar = document.querySelector(KID_BAR).getBoundingClientRect();
        const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top - plate.top, bottom: r.bottom - plate.top, w: r.width, h: r.height }; };
        return { plateH: plate.height, barBottom: bar.bottom - plate.top, jack: box(document.querySelector('[data-studio3-spot="jack"]')), crank: box(document.querySelector('[data-studio3-spot="crank"]')), lantern: box(document.querySelector('[data-lantern-entry]')) };
      }, KID_BAR);
      assert.ok(m.jack && m.crank, `${where}: the jack and the crank are on the shelf`);
      for (const key of ['jack', 'crank', 'lantern']) {
        const t = m[key];
        if (!t) continue;
        const foot = (FOOT / 100) * m.plateH, fit = Math.min((OWN[key] / 100) * m.plateH, foot - CLEAR), w8 = 0.08 * m.plateH;
        record.shelf[`${key} ${w}x${h}`] = Math.round(t.h);
        assert.ok(Math.abs(t.bottom - foot) <= 1.5, `${where}: "${key}" stands on the shelf (foot ${t.bottom.toFixed(1)}, shelf ${foot.toFixed(1)})`);
        assert.ok(Math.abs(t.h - fit) <= 1.5, `${where}: "${key}" is as tall as fits below the bar (${t.h.toFixed(1)}, fit ${fit.toFixed(1)})`);
        assert.ok(t.h >= w8 - 0.5, `${where}: "${key}" is no smaller than W8's 8 % (${t.h.toFixed(1)} < ${w8.toFixed(1)})`);
        if (h > w) assert.ok(t.h >= 1.3 * w8, `${where}: "${key}" has its size back on an upright tablet (${t.h.toFixed(1)} < 1.3 x ${w8.toFixed(1)})`);
        assert.ok(t.top >= m.barBottom - 1, `${where}: "${key}" is clear of the kid bar (top ${t.top.toFixed(1)} < ${m.barBottom.toFixed(1)})`);
        assert.ok(t.w >= MIN_TARGET - 0.5 && t.h >= MIN_TARGET - 0.5, `${where}: "${key}" is at least ${MIN_TARGET} px (${t.w.toFixed(1)} x ${t.h.toFixed(1)})`);
      }
    }
    await cell.shot('tablet-toybox-shelf');
    return;
  }
  record.title = {};
  const places = [...ROOMS.map(room => [room, async () => { await press(`[data-studio3-portal="${room}"]`); await page.locator(`[data-studio3-room="${room}"]`).waitFor(); }]),
    ['chaos-garage', async () => { await press('[data-studio3-all][aria-controls="s3-all-games"]'); await press('#s3-all-games [data-studio3-sheet-tile="chaos-garage"]'); }],
    ['my-creations', async () => { await press('[data-studio3-portal="toybox"]'); await page.locator(`${KID_BAR} [data-kid-bar-creations]`).waitFor(); await press(`${KID_BAR} [data-kid-bar-creations]`); await page.locator(`${KID_BAR} [data-kid-bar-creations]`).waitFor({ state: 'detached' }); }]];
  for (const [place, open] of places) {
    await page.setViewportSize({ width: cell.viewport.w, height: cell.viewport.h });
    await cell.go();
    await open();
    await page.locator(`${KID_BAR} [data-kid-bar-title]`).waitFor();
    for (const [w, h] of PHONE_BOXES) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page); await settle(page);
      const where = `${cell.tag} ${place} at ${w}x${h}`;
      const m = await page.evaluate(KID_BAR => {
        const bar = document.querySelector(KID_BAR), title = bar.querySelector('[data-kid-bar-title]');
        const range = document.createRange(); range.selectNodeContents(title);
        const lines = new Set([...range.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top))).size;
        const buttons = [...bar.querySelectorAll('button')].filter(el => el.getClientRects().length).map(el => { const r = el.getBoundingClientRect(); return { name: el.getAttribute('aria-label') || Object.keys(el.dataset).join(' '), w: r.width, h: r.height, inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 }; });
        return { text: title.textContent, lines, size: parseFloat(getComputedStyle(title).fontSize), cut: title.scrollWidth > title.clientWidth + 1, barH: bar.getBoundingClientRect().height, overflow: bar.scrollWidth > bar.clientWidth + 1, buttons };
      }, KID_BAR);
      record.title[`${place} ${w}x${h}`] = `${m.size}px ${m.lines}`;
      assert.equal(m.lines, 1, `${where}: the place's name "${m.text}" takes one line (${m.lines} at ${m.size}px)`);
      assert.ok(!m.cut, `${where}: the place's name "${m.text}" is not cut`);
      assert.ok(m.size >= 14, `${where}: the place's name is at least 14 px (${m.size})`);
      // The bar's height of record: 76 px upright, 78.4 px on its side (its safe-area padding).
      const barOfRecord = w > h ? 78.4 : 76;
      assert.ok(Math.abs(m.barH - barOfRecord) <= 1, `${where}: the kid bar keeps its height (${m.barH.toFixed(1)}, of record ${barOfRecord})`);
      assert.ok(!m.overflow, `${where}: nothing in the kid bar overflows`);
      for (const b of m.buttons) assert.ok(b.w >= MIN_TARGET - 0.5 && b.h >= MIN_TARGET - 0.5 && b.inside, `${where}: kid bar "${b.name}" is 48 x 48 on the screen (${b.w.toFixed(1)} x ${b.h.toFixed(1)})`);
    }
  }
  await page.setViewportSize({ width: cell.viewport.w, height: cell.viewport.h });
  await cell.go();
  await press('[data-studio3-portal="toybox"]');
  await page.locator('[data-studio3-room="toybox"]').waitFor();
  await settle(page);
  await cell.shot('kid-bar-toybox-title');
}

// ── L. Room spots on desktop and laptop screens (W11 desk) ────────────────────────────────
/** Self-contained (W11 desk): the tablet cell resized to each desktop box (the release config's
 *  desktop and wide, read here as plain sizes, and three common laptops), every room: F's rules,
 *  the scroll arrows at the start, middle and end of the pan, and the Toybox shelf toys' fit. */
async function checkDesktopRooms(cell, record) {
  const { page } = cell;
  const DESKTOP_BOXES = [[1280, 800], [1920, 1080], [1280, 720], [1366, 768], [1440, 900]];
  const FOOT = 18.6, CLEAR = 80, FLOOR = 56, OWN = { jack: 16, crank: 15, lantern: 13 };
  const bar = () => page.locator(KID_BAR).evaluate(element => element.getBoundingClientRect().bottom);
  record.rooms = {};
  for (const room of ROOMS) {
    await page.setViewportSize({ width: DESKTOP_BOXES[3][0], height: DESKTOP_BOXES[3][1] });
    await cell.go();
    await page.locator(`[data-studio3-portal="${room}"]`).first().click();
    await page.locator(`[data-studio3-room="${room}"]`).waitFor();
    for (const [w, h] of DESKTOP_BOXES) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page); await settle(page);
      const where = `${cell.tag} ${room} at ${w}x${h}`;
      const { barBottom, targets } = await plateTargets(page);
      record.rooms[`${room} ${w}x${h}`] = targets.length;
      for (const t of targets) {
        assert.ok(t.y >= barBottom - 1, `${where}: "${t.name}" is clear of the kid bar (top ${t.y.toFixed(1)} < ${barBottom.toFixed(1)})`);
        assert.ok(t.w >= MIN_TARGET - 0.5 && t.h >= MIN_TARGET - 0.5, `${where}: "${t.name}" is at least ${MIN_TARGET} px (${t.w.toFixed(1)} x ${t.h.toFixed(1)})`);
      }
      for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i], b = targets[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        assert.ok(overlapX <= 0.5 || overlapY <= 0.5, `${where}: "${a.name}" and "${b.name}" do not overlap (${overlapX.toFixed(1)} x ${overlapY.toFixed(1)})`);
      }
      if (room === 'toybox') {
        const shelf = await page.evaluate(() => {
          const plate = document.querySelector('.s3-room__plate').getBoundingClientRect();
          const box = el => { if (!el) return null; const r = el.getBoundingClientRect(), img = (el.querySelector('img, svg') || el).getBoundingClientRect(); return { top: r.top - plate.top, h: r.height, foot: img.bottom - plate.top, art: img.height }; };
          return { plateH: plate.height, jack: box(document.querySelector('[data-studio3-spot="jack"]')), crank: box(document.querySelector('[data-studio3-spot="crank"]')), lantern: box(document.querySelector('[data-lantern-entry]')) };
        });
        assert.ok(shelf.jack && shelf.crank, `${where}: the jack and the crank are on the shelf`);
        for (const key of ['jack', 'crank', 'lantern']) {
          const t = shelf[key];
          if (!t) continue;
          const foot = (FOOT / 100) * shelf.plateH, fit = Math.min((OWN[key] / 100) * shelf.plateH, foot - CLEAR);
          record.rooms[`${key} ${w}x${h}`] = Math.round(t.h);
          assert.ok(Math.abs(t.foot - foot) <= 1.5, `${where}: "${key}" stands on the shelf (foot ${t.foot.toFixed(1)}, shelf ${foot.toFixed(1)})`);
          assert.ok(Math.abs(t.h - Math.max(fit, FLOOR)) <= 1.5, `${where}: "${key}" is as tall as fits below the bar (${t.h.toFixed(1)}, fit ${fit.toFixed(1)})`);
        }
      }
      for (const at of [0, 0.5, 1]) {
        await page.locator('.s3-room__scroll').evaluate((element, f) => {
          const max = element.scrollWidth - element.clientWidth;
          element.scrollTo({ left: (getComputedStyle(element).direction === 'rtl' ? -1 : 1) * max * f, behavior: 'instant' });
        }, at);
        await settle(page); await settle(page);
        assert.deepEqual(await arrowsOver(page), [], `${where}: the scroll arrows are clear of every spot at ${at * 100}% of the pan`);
      }
      // A door near the top: its Play pill opens below the bar (a click, as with a mouse).
      const high = await page.locator('.s3-room__plate [data-studio3-spot][aria-expanded]').evaluateAll((elements, barNow) => elements
        .filter(element => element.getBoundingClientRect().top < barNow + 160).map(element => element.getAttribute('data-studio3-spot')), await bar());
      for (const key of high) {
        const spot = page.locator(`.s3-room__plate [data-studio3-spot="${key}"]`);
        await spot.evaluate(element => { const box = element.getBoundingClientRect(); element.closest('.s3-room__scroll').scrollBy({ left: box.x + box.width / 2 - innerWidth / 2, behavior: 'instant' }); });
        await spot.click();
        const pill = page.locator(`[data-studio3-open="${key}"]`);
        await pill.waitFor();
        await settle(page);
        const pillTop = await pill.evaluate(element => element.getBoundingClientRect().top), barNow = await bar();
        assert.ok(pillTop >= barNow - 1, `${where}: the Play pill of "${key}" opens below the kid bar (top ${pillTop.toFixed(1)} < ${barNow.toFixed(1)})`);
        await page.locator('.s3-room__plate [data-studio3-cast]').first().evaluate(element => element.click());
        await page.locator(`[data-studio3-open="${key}"]`).waitFor({ state: 'detached' });
      }
    }
    await cell.shot(`desktop-${room}`);
  }
}

// ── Run ─────────────────────────────────────────────────────────────────────────────────
const CHECK_RUNS = [
  ['A', 'Sound room targets', checkSound, () => true],
  // Focus order is direction-free: the phone in English and the tablet in Hebrew (keeps CI short).
  ['B', 'Wind-up Racer focus', checkRacerFocus, viewport => viewport.id === 'se-en' || viewport.id === 'tablet768-he'],
  ['C', 'Festival fits the smallest phone', checkFestivalFit, viewport => viewport.id.startsWith('se-')],
  ['D', 'Escape closes the reader', checkEscape, () => true],
  ['E', 'Nothing under the kid bar', checkUnderBar, () => true],
  ['F', 'Room spots on tablets', checkTabletRooms, viewport => viewport.id.startsWith('tablet')],
  // W8 gap 2: the phone in English, the tablet in Hebrew.
  ['G', 'Games behind All games', checkGames, viewport => viewport.id === 'se-en' || viewport.id === 'tablet768-he'],
  ['H', 'Room spots on phones', checkPhoneRooms, viewport => viewport.id.startsWith('se-')],
  // W9: the smallest phone, EN and HE.
  ['I', 'Hero Band and the kid bar fit the phone', checkPhoneFit, viewport => viewport.id.startsWith('se-')],
  // W11: the landscape tablet boxes (the tablet cell is resized), Five Smooth Stones p7b, Festival p3a and Abram p7b, EN and HE.
  ['J', 'Book picture on landscape tablets', checkTabletBookRepair, viewport => viewport.id.startsWith('tablet')],
  // W11 rooms: the shelf on the tablet cells, the bar's place name on the phone cells (EN and HE).
  ['K', 'Toybox shelf on tablets, place names on one line on phones', checkShelfAndBarTitle, () => true],
  // W11 desk: the tablet cells resized to the desktop and laptop boxes (EN and HE).
  ['L', 'Room spots on desktop and laptop screens', checkDesktopRooms, viewport => viewport.id.startsWith('tablet')],
];
const browser = await chromium.launch();
const results = [];
const failures = [];
const started = Date.now();
for (const viewport of CELLS) {
  for (const [id, name, run, applies] of CHECK_RUNS) {
    if (!CHECKS.has(id) || !applies(viewport)) continue;
    const cell = await openCell(browser, viewport);
    const record = { cell: viewport.id, check: `${id} ${name}` };
    const t0 = Date.now();
    try {
      await run(cell, record);
      assert.deepEqual(cell.problems, [], `${viewport.id} ${name}: no page errors or outside requests`);
      record.ok = true;
    } catch (error) {
      record.ok = false;
      record.error = error.message;
      failures.push(`${viewport.id} ${id}: ${error.message}`);
      await cell.page.screenshot({ path: path.join(output, `${viewport.id}-${id}-failure.png`) }).catch(() => {});
    }
    record.ms = Date.now() - t0;
    results.push(record);
    console.log(`${record.ok ? 'ok  ' : 'FAIL'} ${viewport.id} ${id} ${name} (${(record.ms / 1000).toFixed(1)} s)${record.ok ? '' : `\n     ${record.error.split('\n')[0]}`}`);
    await cell.context.close();
  }
}
await browser.close();
server.close();
await writeFile(path.join(output, 'results.json'), JSON.stringify({ cells: CELLS.map(cell => cell.id), seconds: Math.round((Date.now() - started) / 1000), results }, null, 1));
if (failures.length) {
  console.error(`\nKids wave guard: ${failures.length} failure(s)\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`Kids wave guard: ${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)} s`);
