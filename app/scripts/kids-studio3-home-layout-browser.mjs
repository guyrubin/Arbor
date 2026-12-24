/** Kids Studio 3.0 valley layout (Stream A2; the felt valley of 24 Dec 2026: every place is a house standing in the land, with its own name sign). Mounts the real Studio3Home with its real CSS,
 *  fonts and art (served from public/) and synthetic plan/quest/hero boundaries, then measures:
 *  no portal ring or label meets the plan/quest rail, the dock or the header; no two portals
 *  meet; the hero's line (hop, no-hero, wide plan line) stays clear of the portals; nothing
 *  overflows sideways; and the portals, hero and dock do not move when the plan arrives.
 *  Matrix: the A2 phone/tablet/desktop list plus every device box of record
 *  (capture/release-config.mjs), EN and HE, with and without a plan, morning and evening,
 *  quest loading/started/done, no hero, and the All games sheet. Synthetic data only; no network.
 *  Stream G adds: the Continue card (alone and displaced by a plan into Sprout's hint), Sprout's
 *  "Take me", labelled dock buttons, the full-bleed valley, and the All games tiles with the hero.
 *  KS3-I (stream A): exactly one visible dark primary (.studio-v2__action-button, Let's play) in
 *  every cell, 390x844 and 1280x800 included; "Take me" only where Sprout suggests somewhere other
 *  than Let's play goes; All games is a picture index of the rooms (no world doors, no hero sprite). */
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
        return { portals: [...document.querySelectorAll('[data-studio3-portal]')].map(r), dock: r(document.querySelector('.s3-dock')), hero: r(document.querySelector('.s3-home__hero')) };
      });
      // The plan has not loaded yet: no rail, the space already reserved.
      const before = await fixed();
      assert.equal(await page.locator('.s3-rail').count(), 0, `${cell}: no rail before the plan has loaded`);
      await page.evaluate(() => window.change({ planLoaded: true }));
      await page.locator('.s3-rail').waitFor({ timeout: 10_000 }).catch((e) => { throw new Error(`${cell}: no rail (${e.message.split('\n')[0]}); page errors: ${errors.join(' | ') || 'none'}`); });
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
        // The stage layout: each place is one card. Cards scroll inside the main row on a short phone,
        // so a card is measured as the part of it the main row shows.
        const main = document.querySelector('.s3-home__main').getBoundingClientRect();
        const clip = (b) => { if (!b) return null; const x = Math.max(b.x, main.left), y = Math.max(b.y, main.top), X = Math.min(b.x + b.width, main.right), Y = Math.min(b.y + b.height, main.bottom); return X > x && Y > y ? { x, y, width: X - x, height: Y - y } : null; };
        const portals = [...document.querySelectorAll('[data-studio3-portal]')].map((p) => ({ id: p.dataset.studio3Portal, card: clip(r(p)), text: r(p.querySelector('.s3-place__text')), full: r(p), taps: (() => { const b = p.getBoundingClientRect(); const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!hit && p.contains(hit); })() }));
        const bubble = r(document.querySelector('.s3-home__bubble'));
        const rail = r(document.querySelector('.s3-rail'));
        const text = [...document.querySelectorAll('.s3-rail button, .s3-rail__text > *')].map((el) => ({ cls: el.className, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight || '20')), nowrap: getComputedStyle(el).whiteSpace }));
        const open = document.querySelector('[data-kid-plan-open]');
        const openLabel = open?.querySelector('span');
        return {
          // The valley's friends and flowers: whatever is drawn answers a tap on its middle and stays on the screen.
          friends: action === 'sheet' ? [] : [...document.querySelectorAll('.s3-friend, .s3-flower')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => { const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { id: el.dataset.studio3Friend ?? `flower ${el.dataset.flower}`, ok: !!hit && el.contains(hit), by: hit?.className ?? 'nothing', w: b.width, h: b.height }; }),
          portals, rail, dock: r(document.querySelector('.s3-dock')), header: [r(document.querySelector('.s3-home__hello')), r(document.querySelector('.s3-home__hud'))].filter(Boolean),
          says: [bubble].filter(Boolean),
          sheet: r(document.querySelector('.s3-sheet')), exit: r(document.querySelector('.s3-home__hud button')), railVisible: !!rail, hero: r(document.querySelector('.s3-home__hero')),
          openOneLine: open ? open.scrollWidth <= open.clientWidth && openLabel.getBoundingClientRect().height < parseFloat(getComputedStyle(openLabel).fontSize) * 1.8 : true,
          band: r(document.querySelector('.s3-home__places')),
          railOverflow: (() => { const el = document.querySelector('.s3-rail'); if (!el || getComputedStyle(el).visibility === 'hidden') return false; return [...el.querySelectorAll('*')].some((c) => { const b = c.getBoundingClientRect(), e = el.getBoundingClientRect(); return b.width > 0 && (b.bottom > e.bottom + 1 || b.top < e.top - 1 || b.right > e.right + 1 || b.left < e.left - 1); }); })(),
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          home: r(document.querySelector('[data-studio3-home]')),
          bubble: document.querySelectorAll('[data-kid-plan-bubble]').length, step: document.querySelectorAll('[data-kid-plan-step]').length,
          text,
          // Stream G
          continueCard: document.querySelectorAll('[data-studio3-continue]').length,
          hintKey: document.querySelector('[data-s3-hint]')?.getAttribute('data-s3-hint') ?? null,
          sprouts: document.querySelectorAll('.s3-home__header .studio-v2__sprout, .s3-home__header [data-mascot]').length,
          mascots: document.querySelectorAll('.s3-home__no-hero').length,
          heroBox: r(document.querySelector('.s3-home__hero')), mainBox: { x: main.left, y: main.top, width: main.width, height: main.height }, mainScroll: document.querySelector('.s3-home__main').scrollHeight > document.querySelector('.s3-home__main').clientHeight + 1,
          // Text cut by a line clamp or an ellipsis: the card's line, the today card's words.
          // Short landscape keeps the rail's second line to one line with an ellipsis (64 px rail).
          clipped: [...document.querySelectorAll(`.s3-home__bubble > p, .s3-home__bubble > strong, .s3-rail__quest strong, ${matchMedia('(orientation: landscape) and (max-height: 520px)').matches ? '' : '.s3-rail__quest small, '}.s3-place__text strong`)].filter((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim()),
          // KS3-I A5: the one dark primary on the screen. KS-Studio (4 Dec): Let's make is the white
          // second pill (--alt), not a dark primary.
          primaries: [...document.querySelectorAll('.studio-v2__action-button:not(.studio-v2__action-button--alt)')].filter((el) => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }).length,
          // KS3-I A1: the sheet's hero sprites (none: the sheet is pictures of activities).
          sheetHeroes: document.querySelectorAll('.s3-sheet img[data-hero-pose], .s3-sheet [data-hero-stub], .s3-sheet .studio-play-hero').length,
          takeMe: r(document.querySelector('[data-studio3-take-me]')),
          questSpill: (() => { const b = document.querySelector('.s3-rail__quest'), rail = document.querySelector('.s3-rail'); if (!b || !rail) return false; const x = b.getBoundingClientRect(), y = rail.getBoundingClientRect(); return x.bottom > y.bottom + 1 || x.top < y.top - 1 || [...b.querySelectorAll('strong, small')].some((t) => t.getBoundingClientRect().bottom > y.bottom + 1); })(),
          // A tap on Sprout's middle reaches Sprout, not the sign standing at its pot.
          heroTap: (() => { const hero = document.querySelector('.s3-home__hero'); if (!hero) return true; const say = document.querySelector('.s3-home__bubble'); const pts = [hero.getBoundingClientRect()]; if (say) { const a = say.getBoundingClientRect(), b = pts[0]; const x = Math.max(a.left, b.left), X = Math.min(a.right, b.right), y = Math.max(a.top, b.top), Y = Math.min(a.bottom, b.bottom); if (x < X && y < Y) pts.push({ left: x, right: X, top: y, bottom: Y }); } return pts.every((p) => { const el = document.elementFromPoint((p.left + p.right) / 2, (p.top + p.bottom) / 2); return !el || !!el.closest('.s3-home__hero') || !el.closest('.s3-home__bubble'); }); })(),
          hello: r(document.querySelector('.s3-home__hello')),
          // The bubble (the guide's line and Take me) stays inside the screen and inside the stage's row.
          guideOverflow: (() => { const g = document.querySelector('.s3-home__bubble'); if (!g || getComputedStyle(g).visibility === 'hidden') return action !== 'sheet'; const a = g.getBoundingClientRect(); return a.left < -1 || a.right > innerWidth + 1 || a.top < main.top - 1; })(),
          dockButtons: [...document.querySelectorAll('.s3-dock button')].map((el) => { const b = el.getBoundingClientRect(); const label = el.querySelector('span') ?? el; return { name: el.textContent.trim(), w: b.width, h: b.height, clipped: label.scrollWidth > label.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1, wraps: (() => { const range = document.createRange(); range.selectNodeContents(label); return new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size > 1; })(), aria: el.getAttribute('aria-label') }; }),
          doors: document.querySelectorAll('.s3-sheet [data-studio3-world]').length,
          rooms: [...document.querySelectorAll('.s3-sheet [data-studio3-sheet-room]')].map((el) => el.dataset.studio3SheetRoom),
          tiles: [...document.querySelectorAll('.s3-sheet [data-studio3-sheet-tile]')].map((el) => { const b = el.getBoundingClientRect(); return { id: el.dataset.studio3SheetTile, title: el.querySelector('.s3-tile__title')?.textContent.trim(), w: b.width, h: b.height, x: b.x, right: b.right }; }),
          labelsThroughSheet: (() => { const sheet = document.querySelector('.s3-sheet'); if (!sheet) return []; const sb = sheet.getBoundingClientRect(); return [...document.querySelectorAll('.s3-place__text')].filter((l) => { const b = l.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2; if (x < sb.left || x > sb.right || y < sb.top || y > sb.bottom) return false; const hit = document.elementFromPoint(x, y); return !!hit && !sheet.contains(hit); }).map((l) => l.textContent); })(),
        };
      }, action ?? null);
      const fail = (msg) => failures.push(`${cell}: ${msg}`);
      // While All games is open it replaces the stage and the places (they are hidden under it).
      for (const p of action === 'sheet' ? [] : m.portals) {
        const box = p.card;
        if (overlap(box, m.rail)) fail(`${p.id} card meets the rail`);
        if (overlap(box, m.dock)) fail(`${p.id} card meets the dock`);
        if (m.header.some((part) => overlap(box, part))) fail(`${p.id} card meets the header`);
        // The name sign may be wider than a small house: it keeps the same distances, and a tap on it or on the house's middle opens that house.
        for (const [what, other] of [['rail', m.rail], ['dock', m.dock], ['hero', m.heroBox], ...m.says.map((s) => ['bubble', s]), ...m.header.map((part) => ['header', part]), ...m.portals.filter((o) => o !== p).map((o) => [o.id, o.text])]) if (overlap(p.text, other, 1)) fail(`${p.id} sign meets the ${what}`);
        if (!p.text || p.text.x < 0 || p.text.x + p.text.width > w) fail(`${p.id} sign leaves the screen`);
        if (!p.taps) fail(`something covers the middle of ${p.id}`);
        for (const s of m.says) if (overlap(box, s)) fail(`${p.id} card meets the guide's bubble`);
        if (overlap(box, m.heroBox, 2)) fail(`${p.id} card meets the hero`);
        if (p.full && (p.full.x < 0 || p.full.x + p.full.width > w + 1)) fail(`${p.id} card leaves the screen`);
        // Three columns on phones, every door fully exposed on first paint.
        if (!p.card || !p.full || p.card.height < p.full.height - 1 || p.card.width < p.full.width - 1) fail(`${p.id} is not fully visible`);
        if (!p.full || p.full.width < Math.min(120, (w - 48) / 3) || p.full.height < 96) fail(`${p.id} card is too small (${p.full && Math.round(p.full.width)}x${p.full && Math.round(p.full.height)})`);
      }
      for (const f of m.friends) { if (!f.ok) fail(`${f.id} is drawn but covered (${f.by})`); if (f.w < 48 || f.h < 48) fail(`${f.id} is ${Math.round(f.w)}x${Math.round(f.h)}`); }
      // The first screen shows at least one whole row of places: a child sees where to go.
      if (action !== 'sheet' && !m.portals.some((p) => p.card && p.full && p.card.height >= p.full.height - 1)) fail('no whole place card on the first screen');
      for (let i = 0; i < m.portals.length; i++) for (let j = i + 1; j < m.portals.length; j++) if (overlap(m.portals[i].card, m.portals[j].card, 1)) fail(`${m.portals[i].id} meets ${m.portals[j].id}`);
      // The figure is the size of its stage: never a small figure lost in the sky.
      if (m.heroBox && m.heroBox.height < Math.min(96, h * 0.15)) fail(`the hero is ${Math.round(m.heroBox.height)} px tall`);
      if (m.rail && overlap(m.rail, m.dock)) fail('the rail meets the dock');
      if (m.rail && overlap(m.rail, m.hero)) fail('the rail meets the hero');
      for (const s of m.says) { if (overlap(s, m.rail)) fail("the hero's line meets the rail"); if (m.header.some((part) => overlap(s, part))) fail("the hero's line meets the header"); }
      if (m.overflowX) fail('sideways overflow');
      if (m.dock && m.dock.y + m.dock.height > h + 1) fail('the dock is below the first screen');
      if (m.railOverflow) fail('rail content spills out of the rail');
      if (!m.openOneLine) fail('"my book" wraps or is clipped');
      if (process.env.KIDS_STUDIO3_LAYOUT_DEBUG) console.log(cell, JSON.stringify({ band: m.band, header: m.header, rail: m.rail, dock: m.dock }));
      if (action === 'sheet' && m.railVisible) fail('the rail shows through the All games sheet');
      // A tap on the guide swaps the plan's line in its bubble for the first suggestion.
      const planSwapped = action === 'sprout' || action === 'hop';
      if (patch.plan && (patch.hour >= 18) && !planSwapped && m.bubble !== 1) fail(`evening plan line count ${m.bubble}`);
      if (patch.plan && patch.hour < 18 && !planSwapped && m.step !== 1) fail(`morning step count ${m.step}`);
      // Stream G: one "today" card; the Continue card only for a confirmed creation, displaced by a plan into Sprout's hint.
      if (patch.creation && !patch.plan && action !== 'sheet' && m.continueCard !== 1) fail(`Continue card count ${m.continueCard}`);
      if (!patch.creation && m.continueCard) fail('a Continue card without a creation');
      if (patch.plan && m.continueCard) fail('the plan and the Continue card both take the today card');
      // Stage layout: a running plan's line is the guide's first line (in its bubble) until a tap.
      // The first tap swaps the bubble to the first hint: the displaced creation.
      if (patch.plan && patch.creation && action === 'sprout' && m.hintKey !== 'continue') fail(`Sprout's first hint is ${m.hintKey}, not the displaced creation`);
      // KS3-I A5: Let's play goes where Sprout suggests (or continues the creation), so "Take me"
      // shows only when the hint names somewhere else: a creation's Let's play beside a quest/room hint.
      const wantTake = action !== 'sheet' && !!patch.creation && m.hintKey !== null && m.hintKey !== 'continue';
      if (wantTake && !m.takeMe) fail(`no "Take me" with Sprout's ${m.hintKey} hint beside Continue`);
      if (!wantTake && m.takeMe) fail(`"Take me" repeats Let's play (hint ${m.hintKey})`);
      if (m.takeMe && (m.takeMe.width < 44 || m.takeMe.height < 44)) fail(`"Take me" is ${Math.round(m.takeMe.width)}x${Math.round(m.takeMe.height)}`);
      if (m.primaries !== (action === 'sheet' ? 0 : 1)) fail(`${m.primaries} visible dark primaries`);
      if (m.questSpill) fail("the today card's words spill out of the rail");
      if (!m.heroTap) fail("Sprout's line swallows a tap meant for the hero");
      if (m.clipped.length) fail(`text is cut off: ${m.clipped.join(' | ')}`);
      // ONE guide: no Sprout in the header ever; a child with no hero sees exactly one Sprout (the stage's).
      if (m.sprouts) fail(`the header draws ${m.sprouts} Sprouts beside the guide`);
      if (!patch.hero && m.mascots !== 1) fail(`${m.mascots} Sprouts with no hero (want the stage's one)`);
      if (m.sheetHeroes) fail(`All games repeats the hero ${m.sheetHeroes} times`);
      if (action !== 'sheet' && m.guideOverflow) fail("Sprout's line or Take me spills out of the greeting card");
      if (m.portals.length !== (patch.age === 7 ? 5 : 3)) fail(`wrong room count: ${m.portals.length}`);
      if (m.dockButtons.length !== 4) fail(`wrong dock count: ${m.dockButtons.length}`);
      for (const b of m.dockButtons) {
        if (!b.name) fail(`a dock button has no visible word (${b.aria})`);
        if (b.w < 44 || b.h < 44) fail(`dock "${b.name}" is ${Math.round(b.w)}x${Math.round(b.h)}`);
        if (b.clipped) fail(`dock "${b.name}" is clipped`);
        if (b.wraps) fail(`dock "${b.name}" wraps onto two lines`);
      }
      if (m.home && (Math.round(m.home.x) !== 0 || Math.round(m.home.width) !== w)) fail(`the valley is not full bleed (${Math.round(m.home.x)}, ${Math.round(m.home.width)} of ${w})`);
      if (action === 'sheet') {
        if (m.doors) fail(`All games shows ${m.doors} world doors`);
        if (!m.rooms.length || m.rooms.some((room, i) => i && ROOM_ORDER.indexOf(room) < ROOM_ORDER.indexOf(m.rooms[i - 1]))) fail(`All games rooms out of the valley's order: ${m.rooms.join(', ')}`);
        if (!m.tiles.some((t) => t.id === 'chaos-garage')) fail('All games has no Chaos Garage tile');
        for (const t of m.tiles) { if (!t.title) fail(`All games ${t.id} has no title`); if (t.w < 44 || t.h < 44) fail(`All games ${t.id} is ${Math.round(t.w)}x${Math.round(t.h)}`); if (t.x < -1 || t.right > w + 1) fail(`All games ${t.id} leaves the screen`); }
        if (m.sheet && m.sheet.y < 0) fail('the All games sheet leaves the top of the screen');
        if (m.labelsThroughSheet.length) fail(`portal labels show through the sheet: ${m.labelsThroughSheet.join(', ')}`);
        if (overlap(m.sheet, m.exit)) fail('the sheet covers the grown-ups\' exit');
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
console.log(`Kids Studio 3.0 home layout: ${cells} cells (${sizes.length} sizes x EN/HE x ${STATES.length} states) keep the place cards clear of the rail, dock, header, hero and the guide's bubble.`);
