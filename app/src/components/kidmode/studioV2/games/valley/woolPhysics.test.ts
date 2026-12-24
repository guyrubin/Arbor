import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { STUDIO3_WOOL } from "../../../../../lib/studio3Art";
import { describe, expect, it } from "vitest";
import { WOOL_LEVELS, WOOL_MEADOW } from "./woolLevels";
import { BALL, BASKET, STEP, WORLD, YARN, ballHome, curve, cut, dist, lay, length, mirror, play, pull, resample, smooth, spool, startRun, stepRun, tuck,
  type Board, type Pt, type Scene, type Shape, type WoolLevel } from "./woolPhysics";

const shapes = ["wide", "tall"] as const;
const flat: Scene = { start: [200, 200], basket: [1300, 600] };
/** Lay every line of an idea from the one spool, as the board does. */
function laid(idea: readonly (readonly Pt[])[], board: Board, level: WoolLevel, drawn = false) {
  let left = spool(level, board);
  return idea.map(line => { const one = lay(drawn ? line : curve(line), board, left, !drawn); left -= length(one); return one; });
}
/** How far apart two lines run, on average, where both of them are. */
function apart(a: readonly Pt[], b: readonly Pt[]) {
  const at = (line: readonly Pt[], x: number) => line.reduce((best, p) => Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best)[1];
  const lo = Math.max(Math.min(...a.map(p => p[0])), Math.min(...b.map(p => p[0]))), hi = Math.min(Math.max(...a.map(p => p[0])), Math.max(...b.map(p => p[0])));
  const gaps = Array.from({ length: 21 }, (_, i) => { const x = lo + (hi - lo) * i / 20; return Math.abs(at(a, x) - at(b, x)); });
  return Math.max(...gaps);
}

describe("Wool Run: the yarn", () => {
  const wobble = Array.from({ length: 90 }, (_, i): Pt => [100 + i * 9, 300 + i * 2 + (i % 2 ? 14 : -14)]);
  it("lays even beads whatever the finger's speed, and keeps both ends", () => {
    const line = resample([[0, 0], [3, 0], [400, 0], [401, 300]]);
    for (let i = 1; i < line.length - 1; i++) expect(dist(line[i - 1], line[i])).toBeLessThanOrEqual(16.001);
    expect(line[0]).toEqual([0, 0]); expect(line.at(-1)).toEqual([401, 300]);
    expect(resample([[5, 5]])).toEqual([[5, 5]]);
    expect(resample([[5, 5], [5, 5]]).flat().every(Number.isFinite)).toBe(true);
  });
  it("takes the wobble out without moving the ends", () => {
    const line = smooth(wobble);
    expect(line[0]).toEqual(wobble[0]); expect(line.at(-1)).toEqual(wobble.at(-1));
    const rough = (l: readonly Pt[]) => l.slice(2).reduce((sum, p, i) => sum + Math.abs(p[1] - 2 * l[i + 1][1] + l[i][1]), 0) / l.length;
    expect(rough(line)).toBeLessThan(rough(resample(wobble)) / 5);
  });
  it("never gives more yarn than the spool holds", () => {
    expect(length(cut([[0, 0], [100, 0], [100, 100]], 150))).toBeCloseTo(150);
    expect(cut([[0, 0], [100, 0]], 500)).toEqual([[0, 0], [100, 0]]);
    expect(length(cut([[0, 0], [100, 0]], 0))).toBe(0);
  });
  it("slips yarn that starts on the ball underneath it, and leaves a far line alone", () => {
    const [x, y] = ballHome(flat);
    const line = tuck(smooth([[x, y], [x + 500, y + 200]]), flat);
    for (const [px, py] of line) if (Math.abs(px - x) < BALL) expect(py).toBeGreaterThanOrEqual(flat.start[1] + YARN - 1e-6);
    expect(line.at(-1)).toEqual([x + 500, y + 200]);
    const far: Pt[] = [[700, 500], [900, 520]];
    expect(tuck(far, flat)).toEqual(far);
  });
  it("pulls one end and leaves the other where it was", () => {
    const line: Pt[] = [[0, 0], [100, 0], [200, 0]];
    expect(pull(line, 1, [200, 80])).toEqual([[0, 0], [100, 40], [200, 80]]);
    expect(pull(line, 0, [0, 80])).toEqual([[0, 80], [100, 40], [200, 0]]);
  });
});

