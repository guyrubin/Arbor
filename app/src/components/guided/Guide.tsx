import React,{useEffect,useRef,useState} from "react";
import { useArbor } from "../../context/ArborContext";
import ProgramKidWorldDoor from "../program/ProgramKidWorldDoor";
import { kidModeOpenFor } from "../../lib/age/playGate";
import { useChildCollection } from "../../hooks/useChildCollection";
import type { ActionLoopEntry as Entry, FamilyImpact } from "../../actionLoop/model";
import { ACTION_LOOP_WINDOW } from "../../actionLoop/learnAction";
import { Portrait, usePortrait } from "./Portrait";
import { Journeys } from "./Journeys";
import { studio3FlagOn } from "../kidmode/studioV2/studio3/studio3Flag";
import { invite } from "./bridge";
import { copy } from "./copy";
import { approvedUntil, savedActionUntil, eligible, match, history, propose, aspectFor, type Moment, type Lang } from "./model";
import { isKidModeActive } from "../../lib/kidModeGate";

type Props={domain?:string;lang:Lang;age:number;child:string;close:()=>void};
const personal = ["identity","emotion","state","relation","cognition","caregiver"];
const layer = (m:Moment)=>m.domain.startsWith("area-")?"child":personal.slice(0,5).includes(m.domain)?"self":"family";

