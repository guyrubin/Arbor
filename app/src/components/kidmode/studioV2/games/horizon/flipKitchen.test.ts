import { describe, expect, it } from "vitest";
import { FlipRound, orders } from "./round";
import { playCue } from "./coaching";

function toss(g: FlipRound, target: number) {
  g.aim(target);
  g.action();
  for (let i = 0; i < 300 && g.ball; i++) g.tick();
}

function next(g: FlipRound) {
  for (let i = 0; i < 180 && g.wait > 0; i++) g.tick();
}

describe("Flip Fever kitchen", () => {
  it("tosses the topping to Pep on a double catch, then clears the table", () => {
    const g = new FlipRound();
    toss(g, 518);
    expect(g.caught).toBe(2);
    expect(g.relay).toBe(true);
    const earned = g.points;
    next(g);
    expect(g.relay).toBe(false);
    expect(g.caught).toBe(0);
    expect(g.points).toBe(earned);
    toss(g, 355);
    expect(g.relay).toBe(false);
  });

  it("makes strawberry lighter than lemon without changing the aimed shot", () => {
    const speeds = [0, 1, 2].map(shot => {
      const g = new FlipRound();
      g.shot = shot;
      g.aim(518);
      g.action();
      const initial = g.ball!.vx;
      if (shot) {
        expect(playCue(g, false)).toContain("puff");
        expect(playCue(g, true)).toContain("נשיפה");
      }
      g.action();
      return g.ball!.vx - initial;
    });
    expect(speeds[1]).toBeLessThan(speeds[0]);
    expect(speeds[2]).toBeGreaterThan(speeds[0]);
  });

  it.each(["gentle", "classic", "expert"] as const)("supports retries at %s pace without changing manual aim", pace => {
    const g = new FlipRound(undefined, pace);
    for (let i = 0; i < 2; i++) {
      toss(g, 356);
      next(g);
      expect(g.steady).toBe(pace === "gentle" || (pace === "classic" && i === 1));
    }
    if (g.steady) expect(playCue(g, true)).toContain(pace === "gentle" ? "לנחות" : "לטבעת");
    expect(orders[g.shot]).toBe(1);
    toss(g, 794);
    expect(g.served).toBe(1);
    expect(g.steady).toBe(false);
  });
});
