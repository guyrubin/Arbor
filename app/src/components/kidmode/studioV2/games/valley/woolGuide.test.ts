import { describe, expect, it } from "vitest";
import { nearbyIdea } from "./woolGuide";
import { WOOL_LEVELS, WOOL_MEADOW } from "./woolLevels";
import { WORLD, curve, lay, mirror, play, type Pt } from "./woolPhysics";

describe("Wool Run routes", () => {
  for (const shape of ["tall", "wide"] as const) {
    const width = WORLD[shape].w;
    const board = WOOL_MEADOW.boards[shape];
    it(`carries a wet ball towards the basket on a ${shape} meadow in either direction`, () => {
      const [x, y] = board.start;
      const [dx, dy] = shape === "wide" ? [300, 370] : [220, 345];
      const line = lay(curve([[x, y + 11], [x + dx / 2, y + 11 + dy / 2], [x + dx, y + 11 + dy]]), board, 5000, true);
      for (const flipped of [false, true]) {
        const scene = flipped ? mirror(board, width) : board;
        const stroke = flipped ? line.map(([x, y]): Pt => [width - x, y]) : line;
        const result = play(scene, shape, [stroke]);
        expect(result.ending).toBe("basket");
        expect(result.events.filter(event => event.kind === "splash")).toHaveLength(1);
        expect(result.path).toEqual(play(scene, shape, [stroke]).path);
        expect(play(scene, shape, []).ending).not.toBe("basket");
      }
    });
    it(`traces the child's closest line even if drawn backwards (${shape})`, () => {
      expect(nearbyIdea(board, [], 1)).toBe(0);
      for (const level of WOOL_LEVELS) {
        for (const scene of [level.boards[shape], mirror(level.boards[shape], width)]) {
          expect(nearbyIdea(scene, [], 0)).toBe(0);
          expect(nearbyIdea(scene, [], 1)).toBe(1);
          scene.ideas.forEach((idea, i) => {
            expect(nearbyIdea(scene, idea.map(line => curve(line).reverse()), 0)).toBe(i);
          });
        }
      }
    });
  }
});
