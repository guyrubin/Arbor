/** Kids Studio 3.0 browser check: the default-on kid home (valley, five rooms, Chaos Garage)
 * driven through the REAL Kid Mode overlay (KidModeOverlay) on the synthetic preview adapters
 * (`dist-studio-preview`, `?studio3Overlay`). It covers:
 *
 *   1. Valley: five portals open their rooms. Play, Make, My books, Mine and All games
 *      reach their destinations. Back restores the sheet an activity was opened from.
 *   2. Rooms: every object is hit-testable (not occluded); the first tap reacts and offers
 *      "Play"; the second opens the activity; Back returns to the same room. The Story room's
 *      theatre opens Story Stage (KIDS-07): pick, place, act it out, Make a puppet (the props on
 *      Clay Theatre's set, Back to the stage as left), Watch a story, undo, Back to the room. All 22 menu
 *      activities are reached. Age-gated activities are absent at 38 months, present at 74.
 *   3. Chaos Garage: build, Undo, test drive, result, Try again keeps parts, back to the
 *      Toybox; the 5-tap ball secret; the plate's objects react in place and the bench drawer's
 *      spare spring (G1); the under-60-month variant; reduced motion skips the run.
 *   4. Hold-to-exit reachable above the valley, every room, the garage and the garage run.
 *   5. Reload restores the room / garage; `?studio3=0` returns the legacy home.
 *   6. The default game cycles (kids-game-cycle drivers) and the Studio world plates
 *      (kids-stage-art expectations) re-run on the 3.0 path: rooms and All games.
 *   7. Plan rail and quest entry on the 3.0 home (Stream A has landed: both are required).
 *      The plan child's rail is on the first screen, "I tried tonight!" writes one day key, and
 *      the plan book opens in the book reader ([data-kid-library-book]) in one tap; the no-plan
 *      child's quest entry opens the quest.
 *   8. Room-path finishes (KS3 Stream E): makers and the non-Bop games opened from their
 *      room object (valley → portal → spot → open), played to their finish with the
 *      kids-maker-cycle drivers, and Back returns to the same room. Part 6 covers the Bops.
 *   9. Valley home finish (Stream G): the Continue card for a confirmed creation opens its
 *      maker; Sprout's "Take me"; every dock button carries its word; the valley and a room
 *      are full bleed; All games tiles show the child's hero; a kept activity's pin says Kept,
 *      and its Play button carries the shelf's one-line description.
 *  10. Room Play lines (KS3-H-1): on phones (the release cells and 390x844), EN and HE, every
 *      activity spot in every room offers a Play button whose description is one line and
 *      which sits inside the screen.
 *  11. Continue resume (KS3-H-2): a kept corner and a kept dance; Continue lands on Calm Builder's
 *      cued [data-cc-open] and Hero Band's primary [data-band-open] within a second, on screen.
 *  12. World tiles (KS3-H-3): every world page's tiles show the child's hero, inside the picture
 *      and clear of the inline-end symbol (56 px on phones), EN and HE.
 *  13. Clay premiere (KS3-H-4): the hero's centre seat, dark silhouette then lit, clear of Chock
 *      and Pep (390 x 844 portrait included); Pep turns inward.
 *  14. Cozy World kept (KS-08): a kept cloth lies in the room as the rug at the foot of Stitch
 *      Garden's blanket and a kept bowl sits on the shelf that opens Mend the Bowl (A2-11), hiding
 *      no room object. (Part 2 decorates the room: lamp, little lights,
 *      daytime/evening, the guide's lines, and the room as the child left it on return.)
 *  15. Story Stage joins (A2-09): a played Paper Boat spread's Play this moment stands the boat on
 *      the stage; Make a boat reopens the maker and Back returns to the stage as left. (Part 2
 *      plays a Story Theater scene from Watch a story and finds it on the stage as its prop.)
 *  16. Sound Workshop with motion (KS-06, A2-09): with Sound off a toggled cell lights on its
 *      step, the playhead moves, the crew cards of each hit squash and GobGob hops, and nothing
 *      audible starts (no Web Audio source, speech, capture or media). (Part 2 covers the grid,
 *      Mix it up, the speed gate and reduced motion.)
 *  17. Reader → stage → back (KS-05 joins): a book read to its END offers Play this moment; the
 *      stage's guide names the book; the stage's Back to the book reopens it, closing it returns to
 *      the stage as left, a second loop (END → Play this moment again) keeps the starting place, and
 *      the stage's Back returns to the valley. From a book's stage, Make a boat → the boat's Play
 *      this moment keeps Back to the book.
 *  18. Missing Sign (KS-07): the Valley Missions entry in the trail room opens Pep's invitation;
 *      Look for clues lights the clue spots; a clue is looked at; closing stays in the room.
 *  19. Sound Workshop on its side (A2-09): at 844 x 390 the room keeps its full picture and every
 *      spot is hit-testable; the beat tray follows below it, its pads and controls reachable.
 *  20. Maker doors (A2-11, KS-08): Cozy World's own objects open the makers (the window Weather
 *      Maker, the stitched blanket Stitch Garden, the wall shelf Mend the Bowl, the calm cushion
 *      Calm Builder) and Bottle Lab opens from the Toybox's glass shelf, EN and HE, phone and
 *      desktop: each object is named (EN/HE), a full target, not occluded, answers the first touch
 *      with its own line (by keyboard on desktop), and its Play opens the maker; Back returns to
 *      the room. A2-12: the bottles drawn on the Cozy table are a toy: named, not covered at their
 *      centre, a line of their own on each tap, and no Play (they open no maker).
 *
 *  21. Short games open from All games for children aged five and up.
 *  22. A Cozy-only session restores Home from a stale Garage link and offers only its own makers.
 *  23. The older child's three arcade games start, pause and return to All games.
 *  24. Sneak & Freeze appears in the Toybox at 60 months and moves to Mystery Trail at 72.
 *      The age cutoff and device opt-out apply to both the room and All games.
 *
 *  25. Find Pep & Chock through the age-appropriate room index, clues, completion and Back.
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
import { DEVICE_VIEWPORTS, RELEASE_VIEWPORTS } from './capture/release-config.mjs';
import { GAMES, installGameCycleAudioProbe, playCycle } from './kids-game-cycle-browser.mjs';
import { WORLDS } from './kids-stage-art-browser.mjs';
import { GAMES as MAKER_GAMES, pauseMakerClock, play as playMaker } from './kids-maker-cycle-browser.mjs';

const output = path.resolve(process.env.KIDS_STUDIO3_EVIDENCE_DIR || 'output/kids-studio3');
await mkdir(output, { recursive: true });
const partArg = process.argv.indexOf('--part');
const PARTS = new Set(partArg > 0 ? process.argv[partArg + 1].split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]);
/** KS3-H-1: the 390 x 844 phone the Play-line wrap was measured on, beside the release cells.
 *  Only parts that name these ids run on them. */
const EXTRA_VIEWPORTS = [
  ...['en', 'he'].map(lang => ({ id: 'tablet-' + lang, w: 768, h: 1024, lang })),
  { id: 'mobile390-en', w: 390, h: 844, lang: 'en' }, { id: 'mobile390-he', w: 390, h: 844, lang: 'he' },
  // A2-09 (part 19): a phone on its side, the device box of record (release-config.mjs).
  ...DEVICE_VIEWPORTS.filter(viewport => viewport.id.startsWith('landscape-'))];

/** The menu the rooms must reach: STUDIO_GAME_SELECTION (10) +
 *  STUDIO_MAKERS (12) in src/components/kidmode/studioV2/studioCatalog.ts. A room may add more;
 *  none may go missing. All games (KS3-I A1) is this menu plus the Toybox's Chaos Garage. */
const MENU_ACTIVITIES = [
  'river-rescue', 'memory', 'pattern', 'puzzle', 'find-pep-chock', 'sneak', 'feelings-forest', 'calm-builder', 'rhythm-garden', 'sound-explorer',
  'mend-bowl', 'stitch-garden', 'paper-boat', 'season-dial', 'crank-works', 'windup-race',
  'clay-theatre', 'bottle-lab', 'ice-age-friend', 'tiny-builders', 'fox-trail', 'maker-desk',
];
const ROOMS = ['toybox', 'story', 'sound', 'trail', 'cozy'];
/** KS-01 / KS-12 "Age 3–5" (4 Dec): a child under six sees three places (Toybox, Story, Cozy);
 *  Sound and Trail are hidden, not locked (kidSession.ts YOUNG_ROOMS). */
const roomsFor = months => (months < 72 ? ['toybox', 'story', 'cozy'] : ROOMS);
/** The activities that live only in Sound and Trail (studio3Rooms.ts): not on a 3–5's valley. */
const OLDER_ROOM_ACTIVITIES = ['rhythm-garden', 'sound-explorer', 'memory', 'puzzle', 'pattern', 'river-rescue', 'fox-trail', 'ice-age-friend'];
const offeredFor = months => MENU_ACTIVITIES.filter(id =>
  (months >= 48 || !GATED_AT_38_MONTHS.includes(id)) &&
  (months >= 60 || !['sneak', 'find-pep-chock'].includes(id)) &&
  (months >= 72 || !OLDER_ROOM_ACTIVITIES.includes(id)));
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
  en: { toybox: 'Toybox Mayhem', story: 'Story Stage', sound: 'Sound Workshop', trail: 'Mystery Trail', cozy: 'Cozy World', playbank: 'Playbank', stories: 'Hero Stories', studio: 'Studio', feelings: 'Feelings', valley: 'Home', books: 'My books', allGames: 'All games', stage: 'Story Stage' },
  he: { toybox: 'בלגן בארגז הצעצועים', story: 'במת הסיפור', sound: 'סדנת הצלילים', trail: 'שביל התעלומה', cozy: 'העולם הנעים', playbank: 'עולם המשחקים', stories: 'סיפורי גיבורים', studio: 'הסטודיו', feelings: 'עולם הרגשות', valley: 'בית', books: 'הספרים שלי', allGames: 'כל המשחקים', stage: 'במת הסיפור' },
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

/** PLAN A (part 7): the child's one shared plan hero sheet (`bookAssets/plan-poses`), synthetic,
 *  covering the twelve plan poses (lib/library/plans/planPoses), so the plan book is offered and
 *  opens in the reader. Its files and the plan's page plates are served as one tiny synthetic
 *  picture (a 1x1 PNG); no child likeness. Without a complete sheet the app falls back to Hero Stories by design. */
const PLAN_POSE_IDS = ['sit-calm', 'stand-tall', 'point-up', 'hug-knees', 'hold-tummy', 'wave', 'lie-down', 'sit-at-table', 'open-mouth-wide', 'hold-hand', 'hold-box', 'hands-up'];
const SYNTHETIC_SHEET = 'h-synthetic000000';
const PLAN_SHEET_DOC = {
  id: 'plan-poses', bookId: 'plan-poses', sheetId: SYNTHETIC_SHEET, setId: 'none', sets: ['none'], bytes: 0, createdAt: '2026-11-17T10:00:00.000Z',
  sheetManifest: { poses: Object.fromEntries(PLAN_POSE_IDS.map(pose => [pose, { file: `${pose}.png`, aspect: 1 }])) },
  files: PLAN_POSE_IDS.map(pose => `hero-sheets/${SYNTHETIC_SHEET}/${pose}.png`),
};
const ONE_PIXEL_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==', 'base64');

/** Parts 12 and 13 (`realHero` cells): a full-body hero sheet served as the sandbox proof sheet,
 *  so tiles and the premiere are measured with the sprite the app draws. It is the repo's own
 *  synthetic dev placeholder figure (hero/devPlaceholderSheet.ts: authored SVG shapes, data urls,
 *  no likeness), bundled here; only its source is relabelled so the chain plays it as a sheet. */
let realHeroSheet = null;
async function syntheticHeroSheetJson() {
  if (realHeroSheet) return realHeroSheet;
  const { build } = await import('esbuild');
  const out = await build({ stdin: { contents: "import { devPlaceholderSheet } from './src/components/kidmode/hero/devPlaceholderSheet.ts'; globalThis.__sheet = devPlaceholderSheet();", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'neutral', format: 'iife' });
  new Function(out.outputFiles[0].text)();
  const { source: _source, ...sheet } = globalThis.__sheet;
  realHeroSheet = JSON.stringify({ ...sheet, heroId: 'synthetic-proof' });
  return realHeroSheet;
}

// ── One browser context per cell and part: synthetic, muted, offline ───────────────────
async function openCell(browser, viewport, { months = 74, motion = 'reduce', plan = false, clock = true, made = false, realHero = false } = {}) {
  const heroSheet = realHero ? await syntheticHeroSheetJson() : 'null';
  // Every mobile cell (the release phones, the 390 x 844 Play-line phone and the phone on its side) is a touch phone.
  const phone = /^(mobile|landscape|tablet)/.test(viewport.id);
  const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, reducedMotion: motion, hasTouch: phone, isMobile: phone });
  const problems = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    // The preview probes the optional sandbox hero sheet; the synthetic child has none.
    if (url.origin === base && url.pathname === '/_proof/hero/sheet.json') return route.fulfill({ status: 200, contentType: 'application/json', body: heroSheet });
    // Sneak & Freeze (a room finish) probes the optional proof scene art; the review build has none.
    if (url.origin === base && url.pathname === '/_proof/scene/art.json') return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    // The synthetic plan sheet's pictures (plan cells only; see PLAN_SHEET_DOC).
    if (plan && url.origin === base && /^\/api\/plans\/plates\/plan-poo-sit\/[A-Za-z0-9-]+$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'image/png', body: ONE_PIXEL_PNG });
    if (plan && url.origin === base && /^\/api\/children\/[^/]+\/book-assets\/plan-poses\/file$/.test(url.pathname) && url.searchParams.get('path')?.startsWith(`hero-sheets/${SYNTHETIC_SHEET}/`)) return route.fulfill({ status: 200, contentType: 'image/png', body: ONE_PIXEL_PNG });
    // The local review profile has no legacy narration manifest. Match the optional asset
    // endpoint's missing-file contract exactly. Leave every other API request blocked.
    if (route.request().method() === 'GET' && url.origin === base &&
        url.pathname === '/api/children/studio-v2-synthetic-review/book-assets/david-and-goliath/file' &&
        url.searchParams.get('path') === 'manifest.json' && url.searchParams.get('optional') === '1') {
      return route.fulfill({ status: 204, headers: { 'cache-control': 'private, no-store' } });
    }
    if (url.origin === base && !url.pathname.startsWith('/api/')) return route.continue();
    problems.push(`unexpected request ${url.href}`);
    return route.abort();
  });
  await context.addInitScript(({ plan, made, sheet }) => {
    localStorage.setItem('arbor.kid.readAloud.muted.studio-v2-synthetic-review', '1');
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    // Every media play() and its source: only the overlay's silent iOS voice unlock may play muted.
    window.studio3Media = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) { window.studio3Media.push(String(this.currentSrc || this.src).slice(0, 30)); return play.apply(this, args); };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new Error('No microphone in the Kids Studio 3.0 check'); };
    if (plan && !localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.books')) {
      // The same synthetic Everyday Plan row kids-plan-save-browser uses.
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.bookAssets', JSON.stringify([sheet]));
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.books', JSON.stringify([{ id: 'plan-poo-sit.studio-v2-synthetic-review', bookId: 'plan-poo-sit.studio-v2-synthetic-review', kind: 'plan', pattern: 'plan-poo-sit', lang: 'en', stepMenuIds: ['sit-after-meal', 'the-box', 'just-try'], minutes: 5, time: 'evening', boxItemIds: ['song'], durationDays: 14, approvedAt: new Date().toISOString(), approvedBy: 'synthetic', createdAt: 't', updatedAt: 't', status: 'active' }]));
    }
    if (made === true && !localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations')) {
      // Stream G: one synthetic cloth (Stitch Garden, which reopens it; the shape studioCreations
      // validates) and one earned souvenir (Memory, in the Mystery Trail's bush).
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations', JSON.stringify([{ id: 'textile', ownerId: 'local-sandbox', childId: 'studio-v2-synthetic-review', creation: { kind: 'textile', cloth: 'linen', motifs: [{ flower: 'daisy', cell: 0, thread: 0 }] } }]));
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.kidSouvenirs', JSON.stringify([{ id: 'world:memory', kind: 'world', refId: 'memory', earnedAt: '2026-11-17T10:00:00.000Z' }]));
    }
    if (made === 'cozy' && !localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations')) {
      // KS-08: one synthetic kept cloth (the rug) and one gold-mended bowl (the shelf); the shapes studioCreations validates.
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations', JSON.stringify([
        { id: 'textile', ownerId: 'local-sandbox', childId: 'studio-v2-synthetic-review', creation: { kind: 'textile', cloth: 'indigo', motifs: [{ flower: 'daisy', cell: 0, thread: 0 }, { flower: 'tulip', cell: 5, thread: 2 }] } },
        { id: 'bowl', ownerId: 'local-sandbox', childId: 'studio-v2-synthetic-review', creation: { kind: 'bowl', glaze: 'celadon', pattern: 0, seams: [0, 1, 2, 3] } },
      ]));
    }
    if ((made === 'corner' || made === 'dance') && !localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations')) {
      // KS3-H-2 (part 11): one synthetic kept corner (Calm Builder) or dance (Hero Band, on with
      // studioNext); the shapes studioCreations validates. No cloth, so the Continue card offers this one.
      const creation = made === 'corner' ? { kind: 'corner', layout: ['cushion', null, null, null, null, null], light: 'day', scene: 'garden' } : { kind: 'dance', moves: [0, null, 1, null, null, null, null, null], tempo: 640 };
      localStorage.setItem('arbor.v2-design-preview.studio-v2-synthetic-review.studioCreations', JSON.stringify([{ id: made, ownerId: 'local-sandbox', childId: 'studio-v2-synthetic-review', creation }]));
    }
  }, { plan, made, sheet: PLAN_SHEET_DOC });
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
  const pictures = name === 'valley' || name === 'home-continue'
    ? '.s3-place__toy, .s3-home__pal, .s3-home__second > img'
    : name === 'dock-play' ? '[data-lantern-stage] .lantern-scene img, .s3-room__plate > img'
    : ROOMS.some(room => name === 'room-' + room)
      ? '.s3-room__plate > img' : null;
  if (pictures) {
    const images = cell.page.locator(pictures);
    await images.first().waitFor();
    await images.evaluateAll(nodes => Promise.all(nodes.map(img => img.decode())));
  }
  await cell.page.screenshot({ path: path.join(output, `${cell.viewport.id}-${name}.png`), animations: 'disabled' });
}
async function portal(cell, room) {
  await cell.press(cell.page.locator(`[data-studio3-portal="${room}"]`));
  await atRoom(cell.page, room);
  await waitView(cell.page, `studio-room:${room}`, `portal ${room}`);
}
async function barBack(cell) { await cell.press(cell.page.locator(BAR_BACK)); }
// One Games button in the dock opens the room index.
const ALL_GAMES = '[data-studio3-all][aria-controls="s3-all-games"]';
/** KS3-I A1/A5: Chaos Garage opens from the All games sheet's garage tile (under the Toybox), as the
 *  Toybox's own garage spot and the Make sheet also do. */
