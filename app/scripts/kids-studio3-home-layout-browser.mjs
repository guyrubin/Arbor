/** Kids Studio 3.0 home layout ("Colour Studio", 28 Dec 2026: one sheet of colour per open world, one
 *  of them open). Mounts the real Studio3Home with its real CSS, fonts and art (served from public/)
 *  and synthetic plan/quest/hero boundaries, then measures:
 *  the sheets fill the screen between them and never meet, the dock or the edge; every sheet's middle
 *  opens that sheet; every name is whole and clear of its neighbours; on the open sheet the name, the
 *  line, the friend, Play, the white second choice, the greeting and the exit keep clear of each other;
 *  nothing overflows sideways; and nothing moves when the plan arrives.
 *  Matrix: the A2 phone/tablet/desktop list plus every device box of record
 *  (capture/release-config.mjs), EN and HE, with and without a plan, morning and evening,
 *  quest loading/started/done, no hero, a creation to continue, and the Games and Make sheets.
 *  Synthetic data only; no network.
 *  KS3-I (stream A): exactly one visible dark primary (.studio-v2__action-button, Play) in every
 *  cell; Games is a picture index of the rooms (no world doors, no hero sprite). */
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { DEVICE_VIEWPORTS } from './capture/release-config.mjs';

const output = process.env.KIDS_STUDIO3_LAYOUT_DIR || path.resolve('output/kids-studio3-home-layout');
await mkdir(output, { recursive: true });
const publicDir = path.resolve('public');

const A2_SIZES = [[360, 640], [360, 740], [375, 667], [390, 844], [414, 896], [768, 1024], [1024, 768], [1280, 720], [1280, 800], [1440, 900]];
const ONLY = process.env.KIDS_STUDIO3_LAYOUT_ONLY; // e.g. 360x640 for a quick local look
const sizes = [...new Map([...A2_SIZES, ...DEVICE_VIEWPORTS.map((v) => [v.w, v.h])].map(([w, h]) => [`${w}x${h}`, [w, h]])).values()].filter(([w, h]) => !ONLY || ONLY.split(',').includes(`${w}x${h}`));

