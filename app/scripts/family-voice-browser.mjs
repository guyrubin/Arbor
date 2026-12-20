/** H05/H26. From app/, node scripts/family-voice-browser.mjs. Synthetic speech
 * and API only. Render the real #/family-plan Inbox, sheet, receipt, household
 * hook and sandbox store. Route-level redaction is tested separately. */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
import { RELEASE_VIEWPORTS } from "./capture/release-config.mjs";

const fixture = `
import React from "react";
import { createRoot } from "react-dom/client";
import "./src/design/ds.css";
import KeepInboundGate from "./src/components/keep/KeepInboundGate";
import { installKeepInbound, handleInboundUrl } from "./src/lib/keepInbound";
import { bindPhoneSettingsAccount, setPhoneSetting } from "./src/lib/phoneSettings";
import { setKidModeActive } from "./src/lib/kidModeGate";
import FamilyPlanView from "./src/components/familyPlan/FamilyPlanView";
import { accountHomeKey, HOUSEHOLD_PLAN_COLLECTION } from "./src/lib/scopeHomes";
import { familyPlanCopy } from "./src/components/familyPlan/familyPlanCopy";
import { voiceCopy } from "./src/components/familyPlan/VoiceNote";
const root = createRoot(document.getElementById("root"));
const c = familyPlanCopy[document.documentElement.lang];
bindPhoneSettingsAccount("local-sandbox");
installKeepInbound();
window.share = text => handleInboundUrl("arbor://keep?text="+encodeURIComponent(text));
window.kid = setKidModeActive;
window.sharing = on => setPhoneSetting("share", {on});
window.copy = {shared:c.mediumShared, pastedEmail:c.mediumEmail, offline:c.reviewOffline,
  nothing:c.reviewNothing, read:c.reviewRead, keep:c.reviewKeepN(1), medium:c.mediumVoice,
  ...voiceCopy[document.documentElement.lang]};
window.readPlan = () => JSON.parse(localStorage.getItem(accountHomeKey(HOUSEHOLD_PLAN_COLLECTION)) || "[]");
window.draw = () => root.render(<><KeepInboundGate /><FamilyPlanView /></>);
window.draw();
`;
const mocks = {
  firebase: "export const db=null, firebaseEnabled=false;",
  AuthContext: "export const useAuth=()=>({user:{uid:'local-sandbox'}});",
  KeepHeardSheet: "export const KeepHeardSheet=()=>null;",
  ArborContext: "export const useArbor=()=>({childProfile:window.kids[0]});",
  ProfileContext: `export const useProfileOptional=()=>({profiles:window.kids,
    profilesProvisional:!window.admitted, isCurrentSession:()=>window.admitted});`,
  LanguageContext: "export const useLanguage=()=>({uiLang:document.documentElement.lang,t:key=>key});",
  analytics: "export const track=(...args)=>window.events.push(args);",
  arborEvents: "export const trackPlanDateCovered=()=>{};",
  useVisitPlanSync: "export const useVisitPlanSync=()=>{};",
  VisitPlanSource: "export default ()=>null;",
  PhoneAlertsStatus: "export const PhoneAlertsStatus=()=>null;",
  NotePhotoButton: "export const NotePhotoButton=()=>null,readTextCut=()=>false,withReadText=()=>'';",
  UrgentSupport: "export const UrgentSupport=()=>null;",
  i18n: "export const isolate=s=>s; export const translate=(_,key)=>key;",
};
const bundle = await build({
  stdin: {contents:fixture,resolveDir:process.cwd(),loader:"tsx"},
  outfile:"fixture.js", minify:true, bundle:true, write:false, platform:"browser", format:"iife", jsx:"automatic",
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
    const he = lang === "he";
    const page = await browser.newPage({viewport:{width:w,height:h}, hasTouch:w<600, reducedMotion:"reduce"});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror",e=>{ errors.push(e.message); console.error(e.message); });
    await page.route("**/*",route=>route.request().isNavigationRequest()
      ? route.fulfill({contentType:"text/html; charset=utf-8",body:'<html lang="'+lang+'" dir="'+(he?"rtl":"ltr")+'"><style>*{box-sizing:border-box}.msr{font-size:0!important}</style><main id="root"></main></html>'})
      : route.abort());
    // Exercise the real API client. The only reachable network route is this fixture.
    await page.route("**/api/family-plan/extract",async route=>{
      const input = route.request().postDataJSON();
      const {titles,fail,empty} = await page.evaluate(input=>{
        window.reads.push(input);
        return {titles:window.titles,fail:window.fail,empty:window.empty};
      },input);
      const lines = input.text.split("\n");
      await route.fulfill({status:fail?500:200, json:fail ? {error:"fixture"} : {
        lineCount:lines.length,items:empty ? [] : lines.slice(0,2).map((sourceLine,n)=>({
          id:"r"+n,line:n+1,sourceLine,quote:"",title:titles[n],
          kind:"event",date:"2030-05-0"+(6+n),time:"09:00",
        })),
      }});
    });
    await page.addInitScript(he=>{
      window.kids = [{id:"a",name:he?"נועה":"Maya"},{id:"b",name:he?"תמר":"Lior"}];
      window.titles = he ? ["טיול כיתתי", "אספה"] : ["Class trip", "Assembly"];
      window.reads=[]; window.events=[]; window.starts=[]; window.admitted=false;
      window.SpeechRecognition = class {
        constructor(){ if (!window.noLocal) this.processLocally=false; }
        start(){
          window.mic=this;
          window.starts.push([this.processLocally,this.lang]);
          if(window.denied) this.onerror({error:"not-allowed"});
          else this.onstart();
        }
        say(transcript){this.onresult({results:[{isFinal:true,0:{transcript}}]});}
        abort(){ this.aborted=true; this.onend(); }
        stop(){ this.onend(); }
      };
    }, he);
    async function load() {
      await page.goto("https://arbor.test/#/family-plan?view=inbox");
      for (const file of bundle.outputFiles) {
        if(file.path.endsWith(".css")) await page.addStyleTag({content:file.text});
        else await page.addScriptTag({content:file.text});
      }
      await page.getByTestId("family-plan").waitFor();
    }
    await load();
    const c = await page.evaluate(()=>window.copy);
    const button = name=>page.getByRole("button",{name,exact:true});
    const voice = page.getByTestId("family-voice-open");
    const field = page.locator("#fp-message");
    const plan = ()=>page.evaluate(()=>window.readPlan());
    const admit = value=>page.evaluate(v=>{ window.admitted=v; window.draw(); },value);
    await page.locator('[data-primary-move="family-plan-add-message"]').click();
    await field.waitFor();
    assert.equal(await voice.count(),0);
    await admit(true);
    await voice.click();
    assert.deepEqual(await page.evaluate(()=>window.starts),[]);
    assert.equal(await button(c.start).evaluate(b=>document.activeElement===b),true);
    assert.ok((await button(c.start).boundingBox()).height >= 44);
    await page.evaluate(()=>{window.noLocal=true;});
    await button(c.start).press("Enter");
    await page.getByText(c.unavailable,{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.starts),[]);
    await page.evaluate(()=>{window.noLocal=false;window.denied=true;});
    await button(c.start).click();
    await page.getByText(c.denied,{exact:true}).waitFor();
    await page.evaluate(()=>{window.denied=false;});
    await button(c.start).click();
    await page.evaluate(()=>window.mic.say("background"));
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    await field.waitFor();
    assert.ok(await page.evaluate(()=>window.mic.aborted));
    await voice.click();
    await button(c.start).click();
    await page.evaluate(()=>window.mic.say("discard me"));
    await button(c.cancel).click();
    await page.evaluate(()=>{window.mic.say("late");window.mic.onend();});
    assert.equal(await field.inputValue(),"");
    assert.ok(await page.evaluate(()=>window.mic.aborted));
    await voice.click();
    await button(c.start).click();
    await admit(false);
    await field.waitFor();
    assert.ok(await page.evaluate(()=>window.mic.aborted));
    await admit(true);
    await voice.click();
    await button(c.start).click();
    await page.getByRole("status").filter({hasText:c.recording}).waitFor();
    await page.getByTestId("recording-line").waitFor();
    assert.equal(await page.getByTestId("recording-line-time").getAttribute("aria-hidden"),"true");
    await page.evaluate(()=>window.mic.say("temporary"));
    await button(c.stop).click();
    assert.equal(await field.inputValue(),"temporary");
    assert.deepEqual(await page.evaluate(()=>window.reads),[]);
    assert.ok(await page.evaluate(lang=>window.starts.every(([local,l])=>local && l===lang),he?"he-IL":"en-US"));
    await field.clear();
    assert.ok(await button(c.read).isDisabled());
    await field.fill("z".repeat(401));
    assert.ok(await button(c.read).isDisabled());
    assert.equal(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),true);
    assert.equal(await page.locator("html").getAttribute("dir"), he ? "rtl" : "ltr");
    const source = he ? "נועה ותמר בטיול ביום שישי" : "Maya and Lior on the class trip Friday";
    await field.fill(source+"\nUNSELECTED");
    await page.context().setOffline(true);
    await button(c.read).click();
    await page.getByText(c.offline,{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.reads),[]);
    await page.context().setOffline(false);
    await page.evaluate(()=>{window.fail=true;});
    await button(c.read).click();
    await page.locator(".fp-err").waitFor();
    assert.equal(await field.inputValue(),source+"\nUNSELECTED");
    await page.evaluate(()=>{window.fail=false;window.empty=true;});
    await button(c.read).click();
    await page.getByText(c.nothing,{exact:true}).waitFor();
    await button(c.edit).click();
    assert.equal(await field.inputValue(),source+"\nUNSELECTED");
    await page.evaluate(()=>{window.empty=false;});
    await button(c.read).click();
    const rows = page.getByTestId("family-review-row");
    await rows.first().waitFor();
    const request = await page.evaluate(()=>window.reads.at(-1));
    assert.equal(request.childName,he?"נועה":"Maya");
    assert.deepEqual(request.otherChildNames,[he?"תמר":"Lior"]);
    assert.deepEqual(Object.keys(request).sort(),["childName","language","otherChildNames","text","today"]);
    assert.equal(await rows.count(),2);
    assert.equal(await rows.locator("input:checked").count(),0);
    assert.equal(await rows.first().getByRole("checkbox").getAttribute("aria-label") !== null,true);
    await button(c.edit).click();
    await button(c.read).click();
    await rows.first().locator(".fw-open").click();
    const edited = he ? "טיול למוזיאון" : "Museum trip";
    await page.locator('input[id$="-t"]').fill(edited);
    const selected = page.locator("article.fp-row").getByRole("checkbox");
    assert.equal(await selected.isChecked(),false);
    await selected.press("Space");
    assert.deepEqual(await plan(),[]);
    await button(c.keep).click();
    const kept = page.getByTestId("family-inbox-source").filter({hasText:c.medium});
    await kept.waitFor();
    assert.equal((await plan()).length,1);
    assert.equal((await plan())[0].title,edited);
    assert.equal((await plan())[0].sourceLine,source);
    assert.match((await plan())[0].messageId,/^voice-/);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,window.events])),/temporary|UNSELECTED|discard me/);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(window.events)),/Maya|Lior|נועה|תמר/);
    const undo = async ()=>{
      await page.getByTestId("family-plan-undo").click();
      await page.waitForFunction(()=>window.readPlan().length===0);
    };
    await undo();

    // Paste a real-looking message locally. Only the checked body can leave this page.
    const readCount = ()=>page.evaluate(()=>window.reads.length);
    const beforeEmail = await readCount();
    await page.locator('[data-primary-move="family-plan-add-message"]').click();
    await page.getByTestId("family-email-open").click();
    const email = page.getByTestId("family-email");
    const raw = email.getByRole("textbox");
    const header = (he ? "מאת: " : "From: ") + "office@example.test\n";
    const body = he ? "הטיול יוצא ביום שני בשעה 09:00" : "The class trip leaves Monday at 9 am";
    await raw.fill(header);
    assert.ok(await email.locator("button.primary").isDisabled());
    await raw.fill(header + "\n" + body + "\n> PRIVATE_REPLY");
    await email.locator("button.primary").click();
    assert.equal(await field.inputValue(),body);
    assert.equal(await readCount(),beforeEmail);
    await button(c.read).click();
    await rows.first().waitFor();
    assert.equal(await rows.locator("input:checked").count(),0);
    await rows.first().getByRole("checkbox").check();
    await button(c.keep).click();
    await page.getByTestId("family-inbox-source").filter({hasText:c.pastedEmail}).waitFor();
    assert.match((await plan())[0].messageId,/^email-/);
    assert.equal((await plan())[0].sourceLine,body);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,window.events,window.reads])),/office@example|PRIVATE_REPLY/);
    await undo();

    // H26. A link is never an AI request. Wait out Kid Mode and respect device settings.
    const beforeShare = await readCount();
    await page.evaluate(text=>{ window.kid(true); window.share(text); },body);
    assert.equal(await field.isVisible(),false);
    await page.evaluate(()=>window.kid(false));
    await field.waitFor();
    // The field mounts before the pending share is delivered by the parent effect.
    await page.waitForFunction(value => document.querySelector("#fp-message")?.value === value, body, {timeout: 5000});
    assert.equal(await field.inputValue(),body);
    assert.equal(await readCount(),beforeShare);
    await field.fill(source);
    await button(c.read).click();
    await rows.first().waitFor();
    assert.equal(await rows.locator("input:checked").count(),0);
    await rows.first().getByRole("checkbox").check();
    await button(c.keep).click();
    await page.getByTestId("family-inbox-source").filter({hasText:c.shared}).waitFor();
    assert.match((await plan())[0].messageId,/^shared-/);
    assert.equal((await plan())[0].sourceLine,source);
    await undo();
    await page.evaluate(text=>window.share(text),source);
    await field.waitFor();
    await page.evaluate(()=>window.sharing(false));
    await field.waitFor({state:"hidden"});
    await page.evaluate(()=>window.share("BLOCKED"));
    await page.getByTestId("keep-off").getByRole("button").click();
    await page.evaluate(()=>window.sharing(true));
    assert.equal(await readCount(),beforeShare+1);
    assert.equal(await field.isVisible(),false);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,window.events,window.reads])),/BLOCKED/);
    await page.locator('[data-primary-move="family-plan-add-message"]').click();
    await voice.click();
    await button(c.start).click();
    await page.evaluate(s=>window.mic.say(s),source);
    await button(c.stop).click();
    await button(c.read).click();
    await rows.first().getByRole("checkbox").check();
    await button(c.keep).click();
    await kept.waitFor();
    await page.goto("about:blank");
    await load();
    await kept.waitFor();
    assert.equal((await plan())[0].sourceLine,source);
    assert.deepEqual(errors,[]);
    console.log("PASS",id,"scope, local-only, denial, cancel, offline, error, empty, retry, edit, selection, voice/email/share, Kid Mode, switch, Undo, reload");
    await page.close();
  }
} finally { await browser.close(); }
