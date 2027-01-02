import { ageYearsFromProfile, type ChildAgeProfile } from "../../lib/childAge";
import { guidedApprovals } from "./approvals";
import { practicePilotOpen, PRACTICE_PILOT_UNTIL } from "../../content/pilotRenderable";
import moments from "./moments.json";
import { planAcceptedAction, reopenRatedStep, todayActionId, type ActionLoopEntry } from "../../actionLoop/model";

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
// A pilot window is an outer limit, never publication evidence. Require
// unambiguous UTC instants (including milliseconds) and reject date rollover.
function instant(value: string) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value ? ms : NaN;
}
const present = (value: unknown) => typeof value === "string" && !!value.trim();
const fields = ["title","trigger","notice","say","action","alternative","play","review"] as const;
export function approvedUntil(m: Moment, age: number, now = new Date()): number {
  if (!practicePilotOpen(now) || !Number.isInteger(age) || age<1 || age>12 ||
      !Number.isInteger(m.min) || !Number.isInteger(m.max) || age<m.min || age>m.max) return 0;
  const approvals = guidedApprovals.filter(a=>a?.id===m.id);
  const [a] = approvals;
  if (approvals.length!==1 || a.reviewStatus!=="approved" ||
      !present(a.reviewedBy) || !present(a.reviewerRole) || a.reviewedBy.trim()===a.reviewerRole.trim() ||
      !Array.isArray(a.evidenceRefs) || !a.evidenceRefs.some(present) ||
      !Array.isArray(a.locales) || !a.locales.includes("en") || !a.locales.includes("he") ||
      !fields.every(k=>present(m.en?.[k]) && present(m.he?.[k])) ||
      a.reviewedContent!==JSON.stringify(m)) return 0;
  const end = Math.min(instant(a.reviewDueAt), Date.parse(PRACTICE_PILOT_UNTIL));
  return instant(a.reviewedAt)<=now.getTime() && now.getTime()<end ? end : 0;
}
export function eligible(age:number, domain?:string, now = new Date()) {
  return moments.filter(m=>(!domain || m.domain===domain) && approvedUntil(m,age,now)>0);
}
export function match(list:Moment[], query:string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(m=> {
    const tokens = [m.en.title,m.en.trigger,m.he.title,m.he.trigger,m.domain,m.area,m.id].join(" ").toLowerCase();
    return words.every(w=>tokens.includes(w));
  });
}
// A child ID may itself contain periods. Only the exact day key and the
// numbered history suffix produced by nextTodayActionId belong to this child.
function ownedDay(id: string, child: string) {
  const prefix = "today."+child+".";
  if (!child || !id?.startsWith(prefix)) return false;
  const key = /^(\d{4}-\d{2}-\d{2})(?:\.(?:[2-9]|[1-9]\d+))?$/.exec(id.slice(prefix.length));
  return !!key && Number.isFinite(instant(key[1]+"T00:00:00.000Z"));
}

// Persisted recommendations are copies, not publication credentials. This
// returns Infinity for unrelated actions so their own policies remain intact.
export type Audience = ChildAgeProfile & {id:string};
export function savedActionUntil(row?: ActionLoopEntry | null, child?: Audience, now = new Date()): number {
  const key = row?.acceptanceKey;
  if (!row || typeof key!=="string" || !key.startsWith("guided.")) return Infinity;
  if (!child || row.source!=="family-ritual" || !ownedDay(row.id,child.id)) return 0;
  const m = moments.find(item=>"guided."+item.id===key);
  const age = ageYearsFromProfile(child,now);
  const accepted = instant(row.acceptedAt);
  if (!m || !(accepted<=now.getTime()) || !approvedUntil(m,age,new Date(accepted))) return 0;
  const matches = [m.en.action,m.he.action,m.en.alternative,m.he.alternative]
    .some(text=>text.trim()===row.recommendation);
  return matches ? approvedUntil(m,age,now) : 0;
}

// Called inside the transaction, including on retries. The card's approval
// may have expired while waiting for the current persisted rating.
export function reopenCurrentRating(stored: ActionLoopEntry | undefined, expected: ActionLoopEntry, child: Audience, now = new Date()) {
  const reopened = reopenRatedStep(stored, expected);
  const before = savedActionUntil(expected, child, now);
  const current = savedActionUntil(reopened, child, now);
  if (!before || !current || ((before !== Infinity || current !== Infinity) &&
      (expected.acceptanceKey !== reopened.acceptanceKey || expected.recommendation !== reopened.recommendation))) {
    throw new Error("This step is no longer available");
  }
  return reopened;
}

export function history(rows:readonly ActionLoopEntry[],child:string,m:Moment) {
  return rows.filter(row=>ownedDay(row.id,child) && row.source==="family-ritual" &&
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