async function openGarageFromSheet(cell) {
  await cell.press(cell.page.locator(ALL_GAMES));
  await cell.press(cell.page.locator('#s3-all-games [data-studio3-sheet-tile="chaos-garage"]'));
  await cell.page.locator('[data-studio3-garage]').waitFor();
}
/** KS3-I A1: the 3.0 home has no world doors (All games is the rooms' picture index); a world page
 *  is still a 3.0 view (the plan rail's Hero Stories, a restored session), so it is opened here the
 *  way a returning child lands on it: the persisted Kid Mode state, then a reload. */
async function openWorldRestored(cell, worldId) {
  await cell.page.evaluate(id => localStorage.setItem('arbor.kidmode.active', JSON.stringify({ open: true, view: 'studio-world', worldId: id })), worldId);
  await cell.page.reload();
  await waitView(cell.page, `studio-world:${worldId}`, `restored world ${worldId}`);
}
/** The All games sheet's tiles, in order, and its room sections. */
async function sheetIndex(page) {
  await page.locator('#s3-all-games').waitFor();
  const tiles = await page.locator('#s3-all-games [data-studio3-sheet-tile]').evaluateAll(els => els.map(el => el.dataset.studio3SheetTile));
  const rooms = await page.locator('#s3-all-games [data-studio3-sheet-room]').evaluateAll(els => els.map(el => el.dataset.studio3SheetRoom));
  const featured = await page.locator('#s3-all-games [data-horizon-game]').evaluateAll(els => els.map(el => el.dataset.horizonGame));
  return { tiles, rooms, featured };
}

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
  await minTarget(page.locator('[data-studio3-portal], [data-studio3-play], .s3-dock button'), 'valley');
  assert.deepEqual(await page.locator('[data-studio3-portal]').evaluateAll(els => els.map(el => el.dataset.studio3Portal)), ROOMS, 'The valley shows the five places');
  await shot(cell, 'valley');
  for (const room of ROOMS) {
    await portal(cell, room);
    await barBack(cell);
    await atValley(page);
  }
  const actions = [
    ['play', '.s3-home__main [data-studio3-play]', 'studio-room:toybox'],
    ['make', '.s3-dock [data-studio3-make]', 'studio-garage'],
    ['read', '.s3-dock [data-studio3-read]', 'journeys'],
    ['mine', '.s3-dock [data-studio-open-collection]', 'studio-collection'],
  ];
  for (const [name, selector, expected] of actions) {
    await cell.press(page.locator(selector));
    if (name === 'make') {
      const make = page.locator('#s3-make');
      await make.waitFor();
      await minTarget(make.locator('button'), 'Make sheet');
      await noOverflow(page, 'Make sheet');
      assert.equal(await make.locator('[data-studio3-sheet-tile="stitch-garden"]').count(), 1, 'Make includes Stitch Garden');
      assert.equal(await make.locator('[data-studio3-sheet-tile="memory"], [data-valley-game]').count(), 0, 'Make excludes regular and short games');
      // Every poster on the first screen shows its real toy before the sheet is captured.
      await page.waitForFunction(() => {
        const toys = [...document.querySelectorAll('#s3-make .s3-tile__art > img')].filter(img => img.getBoundingClientRect().top < innerHeight);
        return toys.length > 0 && toys.every(img => img.complete && img.naturalWidth > 0);
      }, undefined, { timeout: 15_000 });
      await shot(cell, 'make-sheet');
      await cell.press(make.locator('[data-studio3-sheet-tile="chaos-garage"]'));
    }
    await waitView(page, expected, `home ${name}`);
    if (name === 'read') {
      const library = page.locator('[data-kid-library-grid]');
      await library.waitFor();
      await library.locator('button').first().waitFor();
      await library.evaluate(el => Promise.all([...el.querySelectorAll('img')].filter(img =>
        img.getBoundingClientRect().top < innerHeight).map(img => img.decode())));
    }
    if (name === 'mine') {
      await page.locator('[data-studio-collection] [data-studio-keepsakes-first], [data-studio-collection] [data-studio-shelf]').first().waitFor();
      const roomForLabel = await page.locator('.studio-v2-bar [data-kid-exit-caption]').evaluate(el =>
        el.closest('header').getBoundingClientRect().bottom - el.getBoundingClientRect().bottom);
      assert.ok(roomForLabel >= -0.5, 'My creations must leave the exit instruction above the artwork');
    }
    await shot(cell, `dock-${name}`);
    if (name === 'make') {
      await barBack(cell);
      await page.locator('#s3-make').waitFor();
      assert.equal(await page.locator('#s3-all-games').count(), 0, 'Back from the Make sheet returns to Make');
      await cell.press(page.locator('#s3-make .s3-sheet__close'));
      await atValley(page);
      continue;
    }
    for (let i = 0; i < 3 && !(await page.locator('[data-studio3-home]').count()); i++) await barBack(cell);
    await atValley(page);
  }
  // KS3-I A1: All games is a picture index of the rooms: room sections in the valley's order, each
  // tile an activity (or the Toybox's garage). No world doors, no world names.
  await cell.press(page.locator(ALL_GAMES));
  const sheet = await sheetIndex(page);
  assert.deepEqual(sheet.rooms, ROOMS.filter(room => sheet.rooms.includes(room)), 'All games lists the rooms in the valley\'s order');
  assert.deepEqual(sheet.featured.slice().sort(), ['echo-heist', 'flip-fever', 'skyshift']);
  const offered = offeredFor(cell.months);
  assert.deepEqual([...sheet.tiles].sort(), [...offered, 'chaos-garage'].sort(), 'All games = the menu + Chaos Garage');
  assert.equal(await page.locator('#s3-all-games [data-studio3-world]').count(), 0, 'All games shows no world doors');
  await minTarget(page.locator('#s3-all-games button'), 'All games sheet');
  await noOverflow(page, 'All games sheet');
  await shot(cell, 'dock-all-games');
  // A tile opens its activity; Back reopens the sheet ("Back to All games").
  await cell.press(page.locator('#s3-all-games [data-studio3-sheet-tile="memory"]'));
  await waitView(page, 'studio-game:memory', 'All games → Mind Vault');
  await expectBackTo(cell, 'allGames', 'All games tile');
  await barBack(cell);
  await atValley(page);
  await page.locator('#s3-all-games').waitFor({ timeout: 5_000 }).catch(() => assert.fail('Back from an All games tile reopens the sheet'));
  await cell.press(page.locator('#s3-all-games .s3-sheet__close'));
  assert.equal(await page.locator('#s3-all-games').count(), 0, 'The sheet closes');
  record.part1 = { portals: ROOMS.length, actions: actions.map(([name]) => name).concat('all-games'), sheet };
}

/** KS-06 Sound Workshop (A2-09): the room is the instrument. The 3 × 8 grid toggles (aria-pressed),
 *  Play shows a playhead stepping every 320 ms, the crew card of each hit lights and the visitor
 *  hops while it plays, Sound off says the pictures move instead, Mix it up gives every row two
 *  hits, the speed control is there for 5–8 only, and there is no Keep (no false save receipt). */
async function soundWorkshopBeat(cell) {
  const { page } = cell;
  const pads = page.locator('[data-beat-pad]');
  assert.equal(await pads.count(), 24, 'Sound Workshop: a 3 × 8 beat grid');
  // Narrow phones show two stacked bars of four. The playhead must stay in the same column
  // across instruments, and each drum closes its own bar before the next harp starts.
  if (cell.viewport.w < 480) {
    const cells = await pads.evaluateAll(bs => bs.map(b => {
      const r = b.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }));
    assert.ok(cells.every(r => r.w >= 48 && r.h >= 48), 'At least 48 px per pad');
    for (let i = 0; i < 8; i++) {
      assert.equal(cells[i].x, cells[8+i].x);
      assert.equal(cells[i].x, cells[16+i].x);
      assert.ok(cells[i].y < cells[8+i].y && cells[8+i].y < cells[16+i].y);
    }
    assert.ok(cells[16].y < cells[4].y, 'Second half follows the first three instruments');
  }
  const pad = page.locator('[data-beat-pad="star:1"]');
  await pad.focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.beatPad), 'chimes:1');
  await page.keyboard.press(cell.viewport.lang === 'he' ? 'ArrowLeft' : 'ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.beatPad), 'chimes:2');
  assert.equal(await pad.getAttribute('aria-pressed'), 'false', 'Sound Workshop: star harp step 2 starts off');
  await cell.press(pad);
  assert.equal(await pad.getAttribute('aria-pressed'), 'true', 'Sound Workshop: a tap turns a pad on');
  await cell.press(pad);
  assert.equal(await pad.getAttribute('aria-pressed'), 'false', 'Sound Workshop: a second tap turns it off');
  assert.equal(await page.locator('[data-beat-sound-off]').count(), 1, 'Sound Workshop: with Sound off the chip says the pictures move instead');
  const tempo = cell.months >= 60 && cell.months < 108;
  assert.equal(await page.locator('[data-beat-tempo]').count(), tempo ? 1 : 0, `Sound Workshop: the speed control is for ages 5–8 only (${cell.months} months)`);
  assert.equal(await page.locator('.s3-beat').getByText(/keep/i).count(), 0, 'Sound Workshop: no Keep my beat without a saved kind for it');
  await minTarget(page.locator('[data-beat-play], [data-beat-remix], [data-beat-speed]'), 'Sound Workshop controls');
  // Freeze wall time before the first hit. Only runFor should advance this assertion's clock.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 2500));
  const play = page.locator('[data-beat-play]');
  await cell.press(play);
  assert.equal(await play.getAttribute('aria-pressed'), 'true', 'Sound Workshop: Play starts the beat');
  assert.equal(await page.locator('[data-beat-pad][data-col]').count(), 3, 'Sound Workshop: the playhead marks one step of all three rows');
  assert.equal(await page.locator('[data-beat-pad="star:0"][data-col]').count(), 1, 'Sound Workshop: the playhead starts at step 1');
  assert.deepEqual(await page.locator('[data-beat-card][data-hit]').evaluateAll(els => els.map(el => el.dataset.beatCard)), ['star', 'drum'], 'Sound Workshop: the crew on step 1 light up (Sound off: the pictures move)');
  assert.equal(await page.locator('[data-studio3-cast="gobgob"][data-beat-dance]').count(), 1, 'Sound Workshop: the visitor hops while the beat plays');
  await page.clock.runFor(330);
  assert.equal(await page.locator('[data-beat-pad="star:1"][data-col]').count(), 1, 'Sound Workshop: 320 ms later the playhead is on step 2');
  await page.clock.runFor(320);
  assert.deepEqual(await page.locator('[data-beat-card][data-hit]').evaluateAll(els => els.map(el => el.dataset.beatCard)), ['chimes', 'drum'], 'Sound Workshop: step 3 lights the chimes and the drum');
  await shot(cell, 'sound-workshop-playing');
  await cell.press(page.locator('[data-beat-remix]'));
  const rows = await page.locator('[data-beat-row]').evaluateAll(els => els.map(el => el.querySelectorAll('[data-beat-pad][aria-pressed="true"]').length));
  assert.deepEqual(rows, [2, 2, 2], 'Sound Workshop: Mix it up gives every row two hits');
  await cell.press(play);
  assert.equal(await page.locator('[data-beat-pad][data-col]').count(), 0, 'Sound Workshop: Stop hides the playhead');
  assert.equal(await page.locator('[data-beat-dance]').count(), 0, 'Sound Workshop: the visitor rests when the beat stops');
  await page.clock.resume();
  await noOverflow(page, 'Sound Workshop beat');
}

/** KS-08 Cozy World (KS-05-Worlds, KS-Prototype): the tray turns the lamp and the little lights on
 *  and off and the room to evening (the plate dimmed on pearl, never navy) and back; the guide
 *  answers each change; the room comes back as the child left it. No Keep my room (gated P2). */
const COZY_SAID = {
  en: { lamp: 'Click! The lamp is off.', lights: 'So cozy in here.', evening: 'Evening now. Soft and quiet.', day: 'Good morning, room!', time: ['Evening', 'Daytime'] },
  he: { lamp: 'קליק! המנורה כבויה.', lights: 'איזה נעים כאן.', evening: 'עכשיו ערב. רך ושקט.', day: 'בוקר טוב, חדר!', time: ['ערב', 'יום'] },
};
async function cozyDecorate(cell) {
  const { page } = cell;
  const said = COZY_SAID[cell.viewport.lang === 'he' ? 'he' : 'en'];
  const roomEl = page.locator('[data-studio3-room="cozy"]');
  const say = async () => ((await page.locator('.s3-say').textContent()) ?? '').trim();
  const chip = which => page.locator(`[data-cozy-chip="${which}"]`);
  await minTarget(page.locator('[data-cozy-chip], [data-cozy-lamp]'), 'Cozy World controls');
  assert.equal(await page.locator('[data-cozy-tray]').getByText(/keep/i).count(), 0, 'Cozy World: no Keep my room (the board gates it, P2)');
  assert.equal(await chip('lamp').getAttribute('aria-pressed'), 'true', 'Cozy World: the lamp starts on');
  assert.equal(await page.locator('[data-cozy-lights="off"]').count(), 1, 'Cozy World: the little lights start off');
  assert.equal(((await chip('time').textContent()) ?? '').trim(), said.time[0], 'Cozy World: the time chip offers the evening');
  await cell.press(chip('lamp'));
  assert.equal(await page.locator('[data-cozy-lamp="off"]').count(), 1, 'Cozy World: the lamp chip turns the lamp off');
  assert.equal(await say(), said.lamp, 'Cozy World: the guide answers the lamp');
  await cell.press(page.locator('[data-cozy-lamp]'));
  assert.equal(await chip('lamp').getAttribute('aria-pressed'), 'true', 'Cozy World: a tap on the lamp itself turns it back on');
  await cell.press(chip('lights'));
  assert.equal(await page.locator('[data-cozy-lights="on"]').count(), 1, 'Cozy World: the little lights come on');
  assert.equal(await say(), said.lights, 'Cozy World: the guide answers the little lights (the board\'s line)');
  await cell.press(chip('time'));
  assert.equal(await roomEl.getAttribute('data-s3-evening'), '', 'Cozy World: Evening dims the room');
  assert.equal(await say(), said.evening, 'Cozy World: the guide answers the evening');
  assert.equal(((await chip('time').textContent()) ?? '').trim(), said.time[1], 'Cozy World: in the evening the chip offers the daytime');
  const plate = await page.locator('[data-studio3-room="cozy"] .s3-room__plate > img').evaluate(el => getComputedStyle(el).filter);
  assert.match(plate, /brightness\(0\.82\)/, 'Cozy World: evening is the plate dimmed (brightness .82)');
  const ground = await roomEl.evaluate(el => getComputedStyle(el).backgroundColor);
  assert.equal(ground, 'color(srgb 0.927216 0.90102 0.864941)', 'Cozy World: the room around the plate stays mist (dimmed cream paper, never navy)');
  await shot(cell, 'cozy-evening');
  await noOverflow(page, 'Cozy World evening');
  // Leave and come back: the room is as the child left it (lights on, evening).
  await barBack(cell);
  await atValley(page);
  await portal(cell, 'cozy');
  assert.equal(await roomEl.getAttribute('data-s3-evening'), '', 'Cozy World: the evening is still there on return');
  assert.equal(await page.locator('[data-cozy-lights="on"]').count(), 1, 'Cozy World: the little lights are still on on return');
  await cell.press(chip('time'));
  assert.equal(await roomEl.getAttribute('data-s3-evening'), null, 'Cozy World: Daytime brings the day back');
  assert.equal(await say(), said.day, 'Cozy World: the guide answers the daytime');
  await cell.press(chip('lights'));
  assert.equal(await page.locator('[data-cozy-lights="off"]').count(), 1, 'Cozy World: the little lights go off again');
}

/** A2-09: Story Theater's scene cells (StoryProp) as Story Stage props (STAGE_SCENE_PROP). */
const SCENE_CELL_PROP = { '0% 0%': 'blocks', '50% 0%': 'tower', '100% 0%': 'map', '0% 100%': 'basket', '50% 100%': 'plant', '100% 100%': 'bench' };
/** Plays one Story Theater scene (name the feeling, choose a kind way) and returns the stage prop
 *  it should come back as, or null when the game could not be reached in this cell. */