const fixture = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';
import './src/textFonts.css';import Studio3Home from './src/components/kidmode/studioV2/studio3/Studio3Home';
const f=window.fixture;
function App(){const [mount,render]=useState(0);window.change=patch=>{Object.assign(f,patch);flushSync(()=>render(n=>n+1));};
window.remount=patch=>{for(const k of Object.keys(f))delete f[k];Object.assign(f,patch);flushSync(()=>render(n=>n+1000));};const noop=()=>{};
return <div className="arbor-play" data-kid-studio=""><Studio3Home key={Math.floor(mount/1000)} onRoom={noop} onGarage={noop} onWorld={noop} onCollection={noop} onBooks={noop} onExit={noop} onQuest={noop} onOpenBook={noop} onActivity={noop}/></div>;}
createRoot(document.getElementById('root')).render(<App/>);`;
/** A synthetic confirmed creation (one cloth from Stitch Garden, which reopens it); the shape studioCreations validates. */
const MADE = { id: 'textile', ownerId: 'synthetic-owner', childId: 'synthetic-child', creation: { kind: 'textile', cloth: 'linen', motifs: [{ flower: 'daisy', cell: 0, thread: 0 }] } };
const QUEST = ['spot:left', 'pillows:pillow', 'lights:lamp', 'pause:quiet'].map((s) => { const [step, choice] = s.split(':'); return { id: `calm-corner-v1:${step}`, questId: 'calm-corner-v1', step, choice }; });
const modules = {
  AuthContext: `export const useAuth=()=>({user:{uid:'synthetic-owner'}});`,
  ArborContext: `export const useArbor=()=>({childProfile:{id:'synthetic-child',name:'Synthetic',gender:'boy',age:window.fixture.age ?? 5,languages:['English']}});`,
  LanguageContext: `import {translate} from './src/lib/i18n';export const useLanguage=()=>({uiLang:window.fixture.lang,aiLang:window.fixture.lang,t:(k,v)=>translate(window.fixture.lang,k,v)});`,
  useChildCollection: `const QUEST=${JSON.stringify(QUEST)};const MADE=${JSON.stringify(MADE)};export const useChildCollection=(child,name)=>{const f=window.fixture;const plan=name==='books';const made=name==='studioCreations';
    return{items:plan?(f.plan?[window.planRow]:[]):name==='studioQuestProgress'?QUEST.slice(0,f.quest):made&&f.creation?[MADE]:[],loaded:plan?f.planLoaded:made?f.madeLoaded!==false:f.questLoaded,confirmed:true,error:false,remote:true,isCurrent:()=>true,upsert:async()=>{}};};`,
  useNowClock: `export const useNowClock=()=>{const d=new Date();d.setHours(window.fixture.hour,30,0,0);return d;};`,
  useKidTheme: `export const useKidTheme=()=>'film3d';`, useChildLibraryBooks: `export const useChildLibraryBooks=()=>[];`,
  kidAudio: `export const kidSfx=()=>{};export const kidSay=()=>{};`, kidPrefetch: `export const prefetchKidSurfaces=()=>{};`,
  // realHero: the REAL HeroFigure with the synthetic dev placeholder sheet (no likeness), so the
  // All games tiles are measured with the sprite the app draws.
  useStudioHero: `import {devPlaceholderSheet} from './src/components/kidmode/hero/devPlaceholderSheet.ts';export const useStudioHero=()=>({name:'Dylan',sheet:window.fixture.realHero?devPlaceholderSheet():window.fixture.hero?{synthetic:true}:null,url:null});`,
  HeroFigure: `import React from 'react';import {HeroFigure as Real} from './src/components/kidmode/hero/HeroFigure.tsx';export const HeroFigure=(props)=>window.fixture.realHero?<Real {...props}/>:(({height})=><img data-hero-stub="" src="/visuals/dylan-hero-avatar.png" alt="" style={{position:'absolute',insetInline:0,bottom:0,inlineSize:'100%',blockSize:height,objectFit:'contain',objectPosition:'center bottom'}}/>)(props);`,
};
const stubbed = new RegExp(`/(${Object.keys(modules).join('|')})$`);
const result = await build({
  stdin: { contents: fixture, resolveDir: process.cwd(), loader: 'tsx' }, outdir: 'out', bundle: true, write: false, platform: 'browser', format: 'iife',
  loader: { '.woff2': 'empty', '.png': 'empty', '.webp': 'empty' }, external: ['/fonts/*', '/visuals/*'],
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' },
  plugins: [{ name: 'synthetic-studio3', setup(p) {
    p.onResolve({ filter: stubbed }, (a) => ({ path: a.path.split('/').pop(), namespace: 'synthetic-studio3' }));
    p.onLoad({ filter: /.*/, namespace: 'synthetic-studio3' }, (a) => ({ contents: modules[a.path], loader: 'tsx', resolveDir: process.cwd() }));
  } }],
});
const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = result.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
if (process.argv.includes('--build-only')) { console.log('Kids Studio 3.0 home layout bundle built.'); process.exit(0); }

const PLAN = { id: 'plan-poo-sit.synthetic', bookId: 'plan-poo-sit.synthetic', kind: 'plan', pattern: 'plan-poo-sit', lang: 'en', stepMenuIds: ['sit-after-meal', 'the-box', 'just-try'], minutes: 5, time: 'evening', boxItemIds: ['song'], durationDays: 14, approvedAt: new Date(Date.now() - 2 * 86400000).toISOString(), approvedBy: 'synthetic', createdAt: 't', updatedAt: 't', status: 'active' };
// state: [name, fixture patch, action]
const ROOM_ORDER = ['toybox', 'story', 'sound', 'trail', 'cozy'];
const STATES = [
  ['five-rooms', { age: 7, plan: false, quest: 0, hero: true, hour: 10 }],
  ['five-rooms-make', { age: 7, plan: false, quest: 0, hero: true, hour: 10, make: true }, 'sheet'],
  ['quest-new', { plan: false, quest: 0, hero: true, hour: 10 }],
  ['quest-loading', { plan: false, quest: 0, questLoaded: false, hero: true, hour: 10 }],
  ['quest-two', { plan: false, quest: 2, hero: true, hour: 10 }],
  ['quest-done', { plan: false, quest: 4, hero: true, hour: 19 }],
  ['plan-morning', { plan: true, quest: 0, hero: true, hour: 10 }],
  ['plan-evening', { plan: true, quest: 0, hero: true, hour: 19 }],
  ['plan-evening-hop', { plan: true, quest: 0, hero: true, hour: 19 }, 'hop'],
  ['nohero', { plan: false, quest: 0, hero: false, hour: 10 }],
  ['nohero-plan', { plan: true, quest: 0, hero: false, hour: 19 }],
  ['plan-sheet', { plan: true, quest: 0, hero: true, hour: 19 }, 'sheet'],
  ['continue', { plan: false, quest: 1, hero: true, hour: 10, creation: true }],
  ['plan-continue', { plan: true, quest: 0, hero: true, hour: 19, creation: true }],
  ['continue-sheet', { plan: false, quest: 0, hero: true, hour: 10, creation: true }, 'sheet'],
  ['nohero-sheet', { plan: false, quest: 0, hero: false, hour: 10 }, 'sheet'],
  ['plan-continue-sprout', { plan: true, quest: 0, hero: true, hour: 19, creation: true }, 'sprout'],
  ['real-hero-sheet', { plan: false, quest: 0, hero: true, realHero: true, hour: 10 }, 'sheet'],
];
const screenshots = process.env.KIDS_STUDIO3_LAYOUT_SHOTS !== '0'; // 0 skips the evidence screenshots
const overlap = (a, b, pad = 0) => a && b && a.width > 0 && b.width > 0 && a.x < b.x + b.width - pad && b.x < a.x + a.width - pad && a.y < b.y + b.height - pad && b.y < a.y + a.height - pad;
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const failures = [];
let cells = 0;
try {
  for (const [w, h] of sizes) for (const lang of ['en', 'he']) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'arbor.test') return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0}</style></head><body><div id="root"></div></body></html>' });
      try { return route.fulfill({ body: await readFile(path.join(publicDir, decodeURIComponent(url.pathname))) }); } catch { return route.fulfill({ status: 404, body: '' }); }
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://arbor.test/');
    await page.evaluate(([lang, plan]) => { window.planRow = plan; window.fixture = { lang, planLoaded: false, questLoaded: true, quest: 0, hour: 10, hero: true }; }, [lang, PLAN]);
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: js });
    for (const [name, patch, action] of STATES) {
      const cell = `${lang}-${w}x${h}-${name}`;
      await page.evaluate(([lang, patch]) => window.remount({ lang, planLoaded: false, questLoaded: true, ...patch }), [lang, patch]);
      await page.locator('[data-studio3-home]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      const fixed = () => page.evaluate(() => {
        const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; };
        return { portals: [...document.querySelectorAll('[data-studio3-portal]')].map(r), open: document.querySelector('.s3-band[data-open]')?.dataset.world, dock: r(document.querySelector('.s3-dock')), hero: r(document.querySelector('.s3-home__hero')) };
      });
      // The plan has not loaded yet: nothing of it is drawn, and the sheet that will carry it is already open.
      const before = await fixed();
      assert.equal(await page.locator('[data-kid-plan-tried], [data-s3-plan-line]').count(), 0, `${cell}: the plan shows before it has loaded`);
      await page.evaluate(() => window.change({ planLoaded: true }));
      if (patch.plan) await page.locator('[data-kid-plan-tried]').waitFor({ timeout: 10_000 }).catch((e) => { throw new Error(`${cell}: no plan control (${e.message.split('\n')[0]}); page errors: ${errors.join(' | ') || 'none'}`); });
      const after = await fixed();
      if (JSON.stringify(before) !== JSON.stringify(after)) failures.push(`${cell}: the home moved when the plan arrived ${JSON.stringify({ before, after })}`);
      if (action === 'hop') await page.locator('.s3-home__hero').click();
      if (action === 'sprout') await page.locator('.s3-home__hero').click();
      if (action === 'sheet') {
        const id = patch.make ? 's3-make' : 's3-all-games';
        await page.locator(`[aria-controls="${id}"]`).click();
        await page.locator(`#${id} .s3-sheet__close:focus`).waitFor();
      }
      const m = await page.evaluate((action) => {
        const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') return null; return { x: b.x, y: b.y, width: b.width, height: b.height }; };
        const main = document.querySelector('.s3-home__main').getBoundingClientRect();
        // The words' own width, and their set height (the line boxes; a face's tall content area is empty space).
        const words = (el) => { if (!el) return null; const range = document.createRange(); range.selectNodeContents(el); const rects = [...range.getClientRects()].filter((q) => q.width > 0); if (!rects.length) return null; const x = Math.min(...rects.map((q) => q.left)), b = el.getBoundingClientRect(); return { x, y: b.y, width: Math.max(...rects.map((q) => q.right)) - x, height: b.height }; };
        const seen = (el) => !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
        const portals = [...document.querySelectorAll('[data-studio3-portal]')].map((p) => { const strong = p.querySelector('.s3-place__text strong'), short = p.querySelector('.s3-place__text b'), name = seen(strong) ? strong : short; const b = p.getBoundingClientRect();
          return { id: p.dataset.studio3Portal, open: p.closest('.s3-band').hasAttribute('data-open'), box: r(p), name: seen(name) ? words(name) : null, label: name.textContent.trim(),
            // The open sheet is tapped on its own name; a closed one anywhere, its middle included.
            taps: (() => { const at = p.closest('.s3-band').hasAttribute('data-open') ? name.getBoundingClientRect() : b; const hit = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2); return !!hit && p.contains(hit); })() }; });
        const open = document.querySelector('[data-kid-plan-open]');
        const openLabel = open?.querySelector('span');
        const second = document.querySelector('.s3-home__second');
        return {
          openBands: document.querySelectorAll('.s3-band[data-open]').length, line: words(document.querySelector('.s3-place__line')), play: r(document.querySelector('.s3-home__play')), second: r(second), secondTap: (() => { if (!seen(second)) return true; const b = second.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!hit && second.contains(hit); })(), playTap: (() => { const el = document.querySelector('.s3-home__play'); const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!hit && el.contains(hit); })(),
          portals, dock: r(document.querySelector('.s3-dock')), header: [r(document.querySelector('.s3-home__hello')), r(document.querySelector('.s3-home__hud'))].filter(Boolean),
          sheet: r(document.querySelector('.s3-sheet')), exit: r(document.querySelector('.s3-home__hud button')), exitWords: r(document.querySelector('.s3-home__hud [data-kid-exit-caption]')), hero: r(document.querySelector('.s3-home__hero')),
          openOneLine: open ? open.scrollWidth <= open.clientWidth && openLabel.getBoundingClientRect().height < parseFloat(getComputedStyle(openLabel).fontSize) * 1.8 : true,
          band: r(document.querySelector('.s3-home__places')),
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          home: r(document.querySelector('[data-studio3-home]')),
          bubble: document.querySelectorAll('[data-kid-plan-bubble]').length, step: document.querySelectorAll('[data-kid-plan-step]').length,
          // Stream G
          continueCard: document.querySelectorAll('[data-studio3-continue]').length,
          hintKey: document.querySelector('[data-s3-hint]')?.getAttribute('data-s3-hint') ?? null,
          sprouts: document.querySelectorAll('.s3-home__header .studio-v2__sprout, .s3-home__header [data-mascot]').length,
          friends: document.querySelectorAll('.s3-home__pal').length,
          heroBox: r(document.querySelector('.s3-home__hero')), mainBox: { x: main.left, y: main.top, width: main.width, height: main.height }, mainScroll: document.querySelector('.s3-home__main').scrollHeight > document.querySelector('.s3-home__main').clientHeight + 1,
          // Text cut by a line clamp, an ellipsis or the edge of its sheet.
          clipped: [...document.querySelectorAll('.s3-place__text strong, .s3-place__text b, .s3-place__line, .s3-home__play span, .s3-home__second span')].filter((el) => { if (!seen(el)) return false; const w = words(el), b = el.closest('.s3-band').getBoundingClientRect(); return !w || w.x < b.left - 1 || w.x + w.width > b.right + 1 || w.y < b.top - 4 || w.y + w.height > b.bottom + 4; }).map((el) => el.textContent.trim()),
          // KS3-I A5: the one dark primary on the screen. KS-Studio (4 Dec): Let's make is the white
          // second pill (--alt), not a dark primary.
          primaries: [...document.querySelectorAll('.studio-v2__action-button:not(.studio-v2__action-button--alt)')].filter((el) => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }).length,
          // KS3-I A1: the sheet's hero sprites (none: the sheet is pictures of activities).
          sheetHeroes: document.querySelectorAll('.s3-sheet img[data-hero-pose], .s3-sheet [data-hero-stub], .s3-sheet .studio-play-hero').length,
          // A tap on the friend's middle reaches the friend.
          heroTap: (() => { const hero = document.querySelector('.s3-home__hero'), b = hero.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!hit && hero.contains(hit); })(),
          hello: words(document.querySelector('.s3-home__hello')),
          dockButtons: [...document.querySelectorAll('.s3-dock button')].map((el) => { const b = el.getBoundingClientRect(); const label = el.querySelector('span') ?? el; return { name: el.textContent.trim(), w: b.width, h: b.height, clipped: label.scrollWidth > label.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1, wraps: (() => { const range = document.createRange(); range.selectNodeContents(label); return new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size > 1; })(), aria: el.getAttribute('aria-label') }; }),
          exitTap: (() => { const el = document.querySelector('.s3-home__hud button'), b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!hit && el.contains(hit); })(),
          sheetHead: [['title', words(document.querySelector('.s3-sheet__head h2'))], ['close button', r(document.querySelector('.s3-sheet__close'))]],
          doors: document.querySelectorAll('.s3-sheet [data-studio3-world]').length,
          rooms: [...document.querySelectorAll('.s3-sheet [data-studio3-sheet-room]')].map((el) => el.dataset.studio3SheetRoom),
          tiles: [...document.querySelectorAll('.s3-sheet [data-studio3-sheet-tile]')].map((el) => { const b = el.getBoundingClientRect(); return { id: el.dataset.studio3SheetTile, title: el.querySelector('.s3-tile__title')?.textContent.trim(), w: b.width, h: b.height, x: b.x, right: b.right }; }),
          labelsThroughSheet: (() => { const sheet = document.querySelector('.s3-sheet'); if (!sheet) return []; const sb = sheet.getBoundingClientRect(); return [...document.querySelectorAll('.s3-place__text')].filter((l) => { const b = l.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2; if (x < sb.left || x > sb.right || y < sb.top || y > sb.bottom) return false; const hit = document.elementFromPoint(x, y); return !!hit && !sheet.contains(hit); }).map((l) => l.textContent); })(),
        };
      }, action ?? null);
      const fail = (msg) => failures.push(`${cell}: ${msg}`);
      // While Games or Make is open it replaces the home (which is hidden under it).
      if (action !== 'sheet') {
        const opened = m.portals.find((p) => p.open);
        if (m.openBands !== 1 || !opened) fail(`${m.openBands} open sheets`);
        for (const p of m.portals) {
          if (!p.box || p.box.x < -1 || p.box.x + p.box.width > w + 1 || p.box.y < -1 || (m.dock && p.box.y + p.box.height > m.dock.y + 1)) fail(`${p.id} sheet leaves the screen`);
          if (p.box && (p.box.width < 56 || p.box.height < 48)) fail(`${p.id} sheet is ${Math.round(p.box.width)}x${Math.round(p.box.height)}`);
          if (!p.name) fail(`${p.id} shows no name`);
          if (!p.taps) fail(`something covers ${p.open ? 'the name of' : 'the middle of'} ${p.id}`);
          for (const [what, other] of [['dock', m.dock], ['greeting', m.hello], ['exit', m.exit], ['exit caption', m.exitWords], ['friend', p.open ? m.heroBox : null], ['Play', m.play], ['second choice', m.second], ...m.portals.filter((o) => o !== p).map((o) => [o.id, o.box])]) if (overlap(p.name, other, 1)) fail(`${p.id} name meets the ${what}`);
        }
        for (let i = 0; i < m.portals.length; i++) for (let j = i + 1; j < m.portals.length; j++) if (overlap(m.portals[i].box, m.portals[j].box, 1)) fail(`${m.portals[i].id} meets ${m.portals[j].id}`);
        if (opened && opened.box && m.portals.some((p) => !p.open && p.box.width * p.box.height >= opened.box.width * opened.box.height)) fail('the open sheet is not the largest');
        const inside = (box) => box && opened && box.x >= opened.box.x - 1 && box.x + box.width <= opened.box.x + opened.box.width + 1 && box.y >= opened.box.y - 1 && box.y + box.height <= opened.box.y + opened.box.height + 1;
        for (const [what, box] of [['line', m.line], ['Play', m.play], ...(m.second ? [['second choice', m.second]] : [])]) if (!inside(box)) fail(`the ${what} leaves the open sheet`);
        const parts = [['line', m.line], ['Play', m.play], ['second choice', m.second], ['greeting', m.hello], ['exit', m.exit], ['exit caption', m.exitWords]].filter(([, box]) => box);
        for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (overlap(parts[i][1], parts[j][1], 1)) fail(`the ${parts[i][0]} meets the ${parts[j][0]}`);
        if (overlap(m.line, m.heroBox, 1)) fail('the line meets the friend');
        if (!m.playTap) fail('something covers Play');
        if (!m.secondTap) fail('something covers the second choice');
        if (!m.play || m.play.height < 56) fail(`Play is ${m.play && Math.round(m.play.height)} px tall`);
        if (m.second && m.second.height < 48) fail(`the second choice is ${Math.round(m.second.height)} px tall`);
        // The friend stands in the open sheet at a child's size, never a small figure lost in it.
        if (!m.heroBox || m.heroBox.height < Math.min(96, h * 0.15)) fail(`the friend is ${m.heroBox && Math.round(m.heroBox.height)} px tall`);
        if (!m.heroTap) fail('something covers the friend');
      }
      if (m.overflowX) fail('sideways overflow');
      if (m.dock && m.dock.y + m.dock.height > h + 1) fail('the dock is below the first screen');
      if (!m.openOneLine) fail('"my book" wraps or is clipped');
      if (process.env.KIDS_STUDIO3_LAYOUT_DEBUG) console.log(cell, JSON.stringify({ band: m.band, line: m.line, play: m.play, hero: m.heroBox, dock: m.dock }));
      // A tap on the friend swaps the plan's line for the next idea.
      const planSwapped = action === 'sprout' || action === 'hop';
      if (patch.plan && (patch.hour >= 18) && !planSwapped && m.bubble !== 1) fail(`evening plan line count ${m.bubble}`);
      if (patch.plan && patch.hour < 18 && !planSwapped && m.step !== 1) fail(`morning step count ${m.step}`);
      // One white second choice: "I tried!" while a plan runs, else Continue for a confirmed creation.
      if (action !== 'sheet' && !!m.second !== !!(patch.plan || patch.creation)) fail(m.second ? 'a second choice with nothing to offer' : 'no second choice');
      if (patch.creation && !patch.plan && m.continueCard !== 1) fail(`Continue count ${m.continueCard}`);
      if (!patch.creation && m.continueCard) fail('Continue without a creation');
      if (patch.plan && m.continueCard) fail('the plan and Continue both take the second choice');
      if (patch.plan && patch.creation && action === 'sprout' && m.hintKey !== 'continue') fail(`the next idea is ${m.hintKey}, not the displaced creation`);
      if (m.primaries !== (action === 'sheet' ? 0 : 1)) fail(`${m.primaries} visible dark primaries`);
      if (action !== 'sheet' && m.clipped.length) fail(`text is cut off: ${m.clipped.join(' | ')}`);
      // ONE guide: no Sprout in the header ever; a child with no hero sees exactly one Sprout (the stage's).
      if (m.sprouts) fail(`the header draws ${m.sprouts} Sprouts beside the guide`);
      if (action !== 'sheet' && m.friends !== (patch.hero ? 0 : 1)) fail(`${m.friends} friends drawn (hero ${patch.hero})`);
      if (m.sheetHeroes) fail(`All games repeats the hero ${m.sheetHeroes} times`);
      if (m.portals.length !== (patch.age === 7 ? 5 : 3)) fail(`wrong room count: ${m.portals.length}`);
      if (m.dockButtons.length !== 4) fail(`wrong dock count: ${m.dockButtons.length}`);
      for (const b of m.dockButtons) {
        if (!b.name) fail(`a dock button has no visible word (${b.aria})`);
        if (b.w < 44 || b.h < 44) fail(`dock "${b.name}" is ${Math.round(b.w)}x${Math.round(b.h)}`);
        if (b.clipped) fail(`dock "${b.name}" is clipped`);
        if (b.wraps) fail(`dock "${b.name}" wraps onto two lines`);
      }
      if (m.home && (Math.round(m.home.x) !== 0 || Math.round(m.home.width) !== w)) fail(`the home is not full bleed (${Math.round(m.home.x)}, ${Math.round(m.home.width)} of ${w})`);
      if (action === 'sheet') {
        if (m.doors) fail(`All games shows ${m.doors} world doors`);
        if (!m.rooms.length || m.rooms.some((room, i) => i && ROOM_ORDER.indexOf(room) < ROOM_ORDER.indexOf(m.rooms[i - 1]))) fail(`All games rooms out of the valley's order: ${m.rooms.join(', ')}`);
        if (!m.tiles.some((t) => t.id === 'chaos-garage')) fail('All games has no Chaos Garage tile');
        for (const t of m.tiles) { if (!t.title) fail(`All games ${t.id} has no title`); if (t.w < 44 || t.h < 44) fail(`All games ${t.id} is ${Math.round(t.w)}x${Math.round(t.h)}`); if (t.x < -1 || t.right > w + 1) fail(`All games ${t.id} leaves the screen`); }
        if (m.sheet && m.sheet.y < 0) fail('the All games sheet leaves the top of the screen');
        if (m.labelsThroughSheet.length) fail(`portal labels show through the sheet: ${m.labelsThroughSheet.join(', ')}`);
        if (!m.exitTap) fail('the sheet covers the grown-ups\' exit');
        for (const [what, box] of m.sheetHead) if (overlap(box, m.exit) || overlap(box, m.exitWords)) fail(`the sheet's ${what} meets the grown-ups' exit`);
      }
      if (screenshots) await page.screenshot({ path: path.join(output, `${cell}.png`) });
      if (action === 'sheet') {
        if (m.rooms.length > 1) {
          const room = m.rooms.at(-1);
          const jump = page.locator(`#s3-jump-${room}`);
          await jump.focus();
          await page.keyboard.press('Enter');
          const heading = page.locator(`#s3-games-${room}`);
          if (!await heading.evaluate(el => document.activeElement === el &&
            el.getBoundingClientRect().top >= document.querySelector('.s3-sheet__head').getBoundingClientRect().bottom - 1))
            fail('room shortcut failed to focus a visible heading');
          await page.keyboard.press('Tab');
          await page.keyboard.press('Enter');
          if (!await jump.evaluate(el => document.activeElement === el)) fail('room return lost the originating shortcut');
        }
        if (patch.make && (!m.tiles.some(t => t.id === 'stitch-garden') || m.tiles.some(t => ['memory', 'puzzle', 'pattern', 'sneak'].includes(t.id)))) fail('Make includes an unexpected game or misses Stitch Garden');
        await page.keyboard.press('Escape');
        await page.locator(`[aria-controls="${patch.make ? 's3-make' : 's3-all-games'}"]:focus`).waitFor();
      }
      cells++;
    }
    if (errors.length) failures.push(`${lang}-${w}x${h}: page errors ${errors.join(' | ')}`);
    await context.close();
  }
} finally { await browser.close(); }
await writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: failures.length === 0, cells, failures, scope: 'real Studio3Home + CSS + fonts + art; synthetic plan/quest/hero; not real-device acceptance' }, null, 2));
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log(`Kids Studio 3.0 home layout: ${cells} cells (${sizes.length} sizes x EN/HE x ${STATES.length} states) keep every sheet, name, line, friend and button whole and clear of each other.`);
