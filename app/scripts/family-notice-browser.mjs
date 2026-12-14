/**
 * Run from app with node scripts/family-notice-browser.mjs. Synthetic, offline,
 * post-extraction test. The sheets, plan hook and sandbox persistence are real.
 * The server, account, analytics, photo picker and surrounding shell are stubs.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
import { RELEASE_VIEWPORTS } from "./capture/release-config.mjs";

const fixture = `
import React from "react";
import { createRoot } from "react-dom/client";
import { ReviewSheet, AddDateSheet } from "./src/components/familyPlan/ReviewSheet";
import { HeldChangeCard } from "./src/components/familyPlan/PlanChange";
import { familyPlanCopy } from "./src/components/familyPlan/familyPlanCopy";
import { useFamilyPlan } from "./src/hooks/useFamilyPlan";
import { createDate, askAdult, answerRequest } from "./src/lib/familyPlan/model";
import { accountHomeKey, HOUSEHOLD_PLAN_COLLECTION } from "./src/lib/scopeHomes";

const {lang, mode, seed, items} = window.test;
const c = familyPlanCopy[lang];
const adult = {uid:"second", role:"co_parent", email:"second@example.test"};
const key = accountHomeKey(HOUSEHOLD_PLAN_COLLECTION);
const at = new Date().toISOString();
if (seed) {
  const saved = seed.map((row,i) => {
    const d = createDate({...row, childIds:["fixture"], id:"row-"+i, origin:row.sourceLine ? "message" : "manual"}, "local-sandbox", at);
    if (i) return d;
    const asked = askAdult(d,"local-sandbox",adult,"",at);
    return answerRequest(asked, adult, "yes", asked.version, at).item;
  });
  localStorage.setItem(key,JSON.stringify(saved));
}
window.reply = (version) => answerRequest(window.plan.find(d=>d.id==="row-0"),adult,"yes",version,at);
function App() {
  const plan = useFamilyPlan("fixture");
  const [open,setOpen] = React.useState(true);
  if (!plan.loaded) return null;
  window.plan = plan.all;
  const props = {plan,open,lang,c,onClose:()=>setOpen(false)};
  if (!open || mode === "inspect") return <output data-testid="saved">{plan.all.length}</output>;
  if (mode === "held") {
    const item = plan.all.find(d=>d.pendingChange);
    return item ? <HeldChangeCard item={item} plan={plan} lang={lang} c={c} onAsk={()=>{}}/>
      : <output data-testid="saved">{plan.all.length}</output>;
  }
  if (mode === "manual") return <AddDateSheet {...props} />;
  return <ReviewSheet {...props} intakeCurrent={()=>true} inline inbound={{text:items.map(x=>x.sourceLine).join("\\n"),at:1,via:"share"}} onSafety={()=>{}}/>;
}
createRoot(document.getElementById("root")).render(<App/>);
`;

const mocks = {
  api: `export class PaywallError extends Error { feature="trial_ended" }
    export class ApiError extends Error { status=429 }
    export class EscalationRequiredError extends Error {}
    export const api={extractFamilyPlan:async()=>{
      if(window.test.mode==="ended") throw new PaywallError();
      if(window.test.mode==="quota") throw new ApiError();
      return {lineCount:window.test.items.length,items:window.test.items};
    }};`,
  firebase: "export const db=null, firebaseEnabled=false;",
  AuthContext: "export const useAuth=()=>({user:null});",
  ProfileContext: "const profiles=[{id:'fixture',name:'Avery'}];export const useProfileOptional=()=>({profiles});",
  analytics: "export const track=()=>{};",
  arborEvents: "export const trackPlanDateCovered=()=>{};",
  FpDialog: "export const FpDialog=({open,children})=>open?children:null;",
  Icon: "export const Icon=()=>null;",
  primitives: "export const Token=({children})=>children, PencilChip=Token;",
  AiDisclosureLine: "export default ()=>null;",
  UrgentSupport: "export const UrgentSupport=()=>null;",
  NotePhotoButton: "export const NotePhotoButton=()=>null,readTextCut=()=>false,withReadText=()=>'';",
  FamilyInbox: "export const MessagePane=()=>null;",
};
const bundle = await build({
  stdin: {contents:fixture, resolveDir:process.cwd(),loader:"tsx"},
  outfile:"fixture.js", charset:"ascii", minify:true, bundle:true, write:false, platform:"browser", format:"iife",
  define: {"process.env.NODE_ENV":'"production"', "import.meta.env":"{}"},
  plugins:[{name:"offline",setup(b){
    b.onResolve({filter:/^\./}, a=>{
      const name=a.path.split("/").pop().replace(/\.js$/,"");
      if (Object.hasOwn(mocks,name)) return {path:name,namespace:"fixture"};
    });
    b.onLoad({filter:/.*/,namespace:"fixture"},a=>({contents:mocks[a.path],loader:"tsx"}));
  }}],
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for (const {id,lang,w,h} of RELEASE_VIEWPORTS) {
    const page = await browser.newPage({viewport:{width:w,height:h}});
    const errors = [];
    page.on("pageerror", e=>{errors.push(e.message); console.error(e.message);});
    page.setDefaultTimeout(20000);
    const he = lang === "he";
    await page.route("**/*",route=>route.request().isNavigationRequest()
      ? route.fulfill({contentType:"text/html; charset=utf-8",body:'<html lang="'+lang+'" dir="'+(he?"rtl":"ltr")+'"><main id="root"></main></html>'})
      : route.abort());
    await page.route("https://arbor.test/fixture.js",route=>route.fulfill({
      contentType:"application/javascript; charset=utf-8",body:Buffer.from(bundle.outputFiles[0].contents),
    }));
    const date="2030-05-06", time="15:00";
    const title=he?"איסוף כיתה ב׳":"Class B pickup";
    const north=he?"שער צפון":"North gate", south=he?"שער דרום":"South gate";
    const slip=he?"אישור הורים":"Permission slip";
    const initial={date,time,title,kind:"event",sourceLine:title+" "+north,prep:[slip]};
    const task={date,kind:"deadline",title:slip};
    const incoming={...initial,sourceLine:title+" "+south};
    const open=async(mode,seed,rows=[incoming])=>{
      const items=rows.map(({prep,...r},i)=>({...r,id:"draft"+i,quote:r.title,line:i+1}));
      await page.goto("https://arbor.test/");
      await page.evaluate(t=>{window.test=t;},{lang,mode,seed,items});
      await page.addScriptTag({url:"https://arbor.test/fixture.js"});
      await page.waitForFunction(()=>!!window.plan);
      if (["import","ended","quota"].includes(mode)) {
        await page.getByRole("button",{name:he?"מציאת התאריכים":"Find the dates",exact:true}).click();
        if (mode === "import") {
          const row = page.getByTestId("family-review-row").first();
          await row.waitFor();
          const select = row.getByRole("checkbox");
          if (await select.count()) await select.click(); // a change replaces the checkbox with its comparison
        }
      }
    };
    const byId = code=>page.getByTestId("family-review-"+code);
    const done = page.locator(".fp-actions button.primary.grow:not(.sm)");
    const reload = async n=>{
      await page.getByTestId("saved").waitFor();
      await open("inspect");
      await page.waitForFunction(n=>window.plan.length===n,n);
      return page.evaluate(()=>window.plan);
    };
    const fill=async label=>{
      await page.locator('input[type=date]').fill(date);
      await page.locator('input[type=time]').fill(time);
      await page.locator('input[id$="-t"]').fill(label);
    };

    await open("import",[initial,task]);
    const evidence = await byId("change").innerText();
    assert.ok(evidence.includes(north) && evidence.includes(south));
    assert.ok(await done.isDisabled());
    await byId("keep-both").click();
    await done.click();
    let rows = await reload(3);
    assert.deepEqual(rows.filter(d=>d.title===title).map(d=>d.sourceLine).sort(),[initial.sourceLine,incoming.sourceLine].sort());
    await open("import");
    await byId("row").waitFor();
    assert.equal(await byId("change").count(),0);
    assert.ok(await done.isDisabled());
    assert.equal(await page.evaluate(()=>window.plan.length),3);

    await open("import",[initial,task]);
    await byId("apply").click();
    await done.click();
    rows = await reload(2);
    const revised=rows.find(d=>d.id==="row-0");
    assert.equal(revised.sourceLine,incoming.sourceLine);
    assert.equal(revised.time,time);
    assert.equal(revised.prep[0].text,slip);
    assert.equal(rows.find(d=>d.id==="row-1").status,"open");
    assert.equal(revised.holder,null);
    assert.equal(revised.request.status,"asked");
    assert.equal(revised.request.forVersion,revised.version);
    assert.equal(await page.evaluate(v=>window.reply(v-1).error,revised.version),"date_changed");
    assert.equal(await page.evaluate(v=>window.reply(v).item.holder.uid,revised.version),"second");

    // A held change can be kept alongside a third, genuinely separate occurrence.
    await open("import",[initial,task,{...initial,time:"14:00"}]);
    await byId("change").getByRole("button",{name:he?"לבדוק אחר כך":"Review it later"}).click();
    await done.click();
    rows = await reload(3);
    assert.equal(rows.find(d=>d.id==="row-0").pendingChange.sourceLine,incoming.sourceLine);
    await open("held");
    await page.getByRole("button",{name:he?"לשמור את שני התאריכים":"Keep both dates"}).click();
    rows = await reload(4);
    assert.equal(rows.filter(d=>d.sourceLine===incoming.sourceLine).length,1);
    assert.ok(!rows.some(d=>d.pendingChange));

    const original={date,time,kind:"event",title:title+" "+north};
    for (const both of [true,false]) {
      await open("manual",[original,task]);
      await fill(title+" "+south);
      await byId(both?"keep-both":"apply").click();
      rows = await reload(both?3:2);
      assert.ok(rows.some(d=>d.title===title+" "+south));
      const saved=rows.find(d=>d.id==="row-0");
      assert.equal(saved.request.status,both?"accepted":"asked");
      assert.equal(saved.title,both?original.title:title+" "+south);
    }
    await open("manual");
    await fill(title+" "+south);
    assert.ok(await done.isDisabled());

    for (const mode of ["ended","quota"]) {
      await open(mode);
      const message = await page.getByRole("alert").innerText();
      assert.match(message,mode==="ended"?/trial has ended|תקופת הניסיון הסתיימה/:/try again later|נסו שוב מאוחר יותר/);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",id,"review, keep both immediately and after holding, correction, reload, duplicate, fresh acceptance, trial vs quota");
    await page.close();
  }
} finally { await browser.close(); }
