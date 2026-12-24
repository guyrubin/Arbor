import { describe, expect, it } from "vitest";
import { fieldFor, fitView, flightLens, project, roofLens, steer, toStage, toWorld, unproject } from "./camera";
import type { HorizonId } from "./catalogue";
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
/** Stage shapes under the 76px kid bar, with the insets horizon.css reserves for them. */
const STAGES = [
  ["phone", 390, 768, { top: 62, bottom: 150 }],
  ["small phone", 360, 564, { top: 62, bottom: 150 }],
  ["phone on its side", 844, 314, { top: 26, bottom: 0 }],
  ["tablet", 768, 948, { top: 62, bottom: 150 }],
  ["tablet on its side", 1024, 692, { top: 40, bottom: 78 }],
  ["desktop", 1280, 724, { top: 40, bottom: 78 }],
  ["wide desktop", 2560, 900, { top: 40, bottom: 78 }],
] as const;
describe("One world on every stage shape", () => {
  const ids: HorizonId[] = ["skyshift", "flip-fever", "echo-heist"];
  it.each(STAGES)("%s: the whole field shows between the read-out and the controls, undistorted", (_name, w, h, insets) => {
    for (const id of ids) for (const chase of [true, false]) {
      const v = fitView(id, w, h, insets, chase), f = fieldFor(id, v.upright, chase);
      // One scale on both axes, and the view is exactly the stage: no bars, no stretch.
      expect(v.w * v.s).toBeCloseTo(w, 6);
      expect(v.h * v.s).toBeCloseTo(h, 6);
      const a = toStage(v, f), b = toStage(v, { x: f.x + f.w, y: f.y + f.h });
      expect(a.x).toBeGreaterThanOrEqual(-1e-9);
      expect(b.x).toBeLessThanOrEqual(1 + 1e-9);
      expect(a.y * h).toBeGreaterThanOrEqual(insets.top - 1e-6);
      expect(b.y * h).toBeLessThanOrEqual(h - insets.bottom + 1e-6);
      const p = { x: 311, y: 207 }, s = toStage(v, p), back = toWorld(v, s.x, s.y);
      expect(back.x).toBeCloseTo(p.x, 7);
      expect(back.y).toBeCloseTo(p.y, 7);
    }
  });
  it.each(STAGES)("%s: a touch on a gem lands on that gem, clear of the controls", (_name, w, h, insets) => {
    const v = fitView("echo-heist", w, h, insets, true), game = new EchoRound();
    for (const hero of [{ x: 67, y: 102 }, { x: 480, y: 277 }, { x: 893, y: 461 }]) for (let i = 0; i < 4; i++) {
      const lens = roofLens(hero, false, v.upright);
      game.banks = i;
      for (const target of [...game.gems(), { x: 480, y: 277 }]) {
        const at = toStage(v, project(lens, target.x, target.y));
        expect(at.x * w).toBeGreaterThan(8);
        expect(at.x * w).toBeLessThan(w - 8);
        expect(at.y * h).toBeGreaterThan(insets.top);
        expect(at.y * h).toBeLessThan(h - insets.bottom);
        const hit = unproject(lens, toWorld(v, at.x, at.y));
        expect(hit.x).toBeCloseTo(target.x, 6);
        expect(hit.y).toBeCloseTo(target.y, 6);
      }
    }
  });
  it("arrow keys move the way the screen shows, also on the turned roof", () => {
    for (const [, w, h, insets] of STAGES) {
      const v = fitView("echo-heist", w, h, insets, true), lens = roofLens({ x: 480, y: 277 }, true, v.upright);
      const from = project(lens, 480, 277);
      for (const key of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
        const d = steer(v, key), to = project(lens, 480 + d.x * 60, 277 + d.y * 60);
        expect((to.x - from.x) * key.x + (to.y - from.y) * key.y).toBeGreaterThan(20);
      }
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
