/** Arbor 3.0 V15 · slices A and B in a real browser (EN/HE, 320–1440 px).
 * A: My child › Talking — the child's own dated records, the sub-area filter
 *    (only records filed to it), a switched child with no leakage, the honest
 *    empty line, and Back landing focus on the record that was opened.
 * B: the routine run board — today's date and the step to do now above the
 *    list, Mark done writing through the owner and holding while pending,
 *    the receipt after acknowledgement, Undo reversing exactly that step.
 * Synthetic children, records and writes; network blocked. Not authenticated,
 * physical-device or family acceptance. */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const output = path.resolve('output/v15-slices');
await mkdir(output, { recursive: true });

const fixture = `
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';
import AreaRecord from './src/components/areas/AreaRecord';import {AREA_COPY} from './src/components/areas/areaCopy';
import RoutineRunBoard from './src/components/plans/RoutineRunBoard';
import {routineToPlan} from './src/lib/routineTemplates';import {routineById} from './src/lib/routines';
window.writes=[];
const word=(id,child,at,phrase,subArea)=>({id:'words:'+id,domain:'talking',at,kind:'word',observation:{id:'words:'+id,childId:child,at,domains:['talking'],subArea,kind:'parent_reflection',value:{type:'word',phrase},source:'parent_typed',origin:'words',ageAtObservationMonths:30,pretermCorrected:false}});
window.LEAVES={
  'child-a':[word('a1','child-a','2026-11-02T09:00:00.000Z','said ball at the park','expressive'),word('a2','child-a','2026-11-20T09:00:00.000Z','pointed and said more'),word('a3','child-a','2026-10-11T09:00:00.000Z','followed two steps','receptive'),word('a4','child-a','2026-12-01T09:00:00.000Z','named the dog','expressive'),word('a5','child-a','2026-09-30T09:00:00.000Z','waved bye'),word('a6','child-a','2026-09-12T09:00:00.000Z','a long sentence about the red bus that went past the window twice this morning while we waited')],
  'child-b':[word('b1','child-b','2026-11-28T09:00:00.000Z','sang a song')],
  'child-c':[],
};
const NOW=new Date(2026,11,6,19,30).getTime();
function App(){const [n,render]=useState(0);
  window.rerender=()=>flushSync(()=>render(x=>x+1));
  window.setChild=c=>{window.fixture.child=c;window.rerender();};
  window.remount=()=>{window.fixture.mount=(window.fixture.mount||0)+1;window.rerender();};
  if(!window.plan)window.plan=routineToPlan(routineById('bedtime'),window.fixture.lang,'Noa',NOW-86400000*3);
  const lang=window.fixture.lang;const c=window.fixture.child;
  return <div className="ds" dir={lang==='he'?'rtl':'ltr'} style={{padding:12}}>
    <AreaRecord key={c+':'+(window.fixture.mount||0)} domain="talking" leaves={window.LEAVES[c]} copy={AREA_COPY[lang]} name="Sam"/>
    <div style={{height:24}}/>
    <RoutineRunBoard plan={window.plan} now={NOW} primaryProps={{'data-primary-move':'advance-plan-step'}}/>
  </div>;}
createRoot(document.getElementById('root')).render(<App/>);`;

const modules = {
  ArborContext: `const arbor=()=>({childProfile:{id:window.fixture.child,name:'Sam Example',gender:null,birthDate:'2023-08-01'},milestones:[],behaviorLogs:[],plansConfirmed:true,
    setRoutineRun:(plan,offline)=>new Promise((resolve,reject)=>{window.writes.push({kind:'run',plan,resolve:()=>{window.plan=plan;resolve();setTimeout(()=>window.rerender(),0);},reject});}),
    setRoutineRunStep:(plan,day,idx,tick,offline)=>new Promise((resolve,reject)=>{window.writes.push({kind:'step',plan,idx,resolve,reject});})});export const useArbor=arbor;export const useArborOptional=arbor;`,
  LanguageContext: `import {translate} from './src/lib/i18n';export const useLanguage=()=>({uiLang:window.fixture.lang,t:(k,v)=>translate(window.fixture.lang,k,v)});`,
  celebrate: `export const celebrate=()=>{};`,
};

const result = await build({ stdin: { contents: fixture, resolveDir: process.cwd(), loader: 'tsx' }, outfile: 'v15-fixture.js', bundle: true, write: false, platform: 'browser', format: 'iife',
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{}' }, loader: { '.css': 'css' },
  plugins: [{ name: 'isolated-v15', setup(p) {
    p.onResolve({ filter: /\/(ArborContext|LanguageContext|celebrate)$/ }, (a) => ({ path: a.path.split('/').pop(), namespace: 'isolated-v15' }));
    p.onLoad({ filter: /.*/, namespace: 'isolated-v15' }, (a) => ({ contents: modules[a.path], loader: 'tsx', resolveDir: process.cwd() }));
  } }] });
