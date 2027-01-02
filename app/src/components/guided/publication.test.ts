import { nextChosenAction } from "../companion/companionChoices";
import { focusSignalsForNow } from "../companion/nowRecommendationModel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { practicePilotOpen, PRACTICE_PILOT_UNTIL } from "../../content/pilotRenderable";
import type { GuidedApproval } from "./approvals";
import { approvedUntil, eligible, propose, reopenCurrentRating, savedActionUntil } from "./model";
import { clearInvite, invite, peek } from "./bridge";
import rows from "./moments.json";

const approvals=vi.hoisted(()=>[] as GuidedApproval[]);
vi.mock("./approvals",()=>({guidedApprovals:approvals}));
const m=rows.find(row=>row.id==="talking-home")!;
const now=new Date("2027-01-02T12:00:00.000Z");
const stamp: GuidedApproval={
  id:m.id,reviewStatus:"approved",reviewedBy:"Synthetic reviewer",reviewerRole:"Test role",
  reviewedAt:now.toISOString(),reviewDueAt:"2027-01-02T12:00:04.000Z",
  locales:["en","he"],evidenceRefs:["fixture"],reviewedContent:JSON.stringify(m),
};
function install(...reviews:GuidedApproval[]) {
  approvals.push(...reviews);
}
afterEach(()=>{clearInvite();vi.useRealTimers();approvals.length=0});
describe("Guided Moment publication",()=>{
  it("does not inherit draft practice permission on an open pilot",async()=>{
    const {guidedApprovals}=await vi.importActual<typeof import("./approvals")>("./approvals");
    expect(practicePilotOpen(now)).toBe(true);
    expect(guidedApprovals).toEqual([]);
    expect(eligible(3,undefined,now)).toEqual([]);
    expect(eligible(3,m.domain,now)).toEqual([]);
  });
  it("binds both languages, audience and record identity",()=>{
    install(stamp);
    expect(eligible(3,undefined,now)).toEqual([m]);
    expect(eligible(3,m.domain,now)).toEqual([m]);
    expect(eligible(3,"other",now)).toEqual([]);
    for (const age of [0,13,NaN,3.5,m.max+1]) expect(approvedUntil(m,age,now)).toBe(0);
    for (const lang of ["en","he"] as const) for(const key of Object.keys(m[lang])){
      expect(approvedUntil({...m,[lang]:{...m[lang],[key]:"changed"}},3,now)).toBe(0);
    }
    for (const patch of [{id:"other"},{domain:"other"},{area:"other"},{max:m.max-1},{min:m.min+1}])
      expect(approvedUntil({...m,...patch},3,now)).toBe(0);
  });
  it.each<Partial<GuidedApproval>>([
    {reviewStatus:"draft"},{reviewStatus:"retired"},{reviewedBy:" "},{reviewerRole:""},
    {reviewedBy:stamp.reviewerRole},{evidenceRefs:[" "]},{locales:["en"]},{locales:["he"]},
    {reviewedAt:"2027-02-30T00:00:00.000Z"},{reviewDueAt:"2027-02-30T00:00:00.000Z"},
    {reviewedAt:"invalid"},{reviewDueAt:""},{reviewedContent:""},{id:"wrong"},
  ])("rejects incomplete or invalid review %j",patch=>{
    install({...stamp,...patch});
    expect(approvedUntil(m,3,now)).toBe(0);
  });
  it("rejects conflicting stamps",()=>{
    install(stamp,{...stamp,reviewStatus:"retired"});
    expect(approvedUntil(m,3,now)).toBe(0);
  });
  it("closes at the first boundary even while an invitation is in flight",()=>{
    install(stamp);
    const due=Date.parse(stamp.reviewDueAt);
    expect(approvedUntil(m,3,new Date(NaN))).toBe(0);
    expect(approvedUntil(m,3,new Date(+now-1))).toBe(0);
    expect(approvedUntil(m,3,new Date(due-1))).toBe(due);
    vi.useFakeTimers({now});
    invite("fixture",m,3);
    expect(peek("fixture")?.he).toBe(m.he.play);
    vi.setSystemTime(due);
    expect(approvedUntil(m,3)).toBe(0);
    expect(peek("fixture")).toBeUndefined();
    invite("fixture",m,3);
    expect(peek("fixture")).toBeUndefined();
  });
  it("cannot extend the practice pilot",()=>{
    install({...stamp,reviewDueAt:"2027-10-01T00:00:00.000Z"});
    const end=Date.parse(PRACTICE_PILOT_UNTIL);
    expect(approvedUntil(m,3,new Date(end-1))).toBe(end);
    expect(approvedUntil(m,3,new Date(end))).toBe(0);
  });
});