async function storyTheaterScene(cell) {
  const { page } = cell;
  const start = page.locator('[data-studio-start]');
  await Promise.race([start.waitFor({ timeout: 10_000 }), page.locator('[data-feeling]').first().waitFor({ timeout: 10_000 })]).catch(() => {});
  if (await start.count()) await cell.press(start);
  const skip = page.locator('[data-play-skip]');
  if (await skip.count()) await skip.first().click({ force: true }).catch(() => {});
  const choices = page.locator('[data-feeling]');
  if (!(await choices.first().waitFor({ timeout: 10_000 }).then(() => true, () => false))) return null;
  const cellPos = await page.locator('.forest-prop .story-object').first().evaluate(el => getComputedStyle(el).backgroundPosition);
  const prop = SCENE_CELL_PROP[cellPos];
  assert.ok(prop, `Story Theater: the scene's picture is a story-props-v2 cell (${cellPos})`);
  for (let i = 0; i < await choices.count(); i++) {
    await cell.press(choices.nth(i));
    if (await page.locator('.forest-choices--support').count()) break;
  }
  await cell.press(page.locator('.forest-choices--support button').first());
  await page.locator('.forest-stage[data-phase="outcome"]').waitFor({ timeout: 5_000 });
  return prop;
}

async function part2Rooms(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const reached = new Set(), rooms = {};
  assert.deepEqual(await page.locator('[data-studio3-portal]').evaluateAll(els => els.map(el => el.dataset.studio3Portal)), roomsFor(cell.months), `The valley shows the places a ${cell.months}-month-old is given`);
  for (const room of roomsFor(cell.months)) {
    await portal(cell, room);
    await noOverflow(page, `room ${room}`);
    await shot(cell, `room-${room}`);
    if (room === 'sound') await soundWorkshopBeat(cell);
    if (room === 'cozy') await cozyDecorate(cell);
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
      } else if (opened === 'studio-stage') {
        // KS-05 Story Stage (KIDS-07): pick a prop, place it on a painted spot, act it out; Make a
        // puppet carries the placed props to Clay Theatre's set and Back returns to the stage as it
        // was left; Watch a story (Story Theater) comes back to it too; undo; every control is a
        // full target; Back returns to the Story room.
        const stage = page.locator('[data-studio3-stage]');
        await stage.waitFor();
        assert.equal(await stage.getAttribute('data-studio3-stage'), 'empty', 'Story Stage opens empty');
        await expectBackTo(cell, room, `${room}/stage`);
        await noOverflow(page, 'Story Stage');
        await minTarget(page.locator('[data-stage-tray], [data-stage-spot], [data-stage-undo], [data-stage-act], [data-stage-puppet], [data-stage-watch], [data-stage-books]'), 'Story Stage');
        await cell.press(page.locator('[data-stage-tray="basket"]'));
        assert.equal(await stage.getAttribute('data-studio3-stage'), 'picked', 'A tray prop is picked');
        await cell.press(page.locator('[data-stage-spot="middle"]'));
        assert.equal(await page.locator('[data-stage-spot="middle"] [data-stage-prop="basket"]').count(), 1, 'The prop stands on the middle spot');
        await cell.press(page.locator('[data-stage-act]'));
        assert.equal(await stage.getAttribute('data-studio3-stage'), 'acting', 'Act it out! starts the show');
        await shot(cell, 'story-stage-acting');
        let puppet = false;
        if (await page.locator('[data-stage-puppet]').count()) {
          await cell.press(page.locator('[data-stage-puppet]'));
          await waitView(page, 'studio-game:clay-theatre', 'Make a puppet');
          await expectBackTo(cell, 'stage', 'Make a puppet');
          // The maker opens on its own poster, then waits for its real "Tap to begin".
          const opening = page.locator('[data-play-opening]');
          if (await opening.count()) assert.equal(await opening.first().getAttribute('data-world'), 'story', 'Make a puppet: Clay Theatre opens in its own world\'s colour');
          const begin = page.locator('[data-play-skip]');
          await begin.waitFor({ timeout: 10_000 }).catch(() => {});
          if (await begin.count()) await begin.first().click({ force: true });
          const can = page.locator('[data-can]').first();
          await can.waitFor({ timeout: 15_000 });
          // The cans roll in after the opening; a tap during the roll-in may land before they take it.
          for (let tries = 0; tries < 4 && await page.locator('[data-adventure="clay-theatre"][data-chapter="cans"]').count(); tries++) {
            if (await can.count()) await can.click({ force: true });
            await page.waitForFunction(() => document.querySelector('[data-adventure="clay-theatre"]')?.getAttribute('data-chapter') !== 'cans', null, { timeout: 2_500 }).catch(() => {});
          }
          await page.locator('[data-stage-props="basket"] [data-stage-prop="basket"]').waitFor({ timeout: 10_000 })
            .catch(() => assert.fail('Make a puppet: the placed basket stands on Clay Theatre\'s set'));
          await shot(cell, 'story-stage-puppet-props');
          await barBack(cell);
          await waitView(page, 'studio-stage', 'Back from the puppet');
          await stage.waitFor();
          assert.equal(await page.locator('[data-stage-spot="middle"] [data-stage-prop="basket"]').count(), 1, 'Back from the puppet: the stage is as the child left it');
          puppet = true;
        }
        let watched = false, scene = null;
        if (await page.locator('[data-stage-watch]').count()) {
          await cell.press(page.locator('[data-stage-watch]'));
          await waitView(page, 'studio-game:feelings-forest', 'Watch a story');
          await expectBackTo(cell, 'stage', 'Watch a story');
          // A2-09 (KS-05 joins): play one Story Theater scene; Back finds it on the stage as an
          // authored state (its own prop, the guide's scene line) and the show plays it.
          scene = await storyTheaterScene(cell);
          await barBack(cell);
          await waitView(page, 'studio-stage', 'Back from Story Theater');
          await stage.waitFor();
          if (scene) {
            const he = cell.viewport.lang === 'he';
            assert.equal(((await page.locator('[data-stage-say]').textContent()) ?? '').trim(), he ? 'הסיפור של נבט על הבמה. מציגים!' : 'Sprout’s story is on the stage. Act it out!', 'Back from Story Theater: the guide names the scene on the stage');
            assert.equal(await page.locator(`[data-stage-spot] [data-stage-prop="${scene}"]`).count(), 1, `Back from Story Theater: the scene stands on the stage as its prop (${scene})`);
            assert.equal(await page.locator('[data-stage-spot] [data-stage-prop="basket"]').count(), 1, 'Back from Story Theater: the child\'s own prop is still on the stage');
            await cell.press(page.locator('[data-stage-act]'));
            const lines = [await page.locator('[data-stage-say]').textContent()];
            const nextLine = page.locator('[data-stage-next]');
            while (lines.length < 6 && await nextLine.count()) {
              await cell.press(nextLine);
              lines.push(await page.locator('[data-stage-say]').textContent());
            }
            assert.equal(await nextLine.count(), 0, 'Story Stage reaches the end of a scene');
            assert.match(lines.join(' '), he ? /נבט/ : /Sprout/, 'Act it out! plays the Story Theater scene in the theatre\'s words');
            await shot(cell, 'story-stage-scene');
          }
          watched = true;
        }
        // Undo walks every placement back (the child's prop, and a scene that came back from Story Theater).
        for (let left = await page.locator('[data-stage-spot] [data-stage-prop]').count(); left > 0; left--) await cell.press(page.locator('[data-stage-undo]'));
        assert.equal(await page.locator('[data-stage-spot] [data-stage-prop]').count(), 0, 'Undo takes the prop back to the tray');
        assert.equal(await view(page), 'studio-stage', 'Nothing on the stage leaves it');
        await expectBackTo(cell, room, `${room}/stage after a trip`);
        await barBack(cell);
        await atRoom(page, room);
        if (watched) reached.add('feelings-forest');
        rooms[room].push({ spot: spot.key, stage: true, puppet, watched, scene, back: room, hits: hit.hits });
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
  const expected = offeredFor(cell.months);
  assert.deepEqual(expected.filter(id => !reached.has(id)), [], `Every menu activity a ${cell.months}-month-old is offered opens from a room`);
  if (cell.months < 48) assert.deepEqual(GATED_AT_38_MONTHS.filter(id => reached.has(id)), [], 'Age-gated activities are absent for a 38-month-old');
  record.part2 = { months: cell.months, reached: [...reached].sort(), rooms };
}

/** KS-08 (KS-05-Worlds, KS-09): the child's kept cloth lies in Cozy World as the rug and the
 *  gold-mended bowl sits on the shelf; neither hides a room object. */
async function part14CozyKept(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await portal(cell, 'cozy');
  await page.locator('[data-cozy-rug="indigo"]').waitFor({ timeout: 10_000 }).catch(() => assert.fail('Cozy World: the kept cloth is the rug'));
  await page.locator('[data-cozy-bowl="celadon"]').waitFor({ timeout: 10_000 }).catch(() => assert.fail('Cozy World: the kept bowl sits on the shelf'));
  for (const key of await page.locator('[data-studio3-spot]').evaluateAll(els => els.map(el => el.dataset.studio3Spot))) {
    const hit = await hitTest(page, key);
    assert.ok(hit.centre && hit.hits >= 3, `cozy/${key}: not occluded by the kept rug or bowl (${hit.hits}/5 hits; ${hit.blockers.join(', ')})`);
  }
  // A2-11: each kept creation is shown on the object that opens its maker.
  const centreIn = async (picture, spot) => page.evaluate(([pic, key]) => {
    const p = document.querySelector(pic).getBoundingClientRect(), s = document.querySelector(`[data-studio3-spot="${key}"]`).getBoundingClientRect();
    const x = p.x + p.width / 2;
    return x >= s.left && x <= s.right && p.top <= s.bottom + 4 && p.bottom >= s.top;
  }, [picture, spot]);
  assert.ok(await centreIn('[data-cozy-rug]', 'throw'), 'Cozy World: the kept rug lies at the stitched blanket that opens Stitch Garden');
  assert.ok(await centreIn('[data-cozy-bowl]', 'shelf'), 'Cozy World: the kept bowl sits on the shelf that opens Mend the Bowl');
  await page.locator('[data-cozy-rug]').evaluate(element => {
    const scroller = element.closest('.s3-room__scroll'), box = element.getBoundingClientRect();
    scroller.scrollBy({ left: box.x + box.width / 2 - innerWidth / 2, behavior: 'instant' });
  });
  await shot(cell, 'cozy-kept');
  await noOverflow(page, 'Cozy World kept');
  record.part14 = { rug: true, bowl: true };
}

/** A2-09 (KS-05 joins, KS-09 "Book → Play this moment → Make a boat"): a played Paper Boat spread
 *  offers Play this moment; the stage opens with the boat standing on it as a stage prop (the
 *  guide says so, the boat joins the tray); Make a boat opens the Paper Boat maker again and its
 *  Back returns to the stage as left; the stage's Back returns to the Story room. */
/** The Paper Boat maker, open: starts it, plays its first spread (the boat's button) on a paused
 *  game clock until "Play this moment" is offered, and returns that door (the clock stays paused). */
async function playBoatToMoment(cell) {
  const { page } = cell;
  await page.locator('[data-studio-phase]').waitFor();
  if (await page.locator('[data-studio-start]').count()) await cell.press(page.locator('[data-studio-start]'));
  const root = page.locator('[data-adventure="paper-boat"]');
  await root.waitFor({ state: 'visible' });
  await pauseMakerClock(page);
  const advance = ms => page.clock.runFor(ms);
  const until = async (selector, budget, label) => {
    for (let t = 0; t <= budget; t += 250) { if (await page.locator(selector).count()) return; await advance(250); }
    assert.fail(`Paper Boat: ${label} within ${budget} ms of game time`);
  };
  const skip = page.locator('[data-play-skip]');
  if (await skip.count()) { await cell.press(skip.first()); await advance(300); }
  await until('[data-pb-boat-button]', 10_000, 'the book opens');
  assert.equal(await page.locator('[data-pb-moment]').count(), 0, 'Paper Boat: no Play this moment before the moment is played');
  await page.locator('[data-pb-boat-button]').focus();
  await page.locator('[data-pb-boat-button]').press('Enter');
  await until('[data-pb-moment]', 50_000, 'a played spread offers Play this moment');
  return page.locator('[data-pb-moment]');
}

async function part15PaperBoatMoment(cell, record) {
  const { page } = cell;
  const he = cell.viewport.lang === 'he';
  await cell.go();
  await atValley(page);
  await portal(cell, 'story');
  await page.locator('[data-studio3-spot="boat"]').click({ force: true });
  await cell.press(page.locator('[data-studio3-open="boat"]'));
  await waitView(page, 'studio-game:paper-boat', 'story/boat');
  const door = await playBoatToMoment(cell);
  assert.equal(((await door.textContent()) ?? '').trim(), he ? 'לשחק את הרגע' : 'Play this moment', 'Paper Boat: the board\'s words for the door');
  await shot(cell, 'paper-boat-moment');
  await cell.press(door);
  await page.clock.resume();
  await waitView(page, 'studio-stage', 'Play this moment');
  const stage = page.locator('[data-studio3-stage]');
  await stage.waitFor();
  assert.equal(await page.locator('[data-stage-spot="middle"] [data-stage-prop="boat"]').count(), 1, 'Play this moment: the boat stands on the stage');
  assert.equal(await page.locator('[data-stage-tray="boat"]').count(), 1, 'Play this moment: the boat joins the tray');
  assert.equal(((await page.locator('[data-stage-say]').textContent()) ?? '').trim(), he ? 'סירת הנייר מפליגה אל הבמה! מוסיפים חפצים, ואז מציגים.' : 'The paper boat sails onto the stage! Add props, then act it out.', 'Play this moment: the guide greets the boat');
  await expectBackTo(cell, 'story', 'Story Stage from the Paper Boat');
  await minTarget(page.locator('[data-stage-tray]:not([data-out]), [data-stage-spot], [data-stage-act], [data-stage-boat]'), 'Story Stage with the boat');
  await noOverflow(page, 'Story Stage with the boat');
  await cell.press(page.locator('[data-stage-act]'));
  assert.equal(await stage.getAttribute('data-studio3-stage'), 'acting', 'The boat acts its part');
  await shot(cell, 'story-stage-boat');
  await cell.press(page.locator('[data-stage-boat]'));
  await waitView(page, 'studio-game:paper-boat', 'Make a boat');
  await expectBackTo(cell, 'stage', 'Make a boat');
  await barBack(cell);
  await waitView(page, 'studio-stage', 'Back from Make a boat');
  await stage.waitFor();
  assert.equal(await page.locator('[data-stage-spot="middle"] [data-stage-prop="boat"]').count(), 1, 'Back from Make a boat: the stage is as the child left it');
  await barBack(cell);
  await atRoom(page, 'story');
  record.part15 = { moment: 'boat', makeBoat: true, back: 'story' };
}

/** Sound off, nothing audible: the probe's Web Audio sources, speech and media plays since `before`
 *  (only the overlay's silent voice unlock, a data: WAV, may play). */
async function audioSince(page, before) {
  const now = await page.evaluate(() => ({ audio: { ...window.gameCycleAudio }, media: [...window.studio3Media] }));
  return {
    audibleSources: now.audio.audibleSources - before.audio.audibleSources,
    speech: now.audio.speech - before.audio.speech,
    captures: now.audio.captures - before.audio.captures,
    media: now.media.slice(before.media.length).filter(src => !src.startsWith('data:audio/wav')),
  };
}

/** KS-06 (KS-05-Worlds "With sound off, every beat is still a picture: the crew jumps on its hit";
 *  KS-Prototype test "Sound-off parity: every beat visible"), with motion allowed: a toggled cell
 *  sounds on its step, the playhead moves, the crew card of each hit squashes and GobGob hops,
 *  and with Sound off nothing audible starts (no Web Audio source, speech or media). EN and HE. */
async function part16SoundWorkshopMotion(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await portal(cell, 'sound');
  assert.equal(await page.locator('[data-beat-sound-off]').count(), 1, 'Sound Workshop: Sound is off (the chip says the pictures move instead)');
  const before = await page.evaluate(() => ({ audio: { ...window.gameCycleAudio }, media: [...window.studio3Media] }));
  const pad = page.locator('[data-beat-pad="chimes:1"]');
  assert.equal(await pad.getAttribute('aria-pressed'), 'false', 'Sound Workshop: chimes step 2 starts off');
  await cell.press(pad);
  assert.equal(await pad.getAttribute('aria-pressed'), 'true', 'Sound Workshop: a tap turns the chimes on at step 2');
  // Freeze wall time before the first hit. Only runFor should advance this assertion's clock.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 2500));
  const play = page.locator('[data-beat-play]');
  await cell.press(play);
  assert.equal(await play.getAttribute('aria-pressed'), 'true', 'Sound Workshop: Play starts the beat');
  const step = async () => page.locator('[data-beat-pad][data-col]').first().getAttribute('data-beat-pad');
  assert.equal(await step(), 'star:0', 'Sound Workshop: the playhead starts at step 1');
  const lit = () => page.locator('[data-beat-card][data-hit]').evaluateAll(els => els.map(el => el.dataset.beatCard));
  const moves = () => page.locator('[data-beat-card][data-hit] > .s3-beat__jump').evaluateAll(els => els.map(el => getComputedStyle(el).animationName));
  assert.deepEqual(await lit(), ['star', 'drum'], 'Sound Workshop: step 1 lights the star harp and the drum');
  assert.deepEqual(await moves(), ['s3-ding', 's3-ding'], 'Sound Workshop: with Sound off the crew on the hit still swing (s3-ding)');
  const hop = await page.locator('[data-studio3-cast="gobgob"][data-beat-dance] img').first().evaluate(el => getComputedStyle(el).animationName);
  assert.equal(hop, 's3-cast-hop', 'Sound Workshop: GobGob hops in time while the beat plays');
  await page.clock.runFor(330);
  assert.equal(await step(), 'star:1', 'Sound Workshop: the playhead moves to step 2');
  assert.ok((await lit()).includes('chimes'), 'Sound Workshop: the chimes the child turned on light on step 2');
  assert.ok((await moves()).every(name => name === 's3-ding'), 'Sound Workshop: every hit on step 2 is a moving picture');
  await shot(cell, 'sound-workshop-motion');
  await page.clock.runFor(320 * 6);
  assert.deepEqual(await audioSince(page, before), { audibleSources: 0, speech: 0, captures: 0, media: [] }, 'Sound Workshop with Sound off: no audible Web Audio source, speech, capture or media while the beat plays');
  await cell.press(play);
  assert.equal(await page.locator('[data-beat-pad][data-col]').count(), 0, 'Sound Workshop: Stop hides the playhead');
  await cell.press(pad);
  await noOverflow(page, 'Sound Workshop (motion)');
  record.part16 = { soundOff: true, swing: true, hop, silent: true };
}

/** KS-06 on a phone on its side (A2-09 review round 2): 844 x 390 is too short for the room and
 *  the beat tray in one screen. The room keeps the picture it has without the tray, so every spot
 *  the guide sends the child to (the floor pads, the drum, the chimes) is whole and hit-testable
 *  once scrolled to, covered by nothing of the room's own, and the tray's pads, Play, Mix it up and the speed control follow below
 *  it, reachable and uncovered. EN and HE. */
async function part19SoundWorkshopLandscape(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await portal(cell, 'sound');
  const room = page.locator('[data-studio3-room="sound"]');
  const layout = await room.evaluate(el => {
    const scroll = el.querySelector('.s3-room__scroll').getBoundingClientRect(), tray = el.querySelector('.s3-beat').getBoundingClientRect();
    return { picture: Math.round(scroll.height), pictureEnd: Math.round(scroll.bottom), trayStart: Math.round(tray.top) };
  });
  assert.ok(layout.picture >= 440, `Sound Workshop on its side: the room picture keeps its full size without the tray (${layout.picture} px)`);
  assert.ok(layout.trayStart >= layout.pictureEnd - 1, `Sound Workshop on its side: the tray starts below the picture (${layout.trayStart} vs ${layout.pictureEnd})`);
  const keys = await room.locator('[data-studio3-spot]').evaluateAll(els => els.map(el => el.dataset.studio3Spot));
  assert.ok(keys.length >= 3, 'Sound Workshop on its side: the room has its spots');
  const spots = {};
  for (const key of keys) {
    await page.locator(`[data-studio3-spot="${key}"]`).evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    const hit = await hitTest(page, key);
    // The five points again, sorted by what covers a missed one: nothing of the room's own (the
    // tray, the crew, the guide, another spot) may, and none may be off screen. The kid bar above
    // the room may clip a top-edge corner (HE chimes, the same with the tray hidden, as on main).
    const cover = await page.locator(`[data-studio3-spot="${key}"]`).evaluate(element => {
      const box = element.getBoundingClientRect(), room = element.closest('[data-studio3-room]'), out = { room: [], offscreen: 0, bar: 0 };
      for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7]]) {
        const x = box.x + box.width * fx, y = box.y + box.height * fy;
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { out.offscreen++; continue; }
        const target = document.elementFromPoint(x, y);
        if (target === element || element.contains(target)) continue;
        if (target && room.contains(target)) out.room.push(String(target.className?.baseVal ?? target.className ?? target.tagName) || target.tagName);
        else out.bar++;
      }
      return out;
    });
    spots[key] = hit.hits;
    assert.ok(hit.centre, `Sound Workshop on its side: spot ${key} answers a tap at its centre`);
    assert.deepEqual(cover.room, [], `Sound Workshop on its side: nothing in the room covers spot ${key}`);
    assert.equal(cover.offscreen, 0, `Sound Workshop on its side: spot ${key} is wholly on screen once scrolled to`);
    assert.ok(hit.hits >= 4 && cover.bar <= 1, `Sound Workshop on its side: spot ${key} is hit-testable (${hit.hits}/5)`);
  }
  for (const selector of ['[data-beat-pad="drum:0"]', '[data-beat-play]', '[data-beat-remix]', '[data-beat-tempo]']) {
    const control = page.locator(selector).first();
    await control.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const top = await control.evaluate(el => { const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; const t = document.elementFromPoint(x, y); return y >= 0 && y <= innerHeight && !!t && (t === el || el.contains(t)); });
    assert.ok(top, `Sound Workshop on its side: ${selector} is on screen and uncovered once scrolled to`);
  }
  const pad = page.locator('[data-beat-pad="drum:1"]');
  const was = await pad.getAttribute('aria-pressed');
  await cell.press(pad);
  assert.notEqual(await pad.getAttribute('aria-pressed'), was, 'Sound Workshop on its side: a tap on the tray toggles a pad');
  await cell.press(pad);
  await shot(cell, 'sound-workshop-landscape');
  await noOverflow(page, 'Sound Workshop on its side');
  record.part19 = { ...layout, spots };
}