describe("Wool Run: the ball", () => {
  const through = (scene: Scene, shape: Shape, lines: readonly (readonly Pt[])[]) => play(scene, shape, lines);
  it("gives the same run every time", () => {
    const board = WOOL_LEVELS[9].boards.wide, lines = laid(board.ideas[0], board, WOOL_LEVELS[9]);
    expect(through(board, "wide", lines)).toEqual(through(board, "wide", lines));
  });
  it("rolls instead of sliding, and picks up speed downhill", () => {
    const run = startRun(flat, "wide", [lay([[200, 211], [1200, 560]], flat, 9999)]);
    const speeds: number[] = [];
    for (let i = 0; i < 1.8 / STEP; i++) { stepRun(run); if (i % 60 === 0) speeds.push(Math.hypot(run.vx, run.vy)); }
    expect(run.onYarn).toBe(true);
    expect(run.spin * BALL / Math.hypot(run.vx, run.vy)).toBeCloseTo(1, 1);
    expect(speeds.at(-1)!).toBeGreaterThan(speeds[0] * 1.8);
  });
  it("never passes through yarn, however fast it lands", () => {
    const scene: Scene = { start: [200, 200], basket: [1300, 600] };
    for (const drop of [100, 300, 600]) {
      const run = startRun(scene, "wide", [[[500, 700], [900, 700]]]);
      Object.assign(run, { x: 700, y: 640 - drop, vx: 0, vy: 1600 });
      for (let i = 0; i < 400; i++) { stepRun(run); expect(run.y).toBeLessThan(700); }
    }
  });
  it("bounces a little less each time on yarn, and always the same good hop on a mushroom", () => {
    const run = startRun({ ...flat, pads: [[700, 600]] }, "wide", []);
    Object.assign(run, { x: 700, y: 300, vx: 60, vy: 0 });
    let top = 999, hopped = false;
    for (let i = 0; i < 500; i++) { if (stepRun(run).some(event => event.kind === "pad")) hopped = true; if (hopped) top = Math.min(top, run.y); if (hopped && run.vy > 0) break; }
    expect(600 - BALL - top).toBeGreaterThan(300);
    const dull = startRun(flat, "wide", [[[500, 600], [900, 600]]]);
    Object.assign(dull, { x: 700, y: 300, vx: 0, vy: 0 });
    let hit = false, high = 999;
    for (let i = 0; i < 700; i++) { stepRun(dull); hit ||= dull.onYarn; if (hit) high = Math.min(high, dull.y); }
    expect(high).toBeGreaterThan(400);
  });
  it("a ball that flies past bumps the friend and drops in; the basket never swallows one from the side", () => {
    const over = startRun(flat, "wide", []);
    Object.assign(over, { x: 1180, y: 380, vx: 700, vy: 0 });
    const kinds: string[] = [];
    while (!over.ending) kinds.push(...stepRun(over).map(event => event.kind));
    expect(over.ending).toBe("basket"); expect(kinds).toContain("friend");
    const low = startRun(flat, "wide", []);
    Object.assign(low, { x: 1000, y: 600 + BASKET.tall * .6, vx: 500, vy: 0 });
    while (!low.ending) stepRun(low);
    expect(low.ending).toBe("ground");
  });
  it("a scribble, a wall, a bowl and a line over the ball all come to a gentle end", () => {
    const scribble = Array.from({ length: 200 }, (_, i): Pt => [500 + Math.sin(i / 3) * 280, 400 + Math.cos(i / 4.3) * 200]);
    const [x, y] = ballHome(flat);
    for (const line of [scribble, [[330, 60], [330, 700]], [[200, 200], [500, 500], [800, 200]], [[100, y - 60], [x, y - 80], [320, y - 60]], [[x, y], [x, y]]] as Pt[][]) {
      const run = play(flat, "wide", [lay(line, flat, 3000)]);
      expect(["ground", "rest", "basket"]).toContain(run.ending);
      expect(run.seconds).toBeLessThan(14.1);
      expect(run.path.flat().every(Number.isFinite)).toBe(true);
    }
  });
});

