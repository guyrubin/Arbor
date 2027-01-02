import moments from "./moments.json";
import { planAcceptedAction, todayActionId, type ActionLoopEntry } from "../../actionLoop/model";

export type Moment = typeof moments[number];
export type Lang = "en" | "he";
export const portraitDomains = {
  temper:"identity", lang:"area-talking", social:"area-playing", routine:"daily",
  sleep:"area-body", senses:"state", school:"area-thinking", strengths:"identity",
};
export const aspectFor: Record<string,string> = {
  feelings:"temper", talking:"lang", playing:"social", thinking:"school",
  body:"sleep", hands:"senses", moving:"strengths", family:"routine",
};
export function eligible(age:number, domain?:string) {
  return moments.filter(m=>age>=m.min && age<=m.max && (!domain || m.domain===domain));
}
export function match(list:Moment[], query:string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(m=> {
    const tokens = [m.en.title,m.en.trigger,m.he.title,m.he.trigger,m.domain,m.area,m.id].join(" ").toLowerCase();
    return words.every(w=>tokens.includes(w));
  });
}
export function history(rows:readonly ActionLoopEntry[],child:string,m:Moment) {
  return rows.filter(row=>row.id.startsWith("today."+child+".") && row.source==="family-ritual" &&
    row.status!=="superseded" && row.acceptanceKey==="guided."+m.id)
    .sort((a,b)=>b.acceptedAt.localeCompare(a.acceptedAt));
}
// Avoid replacing a plan, practice or another caregiver's selection. The
// caller conditionally inserts the next free row under the normal Today key.
export function propose(rows:readonly ActionLoopEntry[],child:string,m:Moment,lang:Lang,alt:boolean,at:Date) {
  const key = todayActionId(child,at);
  const plan = planAcceptedAction(rows,{source:"family-ritual",capacity:"tiny",
    recommendation:alt?m[lang].alternative:m[lang].action},key,at);
  if (!child || plan.superseded.length || history(rows,child,m).some(r=>r.status==="accepted")) return null;
  return {...plan.entry, acceptanceKey:"guided."+m.id};
}