/** Turns an open book's pages (Open, Choose, a choice card, Go, Next) until its END screen. */
async function readToEnd(cell) {
  const { page } = cell;
  for (let turn = 0; turn < 80; turn++) {
    if (await page.locator('[data-book-end-screen]:visible').count()) return;
    const pick = async selector => {
      const target = page.locator(`${selector}:visible:not([disabled])`).first();
      if (!(await target.count())) return false;
      await cell.press(target);
      return true;
    };
    if (await pick('[data-book-open]') || await pick('[data-book-choose]') || await pick('[data-choice-card]:not([aria-pressed="true"])')
      || await pick('[data-book-go]') || await pick('[data-book-item]') || await pick('[data-book-next]')) { await page.clock.runFor(400); continue; }
    await page.clock.runFor(800);
  }
  assert.fail(`The book reaches its END screen (stuck on page ${await page.locator('[data-book-page]').getAttribute('data-book-page').catch(() => 'none')})`);
}

/** The synthetic plan book's own title (lib/library/plans/patterns/planPooSit.ts), written out
 *  here so a stage that names another book, or none, fails. */
const PLAN_BOOK_TITLE = { en: 'The toilet champion', he: 'הבטן שלי לומדת לשחרר' };
/** A2-09 follow-up: the guide's line as a library book's moment arrives (storyStageModel bookOn). */
const bookOnStage = he => (he ? `הסיפור "${PLAN_BOOK_TITLE.he}" עולה על הבמה! בוחרים חפצים, ואז מציגים.` : `The story “${PLAN_BOOK_TITLE.en}” comes onto the stage! Pick props, then act it out.`);
const BOAT_ON_STAGE = { en: 'The paper boat sails onto the stage! Add props, then act it out.', he: 'סירת הנייר מפליגה אל הבמה! מוסיפים חפצים, ואז מציגים.' };
const stageSay = async page => ((await page.locator('[data-stage-say]').textContent()) ?? '').trim();
/** The synthetic plan book, from the valley's plan invitation, read to its END. */
async function openPlanBookToEnd(cell) {
  const { page } = cell;
  await page.locator('[data-studio3-home] [data-s3-plan-line]').waitFor({ timeout: 10_000 });
  await cell.press(page.locator('[data-studio3-home] [data-kid-plan-open]'));
  const book = page.locator('[data-kid-library-book="plan-poo-sit.studio-v2-synthetic-review"]');
  await book.waitFor({ timeout: 10_000 });
  await readToEnd(cell);
  return book;
}

/** KS-05 joins / KS-09 "Read → Play → Make → Return": a book read to its END offers Play this
 *  moment; the stage opens over the book's place, its guide naming the book (A2-09 follow-up: the
 *  moment the button promises is on the stage); the stage's Back to the book opens that book
 *  again, and closing it leaves the child on the stage. The second loop (Back to the book → END →
 *  Play this moment again) still names the book and keeps the first loop's starting place: the
 *  stage's Back returns to where the book was opened (the valley), never to the Story room. EN and HE. */
async function part17ReaderStage(cell, record) {
  const { page } = cell;
  const he = cell.viewport.lang === 'he';
  await cell.go();
  await atValley(page);
  const book = await openPlanBookToEnd(cell);
  const door = page.locator('[data-book-end-screen] [data-book-play-moment]');
  assert.equal(await door.count(), 1, 'Book END: Play this moment is offered');
  // The label beside the toy's (aria-hidden) glyph ligature.
  const words = await door.evaluate(el => [...el.querySelectorAll('*'), el].flatMap(node => [...node.childNodes]).filter(text => text.nodeType === 3 && !text.parentElement.closest('[aria-hidden="true"]')).map(text => text.textContent).join('').trim());
  assert.equal(words, he ? 'לשחק את הרגע' : 'Play this moment', 'Book END: the board\'s words for the door');
  await minTarget(page.locator('[data-book-end-screen] button:visible'), 'Book END actions');
  await shot(cell, 'book-end-play-moment');
  await cell.press(door);
  await waitView(page, 'studio-stage', 'Play this moment from the book');
  const stage = page.locator('[data-studio3-stage]');
  await stage.waitFor();
  await book.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => assert.fail('Play this moment: the book closes onto the stage'));
  const again = page.locator('[data-stage-book]');
  assert.equal(await again.count(), 1, 'Story Stage from a book: Back to the book is offered');
  assert.equal(((await again.textContent()) ?? '').trim(), he ? 'חוזרים לספר' : 'Back to the book', 'Story Stage: the words for Back to the book');
  assert.equal(await page.locator('[data-stage-books]').count(), 0, 'Story Stage from a book: not Back to the books (the child came from one book)');
  assert.equal(await stageSay(page), bookOnStage(he), 'Play this moment: the guide names the book on the stage');
  await expectBackTo(cell, 'valley', 'Story Stage from the book');
  await minTarget(page.locator('[data-stage-tray]:not([data-out]), [data-stage-spot], [data-stage-act], [data-stage-book]'), 'Story Stage from a book');
  await noOverflow(page, 'Story Stage from a book');
  // Play: one prop onto the stage, then back to the book, and the stage is as the child left it.
  await cell.press(page.locator('[data-stage-tray]:not([data-out])').first());
  await cell.press(page.locator('[data-stage-spot="middle"]'));
  const placed = await page.locator('[data-stage-spot="middle"] [data-stage-prop]').getAttribute('data-stage-prop');
  assert.ok(placed, 'Story Stage: a prop stands on the stage');
  await shot(cell, 'book-story-stage');
  await cell.press(again);
  await book.waitFor({ timeout: 10_000 }).catch(() => assert.fail('Back to the book opens the same book again'));
  await shot(cell, 'book-again');
  const close = page.locator('[data-book-close]:visible, [data-book-end-close]:visible').first();
  await cell.press(close);
  await book.waitFor({ state: 'detached', timeout: 5_000 });
  assert.equal(await view(page), 'studio-stage', 'Closing the book returns to the stage');
  assert.equal(await page.locator(`[data-stage-spot="middle"] [data-stage-prop="${placed}"]`).count(), 1, 'Back from the book: the stage is as the child left it');
  // The second loop: Back to the book → its END → Play this moment again.
  await cell.press(again);
  await book.waitFor({ timeout: 10_000 }).catch(() => assert.fail('Second loop: Back to the book opens the same book again'));
  await readToEnd(cell);
  await cell.press(page.locator('[data-book-end-screen] [data-book-play-moment]'));
  await book.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => assert.fail('Second loop: Play this moment closes the book onto the stage'));
  await waitView(page, 'studio-stage', 'Second loop: Play this moment');
  await stage.waitFor();
  assert.equal(await stageSay(page), bookOnStage(he), 'Second loop: the guide names the book again');
  assert.equal(await page.locator(`[data-stage-spot="middle"] [data-stage-prop="${placed}"]`).count(), 1, 'Second loop: the stage is as the child left it');
  assert.equal(await page.locator('[data-stage-book]').count(), 1, 'Second loop: Back to the book is still offered');
  await expectBackTo(cell, 'valley', 'Second loop: the stage keeps the first loop\'s starting place');
  await shot(cell, 'book-story-stage-second-loop');
  await barBack(cell);
  await atValley(page);
  record.part17 = { book: 'plan-poo-sit.studio-v2-synthetic-review', playMoment: true, namesBook: true, stageProp: placed, backToBook: true, secondLoop: true, back: 'valley' };
}

/** A2-09 follow-up, Read → Play → Make → Play: a book's Play this moment opens a stage that holds
 *  the Paper Boat's moment (the stage this tab kept after part 15's path: the boat on the middle
 *  ring, seeded here as the app writes it), so Make a boat is offered beside Back to the book; the
 *  maker's own Play this moment comes back to that stage with Back to the book still there, and the
 *  stage's Back still returns to where the book was opened (the valley). EN and HE. */
async function part17BookStageBoat(cell, record) {
  const { page } = cell;
  const he = cell.viewport.lang === 'he';
  await cell.go();
  await atValley(page);
  await page.evaluate(() => sessionStorage.setItem('arbor.kids.stageDraft.studio-v2-synthetic-review', JSON.stringify({ placed: [null, 'boat', null], history: [{ spot: 1, prev: null }], moment: 'boat' })));
  const book = await openPlanBookToEnd(cell);
  await cell.press(page.locator('[data-book-end-screen] [data-book-play-moment]'));
  await waitView(page, 'studio-stage', 'Play this moment from the book');
  const stage = page.locator('[data-studio3-stage]');
  await stage.waitFor();
  await book.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => assert.fail('Play this moment: the book closes onto the stage'));
  assert.equal(await stageSay(page), bookOnStage(he), 'Book → stage: the guide names the book');
  assert.equal(await page.locator('[data-stage-spot="middle"] [data-stage-prop="boat"]').count(), 1, 'Book → stage: the boat the child left is on the stage');
  assert.equal(await page.locator('[data-stage-book]').count(), 1, 'Book → stage: Back to the book');
  await cell.press(page.locator('[data-stage-boat]'));
  await waitView(page, 'studio-game:paper-boat', 'Make a boat from the book\'s stage');
  await expectBackTo(cell, 'stage', 'Make a boat from the book\'s stage');
  const door = await playBoatToMoment(cell);
  await cell.press(door);
  await page.clock.resume();
  await waitView(page, 'studio-stage', 'The boat\'s Play this moment from the book\'s stage');
  await stage.waitFor();
  assert.equal(await stageSay(page), BOAT_ON_STAGE[he ? 'he' : 'en'], 'Make → Play: the guide greets the boat');
  const again = page.locator('[data-stage-book]');
  assert.equal(await again.count(), 1, 'Make → Play: Back to the book is kept');
  assert.equal(((await again.textContent()) ?? '').trim(), he ? 'חוזרים לספר' : 'Back to the book', 'Make → Play: the words for Back to the book');
  await expectBackTo(cell, 'valley', 'Make → Play: the stage keeps where the book was opened');
  await shot(cell, 'book-stage-boat-moment');
  await cell.press(again);
  await book.waitFor({ timeout: 10_000 }).catch(() => assert.fail('Make → Play → Back to the book opens the same book'));
  await cell.press(page.locator('[data-book-close]:visible, [data-book-end-close]:visible').first());
  await book.waitFor({ state: 'detached', timeout: 5_000 });
  assert.equal(await view(page), 'studio-stage', 'Closing the book returns to the stage');
  await barBack(cell);
  await atValley(page);
  record.part17 = { book: 'plan-poo-sit.studio-v2-synthetic-review', makeBoat: true, boatMoment: true, backToBook: true, back: 'valley' };
}

/** KS-07 Mystery Trail: the Valley Missions "Missing Sign" entry (missions on by default) opens in
 *  the trail room, Pep invites, Look for clues lights the clue spots, a clue is looked at, and
 *  closing leaves the child in the trail room. EN and HE, age 6. */
async function part18MissingSign(cell, record) {
  const { page } = cell;
  const he = cell.viewport.lang === 'he';
  await cell.go();
  await atValley(page);
  await portal(cell, 'trail');
  const entry = page.locator('[data-mystery-entry]');
  await entry.waitFor({ timeout: 10_000 }).catch(() => assert.fail('Mystery Trail: the Missing Sign entry is in the trail room'));
  assert.equal(((await entry.textContent()) ?? '').trim(), he ? 'תעלומה!' : 'A mystery!', 'Mystery Trail: the entry\'s words');
  assert.equal(await entry.getAttribute('aria-label'), he ? 'תעלומת השלט שנעלם' : 'The Mystery of the Missing Sign', 'Mystery Trail: the entry names the mission');
  await minTarget(entry, 'Missing Sign entry');
  await cell.press(entry);
  const panel = page.locator('[data-mystery-stage]');
  await panel.waitFor({ timeout: 5_000 }).catch(() => assert.fail('Mystery Trail: the entry opens the mission'));
  assert.equal(await panel.getAttribute('data-mystery-stage'), 'invite', 'Missing Sign: it starts with Pep\'s invitation');
  await page.clock.runFor(500);
  assert.match(((await panel.locator('.mys-panel__line').textContent()) ?? ''), he ? /השלט של השביל זז ממקומו/ : /The trail sign is out of place/, 'Missing Sign: Pep\'s invitation');
  await minTarget(panel.locator('button'), 'Missing Sign panel');
  await noOverflow(page, 'Missing Sign invite');
  await shot(cell, 'missing-sign-invite');
  await cell.press(panel.locator('[data-mystery-go="look"]'));
  assert.equal(await panel.getAttribute('data-mystery-stage'), 'look', 'Missing Sign: Look for clues');
  const clues = page.locator('[data-mystery-clue]');
  assert.ok(await clues.count() >= 2, 'Missing Sign: the look stage lights the clue spots');
  const clue = page.locator('[data-mystery-clue][data-mystery-next]').first();
  const first = (await clue.count()) ? clue : clues.first();
  const key = await first.getAttribute('data-mystery-clue');
  await cell.press(first);
  assert.equal(await page.locator(`[data-mystery-clue="${key}"]`).getAttribute('aria-pressed'), 'true', `Missing Sign: the ${key} clue is looked at`);
  await shot(cell, 'missing-sign-look');
  await cell.press(panel.locator('[data-mystery-close]'));
  await atRoom(page, 'trail');
  assert.equal(await page.locator('[data-mystery-stage]:not([data-mystery-stage="leave"])').count(), 0, 'Missing Sign: closing ends the trip and leaves the child in the trail room');
  record.part18 = { entry: true, stage: 'look', clue: key, closed: true };
}

