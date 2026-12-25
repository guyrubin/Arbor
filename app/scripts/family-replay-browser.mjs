/** Real components, synthetic profiles, session storage and offline audio. Run from app/. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const stubs = {
  ArborContext: 'export const useArbor=()=>({childProfile:{id:"same",name:"Example",age:4,gender:"boy",languages:["English"]}})',
  LanguageContext: 'export const useLanguage=()=>({uiLang:window.lang,t:k=>k})',
  kidAudio: 'export const kidAudioAllowed=()=>false,kidAudioContext=()=>null,kidSfx=()=>{},kidSay=()=>0,useKidReadAloudMuted=()=>false,onKidHush=()=>()=>{},kidHush=()=>{}',
  kidMusic: 'export const kidMusicPlay=()=>{},kidMusicStop=()=>{}',
};
const result = await build({
  stdin:{ resolveDir:process.cwd(), loader:'tsx', contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import Stage from './src/components/kidmode/studioV2/studio3/StoryStage';
    import {DepartureCheck} from './src/components/familyPlan/DepartureCheck';
    const root=createRoot(document.getElementById('root'));
    window.mount=owner=>root.render(<div key={owner} data-owner={owner}>
      <Stage ownerUid={owner} onActivity={()=>{}}/>
      <DepartureCheck lang={window.lang} ask={s=>window.draft=s}/>
    </div>);
    window.mount('first');
  ` },
  bundle:true, loader:{'.css':'empty'}, write:false, jsx:'automatic', define:{'import.meta.env':'{}'},
  plugins:[{ name:'boundaries', setup(b){
    b.onResolve({filter:/\/(ArborContext|LanguageContext|kidAudio|kidMusic)$/},a=>({path:a.path.split('/').pop(),namespace:'stub'}));
    b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path]}));
  }}],
});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for (const lang of ['en','he']) {
    const page=await browser.newPage({viewport:{width:390,height:840},hasTouch:true});
    page.on('pageerror',e=>console.error(e.message));
    await page.route('**/*',r=>r.request().resourceType()==='document'
      ?r.fulfill({contentType:'text/html',body:'<html dir="'+(lang==='he'?'rtl':'ltr')+'"><body><div id="root"></div></body></html>'}):r.abort());
    await page.goto('https://example.test/');
    await page.evaluate(l=>window.lang=l,lang);
    await page.addScriptTag({content:result.outputFiles[0].text});
    page.setDefaultTimeout(15000);
    const actors=page.locator('.s3-stage__actor');
    const place=async()=>{
      await page.locator('[data-stage-tray]').first().tap();
      await page.locator('[data-stage-spot]').first().tap();
      await actors.first().waitFor({state:'attached'});
    };
    await place();
    await page.locator('[data-stage-undo]').tap();
    assert.equal(await actors.count(),0);
    await place();
    for(const owner of ['second','first']){
      await page.evaluate(o=>window.mount(o),owner);
      await page.locator('[data-owner="'+owner+'"]').waitFor();
      assert.equal(await actors.count(),owner==='first'?1:0);
    }
    const check=page.getByTestId('departure-check');
    await check.locator('summary').tap();
    for (const [i,v] of ['8','6','1','3'].entries()) await check.locator('input').nth(i).fill(v);
    assert.match(await check.getByRole('status').innerText(),/2/);
    await check.locator('input').first().fill('10');
    assert.match(await check.getByRole('status').innerText(),/exactly|בדיוק/);
    await check.locator('button').first().tap();
    await check.locator('button').first().tap();
    assert.match(await page.evaluate(()=>window.draft),/unfinished|יצירה/);
    const choose = check.getByRole('combobox').first();
    await choose.selectOption("2");
    await check.locator('input').fill("1");
    assert.match(await check.getByRole('status').innerText(),/spare · 2|שיישארו · 2/);
    const answers=check.getByTestId("departure-results");
    await answers.locator("summary").tap();
    const left=answers.locator("select").first();
    const safe=answers.locator("select").last();
    await left.selectOption("1");
    await safe.selectOption("2");
    await check.locator('button').first().tap();
    const draft=await page.evaluate(()=>window.draft);
    assert.equal(draft,await check.getByTestId('departure-draft').textContent());
    assert.match(draft,lang==='he'?/יצאנו בזמן\? כן\. היצירה נשארה שלמה\? לא\./:/leave on time\? Yes\. Did the creation stay intact\? No\./);
    const review=check.getByTestId("departure-review");
    assert.match(await review.innerText(),/Keep the departure time|נשמור על שעת היציאה/);
    await safe.selectOption("3");
    assert.equal(await review.textContent(),"");
    assert.equal(await left.inputValue(),"1");
    assert.equal(await page.evaluate(()=>window.draft),draft);
    await check.locator('button').nth(1).tap();
    await check.locator('input').first().fill("7");
    await check.locator('button').first().tap();
    assert.equal(await choose.inputValue(),"2");
    assert.equal(await check.locator('input').inputValue(),"1");
    assert.match(await check.getByRole('status').innerText(),/short · 1|חסרות · 1/);
    await answers.locator("summary").tap();
    assert.equal(await left.inputValue(),"0");
    assert.equal(await safe.inputValue(),"0");
    await choose.selectOption("1");
    assert.equal(await check.locator('input').inputValue(),"");
    await check.locator('button').last().tap();
    assert.deepEqual(await check.locator('input').evaluateAll(xs=>xs.map(x=>x.value)),["","","",""]);
    await page.close();
    console.log(lang,'place, undo, switch, restore, revise timing, compare options, correct outcomes, preview draft and reset passed');
  }
} finally { await browser.close(); }