const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = result.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
if (process.argv.includes('--build-only')) { console.log('V15 slices bundle built.'); process.exit(0); }

// The app's own tokens the two surfaces read (index.css is Tailwind-processed, so the
// values are restated here from DESIGN.md / index.css; layout, not colour, is under test).
const TOKENS = ':root{--sapphire:#1558c0;--ink:#1a1a2e;--ink-soft:#475569;--card:#fff;--rule-strong:#94a3b8;--arbor-paper-deep:#eef1f6;--arbor-paper-elevated:#fff;--arbor-ink:#1a1a2e;--arbor-ink-soft:#475569;--arbor-rule:#d5dbe5;--arbor-muted:#475569;--arbor-clay-deep:#124da8;--touch-min:44px;--shadow-tile:none;font-family:sans-serif}'
  + '.space-y-2>*+*{margin-top:8px}.space-y-3>*+*{margin-top:12px}.flex{display:flex}.inline-flex{display:inline-flex}.w-full{width:100%}.items-center{align-items:center}.justify-center{justify-content:center}.gap-2{gap:8px}.gap-3{gap:12px}.flex-1{flex:1 1 0%}.min-w-0{min-width:0}.min-h-11{min-height:44px}.px-3{padding-inline:12px}.px-4{padding-inline:16px}.py-2{padding-block:8px}.py-3{padding-block:12px}.rounded-full{border-radius:999px}.rounded-xl{border-radius:12px}.rounded-2xl{border-radius:16px}.flex-wrap{flex-wrap:wrap}.text-start{text-align:start}';

// The app's own self-hosted icon subset and .msr rule (index.html), so glyphs take their real width.
const ICON_FONT = await readFile(path.resolve('public/fonts/material-symbols-rounded-subset.woff2'));
const ICON_CSS = "@font-face{font-family:'Material Symbols Rounded';font-weight:100 700;src:url('/fonts/icons.woff2') format('woff2');font-display:block}"
  + ".msr{font-family:'Material Symbols Rounded';font-weight:normal;line-height:1;display:inline-block;white-space:nowrap;direction:ltr;vertical-align:middle;-webkit-font-feature-settings:'liga';text-transform:none;letter-spacing:normal}";
