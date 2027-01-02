import {afterAll,describe,expect,it,vi} from "vitest";
import {eligible,history,match,propose} from "./model";
import {invite,peek,clearInvite} from "./bridge";
// Exercise the full authoring catalogue with a test-only review fixture.
// Real builds have no preview mode. publication.test.ts covers the empty list.
vi.mock("./approvals",async()=>{
  const {default:catalogue}=await import("./moments.json");
  return { guidedApprovals: catalogue.map(m=>({
    id:m.id,reviewStatus:"approved",reviewedBy:"Synthetic reviewer",reviewerRole:"Test role",
    evidenceRefs:["fixture"],locales:["en","he"],reviewedContent:JSON.stringify(m),
    reviewedAt:"2027-01-01T00:00:00.000Z",reviewDueAt:"2027-02-01T00:00:00.000Z",
  })) };
});
describe("guided moments",()=>{
  vi.useFakeTimers({now:new Date("2027-01-02T12:00:00Z")});
  afterAll(()=>{vi.useRealTimers()});
  const all=eligible(3);
  it("keeps all eighteen areas bilingual and addressable",()=>{
    expect(new Set(all.map(m=>m.domain)).size).toBe(18);
    expect(new Set(all.map(m=>m.id)).size).toBe(54);
    expect(eligible(0)).toHaveLength(0);
    expect(eligible(13)).toHaveLength(0);
    for(const m of all){
      expect(eligible(m.max,m.domain)).toContain(m);
      expect(eligible(m.max+1,m.domain)).not.toContain(m);
      expect(Object.keys(m.en)).toEqual(Object.keys(m.he));
      for(const text of Object.values(m.he))expect(text).toMatch(/[א-ת]/);
      expect(match(all,m.en.title)).toContain(m);
      expect(match(all,m.he.title)).toContain(m);
    }
  });
  it("never silently replaces a chosen step",()=>{
    const now=new Date(2027,0,2);
    const a=propose([],"a",all[0],"en",false,now)!;
    expect(a.recommendation).toBe(all[0].en.action);
    expect(propose([a],"a",all[1],"en",true,now)).toBeNull();
    expect(history([a],"b",all[0])).toHaveLength(0);
    expect(history([a],"a",all[0])).toEqual([a]);
    const b=propose([{...a,status:"completed"}],"a",all[0],"he",true,now)!;
    expect(b.id).not.toBe(a.id);
    expect(b.recommendation).toBe(all[0].he.alternative);
  });
  it("hands over only an invitation to the selected child",()=>{
    invite("a",all[0],3);
    expect(peek("b")).toBeUndefined();
    expect(peek("a")).toMatchObject({en:all[0].en.play,he:all[0].he.play});
    clearInvite();
    expect(peek("a")).toBeUndefined();
  });
});
