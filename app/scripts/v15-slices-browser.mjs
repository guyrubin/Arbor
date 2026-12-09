/** Arbor 3.0 V15 · slices A and B in a real browser (EN/HE, 320–1440 px).
 * A: My child › Talking — the child's own dated records, the sub-area filter
 *    (only records filed to it), a switched child with no leakage, the honest
 *    empty line, and Back landing focus on the record that was opened.
 * B: the routine run board — today's date and the step to do now above the
 *    list, Mark done writing through the owner and holding while pending,
 *    the receipt after acknowledgement, Undo reversing exactly that step.
 * IA-04: the current step's quiet "why" link (44 px, not the primary), its return marker,
 *    and focus back on the current-step block after a return.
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
import RoutineRunBoard from './src/components/plans/RoutineRunBoard';import {RoutineWhy} from './src/components/companion/routineWhy';
import {routineToPlan} from './src/lib/routineTemplates';import {routineById} from './src/lib/routines';
window.writes=[];window.learnReads=[];window.seeds=[];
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
  return <div className="arbor-app ds" dir={lang==='he'?'rtl':'ltr'} style={{padding:12}}>
    <AreaRecord key={c+':'+(window.fixture.mount||0)} domain="talking" leaves={window.LEAVES[c]} copy={AREA_COPY[lang]} name="Sam"/>
    <div style={{height:24}}/>
    <RoutineRunBoard key={'board:'+(window.fixture.boardMount||0)} plan={window.plan} now={NOW} primaryProps={{'data-primary-move':'advance-plan-step'}} focusCurrent={!!window.fixture.returning} currentAside={(cur)=><RoutineWhy routine={routineById('bedtime')} current={cur}/>}/>
  </div>;}
createRoot(document.getElementById('root')).render(<App/>);`;

const modules = {
  ArborContext: `import {applyRoutineStep} from './src/lib/routineTemplates';const arbor=()=>({childProfile:{id:window.fixture.child,name:'Sam Example',gender:null,birthDate:'2023-08-01'},milestones:[],behaviorLogs:[],plansConfirmed:true,
    requestLearnRead:(r)=>window.learnReads.push(r),seedCoach:(o)=>window.seeds.push(o),
    setRoutineRun:(plan,offline)=>new Promise((resolve,reject)=>{window.writes.push({kind:'run',plan,resolve:()=>{window.plan=plan;resolve();setTimeout(()=>window.rerender(),0);},reject});}),
    setRoutineRunStep:(plan,day,idx,tick,offline)=>new Promise((resolve,reject)=>{window.writes.push({kind:'step',plan,idx,resolve,reject});}),
    setRoutineStep:(plan,day,ref,done,offline)=>new Promise((resolve,reject)=>{window.writes.push({kind:'set',plan,ref,done,resolve:()=>{const r=applyRoutineStep(window.plan,day,ref,done);if(r.outcome==='set')window.plan=r.plan;resolve(r);setTimeout(()=>window.rerender(),0);},reject});})});export const useArbor=arbor;export const useArborOptional=arbor;`,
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
const TOKENS = ':root{--sapphire:#1558c0;--ink:#1a1a2e;--ink-soft:#475569;--card:#fff;--rule-strong:#94a3b8;--arbor-paper-deep:#eef1f6;--arbor-paper-elevated:#fff;--arbor-ink:#1a1a2e;--arbor-ink-soft:#475569;--arbor-rule:#d5dbe5;--arbor-muted:#475569;--arbor-clay:#1558c0;--arbor-clay-deep:#124da8;--touch-min:44px;--shadow-tile:none;font-family:sans-serif}'
  + '.arbor-app a:focus-visible,.arbor-app button:focus-visible{outline:2px solid var(--arbor-clay);outline-offset:2px;border-radius:8px}'
  + '.space-y-2>*+*{margin-top:8px}.space-y-3>*+*{margin-top:12px}.flex{display:flex}.inline-flex{display:inline-flex}.w-full{width:100%}.items-center{align-items:center}.justify-center{justify-content:center}.gap-2{gap:8px}.gap-3{gap:12px}.flex-1{flex:1 1 0%}.min-w-0{min-width:0}.min-h-11{min-height:44px}.px-3{padding-inline:12px}.px-4{padding-inline:16px}.py-2{padding-block:8px}.py-3{padding-block:12px}.rounded-full{border-radius:999px}.rounded-xl{border-radius:12px}.rounded-2xl{border-radius:16px}.flex-wrap{flex-wrap:wrap}.text-start{text-align:start}';

// The app's own self-hosted icon subset and .msr rule (index.html), so glyphs take their real width.
const ICON_FONT = await readFile(path.resolve('public/fonts/material-symbols-rounded-subset.woff2'));
const ICON_CSS = "@font-face{font-family:'Material Symbols Rounded';font-weight:100 700;src:url('/fonts/icons.woff2') format('woff2');font-display:block}"
  + ".msr{font-family:'Material Symbols Rounded';font-weight:normal;line-height:1;display:inline-block;white-space:nowrap;direction:ltr;vertical-align:middle;-webkit-font-feature-settings:'liga';text-transform:none;letter-spacing:normal}";
const CELLS = [320, 360, 390, 768, 1440].flatMap((w) => ['en', 'he'].map((lang) => ({ w, h: w < 768 ? 740 : 900, lang })));
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const results = []; const contrastSeen = {};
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
    // Narrow: the current control sits above the list. Wide (routineSequence.css .rs-grid two columns):
    // it sits in the pane beside the sequence and must start no lower than the first step's row.
    const beside = cb.x >= rb.x + rb.width || cb.x + cb.width <= rb.x;
    // Beside: the current-step card (the pane's top section, holding Mark done) starts no lower than the first step.
    const pb = beside ? await page.locator('[data-testid="routine-run-current"]').boundingBox() : null;
    if (beside) assert.ok(pb.y <= rb.y && cb.y > pb.y && cb.y + cb.height <= pb.y + pb.height + 1, `${id} current card level with the first step and holds Mark done (beside: ${JSON.stringify({ pb, cb, rb })})`);
    else assert.ok(cb.y < rb.y, `${id} current control above the list (${JSON.stringify({ cb, rb })})`);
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

    // ── IA-04 · the step's quiet "why" link: visible, 44 px, not the primary; leaving marks the
    //    return (child, routine, day, step); a remount on return focuses the current-step block.
    const why = page.locator('[data-testid="routine-why-link"]');
    assert.equal(await why.count(), 1, `${id} why link`);
    const wb = await why.boundingBox();
    assert.ok(await why.isVisible() && wb.height >= 44 && wb.width >= 44, `${id} why link 44 px`);
    assert.equal(await why.getAttribute('data-primary-move'), null, `${id} why link is not the primary`);
    assert.equal(await page.locator('[data-primary-move]').count(), 1, `${id} one primary`);
    assert.equal(await why.getAttribute('href'), '#/learn');
    assert.match(await why.getAttribute('aria-label'), cell.lang === 'he' ? /למה הצעד הזה עוזר/ : /Why this step helps/);
    await why.click();
    assert.deepEqual(await page.evaluate(() => window.learnReads.map((r) => r.cardId)), ['bedtime-routine'], `${id} opens its read`);
    const mark = JSON.parse(await page.evaluate(() => sessionStorage.getItem('arbor.routineWhy.return.child-a')));
    assert.deepEqual({ childId: mark.childId, routine: mark.routine, step: mark.step }, { childId: 'child-a', routine: 'bedtime', step: 0 }, `${id} return marker`);
    await page.evaluate(() => { window.fixture.returning = true; window.fixture.boardMount = (window.fixture.boardMount || 0) + 1; window.rerender(); });
    await page.waitForFunction(() => document.activeElement?.dataset.testid === 'routine-run-current');
    await page.evaluate(() => { window.fixture.returning = false; sessionStorage.clear(); window.learnReads.length = 0; });

    // ── Layout: no horizontal overflow, nothing clipped, every button 44 px.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `${id} horizontal overflow ${overflow}`);
    const small = await page.evaluate(() => [...document.querySelectorAll('button,a[href]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 44; }).map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(small, [], `${id} targets under 44 px`);
    // ── Accessibility acceptance (V15 spec): zoom reflow, names and roles, keyboard only,
    //    visible focus, text contrast. One extra pass per cell; synthetic data as above.
    await page.evaluate(() => window.remount());
    await items.first().waitFor();
    const L = cell.lang === 'he'
      ? { filter: 'להציג תיעוד עבור', done: 'לסמן שהצעד נעשה', undo: 'לבטל את הסימון', day: 'היום' }
      : { filter: 'Show records for', done: 'Mark this step done', undo: 'Undo', day: 'Today' };
    // Text that does not fit its box (horizontal clip) in either slice.
    const clipped = () => page.evaluate(() => [...document.querySelectorAll('.ar-record-item, .ar-record-t, [data-testid="routine-run-current"], [data-testid="routine-run-current"] p, [data-testid="routine-run-current"] button')]
      .filter((e) => e.scrollWidth > e.clientWidth + 0.5).map((e) => `${e.className || e.dataset.testid}: ${e.scrollWidth}>${e.clientWidth}`));
    // Names and roles.
    const group = page.getByRole('group', { name: L.filter, exact: true });
    assert.equal(await group.count(), 1, `${id} filter group named`);
    const chips = group.getByRole('button');
    const chipCount = await chips.count();
    assert.equal(chipCount, await page.locator('.ar-record-sub').count(), `${id} every chip is a button`);
    for (let i = 0; i < chipCount; i++) assert.match(await chips.nth(i).getAttribute('aria-pressed') ?? '', /^(true|false)$/, `${id} chip ${i} aria-pressed`);
    await page.locator('[data-testid="area-record-more"]').click();
    const leafIds = await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-leaf')));
    for (const leaf of leafIds) {
      const row = page.locator(`[data-leaf="${leaf}"]`);
      const date = (await row.locator('time').innerText()).trim();
      const words = (await row.locator('.ar-record-t').innerText()).trim();
      assert.ok(date && words, `${id} ${leaf} has date and words`);
      const named = page.getByRole('link', { name: date }).and(page.getByRole('link', { name: words })).and(row);
      assert.equal(await named.count(), 1, `${id} ${leaf} link name carries "${date}" and its words`);
    }
    const currentBlock = page.locator('[data-testid="routine-run-current"]');
    const dayText = (await page.locator('[data-testid="routine-run-current-day"]').innerText()).trim();
    assert.ok(dayText.startsWith(L.day), `${id} current-step label text`);
    assert.equal(await page.evaluate(() => { const s = document.querySelector('[data-testid="routine-run-current"]'); return document.getElementById(s.getAttribute('aria-labelledby') ?? '')?.textContent?.trim() ?? ''; }), dayText, `${id} aria-labelledby resolves`);
    assert.equal(await page.getByRole('region', { name: dayText, exact: true }).and(currentBlock).count(), 1, `${id} current step is a named region`);
    const markDone = page.getByRole('button', { name: L.done, exact: true });
    assert.equal(await markDone.and(page.locator('[data-testid="routine-run-current-done"]')).count(), 1, `${id} Mark done named`);
    const switches = page.locator('[data-testid="routine-run-board"] ol').getByRole('switch');
    assert.equal(await switches.count(), await page.locator('[data-testid^="routine-run-step-"]').count(), `${id} list rows are switches`);
    for (let i = 0; i < await switches.count(); i++) assert.match(await switches.nth(i).getAttribute('aria-checked') ?? '', /^(true|false)$/, `${id} switch ${i} aria-checked`);
    // Contrast of the secondary record text and the lane note against their painted background.
    const contrast = await page.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bg = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0) return c; } return [255, 255, 255]; };
      return ['.ar-record-s', '.ar-note'].map((sel) => { const el = document.querySelector(sel); const a = lum(rgb(getComputedStyle(el).color)); const b = lum(bg(el)); return { sel, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) }; });
    });
    for (const c of contrast) assert.ok(c.ratio >= 4.5, `${id} ${c.sel} contrast ${c.ratio.toFixed(2)}:1`);
    contrastSeen[contrast.map((c) => `${c.sel} ${c.ratio.toFixed(2)}:1`).join(', ')] = true;
    // Reflow: no overflow and no clipped text, here and (1440 cell) at 200% zoom = 720 CSS px.
    assert.deepEqual(await clipped(), [], `${id} clipped text`);
    if (cell.w === 1440) {
      await page.setViewportSize({ width: 720, height: 450 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${id} 200% zoom overflow`);
      assert.deepEqual(await clipped(), [], `${id} 200% zoom clipped text`);
      await page.setViewportSize({ width: cell.w, height: cell.h });
    }
    await page.locator('[data-testid="area-record-more"]').click(); // back to the preview
    // Keyboard only. From the section heading, Tab walks All → sub-area chips → records in DOM order.
    await page.locator('#ar-record-h').click(); // sets the sequential-focus start point at the section heading
    const order = await page.evaluate(() => [...document.querySelectorAll('.ar-record-sub, .ar-record-item')].map((e) => e.dataset.leaf ?? e.dataset.sub ?? 'all'));
    const tabbed = [];
    for (let i = 0; i < order.length; i++) { await page.keyboard.press('Tab'); tabbed.push(await page.evaluate(() => { const e = document.activeElement; return e?.dataset.leaf ?? e?.dataset.sub ?? (e?.classList.contains('ar-record-sub') ? 'all' : e?.outerHTML.slice(0, 60)); })); }
    assert.deepEqual(tabbed, order, `${id} keyboard order`);
    // Visible focus on the (keyboard-focused) record link: the app's own ring, not the browser default.
    const ring = (sel) => page.evaluate((s) => { const e = document.querySelector(s); const c = getComputedStyle(e); return { focus: e === document.activeElement && e.matches(':focus-visible'), ring: (!['none', 'auto'].includes(c.outlineStyle) && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none' }; }, sel);
    assert.deepEqual(await ring('.ar-record-item:focus'), { focus: true, ring: true }, `${id} record focus ring`);
    // Enter on a chip filters.
    await page.locator('[data-sub="expressive"]').focus();
    await page.keyboard.press('Enter');
    assert.deepEqual(await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-leaf'))), ['words:a4', 'words:a1'], `${id} Enter filters`);
    assert.equal(await page.locator('[data-sub="expressive"]').getAttribute('aria-pressed'), 'true');
    // B by keyboard: Tab reaches Mark done; Enter (not click) writes; Tab reaches Undo; Enter reverses.
    let hops = 0;
    while (hops++ < 40 && !(await page.evaluate(() => document.activeElement?.dataset.testid === 'routine-run-current-done'))) await page.keyboard.press('Tab');
    assert.ok(hops <= 40, `${id} Tab reaches Mark done`);
    assert.deepEqual(await ring('[data-testid="routine-run-current-done"]'), { focus: true, ring: true }, `${id} Mark done focus ring`);
    const before = await page.evaluate(() => window.writes.length);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.writes.length), before + 1, `${id} Enter writes`);
    await page.evaluate((n) => window.writes[n].resolve(), before);
    await page.locator('[data-testid="routine-run-undo"]').waitFor();
    const undo = page.getByRole('button', { name: L.undo }).and(page.locator('[data-testid="routine-run-undo"]'));
    assert.equal(await undo.count(), 1, `${id} Undo named`);
    // The sequence layout's tick is an icon badge named by aria-label; the older list shows the text.
    const step0 = page.locator('[data-testid="routine-run-step-0"]');
    const firstStep = ((await step0.getAttribute('aria-label')) ?? (await step0.innerText()).replace('check_circle', '')).trim();
    assert.equal(await page.getByRole('button', { name: firstStep }).and(page.locator('[data-testid="routine-run-undo"]')).count(), 1, `${id} Undo names its step`);
    hops = 0;
    while (hops++ < 5 && !(await page.evaluate(() => document.activeElement?.dataset.testid === 'routine-run-undo'))) await page.keyboard.press('Tab');
    assert.ok(hops <= 5, `${id} Tab reaches Undo`);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.writes.length), before + 2, `${id} Enter undoes`);
    await page.evaluate((n) => window.writes[n].resolve(), before + 1);
    await page.waitForFunction(() => document.querySelector('[data-testid="routine-run-step-0"]')?.getAttribute('aria-checked') === 'false');
    await page.screenshot({ path: path.join(output, `${id}.png`), fullPage: true });
    assert.deepEqual(errors, [], `${id} page errors`);
    results.push({ cell: id, ok: true });
    await page.evaluate(() => { window.plan = undefined; });
    await context.close();
  }
} finally { await browser.close(); }
await writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
console.log(`V15 slices A and B: ${results.length} cells passed (${results.map((r) => r.cell).join(', ')}).`);
console.log(`Accessibility: names/roles, keyboard order and Enter, focus rings, reflow (320 px = 640 at 200%; 1440 at 200% = 720 px), contrast ${Object.keys(contrastSeen).join(' | ')}.`);
