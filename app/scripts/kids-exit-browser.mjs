/** Real parent gate, real translations/CSS, synthetic Kids stacking surfaces, plus the real
 * Kids Studio 3.0 rooms (all five), Chaos Garage and the garage run inside the overlay's
 * header/content stacking (KS3 Stream B). No auth, child records, network, audio, or model calls. */
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { DEVICE_VIEWPORTS } from './capture/release-config.mjs';
const output = path.resolve('output/kids-exit');
await mkdir(output, { recursive: true });
const fixture = `
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {HoldExitButton} from './src/components/kidmode/HoldExitButton';
import {commerceAllowed,saveParentPin} from './src/components/kidmode/parentGate';
import Studio3Room from './src/components/kidmode/studioV2/studio3/Studio3Room';
import ChaosGarage from './src/components/kidmode/studioV2/studio3/ChaosGarage';
if(window.fixture.pin)saveParentPin('4826');
/* The overlay's stacking for a 3.0 room or the garage: the bar (relative, z 1) above a content area (relative, z 1). */
function Studio3Surface({onExit}){const f=window.fixture;return <><header style={{position:'relative',zIndex:1}}><HoldExitButton onExit={onExit}/></header>
 <div style={{position:'relative',zIndex:1,flex:1,overflowY:'auto',minHeight:0}}>{f.surface==='room'?<Studio3Room room={f.room} onActivity={()=>{}} onGarage={()=>{}} onBooks={()=>{}}/>:<ChaosGarage onBack={()=>{}}/>}</div></>;}
function App(){const [open,setOpen]=useState(true);return open?<main className="arbor-play" data-kid-mode-layer="true" style={{position:'fixed',inset:0,transform:'scale(1)',display:'flex',flexDirection:'column',overflow:'hidden'}}>
 {window.fixture.surface?<Studio3Surface onExit={()=>setOpen(false)}/>:window.fixture.home?<section className="studio-v2 studio-v2--home"><header className="studio-v2__header"><HoldExitButton onExit={()=>setOpen(false)}/></header><div className="studio-v2__quest">Synthetic play surface</div></section>:<><header style={{position:'relative',zIndex:1}}><HoldExitButton onExit={()=>setOpen(false)}/></header><section style={{position:'relative',zIndex:1,flex:1,background:'white'}}>Synthetic play surface</section></>}
 </main>:<output id="parent" data-commerce={commerceAllowed()}>Parent</output>;}
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);`;
async function bundle(negative) {
  const result = await build({stdin:{contents:fixture,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',define:{'process.env.NODE_ENV':'"development"','import.meta.env':'{}'},plugins:[{name:'exit-fixture',setup(plugin){
    plugin.onResolve({filter:/\/LanguageContext$/},()=>({path:'language',namespace:'exit-fixture'}));
    plugin.onResolve({filter:/\/ArborContext$/},()=>({path:'arbor',namespace:'exit-fixture'}));
    // Stream G: a room reads the child's souvenirs (its "Kept" marks) through the sandbox collection.
    plugin.onResolve({filter:/\/AuthContext$/},()=>({path:'auth',namespace:'exit-fixture'}));
    plugin.onResolve({filter:/\.css$/},()=>({path:'css',namespace:'exit-fixture'}));
    const stubs={language:`import {translate} from './src/lib/i18n';export const useLanguage=()=>({uiLang:window.fixture.lang,t:(k,v)=>translate(window.fixture.lang,k,v)});`,
      // A synthetic six-year-old, so every room object and all three garage add-ons are drawn.
      arbor:`export const useArbor=()=>({childProfile:{id:'synthetic-exit-child',name:'Synthetic',age:6,ageMonths:74,ageMonthsAsOf:new Date().toISOString().slice(0,10)}});export const useArborOptional=useArbor;`,
      auth:`export const useAuth=()=>({user:{uid:'local-sandbox'},loading:false});`,
      css:''};
    plugin.onLoad({filter:/.*/,namespace:'exit-fixture'},args=>({contents:stubs[args.path],loader:'ts',resolveDir:process.cwd()}));
    if(negative)plugin.onLoad({filter:/HoldExitButton\.tsx$/},async args=>({contents:(await readFile(args.path,'utf8')).replace(/portalRoot=\{[^\n]+\}/,'portalRoot={undefined}'),loader:'tsx'}));
  }}]}); return result.outputFiles[0].text;
}
const [fixed, before, studioBaseCss, studioCss, studio3Css] = await Promise.all([bundle(false),bundle(true),readFile('src/components/kidmode/studioV2/studioBase.css','utf8'),readFile('src/components/kidmode/studioV2/studioV2.css','utf8'),readFile('src/components/kidmode/studioV2/studio3/studio3.css','utf8')]);
/* The shared shell (studioBase.css, KS3-I C1) first, then the 2.0 home rules, then 3.0: the order the app loads them. */
const css = studioBaseCss.replace(/^@import[^;]+;/gm,'') + studioCss.replace(/^@import[^;]+;/gm,'') + studio3Css.replace(/^@import[^;]+;/gm,'');
const STUDIO3_SURFACES = [...['toybox','story','sound','trail','cozy'].map(room=>({surface:'room',room})),{surface:'garage'},{surface:'run'}];
const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];
try {
 for(const cell of DEVICE_VIEWPORTS) {
  const context=await browser.newContext({viewport:{width:cell.w,height:cell.h},reducedMotion:'reduce'}); await context.addInitScript(() => { try { localStorage.setItem('arbor.flags.studio3', '0'); } catch {} }); /* Studio 3.0 is on by default (Guy, 2 Dec); these checks pin the legacy home they were written for */
  await context.route('**/*',r=>r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Exercise the real wall-clock timer without sleeping three seconds per cell.
  await page.clock.install();
  const mount=async({negative=false,home=false,pin=false,surface=null,room=null}={})=>{
   await page.goto('about:blank');await page.setContent('<div id="root"></div>');
   await page.addStyleTag({content:css+'body{margin:0} :root{--arbor-paper:#fff;--arbor-paper-elevated:#fff;--arbor-ink:#14225a;--arbor-muted:#475569;--arbor-clay:#1558c0;--arbor-on-accent:#fff;--arbor-rule:#ddd;--arbor-rule-strong:#ccc;--t-lg:20px;--t-xl:24px;--t-sm:14px;--t-xs:12px;--r:12px}'});
   await page.evaluate(opts=>{const storage=()=>{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};Object.defineProperty(window,'localStorage',{value:storage(),configurable:true});Object.defineProperty(window,'sessionStorage',{value:storage(),configurable:true});window.fixture=opts;document.documentElement.dir=opts.lang==='he'?'rtl':'ltr';},{home,pin,surface,room,lang:cell.lang});
   await page.addScriptTag({content:negative?before:fixed});
  };
  const hold=async()=>{const b=await page.locator('main header button').first().boundingBox();assert.ok(b);await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.clock.fastForward(3100);await page.mouse.up();await page.locator('[role="dialog"]').waitFor();};
  const reachable=()=>page.locator('[role="dialog"] input').evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el;});
  await mount({negative:true});await hold();assert.equal(await reachable(),false,'negative control reproduces content covering the inline gate');
  for(const home of [false,true])for(const pin of [false,true]) {
   await mount({home,pin});await hold();assert.equal(await reachable(),true,'answer field must receive real pointer input');
   assert.equal(await page.locator('main > [data-kid-parent-gate]').count(),1,'portal remains INSIDE the locked Kids layer');
   const dialog=page.locator('[role="dialog"]'),input=dialog.locator('input');
   await input.fill('0');await dialog.locator('button[type="submit"]').click();assert.equal(await page.locator('#parent').count(),0,'wrong answer cannot exit');
   const answer=pin?'4826':String((await dialog.locator('[dir="ltr"] > span').textContent()).match(/\d+/g).map(Number).reduce((a,b)=>a+b,0));
   await input.fill(answer);await dialog.locator('button[type="submit"]').click();await page.locator('#parent').waitFor();
   assert.equal(await page.locator('#parent').getAttribute('data-commerce'),String(pin),'math exit retains commerce restriction');
   results.push({viewport:cell.id,home,pin,passed:true});
  }
  for(const target of STUDIO3_SURFACES) {
   await mount(target);
   if(target.surface==='room')await page.locator(`[data-studio3-room="${target.room}"]`).waitFor();
   else await page.locator('[data-studio3-garage]').waitFor();
   if(target.surface==='run'){await page.locator('[data-studio3-test]').click();await page.locator('[data-studio3-go]').click();await page.locator('[data-studio3-run]').waitFor();}
   await hold();assert.equal(await reachable(),true,`${target.room??target.surface}: answer field must receive real pointer input`);
   assert.equal(await page.locator('main > [data-kid-parent-gate]').count(),1,'portal remains INSIDE the locked Kids layer');
   const dialog=page.locator('[role="dialog"]'),input=dialog.locator('input');
   const answer=String((await dialog.locator('[dir="ltr"] > span').textContent()).match(/\d+/g).map(Number).reduce((a,b)=>a+b,0));
   await input.fill(answer);await dialog.locator('button[type="submit"]').click();await page.locator('#parent').waitFor();
   results.push({viewport:cell.id,surface:target.room?`room:${target.room}`:target.surface,pin:false,passed:true});
  }
  await mount();await hold();await page.locator('[role="dialog"] > button').click();assert.equal(await page.locator('#parent').count(),0);assert.equal(await page.locator('[role="dialog"]').count(),0,'dismiss stays in Kids');
  await hold();await page.screenshot({path:path.join(output,cell.id+'.png')});assert.deepEqual(errors,[]);
  await context.close();
 }
 await writeFile(path.join(output,'results.json'),JSON.stringify({passed:true,scope:'synthetic stacking surfaces and the real Kids Studio 3.0 rooms, garage and garage run; actual gate and translations; no physical-device/auth proof',negativeControl:'inline gate obscured by later content at same stacking level',results},null,2));
 console.log('Kids exit: '+results.length+' successful EN/HE viewport/surface/verification cases; negative controls and dismissal passed.');
}finally{await browser.close();}