async function stitchedBrook(cell, record) {
  const { page, press } = cell;
  await cell.go();
  await atValley(page);
  await page.locator('[data-studio3-continue="textile"]').waitFor();
  await press(page.locator(ALL_GAMES));
  await press(page.locator('[data-valley-game="bloom-brook"]'));
  await press(page.locator('[data-vg-turn="4"]'));
  await page.locator('[data-kept-flower="daisy"]').waitFor();
  await shot(cell, 'garden-at-the-brook');
  await barBack(cell);
  await page.locator('#s3-all-games').waitFor();
  record.stitchedBrook = { flower: 'daisy', back: 'games' };
}

async function keptRoverJourney(cell, record) {
  const { page, press } = cell;
  await cell.go('&studioNext=1');
  await atValley(page);
  await openGarageFromSheet(cell);
  await press(page.locator('[data-studio3-wheels="bouncy"]'));
  await press(page.locator('[data-studio3-wind]'));
  await press(page.locator('[data-garage-shelf-open]'));
  await press(page.locator('[data-garage-keep]'));
  const saved = page.locator('[data-garage-select="0"]');
  await saved.waitFor();
  await noOverflow(page, 'kept rovers');
  await minTarget(page.locator('[data-garage-shelf] button'), 'kept rover actions');
  await shot(cell, 'kept-vehicle');
  await press(saved);
  await page.locator('[data-garage-shelf-open]').waitFor();
  await barBack(cell);
  const delivery = page.locator('#s3-all-games [data-studio3-sheet-tile="river-rescue"]');
  await delivery.waitFor();
  await press(delivery);
  await waitView(page, 'studio-game:river-rescue', 'Open Rover Delivery with a kept vehicle');
  await press(page.locator('[data-studio-start]'));
  await page.locator('.rover-car [data-studio3-rover="bouncy:2:wing"]').waitFor();
  await noOverflow(page, 'kept rover on board');
  await shot(cell, 'kept-vehicle-delivery');
  await barBack(cell);
  await delivery.waitFor();
  record.keptRover = { selected: true, arrived: true, back: 'games' };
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
  // KS3-I A10: reduced motion settles the run at its end (1 ms, fill forwards), never freezes the
  // car on the start line: the racer's inline-start offset is no longer the 3 % it starts at.
  const measureRacer = () => page.locator('.s3-racer').first().evaluate(el => {
    const parent = el.offsetParent ?? el.parentElement, box = el.getBoundingClientRect(), frame = parent.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === 'rtl';
    return { start: (rtl ? frame.right - box.right : box.left - frame.left) / frame.width, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches };
  });
  // The 1 ms run needs a rendered frame to land (the page clock does not drive CSS animations).
  let racer = await measureRacer();
  for (let i = 0; i < 20 && racer.start <= 0.06; i++) { await page.waitForTimeout(50); racer = await measureRacer(); }
  assert.ok(racer.reduce, 'Part 3 runs with reduced motion');
  assert.ok(racer.start > 0.06, `Reduced motion: the racer settles at the run's end, not its start (${JSON.stringify(racer)})`);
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
  assert.match(await rover(), /^bouncy:1:/, 'The secret arrives with bouncy wheels fitted');
  // G1: the garage plate's own objects react to a touch (ping, the guide's line) and never leave
  // the garage. Objects outside a phone's crop of the plate are marked off stage (not drawn, not
  // focusable, not announced) and skipped; every other object must be on screen and reachable.
  const objects = await page.locator('[data-studio3-garage-spot]').evaluateAll(els => els.map(el => el.dataset.studio3GarageSpot));
  assert.ok(objects.length >= 5 && objects.length <= 8, `The garage has five to eight objects to touch (${objects.join(', ')})`);
  const touched = [], skipped = [];
  for (const key of objects.filter(k => k !== 'benchDrawer')) {
    const spot = page.locator(`[data-studio3-garage-spot="${key}"]`);
    if (await spot.getAttribute('data-offstage') !== null) {
      assert.deepEqual(await spot.evaluate(el => [el.tabIndex, el.getAttribute('aria-hidden'), getComputedStyle(el).visibility]), [-1, 'true', 'hidden'], `garage/${key}: an object off the stage cannot be focused or heard`);
      skipped.push(key);
      continue;
    }
    // The part of the object on screen (the stage's crop inside the window): at least a 44 px square, uncovered at its centre.
    const seen = await spot.evaluate(el => {
      const b = el.getBoundingClientRect(), s = el.closest('.s3-garage__stage').getBoundingClientRect();
      const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
      const x0 = Math.max(b.left, s.left, 0), x1 = Math.min(b.right, s.right, vw), y0 = Math.max(b.top, s.top, 0), y1 = Math.min(b.bottom, s.bottom, vh);
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
      if (x1 - x0 < 44 || y1 - y0 < 44) return { hit: `only ${Math.round(x1 - x0)}x${Math.round(y1 - y0)} px on screen` };
      const t = document.elementFromPoint(x, y);
      return { x, y, hit: t && (t === el || el.contains(t)) ? 'hit' : String(t?.className?.baseVal ?? t?.className ?? t?.tagName ?? 'nothing') };
    });
    assert.equal(seen.hit, 'hit', `garage/${key}: the object is on screen and not covered`);
    const said = await page.locator('.s3-garage .s3-host .s3-say').textContent();
    // A real touch at the centre of what is seen (a locator press could scroll-into-view first).
    if (cell.phone) await page.touchscreen.tap(seen.x, seen.y); else await page.mouse.click(seen.x, seen.y);
    assert.equal(await spot.getAttribute('data-react'), 'glow', `garage/${key}: a touch reacts at once`);
    assert.equal(await page.locator(`[data-studio3-garage-spot="${key}"] .s3-ping`).count(), 1, `garage/${key}: a touch shows its ping`);
    assert.notEqual(await page.locator('.s3-garage .s3-host .s3-say').textContent(), said, `garage/${key}: the guide says the object's line`);
    assert.equal(await view(page), 'studio-garage', `garage/${key}: a touch never leaves the garage`);
    touched.push(key);
  }
  assert.ok(touched.length >= 3, `At least three garage objects are on screen and react (touched ${touched.join(', ')}; off this screen ${skipped.join(', ')})`);
  // GC beat 5: the bench drawer rattles, then a spare spring winds the rover all the way (Undo takes it back).
  const drawer = page.locator('[data-studio3-garage-spot="benchDrawer"]');
  assert.equal(await drawer.evaluate(el => { const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; const t = document.elementFromPoint(x, y); return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && (t === el || el.contains(t)); }), true, 'The bench drawer is on screen and not covered');
  await cell.press(drawer);
  assert.equal(await drawer.getAttribute('data-open'), 'false', 'The first touch only rattles the drawer');
  await cell.press(drawer);
  assert.equal(await drawer.getAttribute('data-open'), 'true', 'The second touch opens the drawer');
  assert.equal(await rover(), 'bouncy:3:wing', 'The spare spring winds the rover all the way');
  await shot(cell, 'garage-drawer-secret');
  await cell.press(page.locator('.s3-tray__go .s3-tray__undo'));
  assert.equal(await rover(), 'bouncy:1:wing', 'Undo takes the spring back like any part');
  assert.equal(await drawer.getAttribute('data-open'), 'false', 'Undo puts the spring back and shuts the drawer');
  assert.equal(await view(page), 'studio-garage', 'The secret stays in the garage');
  await noOverflow(page, 'garage after touching its objects');
  await barBack(cell);
  await atRoom(page, 'toybox');
  record.part3 = { months: cell.months, young, addons, loop: true, tryAgainKeepsParts: true, secret: true, objects, touched, offstage: skipped, drawerSecret: true };
}

/** Normal motion plays the authored run; reduced motion (part 3) skips it. */
async function part3RunMotion(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  await openGarageFromSheet(cell);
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
  await openGarageFromSheet(cell);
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
  await openGarageFromSheet(cell);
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
  // b) One game opened through All games (KS3-I A1: a sheet tile), played to its result.
  const game = GAMES.find(item => item.id === 'memory');
  await cell.press(page.locator(ALL_GAMES));
  await cell.press(page.locator(`#s3-all-games [data-studio3-sheet-tile="${game.id}"]`));
  await waitView(page, `studio-game:${game.id}`, 'All games → game');
  await page.locator('[data-studio-phase="intro"]').waitFor();
  await expectBackTo(cell, 'allGames', `All games ${game.id}`);
  await press(page.locator('[data-studio-start]'));
  await page.locator(`[data-adventure="${game.adventure}"]`).waitFor();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1_000));
  await playCycle(page, game, press, []);
  await page.locator('[data-studio-phase="result"]').waitFor();
  const lang = cell.viewport.lang === 'he' ? 'he' : 'en';
  const sheetPrimary = page.locator('[data-studio-phase="result"] .studio-game-card__actions .studio-game-button-v2--primary');
  assert.equal((await sheetPrimary.textContent())?.trim(), backTo(lang, PLACE_NAMES[lang].allGames), `All games ${game.id}: the finish button says Back to All games`);
  await press(sheetPrimary);
  // Origin-aware back: a game opened from the All games sheet returns to the sheet, open.
  await atValley(page);
  await page.locator('#s3-all-games').waitFor({ timeout: 5_000 }).catch(() => assert.fail(`All games ${game.id}: the finish returns to the open sheet`));
  const allGamesBack = (await view(page)) + ':sheet';
  await page.clock.resume();
  const audio = await page.evaluate(() => window.gameCycleAudio);
  assert.deepEqual({ audibleSources: audio.audibleSources, speech: audio.speech, captures: audio.captures }, { audibleSources: 0, speech: 0, captures: 0 }, 'With Sound off, rooms and games start no audible Web Audio source, speech or capture');
  const media = await page.evaluate(() => window.studio3Media);
  assert.ok(media.every(src => src.startsWith('data:audio/wav')), `With Sound off only the silent voice unlock plays media (saw ${media.join(', ')})`);
  // c) KS3-I A1: the 3.0 home has no world doors; each world page (a 3.0 view still) renders its
  //    approved plate and Back returns to the valley.
  const worlds = [];
  for (const world of WORLDS) {
    await openWorldRestored(cell, world.id);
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
  record.part6 = { cycles, worlds, allGames: { game: game.id, backTo: allGamesBack }, audio, media };
}

async function part7Plan(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const line = page.locator('[data-studio3-home] [data-s3-plan-line]');
  await line.waitFor({ timeout: 10_000 }).catch(() => assert.fail('The 3.0 home shows the plan line for a child with an active plan ([data-s3-plan-line])'));
  assert.ok((await line.innerText()).trim(), 'The plan line has visible words');
  const tried = page.locator('[data-studio3-home] [data-kid-plan-tried]');
  for (const [what, piece] of [['plan line', line], ['"I tried!"', tried], ['plan book button', page.locator('[data-studio3-home] [data-kid-plan-open]')]]) {
    const box = await piece.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= cell.viewport.h, `The ${what} is on the first screen`);
  }
  await tried.waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-kid-plan-tried]')?.disabled);
  await cell.press(tried);
  await page.waitForFunction(() => document.querySelector('[data-kid-plan-tried]')?.getAttribute('aria-pressed') === 'true');
  const rows = await page.evaluate(() => JSON.parse(localStorage.getItem('arbor.v2-design-preview.studio-v2-synthetic-review.books') || '[]'));
  const tries = rows.find(row => row.id === 'plan-poo-sit.studio-v2-synthetic-review')?.tries;
  assert.ok(Array.isArray(tries) && tries.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(tries[0]), `"I tried tonight!" writes one day key on the plan row, the legacy shape (saw ${JSON.stringify(tries)})`);
  assert.equal(rows.find(row => row.id === 'plan-poo-sit.studio-v2-synthetic-review')?.pattern, 'plan-poo-sit', 'The try merges into the plan row; the plan itself is kept');
  await noOverflow(page, 'home with a plan');
  await shot(cell, 'plan-rail');
  // PLAN A: the plan book opens in KidBookReaderView in one tap (not the Hero Stories fallback).
  const open = page.locator('[data-studio3-home] [data-kid-plan-open]');
  assert.equal(await open.count(), 1, 'Home offers a single plan book button');
  assert.equal(await open.getAttribute('data-studio3-play'), 'plan', 'The guide opens the plan directly');
  await minTarget(open, 'plan book button');
  await cell.press(open);
  await page.locator('[data-kid-library-book]').waitFor({ timeout: 10_000 })
    .catch(async () => assert.fail(`The plan book opens in the book reader in one tap, saw ${await page.locator('.studio-v2--world[data-world="stories"]').count() ? 'the Hero Stories world' : `view ${await view(page).catch(() => 'none')}`}`));
  assert.equal(await page.locator('[data-kid-library-book]').getAttribute('data-kid-library-book'), 'plan-poo-sit.studio-v2-synthetic-review', 'The reader opens the plan\'s own book');
  await shot(cell, 'plan-book');
  record.part7 = { tries, bookOpened: 'plan-poo-sit.studio-v2-synthetic-review' };
}

/** The home makes one invitation at a time; a tap on the friend brings the next. Tap until `key` is the
 *  one on offer: the line and Play always name the same thing. */
async function inviteTo(cell, key, where) {
  const { page } = cell;
  const play = page.locator('[data-studio3-home] [data-studio3-play]');
  for (let taps = 0; taps < 24; taps++) {
    const now = await play.getAttribute('data-studio3-play');
    assert.equal(await page.locator('[data-s3-hint]').getAttribute('data-s3-hint'), now, `${where}: the line and Play name one thing`);
    if (now === key) return play;
    await cell.press(page.locator('.s3-home__hero'));
    await page.waitForFunction(was => document.querySelector('[data-studio3-play]')?.getAttribute('data-studio3-play') !== was, now);
  }
  return assert.fail(`${where}: the friend never offers ${key}`);
}
/** Quest entry on the 3.0 home for a child without a plan (no quest keepsake yet). Required. */
async function part7Quest(cell, record) {
  const { page } = cell;
  await cell.go();
  await atValley(page);
  const quest = await inviteTo(cell, 'quest', 'Quest entry');
  assert.equal(await page.locator('.s3-band[data-open]').getAttribute('data-world'), 'cozy', 'The quest is offered on the Cozy World sheet');
  await minTarget(quest, 'quest entry');
  await cell.press(quest);
  await waitView(page, 'studio-quest', 'Quest entry on the 3.0 home');
  await page.locator('[data-studio-quest]').waitFor();
  await barBack(cell);
  await atValley(page);
  record.part7Quest = { opened: true };
}
/** Part 8 (PLAN Stream E item 6): every controlled-clock maker and the non-Bop games, from its
 *  room object to the real finish (hand play by the kids-maker-cycle drivers), then Back to the
 *  same room. The sound room's only activity is a Bop game (part 6). The native-clock makers
 *  (Crank Works, Woolly Mammoth, Bottle Lab) play to their finish in their own legacy-path
 *  cells; here each opens from its room object and Back returns to the same room. */
