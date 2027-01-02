import { afterEach, describe, expect, it, vi } from "vitest";
import { practicePilotOpen, PRACTICE_PILOT_UNTIL } from "../../content/pilotRenderable";
import type { GuidedApproval } from "./approvals";
import { approvedUntil, eligible } from "./model";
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
