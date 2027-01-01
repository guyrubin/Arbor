import { describe, expect, it } from "vitest";
import { EchoRound } from "./round";
import { playCue } from "./coaching";

function skate(game: EchoRound, frames: number) {
  for (let i = 0; i < frames; i++) game.tick();
}

describe("Echo Heist routes", () => {
  it.each(["classic","expert"] as const)("reflects the second recorded route on alternate %s maps only", pace => {
    const game = new EchoRound(undefined, pace);
    game.startCourse(1);
    game.banks = 1;
    game.x = 300;
    game.y = 280;
    skate(game, 2 * game.echoDelay + 1);
    expect(game.copies[0]).toMatchObject({ x: 300, y: 280, f: 1 });
    expect(game.copies[1]).toEqual({ x: 660, y: 280, f: -1 });
    expect(playCue(game, false)).toContain("mirrors");
    expect(playCue(game, true)).toContain("הפוך");
    game.x = 660;
    game.carried = 1;
    expect(game.danger).toBe(true);
    game.tick();
    expect(game.dropped).toBe(true);
    const standard = new EchoRound(undefined, pace);
    expect(standard.mirrors(2)).toBe(false);
  });

  it("lets a helper shield the trip, sharing the dash recharge without changing the route", () => {
    const game = new EchoRound();
    game.action({ x: 174, y: 160 });
    skate(game, 405);
    expect(game.danger).toBe(true);
    expect(playCue(game, false)).toContain("shield");
    game.bank();
    const goal = game.target;
    expect(game.guard()).toBe(true);
    expect(game.target).toEqual(goal);
    expect(game.quickDash()).toBe(false);
    expect(game.guard()).toBe(false);
    expect(playCue(game, true)).toContain("המגן");
    skate(game, 175);
    expect(game.banks).toBe(1);
    expect(game.guardLeft).toBe(0);
    expect(game.points).toBe(100);
  });

  it("offers more time after two losses and retires the aid on a successful deposit", () => {
    const game = new EchoRound();
    for (let i = 0; i < 2; i++) {
      game.action({ x: 174, y: 160 });
      skate(game, 500);
      expect(game.dropped).toBe(true);
      game.action({ x: 260, y: 245 });
      skate(game, 70);
    }
    expect(game.recovering).toBe(true);
    expect(playCue(game, false)).toContain("longer");
    game.action({ x: 174, y: 160 });
    skate(game, 55);
    expect(game.safe).toBeGreaterThan(3);
    game.bank();
    skate(game, 180);
    expect(game.banks).toBe(1);
    expect(game.recovering).toBe(false);
  });

  it("never charges for a shield in a friendly round, without gems or after the buzzer", () => {
    const game = new EchoRound(undefined, "gentle");
    game.startCourse(1);
    game.collect();
    skate(game, 900);
    expect(game.carried).toBe(1);
    expect(game.guard()).toBe(false);
    expect(game.mirrors(2)).toBe(false);
    expect(game.recharge).toBe(0);
    const other = new EchoRound();
    skate(other, 500);
    expect(other.guard()).toBe(false);
    other.carried = 1;
    other.end();
    expect(other.guard()).toBe(false);
  });
});