export default function Guide({domain,lang,age,child,close}:Props) {
  const t=copy[lang];
  const portrait=usePortrait();
  const {seedCoach,childProfile}=useArbor();
  const ledger=useChildCollection<Entry>(child,"actionLoops",{orderByField:"acceptedAt",orderDir:"desc",max:ACTION_LOOP_WINDOW,trackConfirmation:true});
  const all=eligible(age);
  const [group,setGroup]=useState(eligible(age,domain).length?domain??"":"");
  const [query,setQuery]=useState("");
  const [selected,select]=useState<Moment>();
  const m=all.find(item=>item===selected);
  const [alt,setAlt]=useState(false);
  const [draft,edit]=useState<string>();
  function change(value:boolean){setAlt(value);edit(undefined);show("")}
  const [rehearse,setRehearse]=useState(false);
  const [recipient,setRecipient]=useState<Lang>(lang);
  const [status,show]=useState("");
  const [busy,setBusy]=useState(false);
  const [remove,setRemove]=useState("");
  const [pendingHero,setPendingHero]=useState(false);
  const ref=useRef<HTMLDialogElement>(null);
  const mounted=useRef(false);
  const writing=useRef(false);
  useEffect(()=>{
    mounted.current=true;
    const dialog=ref.current!;
    if (!pendingHero) dialog.showModal();
    return ()=>{mounted.current=false;dialog.close()};
  },[pendingHero]);
  const rows=ledger.items;
  const pending=all.filter(x=>history(rows,child,x)[0]?.status==="accepted");
  const list=match(all.filter(x=>!group||x.domain===group||layer(x)===group),query);
  function choose(item?:Moment,preferred?:boolean) {
    select(item);setRecipient(lang); show(""); setRemove(""); setRehearse(false);
    const last=item?history(rows,child,item)[0]:undefined;
    const wasAlt=!!item && [item.en.alternative,item.he.alternative].includes(last?.recommendation??"");
    change(preferred??(last?.familyImpact==="harder"?!wasAlt:wasAlt));
    if(ref.current) {ref.current.scrollTop=0;ref.current.focus()}
  }
  function allowed(item?:Moment) {
    return !!item && mounted.current && !isKidModeActive() && childProfile?.id===child && approvedUntil(item,age)>0;
  }
  async function write(before:Entry|null, after:Entry|null) {
    if(writing.current || !ledger.confirmed || (after && !allowed(m))) return;
    writing.current=true;setBusy(true);show("");
    const day=new Date().toDateString();
    try {
      const valid=()=>mounted.current && day===new Date().toDateString() && (!after || (allowed(m) && savedActionUntil(after,childProfile)>0));
      const ok=await ledger.replaceIfCurrent(before,after,{valid});
      if(ok && after?.familyImpact==="harder" && m) change(![m.en.alternative,m.he.alternative].includes(after.recommendation));
      if(mounted.current) show(ok ? (!before?t.saved:"") : t.retry);
    }catch{if(mounted.current)show(t.retry)}
    finally{writing.current=false;if(mounted.current){setBusy(false);setRemove("")}}
  }
  const previous=m?history(rows,child,m):[];
  const current=previous.find(row=>row.status==="accepted" && savedActionUntil(row,childProfile)>0);
  const latest=previous[0];
  const step=m?.[lang];
  const candidate=m?propose(rows,child,m,lang,alt,new Date()):null;
  function review(value:FamilyImpact|"skip"){
    if(!current)return;
    void write(current,{...current,status:"completed",outcomeAt:new Date().toISOString(),
      ...(value==="skip"?{outcome:"not_today" as const}:{familyImpact:value})});
  }
  const message=draft??(m?copy[recipient].cue+(alt?m[recipient].alternative:m[recipient].say):"");
  const attempts=previous.filter(r=>r.familyImpact).slice(0,3);
  const related=m?({
    "feelings-playground":["emotion-boundary","daily-leaving","family-goodbye"],
    "body-bedtime":["state-fatigue","caregiver-short-routine","daily-wind-down"],
    "talking-home":["responsive-follow","talking-gestures","family-handoff"],
    "media-stop":["emotion-pause","media-swap","dynamics-agreement"]
  } as Record<string,string[]>)[m.id]?.flatMap(id=>all.filter(x=>x.id===id)):undefined;
  const impact=(row:Entry)=>row.familyImpact==="easier"?t.easier:row.familyImpact==="same"?t.same:row.familyImpact==="harder"?t.harder:row.outcome==="not_today"?t.skip:"";
  return <dialog className="gd-box" ref={ref} aria-label={t.library} dir={lang==="he"?"rtl":"ltr"} onCancel={close}>
    <div className="gd-bar">
      {(m||group||query) && <button type="button" disabled={busy} onClick={()=>{choose();setQuery("");setGroup("")}}>{t.back}</button>}
      <button type="button" className="gd-close" onClick={close}>{t.close}</button>
    </div>
    {!m||!step?<><h2>{t.library}</h2>
      {pending.length>0 && !query && !group && <div className="gd-panel"><strong>{t.follow}</strong>
        {pending.map(x=><button type="button" key={x.id} onClick={()=>choose(x)}>{x[lang].title}</button>)}</div>}
      <input type="search" placeholder={t.search} aria-label={t.search} value={query} onChange={ev=>{setQuery(ev.target.value);setGroup("")}}/>
      <div className="gd-bar">{(["self","child","family"] as const).map(g=><button type="button" key={g} aria-pressed={g===group} onClick={()=>setGroup(group===g?"":g)}>{t[g]}</button>)}</div>
      {!query&&!group&&<>
        <Portrait store={portrait} lang={lang} list={all} alt={false} choose={choose}/>
        <Journeys list={all} lang={lang} child={child} rows={rows} choose={choose}/>
      </>}
      {!list.length && <p>{t.none}</p>}
      {list.map(x=><button key={x.id} type="button" className="gd-item" data-guide={x.id} onClick={()=>choose(x)}>
        <strong>{x[lang].title}</strong><span>{x[lang].trigger}</span>
      </button>)}
    </>:<>
      <small>{t[layer(m)]}</small><h2>{step.title}</h2>
      {!current&&latest&&<p className="gd-muted" role="status">{new Date(latest.acceptedAt).toLocaleDateString(lang)} · {impact(latest)||t.record}</p>}
      {current && <div className="gd-panel">
        <strong>{t.review}</strong><p dir="auto">{current.recommendation}</p><p>{step.review}</p>
        <div className="gd-bar">{(["easier","same","harder","skip"] as const).map(o=><button type="button" key={o} disabled={busy||!ledger.confirmed} onClick={()=>review(o)}>{t[o]}</button>)}</div>
      </div>}
      {m.domain==="area-feelings"&&<p>{lang==="he"?"קודם בודקים שכולם בטוחים. אם יש סכנה מיידית, עוצרים ופונים לעזרת חירום מקומית.":"Check that everyone is safe first. In immediate danger, stop and contact local emergency services."}</p>}
      {attempts.length===3&&<p>{lang==="he"?"שלושת הניסיונות האחרונים מהחדש לישן":"Last three tries, newest first"} · {attempts.map(impact).join(" · ")}<br/>{step.review}</p>}
      <div className="gd-panel"><small>{alt?t.different:t.words}</small><h3>{alt?step.alternative:step.say}</h3>
        {!alt&&<p>{step.action}</p>}
        <button type="button" aria-pressed={alt} onClick={()=>change(!alt)}>{alt?t.original:t.different}</button>
      </div>
      {!personal.includes(m.domain) && !current && <>{candidate?<><p className="gd-muted">{t.privacy}</p>
        <button type="button" className="gd-primary" disabled={busy||!ledger.confirmed} onClick={()=>void write(null,candidate)}>{previous.length?t.again:t.today}</button></>:<p>{t.active} <a href="#/overview" onClick={close}>{t.go}</a></p>}</>}
      <div role="status">{busy?"…":status}</div>
      <details><summary>{t.reflect}</summary><p>{step.notice}</p><p>{step.review}</p>
        {personal.includes(m.domain)?<p>{t.quiet}</p>:<a href={"#/profile?aspect="+aspectFor[m.area]} onClick={close}>{t.note}</a>}
      </details>
      {personal.includes(m.domain)&&<Portrait key={m.id} store={portrait} lang={lang} list={all} allowed={allowed} selected={m} alt={alt} choose={choose}/>}
      <details><summary>{t.rehearsal}</summary><p>{step.trigger}</p><h3>{alt?step.alternative:step.say}</h3>
        <div className="gd-bar"><button type="button" onClick={()=>{change(!alt);setRehearse(true)}}>{t.stuck}</button><button type="button" onClick={()=>{setRehearse(true)}}>{t.ok}</button></div>
        {rehearse&&<p aria-live="polite">{alt?step.alternative:step.action}</p>}
      </details>
      <details><summary>{t.later}</summary><p>{step.play}</p>
        {studio3FlagOn() && childProfile?.id===child && kidModeOpenFor(childProfile) && <ProgramKidWorldDoor label={t.play} guided={{
          showHero:setPendingHero,
          handOver:()=>{if(allowed(m)) invite(child,m,age);close()}
        }}/>}
      </details>
      <details><summary>{t.hand}</summary><textarea rows={4} dir="auto" aria-label={t.hand} style={{width:"100%",boxSizing:"border-box",fontSize:16}} maxLength={500} value={message} onChange={e=>{edit(e.target.value);show("")}}/>
        <div className="gd-bar"><button type="button" onClick={()=>{edit(undefined);setRecipient(recipient==="he"?"en":"he");show("")}}>{copy[recipient].swap}</button>
        <button type="button" disabled={!message.trim()} onClick={async()=>{if(!allowed(m))return;try{await navigator.clipboard.writeText(message);show(t.copied)}catch{show(t.noCopy)}}}>{t.copy}</button></div>
        <span role="status">{status===t.copied||status===t.noCopy?status:""}</span>
      </details>
      {!!related?.length&&<details><summary>{lang==="he"?"עוד דרכים לעזור באותו רגע":"More ways to help in this moment"}</summary>
        {related.map(item=><button type="button" className="gd-item" key={item.id} onClick={()=>choose(item)}>{t[layer(item)]} · {item[lang].title}</button>)}
      </details>}
      {previous.length>0 && <details><summary>{t.history}</summary>{previous.map(row=><div key={row.id}>
        <p>{new Date(row.acceptedAt).toLocaleDateString(lang)} · {impact(row)}</p>{savedActionUntil(row,childProfile)>0 && <p dir="auto">{row.recommendation}</p>}
        <button type="button" disabled={busy||!ledger.confirmed} onClick={()=>remove===row.id?void write(row,null):setRemove(row.id)}>{remove===row.id?t.confirm:t.forget}</button>
      </div>)}</details>}
      <button type="button" title={t.askHint} onClick={()=>{if(!allowed(m))return;close();seedCoach({prompt:t.prompt+step.title,source:"guided-moment"})}}>{t.ask}</button>
    </>}
  </dialog>;
}
