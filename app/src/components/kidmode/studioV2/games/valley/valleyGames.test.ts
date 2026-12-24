import { describe, expect, it } from "vitest";
import { VALLEY_GAMES, valleyGame, valleyGamesFor, valleyRoom } from "./valleyGames";
import { FLOOR, firstMiss, flight, hoopPattern } from "./hoops";
import { brook, flow, turn } from "./brook";
import { PICTURES, neighbors, nextStar, unused } from "./stars";

describe("Studio 3 valley games", () => {
  it("only offers games from the sitting's rooms, in the intended bands", () => {
    const rooms = VALLEY_GAMES.map(game => game.room);
    const now = new Date("2026-12-13T12:00:00Z");
    const child = (year: number) => ({ age: 2026 - year, birthDate: year + "-11-01" });
    expect(valleyGamesFor(undefined, rooms, now)).toEqual([]);
    expect(valleyGamesFor(child(2022), rooms, now)).toEqual([]);
    expect(valleyGamesFor(child(2021), rooms, now)).toEqual(VALLEY_GAMES);
    expect(valleyGamesFor(child(2018), ["cozy"], now)).toEqual([valleyGame("bloom-brook")]);
    expect(valleyGamesFor(child(2017), rooms, now)).toEqual([]);
    expect(valleyGame("not-a-game")).toBeUndefined();
  });

  it("gives Wool Run one home at each age: the Toybox at five, the Trail from six, never past a closed room", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    const wool = valleyGame("wool-run")!;
    const five = { age: 5, birthDate: "2021-11-01" }, seven = { age: 7, birthDate: "2019-11-01" };
    expect(valleyRoom(wool, five, now)).toBe("toybox");
    expect(valleyRoom(wool, seven, now)).toBe("trail");
    expect(valleyRoom(wool)).toBe("trail");
    expect(valleyGamesFor(five, ["toybox"], now)).toContain(wool);
    expect(valleyGamesFor(five, ["trail", "story", "cozy"], now)).not.toContain(wool);
    expect(valleyGamesFor(seven, ["trail"], now)).toEqual([wool]);
    expect(valleyGamesFor(seven, ["toybox"], now)).not.toContain(wool);
    expect(valleyGamesFor({ age: 4, birthDate: "2022-11-01" }, ["toybox", "trail"], now)).toEqual([]);
    for (const game of VALLEY_GAMES) if (game !== wool) expect(valleyRoom(game, five, now)).toBe(game.room);
  });

  for (let level = 0; level < 4; level++) {
    it("simulates every pad combination and stops at the first missed ring, course " + level, () => {
      for (let round = 0; round < 3; round++) {
        const rings = hoopPattern(level, round);
        for (let n = 0; n < 3 ** rings.length; n++) {
          const aim = rings.map((_,i) => Math.floor(n / 3 ** i) % 3);
          const miss = aim.findIndex((h,i) => h !== rings[i]);
          const run = flight(aim, rings);
          expect(firstMiss(aim, rings)).toBe(miss);
          const end = run.frames.at(-1)!;
          expect(end.ms).toBe(run.duration);
          if (miss < 0) expect(end).toMatchObject({ x: 87, y: FLOOR });
          else expect(end.x).toBeLessThan(87);
        }
      }
    });
    it("water only travels through connected channels, and hints solve both layouts " + level, () => {
      for (const replay of [0,1]) {
        const bed = brook(level, replay);
        const tiles = bed.start.slice();
        expect(flow(tiles, bed).complete).toBe(false);
        for (let i = 0; i < tiles.length * 3 && !flow(tiles, bed).complete; i++) {
          const { hint } = flow(tiles, bed);
          expect(hint).toBeDefined();
          tiles[hint!] = turn(tiles[hint!]);
        }
        expect(flow(tiles, bed).blooming).toEqual(bed.flowers);
        tiles[bed.source] = 0;
        expect(flow(tiles, bed).wet.size).toBe(0);
      }
    });
    it("offers a usable star or a recoverable undo on every reachable walk " + level, () => {
      const picture = PICTURES[level];
      function explore(path: number[]): boolean {
        const lines = unused(picture, path);
        if (!lines.length) return true;
        const at = path[path.length - 1];
        const exits = neighbors(lines, at).filter(i => explore([...path, i]));
        if (exits.length) expect(exits).toContain(nextStar(lines, at));
        else expect(nextStar(lines, at)).toBeUndefined();
        return exits.length > 0;
      }
      expect(explore([picture.walk[0]])).toBe(true);
    });
  }
});
