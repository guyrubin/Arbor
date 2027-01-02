import { describe, expect, it } from "vitest";
import { nextRound, playCue, replayCue } from "./coaching";
import { EchoRound, FlipRound, SkyshiftRound, orders } from "./round";

for (const pace of ["gentle", "classic", "expert"] as const) {
  describe(`Finish and replay at ${pace} pace`, () => {
    for (const he of [false, true]) {
      it(`keeps the last toss playable, then retires the controls (${he ? "HE" : "EN"})`, () => {
        const last = he ? "פנקייק אחרון" : "Last pancake";
        for (const missLast of [false, true]) {
          let finishes = 0;
          const g = new FlipRound(event => { if (event.cue === "finish") finishes++; }, pace);
          for (let i = 0; i < g.tosses; i++) {
            expect(g.canAct).toBe(true);
            expect(g.settling).toBe(false);
            expect(playCue(g, he)?.includes(last)).toBe(i === g.tosses - 1);
            g.aim(missLast && g.lastToss ? 355 : orders[i] ? 794 : g.plateX());
            expect(playCue(g, he)).toBeUndefined();
            g.action();
            expect(g.canPuff).toBe(true);
            for (let n = 0; n < 300 && g.ball; n++) g.tick();
            expect(g.wait).toBeGreaterThan(0);
            expect(g.settling).toBe(i === g.tosses - 1);
            if (g.settling) {
              expect(!!g.missedOrders).toBe(missLast);
              expect(playCue(g, he)).not.toContain(last);
              expect(playCue(g, he)).not.toMatch(/Next up|עכשיו/);
            }
            const score = g.points;
            expect(g.canAct).toBe(false);
            g.action();
            expect(g.ball).toBeNull();
            for (let n = 0; n < 180 && g.wait > 0; n++) g.tick();
            expect(g.points).toBe(score);
          }
          expect(g.done).toBe(true);
          expect(playCue(g, he)).toBeUndefined();
          expect(g.canAct).toBe(false);
          expect(/[א-ת]/.test(replayCue(g, he)!)).toBe(he);
          g.action();
          g.tick();
          expect(finishes).toBe(1);
        }
      });
    }

    it("allows only one puff, including after a pause", () => {
      const g = new FlipRound(undefined, pace);
      g.action();
      g.action();
      const speed = g.ball!.vx;
      expect(g.canAct).toBe(false);
      g.clear();
      g.action();
      expect(g.ball!.vx).toBe(speed);
      expect(playCue(g, false)).toContain("land");
    });

    it("gives each player a fresh start and keeps comparison courses identical", () => {
      const flight = new SkyshiftRound(undefined, pace);
      const echo = new EchoRound(undefined, pace);
      expect(replayCue(flight, false)).toBeUndefined();
      expect(replayCue(echo, true)).toBeUndefined();
      flight.action();
      flight.release();
      echo.collect();
      for (let i = 0; i < 8000; i++) {
        if (echo.carried) echo.bank();
        echo.tick();
        flight.tick();
      }
      expect(echo.banks).toBeGreaterThan(0);
      expect(replayCue(echo, false)).toContain("two gems");
      expect(replayCue(flight, true)).toContain("הקשות");
      const fresh = new EchoRound(undefined, pace);
      const compare = new EchoRound(undefined, pace);
      const start = { key: 1, course: 1 };
      fresh.startCourse(nextRound(start, null).course);
      compare.startCourse(nextRound(start, 0).course);
      expect(compare.diamonds).not.toEqual(fresh.diamonds);
      expect(compare.points).toBe(0);
      expect(fresh.time).toBe(0);
    });
  });
}
