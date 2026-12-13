import { describe, expect, it } from "vitest";
import { flightLens, project, roofLens, unproject } from "./camera";
import { EchoRound, FlipRound, SkyshiftRound, step } from "./round";

describe("Coastal arcade cameras", () => {
  it("preserves the touch target as the camera banks, on all four gem layouts", () => {
    for (const fixed of [true, false])
      for (const x of [67, 480, 893])
        for (const y of [102, 277, 461]) {
          const lens = roofLens({ x, y }, fixed);
          const game = new EchoRound();
          for (let i = 0; i < 4; i++) {
            game.banks = i;
            for (const target of [...game.gems(), { x: 480, y: 277 }]) {
              const p = project(lens, target.x, target.y);
              expect(p.x).toBeGreaterThan(10);
              expect(p.x).toBeLessThan(950);
              expect(p.y).toBeGreaterThan(35);
              expect(p.y).toBeLessThan(515);
              const hit = unproject(lens, p);
              expect(hit.x).toBeCloseTo(target.x, 7);
              expect(hit.y).toBeCloseTo(target.y, 7);
            }
          }
        }
  });
  it("keeps the pilot inside the viewport and aligned with the scoring plane", () => {
    const g = new SkyshiftRound();
    for (const gate of g.gates)
      for (const y of [79, 270, 489]) {
        const project = flightLens(gate.x - 210, y),
          pilot = project(0, y);
        const centre = project(0, gate.y);
        expect(pilot.x).toBeCloseTo(centre.x, 7);
        expect((pilot.y - centre.y) / pilot.k).toBeCloseTo(y - gate.y, 7);
        expect(project(430, y).k).toBeLessThan(pilot.k);
        expect(pilot.y).toBeGreaterThan(70);
        expect(pilot.y).toBeLessThan(460);
      }
  });
});
describe("Gesture mechanics", () => {
  it("launches a manual toss on the same arc, clears a cancelled aim and locks flight", () => {
    const g = new FlipRound();
    g.aim(-1000);
    expect(g.aimX()).toBe(355);
    g.clear();
    expect(g.manualAim).toBe(null);
    g.aim(518);
    for (let i = 0; i < 20; i++) g.tick();
    expect(g.aimX()).toBe(518);
    g.action();
    g.aim(800);
    expect(g.manualAim).toBe(null);
    for (let i = 0; i < 304; i++) g.tick();
    expect(g.cakes).toEqual([1, 0]);
    expect(g.trail.length).toBeLessThanOrEqual(15);
  });
  it.each(["gentle", "classic", "expert"] as const)(
    "bounds dash travel and restores its charge in %s",
    (pace) => {
      const g = new EchoRound(undefined, pace);
      expect(g.quickDash()).toBe(true);
      expect(g.dash({ x: 893, y: 450 })).toBe(false);
      for (let i = 0; i < 36; i++) g.tick();
      expect(g.dashLeft).toBe(0);
      expect(g.carried).toBe(1);
      expect(g.safe).toBeGreaterThan(0);
      g.action();
      for (let i = 0; i < 96; i++) g.tick();
      expect(g.banks).toBe(1);
      expect(g.points).toBe(100);
      while (g.time < g.cooldown + step) g.tick();
      expect(g.quickDash()).toBe(true);
      g.done = true;
      g.recharge = 0;
      expect(g.quickDash()).toBe(false);
    },
  );
});