const ROOM_FINISHES = [
  ['toybox', 'blocks', 'tiny-builders'], ['toybox', 'mouse', 'windup-race'], ['toybox', 'jack', 'maker-desk'],
  ['story', 'clay', 'clay-theatre'], ['story', 'stage', 'feelings-forest', 'watch'], ['story', 'boat', 'paper-boat'],
  ['trail', 'path', 'fox-trail'], ['trail', 'bridge', 'sneak'],
  ['cozy', 'calm', 'calm-builder'], ['cozy', 'shelf', 'mend-bowl'],
  ['cozy', 'window', 'season-dial'], ['cozy', 'throw', 'stitch-garden'],
];
const ROOM_OPENS_NATIVE = [['toybox', 'crank', 'crank-works'], ['trail', 'dome', 'ice-age-friend'], ['toybox', 'glassShelf', 'bottle-lab']];
async function part8RoomFinishes(cell, record) {
  const { page, phone, viewport, context } = cell;
  await cell.go();
  await atValley(page);
  const finishes = [];
  for (const [room, spot, id, door] of ROOM_FINISHES) {
    const game = MAKER_GAMES.find(item => item.id === id);
    assert.ok(game, `${id} has a kids-maker-cycle driver`);
    await portal(cell, room);
    await page.locator(`[data-studio3-spot="${spot}"]`).click({ force: true });
    await cell.press(page.locator(`[data-studio3-open="${spot}"]`));
    // KS-05: Story Theater is the Story room theatre's Watch a story door on Story Stage.
    if (door) { await waitView(page, 'studio-stage', `${room}/${spot}`); await cell.press(page.locator(`[data-stage-${door}]`)); }
    await waitView(page, `studio-game:${id}`, `${room}/${spot}`);
    const session = page.locator('[data-studio-phase]');
    await session.waitFor();
    if (await page.locator('[data-studio-start]').count()) await cell.press(page.locator('[data-studio-start]'));
    const root = page.locator(game.selector ?? `[data-adventure="${id}"]`);
    await root.waitFor({ state: 'visible' });
    // A maker opens on its poster: its own world's colour (data-world) and its name.
    const poster = page.locator('[data-play-opening]');
    const opened = await poster.count() ? await poster.first().getAttribute('data-world') : null;
    if (opened !== null) assert.ok(ROOMS.includes(opened) && (await poster.locator('.play-opening__title').first().innerText()).trim(), `${id}: the poster has a world and a name`);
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
    // Sneak & Freeze finishes on its own ending card (as in kids-maker-cycle), not the Studio result.
    const result = page.locator(id === 'sneak' ? '[data-sneak-ending]' : '[data-studio-phase="result"]');
    await result.waitFor({ state: 'visible' });
    const finishPlace = id === 'sneak' ? null : ((await page.locator('[data-studio-place]').first().textContent()) ?? '').trim();
    if (finishPlace !== null) assert.equal(finishPlace, PLACE_NAMES[viewport.lang === 'he' ? 'he' : 'en'][room], `${id}: the finish names the room it was opened from`);
    if (id === 'sneak') await expectBackTo(cell, room, `${id} ending`);
    if (game.creation) assert.equal(await page.locator('[data-studio-created]').getAttribute('data-studio-created'), game.creation, `${id}: the room-path finish shows the made ${game.creation}`);
    await noOverflow(page, `${id} room-path result`);
    await page.clock.resume();
    await shot(cell, `room-${id}-result`);
    await barBack(cell);
    if (door) { await waitView(page, 'studio-stage', `Back from ${id} to the stage`); await barBack(cell); }
    await atRoom(page, room);
    finishes.push({ id, path: `${room}/${spot}`, place: finishPlace, openingWorld: opened, inputs, backTo: room, played: Object.keys(played ?? {}).length });
    await barBack(cell);
    await atValley(page);
  }
  // The native-clock makers: open from the room object, then Back lands in the same room.
  const opens = [];
  for (const [room, spot, id] of ROOM_OPENS_NATIVE) {
    await portal(cell, room);
    await page.locator(`[data-studio3-spot="${spot}"]`).click({ force: true });
    await cell.press(page.locator(`[data-studio3-open="${spot}"]`));
    await waitView(page, `studio-game:${id}`, `${room}/${spot}`);
    await page.locator(`[data-studio-game="${id}"][data-studio-phase]`).waitFor();
    assert.equal(await page.locator('[data-studio-game-unavailable]').count(), 0, `${id}: offered from its room`);
    await expectBackTo(cell, room, `${room}/${id}`);
    await barBack(cell);
    await atRoom(page, room);
    await waitView(page, `studio-room:${room}`, `Back from ${id}`);
    opens.push({ id, path: `${room}/${spot}`, backTo: room });
    await barBack(cell);
    await atValley(page);
  }
  record.part8 = { finishes, opens };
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
  assert.equal(dock.length, 4, 'The dock has four buttons');
  assert.equal(await page.locator(`.s3-dock ${ALL_GAMES}`).count(), 1, 'Games opens the room index from the dock');
  assert.equal(await page.locator(ALL_GAMES).count(), 1, 'One All games entry');
  assert.equal(await page.locator('.s3-dock [data-studio3-make][aria-controls="s3-make"]').count(), 1, 'Make opens its own sheet');
  assert.equal(await page.locator('.s3-dock [data-studio3-play]').count(), 0, 'The dock does not repeat Play');
  assert.equal(await page.locator('[data-studio3-home] .studio-v2__action-button:not(.studio-v2__action-button--alt)').count(), 1, 'One dark primary on Home');
  assert.notEqual(await page.locator('[data-studio3-home] .studio-v2__action-button[data-studio3-play]').getAttribute('data-studio3-play'), 'continue', 'Play is the open sheet\'s own invitation; the creation has its own white button');
  const labels = viewport.lang === 'he' ? ['משחקים', 'ליצור', 'ספרים', 'שלי'] : ['Games', 'Make', 'Books', 'Mine'];
  assert.deepEqual(dock.map(word => word.replace(/\s+/g, ' ')), labels, 'Each dock button shows its own label');
  await minTarget(page.locator('.s3-dock button'), 'labelled dock');
  // The white second choice holds the confirmed creation (no plan here) and opens its maker.
  const card = page.locator('[data-studio3-continue="textile"]');
  await card.waitFor();
  await minTarget(card, 'Continue card');
  assert.ok(!/saved|נשמר/i.test(await card.innerText()), 'The Continue card never says "saved"');
  await shot(cell, 'home-continue');
  // KS3-I A1: the sheet is pictures of activities under their rooms: no world door, no repeated hero.
  await cell.press(page.locator(ALL_GAMES));
  const doors = (await sheetIndex(page)).tiles;
  assert.ok(doors.length > 0, 'All games shows activity tiles');
  assert.equal(await page.locator('#s3-all-games [data-studio3-world], #s3-all-games .studio-play-hero, #s3-all-games [data-avatar-source]').count(), 0, 'All games repeats no hero and no world door');
  await shot(cell, 'home-all-games');
  await cell.press(page.locator('#s3-all-games .s3-sheet__close'));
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
  // The unfinished quest is one tap on the friend away, beside the creation.
  await cell.press(await inviteTo(cell, 'quest', 'Home with a creation'));
  await waitView(page, 'studio-quest', 'Play opens the idea on offer');
  // One Back from there is the home too.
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
  record.part9 = { dock, tiles: doors, bleed: bleed.w };
}

/** Part 10 (KS3-H-1): every activity spot's Play button holds its description on one line and
 *  stays on the screen, in every room. */
async function part10PlayLines(cell, record) {
  const { page, viewport } = cell;
  await cell.go();
  await atValley(page);
  const lines = [];
  for (const room of ROOMS) {
    await portal(cell, room);
    const keys = await page.locator('[data-studio3-spot][aria-expanded]').evaluateAll(els => els.map(el => el.dataset.studio3Spot));
    for (const key of keys) {
      // Dispatched on the object itself: the previous object's Play button may cover its centre.
      await page.locator(`[data-studio3-spot="${key}"]`).dispatchEvent('click');
      const play = page.locator(`[data-studio3-open="${key}"]`);
      await play.waitFor();
      // The room scrolls the chosen object into view (smoothly): wait for the button to settle on screen.
      const inside = await page.waitForFunction(({ key, w, h }) => {
        const b = document.querySelector(`[data-studio3-open="${key}"]`)?.getBoundingClientRect();
        return !!b && b.left >= -1 && b.top >= -1 && b.right <= w + 1 && b.bottom <= h + 1;
      }, { key, w: viewport.w, h: viewport.h }, { timeout: 4_000 }).then(() => true, () => false);
      const box = await play.evaluate(el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; });
      assert.ok(inside, `${room}/${key}: the Play button is inside the ${viewport.w}x${viewport.h} screen (${JSON.stringify(box)})`);
      const line = play.locator('[data-studio3-play-line]');
      if (await line.count()) {
        const m = await line.evaluate(el => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25; return { h: el.getBoundingClientRect().height, lh, text: el.textContent }; });
        assert.ok(m.h <= m.lh * 1.4, `${room}/${key}: the Play line "${m.text}" is one line (${m.h.toFixed(1)} px, line ${m.lh.toFixed(1)} px)`);
        lines.push({ room, key, text: m.text, w: box.r - box.x });
      }
    }
    await barBack(cell);
    await atValley(page);
  }
  await noOverflow(page, 'valley after the Play lines');
  record.part10 = { lines };
}

/** Part 11 (KS3-H-2): "Continue my creation" for a kept corner and a kept dance lands on the
 *  maker's reopen control, cued (Calm Builder's [data-cc-open] wears data-cue) or first (Hero
 *  Band's [data-band-open] is the primary button), with no intro shot to sit through, and the
 *  control is a full touch target on the screen. Opening the corner puts the kept objects back. */
async function part11ContinueResume(cell, record, kind) {
  const { page, viewport } = cell;
  await cell.go();
  await atValley(page);
  const card = page.locator(`[data-studio3-continue="${kind}"]`);
  await card.waitFor().catch(() => assert.fail(`The Continue card offers the kept ${kind} ([data-studio3-continue="${kind}"])`));
  await minTarget(card, `Continue card (${kind})`);
  await cell.press(card);
  const id = kind === 'corner' ? 'calm-builder' : 'rhythm-garden';
  await waitView(page, `studio-game:${id}`, `Continue my ${kind} opens ${id}`);
  const open = page.locator(kind === 'corner' ? '[data-cc-open]' : '[data-band-open]');
  // The reopen control is there without the intro: at most a second of game time. Game time is
  // paused while the maker's code and art finish loading in real time (CI is slower than a laptop),
  // so a slow load cannot fail the check and an intro cannot use the wait to play out.
  for (let tries = 0; ; tries++) {
    // pauseAt must lie ahead of the page clock, which keeps running while the call travels.
    try { await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 50)); break; }
    catch (error) { if (tries >= 5) throw error; }
  }
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  let waited = 0;
  for (; waited <= 1000 && !(await open.count() && await open.first().isVisible()); waited += 100) await page.clock.runFor(100);
  assert.ok(await open.count() === 1 && await open.isVisible(), `${id}: the reopen control is shown within a second of the Continue tap (${kind})`);
  await minTarget(open, `${id} reopen`);
  // The dock settles after the stage art and tray icons load in real time (CI is slower than a
  // laptop), so measure once two reads agree, within two seconds; a control that never settles
  // on the screen still fails.
  const onScreen = (b) => b && b.x >= 0 && b.y >= 0 && b.x + b.width <= viewport.w + 1 && b.y + b.height <= viewport.h + 1;
  let box = await open.boundingBox();
  for (let settle = 0; settle < 20; settle += 1) {
    await page.waitForTimeout(100);
    await page.clock.runFor(100);
    const next = await open.boundingBox();
    const same = box && next && Math.abs(box.x - next.x) < 1 && Math.abs(box.y - next.y) < 1;
    box = next;
    if (same && onScreen(box)) break;
  }
  assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.w + 1 && box.y + box.height <= viewport.h + 1, `${id}: the reopen control is on the screen (${JSON.stringify(box)})`);
  if (kind === 'corner') assert.equal(await open.getAttribute('data-cue'), 'true', 'Calm Builder cues "open my corner" after Continue');
  else assert.match(await open.getAttribute('class') ?? '', /studio-game-button-v2--primary/, 'Hero Band makes "open my dance" the first button after Continue');
  await shot(cell, `continue-${kind}-reopen`);
  await cell.press(open);
  await page.clock.runFor(600);
  await noOverflow(page, `${id} after reopening the ${kind}`);
  await shot(cell, `continue-${kind}-opened`);
  record.part11 = { kind, id, waitedMs: waited, box };
}

/** Part 12 (KS3-H-3): on every world page (a restored 3.0 view since KS3-I A1 took the world doors
 *  off the All games sheet), every activity tile shows the
 *  child's own hero (no stock-children crew frame), standing in its picture on the bottom edge,
 *  clear of the inline-end symbol in EN and HE, 56 px of figure on phones and 72 px wider up. */
async function part12WorldTiles(cell, record) {
  const { page, viewport } = cell;
  await cell.go();
  await atValley(page);
  const worlds = [];
  for (const world of WORLDS) {
    await openWorldRestored(cell, world.id);
    const scene = page.locator(`.studio-v2--world[data-world="${world.id}"]`);
    await scene.waitFor();
    // The hero sheet resolves asynchronously (the mascot stands in until then): wait for the sprite.
    await page.waitForFunction(() => { const heroes = [...document.querySelectorAll('.studio-v2--world [data-studio-activity] .studio-activity-picture .studio-play-hero')]; return heroes.length > 0 && heroes.every(el => el.getAttribute('data-game-hero-source') === 'current-character' && el.querySelector('img[data-hero-pose]')?.complete); }, null, { timeout: 8_000 }).catch(() => {});
    const tiles = await scene.locator('[data-studio-activity] .studio-activity-picture').evaluateAll(els => els.map(el => {
      const art = el.getBoundingClientRect(), hero = el.querySelector('.studio-activity-picture__hero'), figure = hero?.querySelector('.studio-play-hero'), symbol = el.querySelector('.studio-activity-picture__symbol')?.getBoundingClientRect();
      const r = b => b && [Math.round(b.left - art.left), Math.round(b.top - art.top), Math.round(b.width), Math.round(b.height)];
      const f = figure?.getBoundingClientRect();
      return { id: el.dataset.activityArt, source: figure?.getAttribute('data-game-hero-source') ?? null, crew: !!el.querySelector('img[src*="crew"]'), art: [Math.round(art.width), Math.round(art.height)], figure: r(f), symbol: r(symbol),
        inside: !!f && f.left >= art.left - 1 && f.right <= art.right + 1 && f.top >= art.top - 1 && f.bottom <= art.bottom + 1,
        clear: !!f && !!symbol && (f.right <= symbol.left + 1 || f.left >= symbol.right - 1 || f.bottom <= symbol.top + 1), dir: getComputedStyle(el).direction };
    }));
    assert.ok(tiles.length > 0, `${world.id}: the world page has activity tiles`);
    for (const t of tiles) {
      assert.equal(t.source, 'current-character', `${world.id}/${t.id}: the tile shows the child's hero sprite (${JSON.stringify(t)})`);
      assert.ok(!t.crew, `${world.id}/${t.id}: no stock-children crew frame`);
      assert.ok(t.inside, `${world.id}/${t.id}: the hero stands inside its picture (${JSON.stringify(t)})`);
      assert.ok(t.clear, `${world.id}/${t.id}: the hero clears the symbol (${JSON.stringify(t)})`);
      const want = viewport.w <= 640 ? 56 : 72;
      assert.ok(Math.abs(t.figure[2] - want) <= 1.5, `${world.id}/${t.id}: the hero is ${want} px wide at ${viewport.w} px (${JSON.stringify(t.figure)})`);
      assert.equal(t.dir, viewport.lang === 'he' ? 'rtl' : 'ltr', `${world.id}/${t.id}: the tile follows the page direction`);
    }
    await noOverflow(page, `world ${world.id} tiles`);
    await shot(cell, `world-tiles-${world.id}`);
    worlds.push({ world: world.id, tiles: tiles.length, sample: tiles[0] });
    await barBack(cell);
    await atValley(page);
  }
  record.part12 = { worlds };
}

/** Part 13 (KS3-H-4): Clay Theatre's premiere seats the child's hero in the centre. Played from the
 *  story room's clay to the premiere (the kids-maker-cycle driver); in the dark the hero is a
 *  silhouette, at the lights it is lit through the filter transition, and its figure does not run
 *  into Chock or Pep beside it (narrow portrait included: slot = w / 5.3). Pep, the last seat,
 *  turns inward toward the row. */
