import React,{useState} from "react";
import {useAccountCollection} from "../../hooks/useScopedCollection";
import type {Moment,Lang} from "./model";

const prompts = {
  en:{
    title:"My own patterns", note:"Keep only the situation, selected context and response in your parent account. This stays outside child profiles and Kids Studio.",
    context:"When does it happen?", morning:"Morning", evening:"Evening", change:"A change of plan", busy:"When things get busy", quiet:"During quiet time",
    choice:"What did you notice?", helped:"This helped", tryAnother:"Try another way", unsure:"Still exploring", save:"Keep this example", remove:"Forget", cancel:"Cancel", confirm:"Confirm", compare:"Compare another setting", use:"Try this again", failed:"Could not update. Refresh and try again.", alternate:"Alternative", first:"First approach", export:"Download my examples", mine:"Your examples", edit:"Edit",
  },
  he:{
    title:"הדפוסים שלי",note:"רק המצב, ההקשר שבחרתם והתגובה יישמרו בחשבון ההורה. הם לא יוצגו בפרופיל הילד או בסטודיו לילדים.",
    context:"מתי זה קורה?",morning:"בבוקר",evening:"בערב",change:"כשהתוכנית משתנה",busy:"כשיש עומס",quiet:"ברגע שקט",
    choice:"מה שמתם לב?",helped:"זה עזר",tryAnother:"כדאי לנסות דרך אחרת",unsure:"עדיין בודקים",save:"שמירת הדוגמה",remove:"לשכוח",cancel:"ביטול",confirm:"אישור",compare:"להשוות למצב אחר",use:"לנסות שוב",failed:"העדכון לא הצליח. אפשר לרענן ולנסות שוב.",alternate:"דרך אחרת",first:"הדרך הראשונה",export:"הורדת הדוגמאות שלי",mine:"הדוגמאות שלכם",edit:"עריכה",
  }
};
const settings=["morning","evening","change","busy","quiet"] as const;
const results=["helped","tryAnother","unsure"] as const;
type Setting=typeof settings[number];
type Result=typeof results[number];
// Store only parent-selected catalogue references. One current example per
// situation and setting. No child id, entered text, audio or inferred traits.
type Example={id:string;moment:string;setting:Setting;result:Result;alternative:boolean;updatedAt:string};
export function usePortrait(){
  return useAccountCollection<Example>("parent","parentGuidedExamples",{orderByField:"updatedAt",orderDir:"desc",max:300,trackConfirmation:true});
}
type Props={store:ReturnType<typeof usePortrait>;lang:Lang;list:Moment[];selected?:Moment;allowed?:(m:Moment)=>boolean;alt:boolean;choose:(item:Moment,alt:boolean)=>void};
export function Portrait({store,lang,list,selected,allowed,alt,choose}:Props){
  const t=prompts[lang];
  const [setting,pick]=useState<Setting>();
  const [result,rate]=useState<Result>();
  const [pending,setPending]=useState("");
  const [busy,lock]=useState(false);
  const [failed,error]=useState(false);
  const examples=store.items.filter(x=>settings.includes(x.setting)&&results.includes(x.result)&&(!selected||x.moment===selected.id));
  const active=examples.find(x=>x.setting===setting);
  async function save(before:Example|null,after:Example|null){
    if(busy||!store.confirmed)return;
    lock(true);error(false);
    try{
      const valid=()=>!after || (!!selected && after.moment===selected.id && allowed?.(selected)===true);
      if(!valid() || !await store.replaceIfCurrent(before,after,{valid}))throw Error();
      pick(undefined);rate(undefined);setPending("");
    }catch{error(true)}finally{lock(false)}
  }
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(store.items,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="Arbor-parent-examples.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  if(!selected&&!examples.length)return null;
  return <details className="gd-personal"><summary>{t.title}</summary>
    <p className="gd-muted">{t.note}</p>
    {selected && <>
      <p>{selected[lang].review}</p>
      <strong>{examples.length?t.compare:t.context}</strong>
      <div className="gd-bar">{settings.map(k=><button key={k} type="button" aria-pressed={setting===k} onClick={()=>{pick(k);rate(undefined)}}>{t[k]}</button>)}</div>
      {setting && <><strong>{t.choice}</strong><div className="gd-bar">{results.map(r=><button key={r} type="button" aria-pressed={result===r} onClick={()=>rate(r)}>{t[r]}</button>)}</div>
        <p>{alt?t.alternate:t.first} · {alt?selected[lang].alternative:selected[lang].action}</p>
        <button type="button" disabled={!result||busy||!store.confirmed} onClick={()=>result&&void save(active??null,{id:selected.id+"."+setting,moment:selected.id,setting,result,alternative:alt,updatedAt:new Date().toISOString()})}>{active?t.edit:t.save}</button></>}
    </>}
    {failed&&<p role="alert">{t.failed}</p>}
    {examples.map(x=>{
      const m=list.find(item=>item.id===x.moment);
      return <div className="gd-panel" key={x.id}>
        <small>{new Date(x.updatedAt).toLocaleDateString(lang)} · {t[x.setting]}</small>
        <p>{m?.[lang].title} · <strong>{t[x.result]}</strong></p>
        {m&&<p>{x.alternative?m[lang].alternative:m[lang].action}</p>}
        <div className="gd-bar">{m&&<button type="button" onClick={()=>choose(m,x.result==="tryAnother"?!x.alternative:x.alternative)}>{x.result==="tryAnother"?t.tryAnother:t.use}</button>}
          <button type="button" disabled={busy||!store.confirmed} onClick={()=>pending===x.id?void save(x,null):setPending(x.id)}>{pending===x.id?t.confirm:t.remove}</button>
          {pending===x.id&&<button type="button" onClick={()=>setPending("")}>{t.cancel}</button>}
        </div>
      </div>
    })}
    {!selected&&examples.length>0&&<button type="button" onClick={download}>{t.export}</button>}
  </details>;
}