const CELLS = [320, 360, 390, 768, 1440].flatMap((w) => ['en', 'he'].map((lang) => ({ w, h: w < 768 ? 740 : 900, lang })));
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const results = [];
try {
  for (const cell of CELLS) {
    const context = await browser.newContext({ viewport: { width: cell.w, height: cell.h }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    // A synthetic origin (session storage needs one; about:blank denies it). Every other request is blocked.
    await context.route('**/*', (r) => {
      const url = r.request().url();
      if (url === 'http://arbor.test/') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><div id="root"></div>' });
      if (url === 'http://arbor.test/fonts/icons.woff2') return r.fulfill({ status: 200, contentType: 'font/woff2', body: ICON_FONT });
      return r.abort();
    });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://arbor.test/');
    await page.evaluate((lang) => { window.fixture = { lang, child: 'child-a' }; document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'; document.documentElement.lang = lang; }, cell.lang);
    await page.addStyleTag({ content: ICON_CSS + TOKENS + css });
    await page.evaluate(() => document.fonts.load("24px 'Material Symbols Rounded'", 'check'));
    await page.addScriptTag({ content: js });
    const id = `${cell.w}-${cell.lang}`;
    const items = page.locator('[data-testid="area-record-item"]');
    await items.first().waitFor();

    // ── A · record first, newest first, capped, real dates
    assert.equal(await items.count(), 4, `${id} preview`);
    assert.equal(await items.first().getAttribute('data-leaf'), 'words:a4', `${id} newest first`);
    assert.equal(await page.locator('[data-testid="area-record-item"] time').first().getAttribute('datetime'), '2026-12-01T09:00:00.000Z');
    await page.locator('[data-testid="area-record-more"]').click();
    assert.equal(await items.count(), 6, `${id} show all`);
    // Phones: the filter is one row, so the first record sits within the first screen.
    if (cell.w < 768) {
      const rows = await page.locator('.ar-record-sub').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
      assert.equal(rows, 1, `${id} filter in one row`);
      assert.ok((await items.first().boundingBox()).y + 44 < cell.h, `${id} first record above the fold`);
    }
    // Sub-area: only records filed to it.
    await page.locator('[data-sub="expressive"]').click();
    assert.deepEqual(await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-leaf'))), ['words:a4', 'words:a1'], `${id} expressive`);
    assert.equal(await page.locator('[data-sub="expressive"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-sub="stuttering"]').scrollIntoViewIfNeeded();
    await page.locator('[data-sub="stuttering"]').click();
    assert.equal(await items.count(), 0, `${id} empty sub`);
    await page.locator('[data-testid="area-record-empty-sub"]').waitFor();
    await page.locator('.ar-record-sub').first().click();
    // Keyboard reaches the filter and the records.
    await page.locator('.ar-record-sub').first().focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-sub')), 'receptive', `${id} tab order`);
    // Open the 5th record (beyond the preview), then come back: the list re-opens on it, focused.
    await page.locator('[data-testid="area-record-more"]').click();
    const target = page.locator('[data-leaf="words:a5"]');
    assert.equal(await target.getAttribute('href'), '#/development?area=talking&leaf=words%3Aa5&from=area');
    await target.click();
    assert.match(await page.evaluate(() => location.hash), /leaf=words%3Aa5/);
    await page.evaluate(() => window.remount());
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-leaf') === 'words:a5');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('arbor.areaRecord.return.child-a')), null, `${id} return key consumed`);
    // Switch child: nothing of child A remains.
    await page.evaluate(() => window.setChild('child-b'));
    assert.equal(await items.count(), 1, `${id} child b`);
    assert.equal(await page.locator('[data-leaf^="words:a"]').count(), 0, `${id} no leakage`);
    await page.evaluate(() => window.setChild('child-c'));
    await page.locator('[data-testid="area-record-empty"]').waitFor();
    assert.equal(await page.locator('[data-testid="area-record-subs"]').count(), 0);
    await page.evaluate(() => window.setChild('child-a'));
    assert.equal(await page.evaluate(() => window.writes.length), 0, `${id} slice A wrote nothing`);

    // ── B · current step above the list, owner write, pending, receipt, undo
    const current = page.locator('[data-testid="routine-run-current-done"]');
    const firstRow = page.locator('[data-testid="routine-run-step-0"]');
    const cb = await current.boundingBox(); const rb = await firstRow.boundingBox();
    assert.ok(cb.y < rb.y, `${id} current control above the list`);
    assert.ok(cb.height >= 44 && cb.width >= 44, `${id} 44 px target`);
    assert.equal(await current.getAttribute('data-primary-move'), 'advance-plan-step');
    assert.match(await page.locator('[data-testid="routine-run-current-day"]').innerText(), cell.lang === 'he' ? /היום/ : /Today/);
    const stepText = await page.locator('[data-testid="routine-run-current-text"]').innerText();
    await current.click();
    assert.equal(await page.evaluate(() => window.writes.length), 1);
    assert.ok(await current.isDisabled(), `${id} holds while pending`);
    await current.click({ force: true });
    assert.equal(await page.evaluate(() => window.writes.length), 1, `${id} no duplicate write`);
    assert.equal(await page.locator('[data-testid="routine-run-saved"]').count(), 0, `${id} no receipt before ack`);
    await page.evaluate(() => window.writes[0].resolve());
    await page.locator('[data-testid="routine-run-saved"]').waitFor();
    assert.equal(await page.locator('[data-testid="routine-run-step-0"]').getAttribute('aria-checked'), 'true');
    assert.notEqual(await page.locator('[data-testid="routine-run-current-text"]').innerText(), stepText, `${id} current moved on`);
    await page.locator('[data-testid="routine-run-undo"]').click();
    assert.equal(await page.evaluate(() => window.writes.length), 2);
    await page.evaluate(() => window.writes[1].resolve());
    await page.waitForFunction(() => document.querySelector('[data-testid="routine-run-step-0"]')?.getAttribute('aria-checked') === 'false');
    assert.equal(await page.locator('[data-testid="routine-run-current-text"]').innerText(), stepText, `${id} undo restored the step`);

    // ── Layout: no horizontal overflow, nothing clipped, every button 44 px.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `${id} horizontal overflow ${overflow}`);
    const small = await page.evaluate(() => [...document.querySelectorAll('button,a[href]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 44; }).map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(small, [], `${id} targets under 44 px`);
    await page.screenshot({ path: path.join(output, `${id}.png`), fullPage: true });
    assert.deepEqual(errors, [], `${id} page errors`);
    results.push({ cell: id, ok: true });
    await page.evaluate(() => { window.plan = undefined; });
    await context.close();
  }
} finally { await browser.close(); }
await writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
console.log(`V15 slices A and B: ${results.length} cells passed (${results.map((r) => r.cell).join(', ')}).`);