async function part13ClayPremiere(cell, record) {
  const { page, phone, viewport, context } = cell;
  await cell.go();
  await atValley(page);
  const game = MAKER_GAMES.find(item => item.id === 'clay-theatre');
  await portal(cell, 'story');
  await page.locator('[data-studio3-spot="clay"]').click({ force: true });
  await cell.press(page.locator('[data-studio3-open="clay"]'));
  await waitView(page, 'studio-game:clay-theatre', 'story/clay');
  await page.locator('[data-studio-phase]').waitFor();
  if (await page.locator('[data-studio-start]').count()) await cell.press(page.locator('[data-studio-start]'));
  const root = page.locator(game.selector ?? '[data-adventure="clay-theatre"]');
  await root.waitFor({ state: 'visible' });
  await pauseMakerClock(page);
  const inputs = { pointer: 0, keyboard: 0, held: 0 }, trace = [], metrics = {};
  const attrs = () => root.evaluate(element => ({ ...element.dataset })).catch(() => ({}));
  const advance = async ms => { await page.clock.runFor(ms); };
  const exists = async selector => { const loc = page.locator(selector); return await loc.count() > 0 && await loc.first().isVisible(); };
  const press = async (loc, options = {}) => { if (phone) await loc.tap(options); else await loc.click(options); inputs.pointer++; await advance(32); };
  const key = async (loc, name) => { await loc.focus(); await loc.press(name); inputs.keyboard++; await advance(32); };
  const until = async (condition, budget, label) => {
    for (let elapsed = 0; elapsed <= budget; elapsed += 250) { if (await condition()) return; await advance(250); }
    assert.fail(`clay-theatre: ${label} did not complete within ${budget}ms of controlled game time`);
  };
  const hold = async (loc, ms) => {
    await loc.scrollIntoViewIfNeeded(); const box = await loc.boundingBox(); assert.ok(box, 'clay-theatre: the held object is rendered');
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }; inputs.held++;
    if (phone) {
      const cdp = await context.newCDPSession(page);
      try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, radiusX: 4, radiusY: 4 }] }); await advance(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      finally { await cdp.detach(); }
    } else { await page.mouse.move(point.x, point.y); await page.mouse.down(); try { await advance(ms); } finally { await page.mouse.up(); } }
  };
  /** The visible picture of each seat (the shown view of a child, the hero's drawn sprite) and
   *  its painted extent: the sprite's opaque columns, read back from a canvas at its drawn size
   *  (same-origin and data pictures only, so the canvas is never tainted), mirrored with it. */
  const seats = () => page.evaluate(async () => Promise.all([...document.querySelectorAll('.ct-seat')].map(async seat => {
    const isHero = seat.classList.contains('ct-seat--hero');
    const shown = isHero
      ? [...seat.querySelectorAll('.studio-play-hero img[data-hero-pose]')].find(el => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && cs.opacity !== '0' && cs.visibility !== 'hidden'; })
      : seat.querySelector(`.ct-seat__${seat.dataset.view}`);
    const b = (shown ?? seat).getBoundingClientRect(), side = seat.querySelector('.ct-seat__side');
    let paint = null;
    if (shown) {
      await shown.decode().catch(() => {});
      const w = Math.max(1, Math.round(b.width)), h = Math.max(1, Math.round(b.height)), canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(shown, 0, 0, w, h);
      const data = g.getImageData(0, 0, w, h).data;
      let lo = w, hi = -1;
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 40) { lo = Math.min(lo, x); hi = Math.max(hi, x); break; }
      const mirrored = new DOMMatrixReadOnly(getComputedStyle(shown).transform === 'none' ? undefined : getComputedStyle(shown).transform).a < 0;
      if (hi >= lo) paint = mirrored ? [Math.round(b.right - hi - 1), Math.round(b.right - lo)] : [Math.round(b.left + lo), Math.round(b.left + hi + 1)];
    }
    return { id: seat.dataset.crew, mood: seat.dataset.mood, view: seat.dataset.view, l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), paint,
      sideScale: side ? new DOMMatrixReadOnly(getComputedStyle(side).transform).a : null,
      filter: getComputedStyle(isHero ? seat.querySelector('.studio-play-hero') : seat).filter };
  })));
  const measured = {};
  const snapshot = async label => {
    if (label !== 'premiere') return;
    await page.locator('.ct-premiere').waitFor();
    // In the dark: the hero is a silhouette facing the screen.
    const dark = await seats();
    const hero = dark.find(s => s.id === 'hero');
    assert.ok(hero, 'The premiere seats the hero');
    assert.deepEqual(dark.map(s => s.id), ['aya', 'chock', 'hero', 'pep'], 'The premiere row is Aya, Chock, the hero, Pep');
    assert.match(hero.filter, /brightness\(0\.16\)/, `In the dark the hero is a silhouette (${hero.filter})`);
    await shot(cell, 'clay-premiere-dark');
    // Neighbours: the hero's painted figure does not run into Chock's or Pep's painted view by
    // more than a tenth of its own width (the row is a tight audience; a sliver of shoulder is fine).
    const clearOf = (row, where) => {
      const h = row.find(s => s.id === 'hero');
      assert.ok(h.paint, `${where}: the hero's sprite is painted (${JSON.stringify(h)})`);
      const w = h.paint[1] - h.paint[0], paints = Object.fromEntries(row.map(s => [s.id, s.paint]));
      for (const id of ['chock', 'pep']) {
        const n = row.find(s => s.id === id);
        assert.ok(n.paint, `${where}: ${id} is painted (${JSON.stringify(n)})`);
        const overlapPx = Math.max(0, Math.min(h.paint[1], n.paint[1]) - Math.max(h.paint[0], n.paint[0]));
        assert.ok(overlapPx <= w * 0.1, `${where}: the hero's figure runs ${overlapPx} px into ${id} (painted columns ${JSON.stringify(paints)})`);
      }
    };
    clearOf(dark, 'In the dark');
    // Turning beats: Pep (last seat) looks inward, toward the hero.
    let turning = null;
    for (let t = 0; t < 40_000 && !turning; t += 250) {
      const row = await seats();
      if (row.find(s => s.id === 'pep')?.view === 'side') turning = row; else await page.clock.runFor(250);
    }
    if (turning) {
      const pep = turning.find(s => s.id === 'pep'), hero2 = turning.find(s => s.id === 'hero');
      // KIT_CREW.pep.faces is -1: a side scale of +1 shows it facing left.
      const facesLeft = pep.sideScale * -1 < 0;
      assert.equal(facesLeft, hero2.l < pep.l, `Pep turns toward the row, not away from it (${JSON.stringify({ pep, hero: hero2 })})`);
      await shot(cell, 'clay-premiere-turning');
    }
    // The lights: the hero is lit through the filter transition (CSS transitions run on the
    // browser's own time, not the paused game clock). The cell plays with reduced motion (the
    // driver needs still targets); the fade is watched with motion allowed from here on.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await until(() => exists('.ct-premiere[data-lit="true"]'), 60_000, 'The premiere lights');
    const fade = await page.locator('.ct-seat--hero .studio-play-hero').evaluate(el => { const cs = getComputedStyle(el); return { property: cs.transitionProperty, duration: cs.transitionDuration, filter: cs.filter, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }; });
    if (!fade.reduce) {
      assert.match(fade.property, /filter|all/, `The hero lights through a filter transition (${JSON.stringify(fade)})`);
      assert.ok(parseFloat(fade.duration) >= 0.5, `The hero's light-up is a visible fade (${JSON.stringify(fade)})`);
    }
    await page.waitForFunction(() => !/brightness\(0\.16\)/.test(getComputedStyle(document.querySelector('.ct-seat--hero .studio-play-hero')).filter) && getComputedStyle(document.querySelector('.ct-seat--hero .studio-play-hero')).filter === 'none', null, { timeout: 3_000 })
      .catch(async () => assert.fail(`At the lights the hero ends fully lit (${await page.locator('.ct-seat--hero .studio-play-hero').evaluate(el => getComputedStyle(el).filter)})`));
    const mid = fade.filter;
    const lit = await seats();
    clearOf(lit, 'At the lights');
    await shot(cell, 'clay-premiere-lit');
    Object.assign(measured, { dark, turning, mid, lit });
  };
  const h = { page, root, phone, inputs, lang: viewport.lang, press, key, advance, until, exists, attrs, snapshot, hold, metrics, trace };
  await playMaker(h, game);
  assert.ok(measured.lit, 'The premiere was reached and measured');
  record.part13 = { w: viewport.w, ...measured };
}

/** Parents can open just one room. Even a stale view and an empty collection must
 * respect it. Exercise the real overlay against the synthetic session adapter. */
async function part22RoomChoice(cell, record) {
  const { page } = cell;
  await page.addInitScript(() => {
    localStorage.setItem('arbor.kidmode.session', JSON.stringify({
      childId: 'studio-v2-synthetic-review', minutes: 15, rooms: ['cozy'], handover: false,
      startedAt: Date.now(), elapsedMs: 0, runningSince: Date.now(), places: [],
    }));
    localStorage.setItem('arbor.kidmode.active', JSON.stringify({ open: true, view: 'studio-garage' }));
  });
  await cell.go();
  await atValley(page);
  assert.deepEqual(await page.locator('[data-studio3-portal]').evaluateAll(els => els.map(el => el.dataset.studio3Portal)), ['cozy']);
  assert.equal(await page.locator('[data-studio3-garage]').count(), 0, 'A stale Garage view is dropped');
  assert.equal(await page.locator('[data-studio3-read]').count(), 1);
  await cell.press(page.locator(ALL_GAMES));
  const games = await sheetIndex(page);
  assert.deepEqual(games.featured, [], 'New games respect a Cozy-only session');
  assert.deepEqual(games.rooms, ['cozy'], 'All games honours the selected room');
  assert.ok(!games.tiles.includes('sneak') && !games.tiles.includes('chaos-garage'), 'No out-of-room activities');
  await cell.press(page.locator('#s3-all-games .s3-sheet__close'));
  await cell.press(page.locator('.s3-dock [data-studio3-make]'));
  const make = page.locator('#s3-make');
  await make.waitFor();
  assert.equal(await make.locator('[data-studio3-sheet-tile="stitch-garden"]').count(), 1, 'Cozy makers remain available');
  assert.equal(await make.locator('[data-studio3-sheet-tile="chaos-garage"]').count(), 0, 'Make respects the Toybox restriction');
  await shot(cell, 'cozy-only-make');
  await cell.press(make.locator('.s3-sheet__close'));
  await cell.press(page.locator('.s3-dock [data-studio-open-collection]'));
  await waitView(page, 'studio-collection', 'My creations in Cozy only');
  const first = page.locator('[data-studio-keepsakes-make]');
  await first.waitFor();
  assert.equal(await first.getAttribute('data-studio-keepsakes-make'), 'stitch-garden');
  await cell.press(first);
  await waitView(page, 'studio-game:stitch-garden', 'First keepsake in Cozy only');
  assert.equal(await page.locator('[data-studio3-garage]').count(), 0);
  record.part22 = { rooms: ['cozy'], restored: 'home', firstMaker: 'stitch-garden' };
}

/** A2-11 (Guy, 7 Dec 2026; KS-08 "makers open from objects"): the room's own objects are the
 *  makers' doors. Names, first lines and the maker each opens are written out here (not read from
 *  the source), so a renamed object or a door opening the wrong maker fails. */
const MAKER_DOORS = [
  { room: 'cozy', key: 'window', id: 'season-dial', name: { en: 'Window', he: 'חלון' }, line: { en: 'Turn the year outside the window.', he: 'מסובבים את השנה מחוץ לחלון.' } },
  { room: 'cozy', key: 'throw', id: 'stitch-garden', name: { en: 'Stitched blanket', he: 'שמיכה רקומה' }, line: { en: 'Stitch a cloth, and it becomes the rug.', he: 'רוקמים בד, והוא נהיה השטיח.' } },
  { room: 'cozy', key: 'shelf', id: 'mend-bowl', name: { en: 'Shelf', he: 'מדף' }, line: { en: 'Mend a bowl with gold, and it sits on this shelf.', he: 'מתקנים קערה בזהב, והיא יושבת על המדף הזה.' } },
  { room: 'cozy', key: 'calm', id: 'calm-builder', name: { en: 'Teal cushion', he: 'כרית טורקיז' }, line: { en: 'A calm, soft spot. Let’s make a quiet corner.', he: 'פינה רכה ורגועה. בואו נבנה פינה שקטה.' } },
  { room: 'toybox', key: 'glassShelf', id: 'bottle-lab', name: { en: 'Glass shelf', he: 'מדף זכוכית' }, line: { en: 'Coloured glass! Let’s make a bottle that glows.', he: 'זכוכית צבעונית! בואו נכין בקבוק שזוהר.' } },
];
async function part20MakerDoors(cell, record) {
  const { page, phone } = cell;
  const lang = cell.viewport.lang === 'he' ? 'he' : 'en';
  await cell.go();
  await atValley(page);
  const doors = [];
  for (const door of MAKER_DOORS) {
    await portal(cell, door.room);
    if (door.room === 'cozy') assert.equal(await page.locator('[data-studio3-spot="table"], [data-studio3-spot^="cushion-"][aria-expanded]').count(), 0, 'Cozy World: no table or coloured-cushion door');
    if (door.room === 'toybox') assert.equal(await page.locator('[data-studio3-spot="glassShelf"] [data-studio3-glass] img').count(), 4, 'Toybox: Bottle Lab\'s glass discs stand on the glass shelf');
    const spot = page.locator(`[data-studio3-spot="${door.key}"]`);
    const label = (await spot.getAttribute('aria-label')) ?? '';
    assert.ok(label.endsWith(`, ${door.name[lang]}`), `${door.room}/${door.key}: named "${door.name[lang]}" (${lang}): "${label}"`);
    const hit = await hitTest(page, door.key);
    assert.ok(hit.centre && hit.hits >= 3, `${door.room}/${door.key}: not occluded (${hit.hits}/5 hits; ${hit.blockers.join(', ')})`);
    await minTarget(spot, `${door.room}/${door.key}`);
    // First touch: the object reacts, says its own line and offers Play; by keyboard on desktop.
    if (phone) await cell.press(spot); else { await spot.focus(); await page.keyboard.press('Enter'); }
    assert.equal(await spot.getAttribute('aria-expanded'), 'true', `${door.room}/${door.key}: the first touch offers Play`);
    assert.ok(await page.locator(`[data-studio3-spot="${door.key}"][data-react]`).count(), `${door.room}/${door.key}: the first touch reacts`);
    assert.equal(((await page.locator('.s3-say').textContent()) ?? '').trim(), door.line[lang], `${door.room}/${door.key}: the guide says the object's line (${lang})`);
    assert.equal(await view(page), `studio-room:${door.room}`, `${door.room}/${door.key}: the first touch stays in the room`);
    const play = page.locator(`[data-studio3-open="${door.key}"]`);
    await play.waitFor();
    await minTarget(play, `${door.room}/${door.key} Play`);
    await shot(cell, `door-${door.room}-${door.key}`);
    if (phone) await cell.press(play); else { await play.focus(); await page.keyboard.press('Enter'); }
    await waitView(page, `studio-game:${door.id}`, `${door.room}/${door.key}`);
    await page.locator(`[data-studio-game="${door.id}"][data-studio-phase]`).waitFor();
    assert.equal(await page.locator('[data-studio-game-unavailable]').count(), 0, `${door.id}: offered from ${door.room}/${door.key}`);
    await expectBackTo(cell, door.room, `${door.room}/${door.id}`);
    await barBack(cell);
    await atRoom(page, door.room);
    await waitView(page, `studio-room:${door.room}`, `Back from ${door.id}`);
    doors.push({ door: `${door.room}/${door.key}`, opens: door.id, back: door.room, hits: hit.hits, keyboard: !phone });
    await barBack(cell);
    await atValley(page);
  }
  // A2-12: the bottles the Cozy plate draws on its table are a toy, not a door: named, a line of
  // their own on each tap (the second says gently where bottles are made), never a Play button.
  await portal(cell, 'cozy');
  const bottles = page.locator('[data-studio3-spot="bottles"]');
  assert.equal(await bottles.getAttribute('aria-label'), BOTTLES_TOY.name[lang], `cozy/bottles: named "${BOTTLES_TOY.name[lang]}" (${lang})`);
  assert.equal(await bottles.getAttribute('aria-expanded'), null, 'cozy/bottles: a toy, not a door (no Play to expand)');
  const bottlesHit = await hitTest(page, 'bottles');
  assert.ok(bottlesHit.centre && bottlesHit.hits >= 3, `cozy/bottles: not covered at its centre (${bottlesHit.hits}/5 hits; ${bottlesHit.blockers.join(', ')})`);
  await minTarget(bottles, 'cozy/bottles');
  const bottleLines = [];
  for (const line of BOTTLES_TOY.lines[lang]) {
    if (phone) await cell.press(bottles); else { await bottles.focus(); await page.keyboard.press('Enter'); }
    assert.ok(await page.locator('[data-studio3-spot="bottles"][data-react]').count(), 'cozy/bottles: a tap reacts');
    assert.equal(((await page.locator('.s3-say').textContent()) ?? '').trim(), line, `cozy/bottles: the guide says the bottles' line (${lang})`);
    assert.equal(await page.locator('[data-studio3-open]').count(), 0, 'cozy/bottles: no Play button, no maker offered');
    assert.equal(await view(page), 'studio-room:cozy', 'cozy/bottles: the tap stays in Cozy World');
    bottleLines.push(line);
  }
  await shot(cell, 'toy-cozy-bottles');
  await barBack(cell);
  await atValley(page);
  record.part20 = { doors, bottles: { hits: bottlesHit.hits, lines: bottleLines } };
}
const BOTTLES_TOY = {
  name: { en: 'Little bottles', he: 'בקבוקונים' },
  lines: {
    en: ['Clink, clink! Three little bottles.', 'Bottles get made in the Toybox, on the glass shelf.'],
    he: ['קלינק, קלינק! שלושה בקבוקונים.', 'בקבוקים מכינים בארגז הצעצועים, על מדף הזכוכית.'],
  },
};

/** Short games use the real home, parent bar, game route and All games origin. */
// All four activities expose a real next-level action. Play two complete
// courses on touch screens using the game's own hints, including the meadow.
async function valleyCourses(cell, game, id, record) {
  const { press } = cell;
  const progress = game.locator('.vg-steps[role="progressbar"]');
  const next = game.locator('[data-vg-next]');
  const hint = game.locator('[data-vg-hint]');
  const levels = id === 'wool-run' ? 10 : 4;
  const trace = (record.courses ??= {})[id] = [];
  for (let run = 1; run <= 2; run++) {
    for (let level = 0; level < levels; level++) {
      await hint.waitFor();
      assert.equal(await progress.getAttribute('aria-valuemax'), String(levels));
      assert.equal(await progress.getAttribute('aria-valuenow'), String(level));
      assert.equal(await next.count(), 0);
      if (id === 'hoop-hop') {
        await press(hint);
        const pads = game.locator('[data-vg-pad]');
        if (!level) assert.equal(await pads.count(), run, 'Encore starts with a longer course');
        for (const pad of await pads.all()) {
          for (let turn = 0; turn <= 2; turn++) {
            const [, current, target] = (await pad.getAttribute('aria-label')).split(' → ');
            assert.ok(current && target);
            if (current === target) break;
            assert.ok(turn < 2, 'A pad cycles through three heights');
            await press(pad);
          }
        }
        await press(game.locator('[data-vg-bounce]'));
      } else if (id === 'wool-run') {
        await press(hint);
        await press(hint);
        await game.locator('[data-wool-knob="0-1"]').waitFor();
        await press(game.locator('[data-wool-go]'));
      } else {
        for (let move = 0; move < 48 && !await next.count(); move++) {
          await press(hint);
          await press(game.locator('button[data-cue="true"]'));
        }
      }
      await next.waitFor();
      assert.equal(await progress.getAttribute('aria-valuenow'), String(level + 1));
      const feedback = (await game.locator('.vg-guide [role="status"]').innerText()).trim();
      assert.ok(feedback);
      trace.push({ run, level: level + 1, feedback });
      if (level + 1 === levels) await shot(cell, id + '-finish-' + run);
      await press(next);
    }
    if (id === 'wool-run') {
      await game.locator('[data-wool-again]').waitFor();
      assert.equal(await progress.getAttribute('aria-valuenow'), String(levels));
      await press(game.locator('[data-wool-again]'));
    }
    await hint.waitFor();
    assert.equal(await progress.getAttribute('aria-valuenow'), '0');
  }
}

