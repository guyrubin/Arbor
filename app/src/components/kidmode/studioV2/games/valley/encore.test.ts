import { describe, expect, it } from "vitest";
import { brook, flow, turn } from "./brook";
import { FLOOR, HEIGHT, flight, hoopPattern, nearestHeight } from "./hoops";
import { neighbors, nextStar, recoverTrail, starPicture, unused } from "./stars";

describe("Valley encore courses", () => {
  it("chooses the displayed apex for touch, keyboard and preview", () => {
    for (const [i, height] of HEIGHT.entries()) {
      expect(nearestHeight(FLOOR - height)).toBe(i);
      expect(nearestHeight(FLOOR - height + 5)).toBe(i);
    }
    expect(nearestHeight(-90)).toBe(2);
    expect(nearestHeight(220)).toBe(0);
    for (let level = 0; level < 4; level++) {
      const rings = hoopPattern(level, 1);
      const result = flight(rings, rings);
      expect(result.miss).toBe(-1);
      expect(result.frames.at(-1)).toMatchObject({x: 87, y: FLOOR});
      for (let i = 1; i < result.frames.length; i++) expect(result.frames[i].ms).toBeGreaterThan(result.frames[i-1].ms);
    }
  });

  it("opens replay on a different garden, even when the first route is symmetric", () => {
    const first = brook(0, 0);
    const replay = brook(0, 1);
    expect(replay.source).not.toBe(first.source);
    expect(replay.order.length).toBeGreaterThan(first.order.length);
    expect(replay.start).not.toEqual(first.start);
  });

  it("waters every flower and never credits a dry branch in any garden", () => {
    for (let round = 0; round < 4; round++) for (let level = 0; level < 4; level++) {
      const bed = brook(level, round);
      const tiles = [...bed.start];
      expect(flow(tiles, bed).complete).toBe(false);
      for (let step = 0; step < tiles.length * 3; step++) {
        const { hint, wet, distance, blooming, complete } = flow(tiles, bed);
        expect([...distance.keys()]).toEqual([...wet]);
        expect(blooming.every(index => wet.has(index))).toBe(true);
        if (complete) break;
        expect(hint).toBeDefined();
        tiles[hint!] = turn(tiles[hint!]);
      }
      const end = flow(tiles, bed);
      expect(end.blooming).toEqual(bed.flowers);
      expect(end.distance.get(bed.source)).toBe(0);
      expect(bed.flowers.every(cell => end.distance.get(cell)! >= bed.size - 1)).toBe(true);
    }
  });

  it("recovers every blocked prefix with a playable suggestion and preserves legal choices", () => {
    const pictures = new Set<string>();
    let recovered = 0;
    for (let level = 0; level < 4; level++) for (let replay = 0; replay < 4; replay++) {
      const picture = starPicture(level, replay);
      pictures.add(picture.name.en);
      expect(picture.name.he).toBeTruthy();
      for (const facet of picture.facets) {
        expect(new Set(facet).size).toBe(3);
        expect(facet.every(i => picture.points[i])).toBe(true);
      }
      const visit = (path: number[]) => {
        const lines = unused(picture, path);
        if (!lines.length) return;
        const at = path.at(-1)!;
        const hint = nextStar(lines, at);
        if (hint === undefined) {
          const safe = recoverTrail(picture, path);
          expect(safe.length).toBeLessThan(path.length);
          expect(safe).toEqual(path.slice(0, safe.length));
          expect(nextStar(unused(picture, safe), safe.at(-1)!)).toBeDefined();
          recovered++;
        } else {
          expect(neighbors(lines, at)).toContain(hint);
        }
        for (const next of neighbors(lines, at)) visit([...path, next]);
      };
      visit([picture.walk[0]]);
    }
    expect(pictures.size).toBe(8);
    expect(recovered).toBeGreaterThan(0);
  });
});
