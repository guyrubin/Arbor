import { describe, expect, it } from "vitest";
import { doors, SkyshiftRound, step } from "./round";
import { playCue } from "./coaching";

function cross(game: SkyshiftRound, lane = 0) {
  const gate = game.gates[game.passed];
  game.run = gate.x - 211;
  game.y = doors(gate, game.time + step, game.pace)[lane][0];
  game.vy = 0;
  game.tick();
}
describe("Skyshift flight companions", () => {
  it("earns guidance at the blue fork and forecasts a drifting ring at crossing time", () => {
    const game = new SkyshiftRound();
    game.passed = 3;
    cross(game);
    expect(game.route).toBe("valley");
    expect(game.guide).toBe(2);
    expect(game.points).toBe(150);
    cross(game);
    const next = game.gates[game.passed];
    const eta = (next.x - game.run - 210) / (226 + 4.4 * game.passed);
    expect(game.flightGuide()?.target).toBeCloseTo(doors(next, game.time + eta)[0][0]);
    cross(game);
    expect(game.flightGuide()).toBeNull();
  });
  it("lets a gold rescue travel with the pilot for this round only", () => {
    const game = new SkyshiftRound();
    game.passed = 3;
    cross(game, 1);
    expect([game.route, game.gold, game.points]).toEqual(["gulls", 1, 300]);
    expect(playCue(game, false)).toContain("gull");
    expect(playCue(game, true)).toContain("שחף");
    for (let i = 0; i < 48; i++) game.tick();
    expect(game.celebrate).toBe(0);
    expect(new SkyshiftRound().route).toBeNull();
  });
  it("offers temporary recovery help without granting a hit or changing velocity", () => {
    const game = new SkyshiftRound();
    game.run = game.gates[0].x - 211;
    game.y = 489;
    game.tick();
    expect([game.hits, game.points, game.flightGuide()?.direction]).toEqual([1, 0, -1]);
    expect(game.vy).toBe(0);
    cross(game);
    expect(game.flightGuide()).toBeNull();
  });
  it("follows a gentle pilot taking either fork, then retires when finished", () => {
    const game = new SkyshiftRound(undefined, "gentle");
    game.passed = 3;
    for (const [y, , gold] of doors(game.gates[3], 0, "gentle")) {
      game.y = y;
      expect(game.flightGuide()).toMatchObject({ direction: 0, gold });
    }
    game.end();
    expect(game.flightGuide()).toBeNull();
  });
});
