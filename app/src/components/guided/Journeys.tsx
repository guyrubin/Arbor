import React from "react";
import {history,type Moment,type Lang} from "./model";
import type {ActionLoopEntry} from "../../actionLoop/model";
const paths=[
  {en:"Easier endings",he:"נפרדים בקלות",ids:["media-stop","feelings-playground","daily-leaving","family-goodbye"]},
  {en:"More back-and-forth",he:"עוד תור בשיחה",ids:["responsive-follow","talking-gestures","talking-home","talking-story","responsive-name"]},
  {en:"A calmer bedtime",he:"ערב רגוע יותר",ids:["body-bedtime","daily-wind-down","body-away"]},
  {en:"Doing more independently",he:"יותר עצמאות",ids:["hands-sleeve","hands-wash","daily-morning","thinking-pack"]},
  {en:"Friendship and turns",he:"חברות ומשחק בתורות",ids:["playing-join","playing-no","playing-turns","dynamics-turns"]},
  {en:"Learn through movement",he:"ללמוד בתנועה",ids:["moving-mirror","moving-rhythm","thinking-switch","moving-park"]},
  {en:"Share the load",he:"מתחלקים בעומס",ids:["family-handoff","family-school","dynamics-agreement"]},
];
const text={en:{title:"Practice over several days",step:"Next",adjust:"Try a different approach",resume:"Review",again:"Revisit",next:"Continue with",note:"Use one step at a time. Review how it felt before moving on. Skip anything that does not fit."},
  he:{title:"תרגול לאורך כמה ימים",step:"הצעד הבא",adjust:"לנסות דרך אחרת",resume:"לבדוק איך היה",again:"לחזור לתרגול",next:"להמשיך עם",note:"מנסים צעד אחד בכל פעם. לפני שממשיכים בודקים איך היה. אפשר לדלג על מה שלא מתאים."}};
export function Journeys({list,lang,child,rows,choose}:{list:Moment[];lang:Lang;child:string;rows:readonly ActionLoopEntry[];choose:(m:Moment)=>void}){
  const t=text[lang];
  return <details><summary>{t.title}</summary><p>{t.note}</p>{paths.map(path=>{
    const items=path.ids.flatMap(id=>list.filter(x=>x.id===id));
    if(items.length<2)return null;
    const latest=items.map(m=>history(rows,child,m)[0]);
    const open=latest.findIndex(r=>r?.status==="accepted");
    const unfinished=latest.findIndex(r=>!r||r.familyImpact==="harder"||r.outcome==="not_today");
    const index=open>=0?open:unfinished>=0?unfinished:0;
    const c=latest[index];
    return <details key={path.en}><summary>{path[lang]}</summary>
      <button type="button" className="gd-item" onClick={()=>choose(items[index])}><strong>{open>=0?t.resume:c?.familyImpact==="harder"?t.adjust:unfinished<0?t.again:t.step}</strong>{items[index][lang].title}</button>
      {items.map((m,i)=>i===index?null:<button key={m.id} type="button" className="gd-item" onClick={()=>choose(m)}>{m[lang].title}</button>)}
    </details>
  })}</details>
}
