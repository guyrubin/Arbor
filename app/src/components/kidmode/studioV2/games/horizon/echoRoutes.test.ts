import { describe, expect, it } from "vitest";
import { EchoRound, step } from "./round";

function advance(g: EchoRound, seconds: number) {
  for (let frame = 0; frame < Math.round(seconds / step); frame++) g.tick();
}

describe("Echo Heist routes", () => {
  it("prevents phantom drops and ends at an exact zero", () => {
    const cues: string[] = [];
    const g = new EchoRound(s => cues.push(s.cue));
    advance(g,46);
    expect([g.done,g.hits,g.seconds-g.time,cues]).toEqual([true,1,0,["finish"]]);
  });
  it("collects with the first action and secures the bag with the next", () => {
    const g = new EchoRound();
    g.action(); advance(g,.68);
    expect([g.carried,g.points]).toEqual([1,0]);
    g.action(); advance(g,.68);
    expect([g.carried,g.total,g.points]).toEqual([0,1,100]);
    advance(g,4);
    expect(g.dropped).toBe(false);
    g.action(); advance(g,4);
    expect([g.dropped,g.carried,g.points]).toEqual([true,0,100]);
    // Wait beyond the original cooldown before attempting recovery.
    advance(g,2);
    g.action(); advance(g,1.25);
    expect(g.dropped).toBe(false);
    expect(g.safe).toBeGreaterThan(1.1);
    g.action(); advance(g,1.25);
    expect([g.total,g.points]).toEqual([2,200]);
  });
  it("rotates four distinct starts without mutating a live run", () => {
    const starts = Array.from({length:4},(_,i) => {
      const g = new EchoRound();
      g.startCourse(i);
      const start = g.diamonds;
      g.tick(); g.startCourse(i+1);
      expect(g.diamonds).toBe(start);
      return JSON.stringify(start);
    });
    expect(new Set(starts).size).toBe(4);
  });
});

describe("Separate Echo commands", () => {
  for (const pace of ["expert","classic","gentle"] as const) {
    it(pace + " never deposits by repeatedly collecting, including through the centre", () => {
      for (let route=0; route<4; route++) {
        const g = new EchoRound(undefined, pace);
        g.startCourse(route);
        while (!g.done) { g.collect(); advance(g,.12); }
        expect([g.banks, g.points]).toEqual([0,0]);
      }
    });
    it(pace + " gives a complete first read window and rewards an intentional chain", () => {
      const g = new EchoRound(undefined, pace);
      g.collect();
      while(!g.carried && !g.done) g.tick();
      expect(g.safe).toBeGreaterThanOrEqual(4);
      g.collect();
      while(g.carried===1 && !g.done) g.tick();
      expect(g.carried).toBe(2);
      g.bank(); advance(g,1.8);
      expect([g.total,g.banks,g.points]).toEqual([2,1,300]);
    });
  }
});

it("allows a first-time player three seconds to read before banking on every course", () => {
  for (let route=0; route<4; route++) {
    const g = new EchoRound();
    g.startCourse(route); g.collect();
    while (!g.carried && !g.done) g.tick();
    advance(g, 3); g.bank(); advance(g, 1.5);
    expect([g.points,g.total,g.banks]).toEqual([100,1,1]);
  }
});
