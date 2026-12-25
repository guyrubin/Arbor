/** Run from app/. Real React avatar and cover components. Only the account, IO,
 * child records, and the hero-free backdrop are synthetic. No network or writes. */
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(path.resolve('package.json'));
const { build } = require('esbuild');
const { chromium } = require('playwright');
const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { LibraryBookCover } from './src/components/kidmode/LibraryBookCover';
import { HeroAvatar } from './src/components/ui/HeroAvatar';
import { fiveSmoothStones as book } from './src/lib/library/books/fiveSmoothStones';
const pixel = color => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 12;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = color; ctx.fillRect(0,0,12,12);
  return canvas.toDataURL();
};
window.pending = []; window.commits = [];
window.request = (kind,id) => new Promise(resolve => {
  const shade = window.record.shade;
  window.pending.push({kind,id,resolve:async()=>{
    const blob = await (await fetch(pixel(shade))).blob();
    resolve(kind === 'print'?URL.createObjectURL(blob):blob);
  }});
});
const make = (owner,id,shade,file='hero.webp',raw=false) => ({
  owner,id,shade,profile:{id,name:'Synthetic',photoUrl:raw?'https://invalid.example/photo':pixel(shade),avatar:raw?undefined:{source:'descriptor'}},
  doc:{bookId:book.id,sheetId:'same-sheet',setId:'same-set',createdAt:'same-time',sheetManifest:{poses:{[book.cover.hero.pose]:{file}}}}
});
const screens = {
  a:make('one','kid-a','red'), b:make('one','kid-b','lime'), c:make('two','kid-b','blue'),
  revised:make('two','kid-b','yellow','replacement.webp'), out:make('signed-out','kid-b','purple','new.webp',true)
};
window.record = screens.a;
function App(){
 const [current,set] = React.useState(screens.a);
 window.record = current;
 React.useLayoutEffect(()=>{
   window.commits.push({scope:current.shade,hero:document.querySelector('[data-library-book-cover]')?.dataset.coverHero});
 },[current]);
 return <><nav>{Object.keys(screens).map(id=><button key={id} id={id} onClick={()=>set(screens[id])}>{id}</button>)}</nav>
 <div id="hero"><HeroAvatar decorative /></div>
 <div style={{position:'relative',width:120,height:160}}><LibraryBookCover childId={current.id} entry={{book,doc:current.doc}}/></div></>;
}
createRoot(document.getElementById('root')).render(<App/>);`;
const mocks = {
  ArborContext:'export const useArbor=()=>({childProfile:window.record.profile});',
  heroSheetStore:'export const heroSheetOwnerKey=()=>window.record.owner; export const subscribeHeroSheetOwner=()=>()=>{};',
  bookAssets:'export const libraryBookCoverUrl=id=>window.request("print",id);',
  bookAssetStore:'export const fetchBookAsset=id=>window.request("pose",id);',
  planPlateSource:'export const usePlanPlateSrcs=()=>["data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="];',
  ArborMascot:'import React from "react"; export const ArborMascot=()=> <span data-mascot=""/>;',
  i18n:'export const translate=()=>"";'
};
const result = await build({stdin:{contents:fixture,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','import.meta.env':'{}'},plugins:[{name:'synthetic',setup(p){
  p.onResolve({filter:/\/(AuthContext|ArborContext|heroSheetStore|bookAssets|bookAssetStore|planPlateSource|ArborMascot|i18n)$/},a=>({path:a.path.split('/').pop(),namespace:'fake'}));
  p.onLoad({filter:/.*/,namespace:'fake'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:process.cwd()}));
}}]});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for(const lang of ['en','he']){
    const page = await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(12000);
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>{errors.push(r.request().url()); return r.abort();});
    await page.setContent('<html lang="'+lang+'" dir="'+(lang==='he'?'rtl':'ltr')+'"><body><main id="root"></main></body></html>');
    await page.addScriptTag({content:result.outputFiles[0].text});
    const state=()=>page.locator('[data-library-book-cover]').getAttribute('data-cover-hero');
    const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    const tap=async (id,n)=>{
      await page.locator('#'+id).click(); await settle();
      assert.equal(await page.evaluate(()=>window.pending.length),n);
      const commit=await page.evaluate(()=>window.commits.at(-1));
      assert.equal(commit.hero,'none',lang+' '+id+' first layout '+JSON.stringify(commit));
      assert.equal(await state(),'none');
    };
    const resolve=async (idx)=>{await page.evaluate(i=>window.pending[i].resolve(),idx);await settle();};
    const color=async (selector)=>page.locator(selector).evaluate(async img=>{
      await img.decode(); const c=document.createElement('canvas').getContext('2d'); c.drawImage(img,0,0);
      return Array.from(c.getImageData(0,0,1,1).data).slice(0,3);
    });
    await page.waitForFunction(()=>window.pending.length===2);
    await resolve(1);
    assert.deepEqual(await color('[data-cover-own-hero]'),[255,0,0]);
    assert.deepEqual(await color('#hero img'),[255,0,0]);
    await tap('b',4); await resolve(0);
    assert.equal(await state(),'none');
    await resolve(2);
    assert.deepEqual(await color('[data-cover-hero="own-print"]'),[0,255,0]);
    assert.deepEqual(await color('#hero img'),[0,255,0]);
    await tap('c',6); await resolve(3); assert.equal(await state(),'none');
    await resolve(5); assert.deepEqual(await color('[data-cover-own-hero]'),[0,0,255]);
    await tap('revised',8);
    await resolve(4); assert.equal(await state(),'none');
    await resolve(7); assert.deepEqual(await color('[data-cover-own-hero]'),[255,255,0]);
    await tap('out',8); await resolve(6);
    assert.equal(await state(),'none'); assert.equal(await page.locator('#hero img').count(),0);
    assert.equal(await page.locator('#hero [data-mascot]').count(),1);
    assert.deepEqual(errors,[]);
    console.log(lang, JSON.stringify(await page.evaluate(()=>window.commits)));
    await page.close();
  }
} finally { await browser.close(); }