describe("Stored Guided Moments in Today",()=>{
  const child={id:"test.child",age:3};
  const saved=propose([],child.id,m,"en",false,now)!;
  const expiry=new Date(stamp.reviewDueAt);
  it.each(["en","he"] as const)("retains approved %s originals and alternatives, including after midnight",lang=>{
    install({...stamp,reviewDueAt:"2027-01-05T00:00:00.000Z"});
    const next=new Date("2027-01-03T12:00:00.000Z");
    for (const alt of [false,true]){
      const row=propose([saved],child.id,m,lang,alt,now);
      expect(row).toBeNull(); // no overwrite
      const other=propose([{...saved,status:"completed"}],child.id,m,lang,alt,now)!;
      expect(other.id.endsWith(".2")).toBe(true);
      expect(nextChosenAction([other],undefined,child,next)).toBe(other);
      expect(nextChosenAction([other],undefined,undefined,next)).toBeNull();
    }
  });
  it("fails closed for wrong profile, malformed IDs, edited copy, unknown key and out-of-range age",()=>{
    install(stamp);
    expect(nextChosenAction([saved],undefined,child,now)).toBe(saved);
    for(const profile of [{...child,id:"test"},{...child,id:"other"},{...child,age:13}])
      expect(savedActionUntil(saved,profile,now)).toBe(0);
    for(const patch of [
      {id:saved.id+".1"},{id:"today.test.child.2027-02-30"},{id:saved.id+".other"},
      {acceptedAt:"invalid"},{acceptanceKey:"guided.unknown"},{recommendation:"different"},
      {recommendation:m.en.say},{source:"coach" as const},
    ])expect(nextChosenAction([{...saved,...patch}],undefined,child,now)).toBeNull();
  });
  it("ignores stale copies without losing history or displacing an unrelated step",()=>{
    const other={...saved,id:"other",acceptanceKey:"other",acceptedAt:"2026-12-12T09:00:00.000Z"};
    const rows=Object.freeze([Object.freeze(saved),other]);
    expect(nextChosenAction(rows,undefined,child,now)).toBe(other);
    install(stamp);
    expect(nextChosenAction(rows,undefined,child,new Date(+expiry-1))).toBe(saved);
    expect(nextChosenAction(rows,undefined,child,expiry)).toBe(other);
    approvals[0]={...stamp,reviewedContent:JSON.stringify({...m,he:{...m.he,play:"changed"}})};
    expect(nextChosenAction(rows,undefined,child,now)).toBe(other);
    expect(saved.status).toBe("accepted");
  });
  it.each(["helped", "somewhat", "did_not_help", "not_attempted"] as const)("revalidates %s undo on every transaction attempt", outcome => {
    install(stamp);
    const rated = Object.freeze({...saved, status:"completed" as const, outcome, outcomeAt:now.toISOString()});
    vi.useFakeTimers({now:+expiry-1});
    expect(reopenCurrentRating(rated, rated, child)).toEqual(saved);
    expect(() => reopenCurrentRating({...rated, outcomeAt:new Date(+now+1).toISOString()}, rated, child)).toThrow();
    expect(() => reopenCurrentRating({...rated, recommendation:m.he.action}, rated, child)).toThrow();
    expect(() => reopenCurrentRating({...rated, acceptanceKey:undefined}, rated, child)).toThrow();
    expect(() => reopenCurrentRating(rated, rated, {...child,id:"another"})).toThrow();
    vi.setSystemTime(expiry);
    expect(() => reopenCurrentRating(rated, rated, child)).toThrow();
    vi.setSystemTime(now);
    approvals[0]={...stamp,reviewedContent:stamp.reviewedContent+"!"};
    expect(() => reopenCurrentRating(rated, rated, child)).toThrow();
    approvals.length=0;
    expect(() => reopenCurrentRating(rated, rated, child)).toThrow();
    expect(rated.outcome).toBe(outcome);
    const ordinary={...rated, acceptanceKey:"other"};
    expect(reopenCurrentRating(ordinary, ordinary, child).status).toBe("accepted");
  });
  it("does not send expired or withdrawn recommendations back into focus",()=>{
    install(stamp);
    const history={...saved,status:"completed" as const,outcome:"helped" as const,outcomeAt:now.toISOString()};
    const signals=(at:Date)=>focusSignalsForNow({behaviorLogs:[],milestones:[],playLogs:[],actionLoop:[history],childProfile:child},at);
    expect(signals(now).lastActionRecommendation).toBe(saved.recommendation);
    expect(signals(expiry).lastActionRecommendation).toBeUndefined();
    approvals.length=0;
    expect(signals(now).lastActionRecommendation).toBeUndefined();
    expect(signals(now).latestAt).toBe(+now);
  });
});