async function part21ValleyGames(cell, record) {
  const { page, press } = cell;
  await cell.go();
  await atValley(page);
  await press(page.locator(ALL_GAMES));
  const games = ['hoop-hop', 'bloom-brook', 'star-stitch', 'wool-run'];
  if (cell.months < 60) {
    await page.locator('#s3-all-games').waitFor();
    assert.equal(await page.locator('[data-valley-game]').count(), 0);
    return;
  }
  for (const id of games) {
    await press(page.locator('[data-valley-game="' + id + '"]'));
    await waitView(page, 'studio-game:' + id, id);
    const game = page.locator('[data-valley-play="' + id + '"]');
    await game.waitFor();
    await expectBackTo(cell, 'allGames', id);
    await minTarget(game.locator('button'), id);
    await noOverflow(page, id);
    await shot(cell, id);
    if (cell.phone) {
      await valleyCourses(cell, game, id, record);
      await barBack(cell);
      await page.locator('#s3-all-games').waitFor();
      continue;
    }
    await press(game.locator('[data-vg-hint]'));
    if (id === 'hoop-hop') {
      await press(game.locator('[data-vg-pad="0"]'));
      await press(game.locator('[data-vg-bounce]'));
    } else if (id === 'bloom-brook') {
      await press(game.locator('[data-vg-turn="4"]'));
    } else if (id === 'wool-run') {
      // The first Hint shows the way in dots, the second lays the yarn.
      await press(game.locator('[data-vg-hint]'));
      await game.locator('[data-wool-knob="0-1"]').waitFor();
      await press(game.locator('[data-wool-go]'));
    } else {
      for (const star of [1, 2, 3, 4, 1]) await press(game.locator('[data-vg-star="' + star + '"]'));
    }
    await press(game.locator('[data-vg-next]'));
    await game.locator('[data-vg-hint]').waitFor();
    await barBack(cell);
    await page.locator('#s3-all-games').waitFor();
  }
  record.games = games;
}

/** The New games row uses the current hero and an age-appropriate pace.
 * Cover the real home, parent bar and return path without a live family or API. */
async function horizonRound(cell, record) {
  const { page, press, viewport, months } = cell;
  const pace = months < 72 ? 'gentle' : months < 108 ? 'classic' : 'expert';
  await cell.go();
  await atValley(page);
  assert.equal(await page.locator(ALL_GAMES).count(), 1, 'One persistent Games control');
  assert.ok(await page.locator('.s3-dock button').first().evaluate(button => button.hasAttribute('data-studio3-all')), 'Games leads the dock');
  await press(page.locator(ALL_GAMES));
  const games = ['skyshift', 'flip-fever', 'echo-heist'];
  const shelf = page.locator('#s3-all-games [data-horizon-game]');
  await shelf.first().waitFor();
  assert.deepEqual(await shelf.evaluateAll(tiles => tiles.map(tile => tile.dataset.horizonGame).sort()), [...games].sort());
  for (const id of games) {
    await press(page.locator('#s3-all-games [data-horizon-game="' + id + '"]'));
    const game = page.locator('[data-horizon="' + id + '"]');
    await game.waitFor();
    assert.equal(await game.getAttribute('data-pace'), pace, id + ' pace');
    await game.locator('[data-horizon-actor="0"][data-game-hero-source="current-character"] img[data-hero-pose]').first().waitFor({ state: 'attached' });
    const canvas = game.locator('canvas');
    const box = await canvas.boundingBox();
    assert.ok(box && box.width > 220 && box.x >= -1 && box.x + box.width <= viewport.w + 1, id + ' fits');
    if (id === 'skyshift') {
      const mode = await game.getAttribute('data-view');
      assert.equal(mode, await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'side' : 'chase');
      await press(canvas);
      await press(game.locator('[data-camera-switch]'));
      assert.notEqual(await game.getAttribute('data-view'), mode);
      await press(game.locator('[data-camera-switch]'));
      assert.equal(await game.getAttribute('data-view'), mode);
    } else if (id === 'flip-fever' && !cell.phone) {
      await page.mouse.move(box.x + box.width * .17, box.y + box.height * .6);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 518/960, box.y + box.height * .6, { steps: 4 });
      await page.locator('[data-horizon][data-aiming]').waitFor();
      await page.mouse.up();
      await page.waitForFunction(() => Number(document.querySelector('[data-horizon-points]')?.textContent) >= 100);
    } else if (id === 'echo-heist') {
      const dash = game.locator('[data-horizon-dash]');
      await press(dash);
      assert.ok(await dash.isDisabled(), 'Dash cannot fire while recharging');
      await page.waitForFunction(() => document.querySelector('[data-horizon]')?.getAttribute('data-power') !== 'true');
      await press(game.locator('[data-echo-bank]'));
      await page.waitForFunction(() => Number(document.querySelector('[data-horizon-points]')?.textContent) >= 100);
    } else await press(canvas);
    await game.locator('.hzn__row button:last-child').waitFor();
    await page.locator('[data-horizon][data-phase="play"]').waitFor();
    const pause = game.locator('button[aria-label]').last();
    await press(pause);
    await page.locator('[data-horizon][data-phase="paused"]').waitFor();
    await press(game.locator('.hzn__primary'));
    await page.locator('[data-horizon][data-phase="play"]').waitFor();
    await barBack(cell);
    await page.locator('#s3-all-games').waitFor();
  }
  record.games = games;
}

// Keep part 23's camera and pause tests independent. Time advances through
// normal animation frames, never by setting a score or calling an engine.
async function horizonFinishes(cell, record) {
  const { page, press, viewport } = cell;
  await cell.go();
  await atValley(page);
  await press(page.locator(ALL_GAMES));
  record.finishes = [];
  for (const id of ['flip-fever', 'skyshift', 'echo-heist']) {
    await press(page.locator('#s3-all-games [data-horizon-game="' + id + '"]'));
    const game = page.locator('[data-horizon="' + id + '"]');
    const primary = game.locator('.hzn__primary');
    const points = async () => Number(await game.locator('[data-horizon-points]').textContent());
    const pose = () => game.locator('[data-horizon-actor="0"] img[data-hero-pose]').evaluateAll(async frames => {
      const visible = frames.filter(img => getComputedStyle(img).opacity === '1');
      if (visible.length !== 1) return null;
      await visible[0].decode();
      return visible[0].naturalWidth > 0 ? visible[0].dataset.heroPose : null;
    });
    const tick = ms => page.clock.runFor(ms);
    await game.locator('[data-horizon-actor="0"][data-game-hero-source="current-character"] img[data-hero-pose]').first().waitFor({ state: 'attached' });
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
    for (let run = 1; run <= 2; run++) {
      assert.equal(await game.getAttribute('data-phase'), 'ready');
      assert.equal(await points(), 0);
      const tip = game.locator('.hzn__panel > p').first();
      const instruction = (await tip.innerText()).trim();
      assert.ok(instruction);
      assert.equal(/[א-ת]/.test(instruction), viewport.lang === 'he');
      if (id === 'flip-fever') {
        for (let shot = 1; shot <= 5; shot++) {
          assert.equal(/Last pancake|פנקייק אחרון/.test(await tip.innerText()), shot === 5);
          await press(primary);
          await tick(240);
          assert.equal(await pose(), 'hold-up');
          await press(primary);
          await tick(1480);
          assert.ok(await primary.isDisabled());
          if (shot === 5) {
            assert.match(await primary.innerText(), /Done!|סיימנו!/i);
            assert.doesNotMatch(await tip.innerText(), /Next|Last pancake|עכשיו|פנקייק אחרון/i);
          }
          await tick(900);
        }
      } else if (id === 'skyshift') {
        for (let n = 0; n < 50 && await game.getAttribute('data-phase') !== 'result'; n++) {
          await press(primary);
          await tick(704);
        }
      } else {
        const bank = game.locator('[data-echo-bank]');
        for (let n = 0; n < 60; n++) {
          if (await bank.isEnabled()) await press(bank);
          else await press(game.locator('[data-echo-collect]'));
          await tick(1000);
        }
        await tick(200);
      }
      assert.equal(await game.getAttribute('data-phase'), 'result');
      assert.equal(await pose(), 'cheer');
      const score = await points();
      assert.ok(score > 0, id + ' scores through play');
      const cue = (await game.locator('.hzn__replay-hint').innerText()).trim();
      assert.ok(cue);
      assert.equal(/[א-ת]/.test(cue), viewport.lang === 'he');
      await minTarget(game.locator('.hzn__end button'), id + ' result');
      await noOverflow(page, id + ' result');
      await shot(cell, id + '-result-' + run);
      record.finishes.push({ id, run, instruction, score, cue });
      await press(game.locator('[data-horizon-replay]'));
      await tick(100);
      assert.equal(await game.getAttribute('data-phase'), 'ready');
      assert.equal(await points(), 0);
    }
    await page.clock.resume();
    await barBack(cell);
    await page.locator('#s3-all-games').waitFor();
  }
}

// A five-year-old can play Sneak before the Trail unlocks. Both doors follow the same rules.
async function part24Sneak(cell, record, disabled = false) {
  const { page, press, months } = cell;
  const room = disabled || months < 60 ? null : months < 72 ? 'toybox' : 'trail';
  if (disabled) await page.addInitScript(() => localStorage.setItem('arbor.flags.sneakFreeze', '0'));
  await cell.go();
  await atValley(page);
  assert.deepEqual(await page.locator('[data-studio3-portal]').evaluateAll(els => els.map(el => el.dataset.studio3Portal)), roomsFor(months));
  await press(page.locator(ALL_GAMES));
  const sheet = await sheetIndex(page);
  assert.deepEqual(sheet.featured.slice().sort(), ['echo-heist', 'flip-fever', 'skyshift']);
  const expected = offeredFor(months).filter(id => !disabled || id !== 'sneak');
  assert.deepEqual([...sheet.tiles].sort(), [...expected, 'chaos-garage'].sort(), 'The game index follows the age and device settings');
  const activity = page.locator('[data-studio-game="sneak"][data-studio-phase]');
  if (room) {
    const tile = page.locator(`#s3-all-games [data-studio3-sheet-room="${room}"] [data-studio3-sheet-tile="sneak"]`);
    await press(tile);
    await waitView(page, 'studio-game:sneak', 'All games → Sneak');
    await activity.waitFor();
    await expectBackTo(cell, 'allGames', 'Sneak from All games');
    await barBack(cell);
    await page.locator('#s3-all-games').waitFor();
  }
  await press(page.locator('#s3-all-games .s3-sheet__close'));
  await portal(cell, 'toybox');
  assert.equal(await page.locator('[data-studio3-spot="tiptoe"]').count(), room === 'toybox' ? 1 : 0, 'Toybox offers Sneak only at 60–71 months with the game enabled');
  record.part24 = { months, disabled, room };
  if (!room) return;
  if (room === 'trail') {
    await barBack(cell);
    await atValley(page);
    await portal(cell, 'trail');
  }
  const key = room === 'toybox' ? 'tiptoe' : 'bridge';
  const hit = await hitTest(page, key);
  assert.ok(hit.centre && hit.hits >= 3, `${room}/${key} is reachable (${hit.hits}/5 hits, ${hit.blockers.join(', ')})`);
  await press(page.locator(`[data-studio3-spot="${key}"]`));
  const play = page.locator(`[data-studio3-open="${key}"]`);
  await play.waitFor();
  await minTarget(play, `${room}/${key} Play`);
  await shot(cell, `sneak-${months}m-${room}`);
  await press(play);
  await waitView(page, 'studio-game:sneak', `${room} → Sneak`);
  await activity.waitFor();
  await expectBackTo(cell, room, 'Sneak from a room');
  await barBack(cell);
  await atRoom(page, room);
}

async function findPepChockRound(cell, record) {
  const { page, press, months } = cell;
  await cell.go();
  await atValley(page);
  await press(page.locator(ALL_GAMES));
  const tile = page.locator('[data-studio3-sheet-tile="find-pep-chock"]');
  await tile.waitFor();
  assert.equal(await tile.count(), 1);
  assert.equal(await tile.evaluate(el => el.closest('[data-studio3-sheet-room]').dataset.studio3SheetRoom), months < 72 ? 'toybox' : 'trail');
  await tile.scrollIntoViewIfNeeded();
  await shot(cell, 'hunt-picker');
  await press(tile);
  await waitView(page, 'studio-game:find-pep-chock', 'Find Pep & Chock');
  await expectBackTo(cell, 'allGames', 'Find Pep & Chock');
  await press(page.locator('[data-studio-start]'));
  const spots = page.locator('.hunt-spot');
  const action = page.locator('.hunt-dock button');
  record.hunts = [];
  for (let run = 1; run <= 2; run++) {
    for (let round = 0; round < 5; round++) {
      await page.waitForFunction(n => document.querySelectorAll('.hunt-spot').length === n, round + 3);
      await minTarget(spots, 'Hiding spots');
      await noOverflow(page, 'Find Pep & Chock');
      assert.equal(await page.locator('.hunt-spot:is(:disabled,[data-hint="true"])').count(), 0);
      if (run === 1) {
        if (round === 0 || round === 4) await shot(cell, 'hunt-' + round);
        await press(action);
        await press(action);
        await press(page.locator('.hunt-spot[data-hint="true"]'));
      } else {
        const dog = name => spots.filter({ has: page.locator('[data-dog="' + name + '"]') });
        const companion = dog(round % 2 ? 'pep' : 'chock');
        const status = page.locator('.hunt-dock [role="status"]');
        const before = await status.innerText();
        await press(companion);
        assert.ok(await companion.isDisabled());
        assert.notEqual(await status.innerText(), before);
        await press(dog(round % 2 ? 'chock' : 'pep'));
      }
      await page.locator('.hunt-spot[data-found="true"]').waitFor();
      await press(action);
    }
    await page.locator('[data-studio-phase="result"]').waitFor();
    await shot(cell, 'hunt-result-' + run);
    record.hunts.push({ run, rooms: 5, usedClues: run === 1 });
    if (run === 1) await press(page.locator('[data-studio-replay]'));
  }
  await barBack(cell);
  await tile.waitFor();
  await page.waitForFunction(() => document.activeElement?.dataset.studio3SheetTile === 'find-pep-chock');
  assert.ok(await tile.evaluate(el => {
    const r = el.getBoundingClientRect(), sheet = el.closest('.s3-sheet');
    return r.top >= sheet.querySelector('.s3-sheet__head').getBoundingClientRect().bottom - 1
      && r.bottom <= sheet.getBoundingClientRect().bottom + 1;
  }), 'Back restores the selected tile within the visible grid');
}

// ── Matrix ──────────────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const results = [], failures = [], started = Date.now();
const runs = [
  [26, 'horizon-finishes', horizonFinishes, { months: 60, realHero: true }, ['mobile-en', 'mobile-he', 'tablet-en', 'tablet-he']],
  [25, 'find-pep-chock-toybox', findPepChockRound, { months: 60 }, ['mobile-en', 'mobile-he', 'tablet-en', 'tablet-he']],
  [25, 'find-pep-chock-trail', findPepChockRound, { months: 85 }, ['desktop-en', 'landscape-he']],
  [21, 'valley-games', part21ValleyGames, {}, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he', 'tablet-en', 'tablet-he']],
  [21, 'valley-games-young', part21ValleyGames, { months: 38 }, ['mobile-en']],
  [23, 'horizon-gentle', horizonRound, { months: 60, realHero: true }, ['mobile390-en', 'mobile-he']],
  [23, 'horizon-classic', horizonRound, { months: 85, realHero: true, motion: 'no-preference' }, ['mobile-en', 'desktop-he']],
  [23, 'horizon-arcade', horizonRound, { months: 120, realHero: true }, ['mobile-en', 'mobile-he', 'landscape-he', 'desktop-en']],
  [1, 'valley', part1Valley, {}],
  [2, 'rooms-74m', part2Rooms, { months: 74 }],
  [2, 'rooms-38m', part2Rooms, { months: 38 }, ['mobile-en', 'desktop-he']],
  [21, 'stitched-brook', stitchedBrook, { made: true }, ['desktop-en', 'mobile-he']],
  [3, 'kept-rover', keptRoverJourney, { months: 85 }, ['mobile-en', 'desktop-he']],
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
  [10, 'play-lines', part10PlayLines, { made: true }, ['mobile-en', 'mobile-he', 'mobile390-en', 'mobile390-he']],
  [11, 'continue-corner', (cell, record) => part11ContinueResume(cell, record, 'corner'), { made: 'corner' }],
  [11, 'continue-dance', (cell, record) => part11ContinueResume(cell, record, 'dance'), { made: 'dance' }],
  [12, 'world-tiles', part12WorldTiles, { realHero: true }, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he', 'mobile390-en', 'mobile390-he']],
  [14, 'cozy-kept', part14CozyKept, { made: 'cozy' }, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [15, 'paper-boat-moment', part15PaperBoatMoment, {}, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [16, 'sound-workshop-motion', part16SoundWorkshopMotion, { motion: 'no-preference' }, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [17, 'reader-stage', part17ReaderStage, { plan: true }, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [17, 'book-stage-boat', part17BookStageBoat, { plan: true }, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [18, 'missing-sign', part18MissingSign, {}, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [19, 'sound-workshop-landscape', part19SoundWorkshopLandscape, {}, ['landscape-en', 'landscape-he']],
  [22, 'selected-rooms', part22RoomChoice, {}, ['mobile-en', 'mobile-he']],
  [22, 'selected-rooms-60m', part22RoomChoice, { months: 60 }, ['desktop-en']],
  [24, 'sneak-59m', part24Sneak, { months: 59 }, ['mobile-en']],
  [24, 'sneak-60m', part24Sneak, { months: 60 }, ['mobile-en', 'mobile-he']],
  [24, 'sneak-71m', part24Sneak, { months: 71 }, ['desktop-en', 'desktop-he']],
  [24, 'sneak-72m', part24Sneak, { months: 72 }, ['mobile-he']],
  [24, 'sneak-off', (cell, record) => part24Sneak(cell, record, true), { months: 60 }, ['mobile-he']],
  [20, 'maker-doors', part20MakerDoors, {}, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']],
  [13, 'clay-premiere', part13ClayPremiere, { realHero: true }, ['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he', 'mobile390-en', 'mobile390-he']],
];
try {
  for (const viewport of [...RELEASE_VIEWPORTS, ...EXTRA_VIEWPORTS]) for (const [part, name, run, options, only] of runs) {
    if (!PARTS.has(part) || (only ? !only.includes(viewport.id) : !RELEASE_VIEWPORTS.includes(viewport))) continue;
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
