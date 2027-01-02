import {describe,expect,it} from "vitest";
import {eligible,history,match,propose} from "./model";
import {invite,peek,clearInvite} from "./bridge";
describe("guided moments",()=>{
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
    invite("a",{en:"play",he:"משחק"});
    expect(peek("b")).toBeUndefined();
    expect(peek("a")).toEqual({en:"play",he:"משחק"});
    clearInvite();
    expect(peek("a")).toBeUndefined();
  });
});