describe("Wool Run: every hill", () => {
  it("is ten hills, one new idea at a time, with generous yarn", () => {
    expect(WOOL_LEVELS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(WOOL_LEVELS.map(level => level.idea)).size).toBe(WOOL_LEVELS.length);
    expect(WOOL_LEVELS.map(level => level.idea).slice(0, 8)).toEqual(["slope", "over", "gap", "bounce", "wind", "two", "cloud", "swing"]);
    expect(new Set(WOOL_LEVELS.map(level => level.friend)).size).toBe(3);
  });
  for (const [i, level] of [...WOOL_LEVELS, WOOL_MEADOW].entries()) for (const shape of shapes) {
    const board = level.boards[shape], { w, floor } = WORLD[shape];
    const flipped = mirror(board, w);
    it(`${i + 1} ${level.idea}, ${shape}: everything stands on the board and doing nothing does not solve it`, () => {
      const points: Pt[] = [ballHome(board), [board.basket[0], board.basket[1] + BASKET.tall], ...(board.mounds ?? []), ...(board.pads ?? []), ...(board.buttons ?? []),
        ...(board.clouds ?? []).flatMap(c => [c.from, c.to]), ...(board.swings ?? []).flatMap((s): Pt[] => [s.peg, [s.peg[0], s.peg[1] + s.length]]), ...board.ideas.flat(2)];
      for (const [x, y] of points) { expect(x).toBeGreaterThan(BALL - 1); expect(x).toBeLessThan(w - 30); expect(y).toBeGreaterThan(BALL); expect(y).toBeLessThanOrEqual(floor); }
      // The meadow is only for fun; every hill needs a drawing.
      if (level !== WOOL_MEADOW) for (const one of [board, flipped]) expect(play(one, shape, []).ending).not.toBe("basket");
      expect(mirror(flipped, w).start).toEqual(board.start);
    });
    if (level === WOOL_MEADOW) continue;
    it(`${i + 1} ${level.idea}, ${shape}: at least two clearly different drawings work, both ways round`, () => {
      expect(board.ideas.length).toBeGreaterThanOrEqual(2);
      for (const idea of board.ideas) {
        expect(idea.length).toBeLessThanOrEqual(level.lines);
        const lines = laid(idea, board, level);
        lines.forEach((line, n) => expect(dist(line.at(-1)!, curve(idea[n]).at(-1)!), "the spool reaches the end").toBeLessThan(1));
        expect(play(board, shape, lines).ending).toBe("basket");
        expect(play(flipped, shape, lines.map(line => line.map(([x, y]): Pt => [w - x, y]))).ending).toBe("basket");
      }
      for (let a = 0; a < board.ideas.length; a++) for (let b = 0; b < a; b++)
        expect(apart(curve(board.ideas[a][0]), curve(board.ideas[b][0])), `ideas ${b} and ${a}`).toBeGreaterThan(BALL);
      // Each button lies on a way somebody takes.
      const sewn = new Set(board.ideas.flatMap(idea => [...play(board, shape, laid(idea, board, level)).sewn]));
      expect(sewn.size).toBeGreaterThanOrEqual(2);
    });
    it(`${i + 1} ${level.idea}, ${shape}: a small, shaky hand still gets there`, () => {
      let seed = 7;
      const shake = (p: Pt): Pt => { const next = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5; return [p[0] + next() * 40, p[1] + next() * 40]; };
      let good = 0, tries = 0;
      for (const idea of board.ideas) for (let n = 0; n < 12; n++) {
        // A finger's own wobble, bead by bead, on top of aiming a little off.
        const drawn = idea.map(line => curve(line.map(shake)).map(p => [p[0] + shake([0, 0])[0] / 5, p[1] + shake([0, 0])[1] / 5] as Pt));
        tries++; if (play(board, shape, laid(drawn, board, level, true)).ending === "basket") good++;
      }
      expect(good / tries).toBeGreaterThanOrEqual(.7);
    });
  }
});

describe("Wool Run art", () => {
  it("every picture is on disk, small enough for a cheap tablet, and recorded byte for byte", () => {
    const root = path.join(__dirname, "../../../../../../..");
    const record = JSON.parse(readFileSync(path.join(root, "docs/design/kids-studio-felt-art-wool.json"), "utf8"));
    const listed = new Map<string, { sha256: string; what: string }>(record.files.map((file: { path: string }) => [file.path, file]));
    const used = (value: unknown): string[] => typeof value === "string" ? [value] : Object.values(value as object).flatMap(used);
    const files = used(STUDIO3_WOOL);
    expect([...listed.keys()].sort()).toEqual([...files].sort());
    for (const file of files) {
      const bytes = readFileSync(path.join(root, "app/public", file));
      expect(bytes.length, file).toBeLessThan(250_000);
      expect(createHash("sha256").update(bytes).digest("hex"), file).toBe(listed.get(file)!.sha256);
      expect(listed.get(file)!.what, file).toBeTruthy();
    }
  });
});
