/** Wool Run: a ball of wool rolls along the yarn a child draws.
 *  Pure and deterministic: a fixed step, no clock, no random numbers, no DOM. The same yarn
 *  always gives the same run, so a child can change one thing and see what it did.
 *  Units are board units (see WORLD); y grows downwards. */
export type Pt = readonly [number, number];
export type Shape = "wide" | "tall";
/** Two boards, so the hill is a real picture on a phone held either way. */
export const WORLD: Record<Shape, { w: number; h: number; floor: number }> = {
  wide: { w: 1500, h: 860, floor: 790 },
  tall: { w: 900, h: 1200, floor: 1120 },
};
export const BALL = 46;
/** Half the thickness of the yarn. */
export const YARN = 11;
export const STEP = 1 / 240;
const G = 1500;
const TOP_SPEED = 1700;
const SET_OFF = 160;

export const BASKET = { half: 84, tall: 122 };
/** A friend behind the basket: a ball that flies past bumps their tummy and drops in. */
export const FRIEND = { away: 104, tall: 250 };
export const friendSide = (scene: Scene) => scene.friendSide ?? scene.dir ?? 1;
export const PAD = { half: 98, cap: 74, tall: 168 };
export const CLOUD = { half: 122, thick: 58 };

export interface Scene {
  /** The crest of the hill the ball waits on. */
  start: Pt;
  /** The middle of the basket's rim. */
  basket: Pt;
  /** Which way the ball sets off. A mirrored board sets off to the left. */
  dir?: 1 | -1;
  /** The ball can wait on a cloud, so the way is free underneath. */
  aloft?: boolean;
  /** Where the friend stands behind the basket, when it is not ahead of the ball. */
  friendSide?: 1 | -1;
  /** Extra felt hills (crest) in the way or holding something up. */
  mounds?: readonly Pt[];
  /** Felt mushrooms: the top of the cap. */
  pads?: readonly Pt[];
  /** A pinwheel's breath: centre, half width, half height, and the push. */
  puffs?: readonly { at: Pt; half: Pt; push: Pt }[];
  /** A cloud waits, carries the ball, then tips it off. */
  clouds?: readonly { from: Pt; to: Pt }[];
  /** A loop hanging from a peg. */
  swings?: readonly { peg: Pt; length: number }[];
  /** Horizontal surface and banks of the meadow brook. Positive current follows play. */
  brook?: { left: number; right: number; surface: number; current: number };
  buttons?: readonly Pt[];
}
export interface Board extends Scene {
  /** Ready-made yarn: the hint traces the first, the ready lines offer all of them. */
  ideas: readonly (readonly (readonly Pt[])[])[];
}
export interface WoolLevel {
  idea: "slope" | "over" | "gap" | "bounce" | "wind" | "two" | "cloud" | "swing" | "mix" | "grand" | "meadow";
  friend: "aya" | "pep" | "chock";
  lines: number;
  /** Yarn on the spool, in multiples of the straight way from ball to basket. */
  spool: number;
  boards: Record<Shape, Board>;
}

const HILL_HALF = 108;
/** The crest both the picture and the ball use: x offset, drop. */
const CREST: readonly Pt[] = [[-HILL_HALF, 96], [-100, 48], [-78, 17], [-42, 3], [0, 0], [42, 3], [78, 17], [100, 48], [HILL_HALF, 96]];
export const HILL = { half: HILL_HALF, crest: CREST };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const length = (line: readonly Pt[]) => line.slice(1).reduce((sum, p, i) => sum + dist(line[i], p), 0);
export const ballHome = (scene: Scene): Pt => [scene.start[0], scene.start[1] - BALL];
/** How much yarn the spool holds. */
export const spool = (level: WoolLevel, scene: Scene) => Math.round(level.spool * dist(scene.start, scene.basket));

export function mirror(board: Board, w: number): Board {
  const flip = ([x, y]: Pt): Pt => [w - x, y];
  return {
    start: flip(board.start), basket: flip(board.basket), dir: board.dir === -1 ? 1 : -1, aloft: board.aloft,
    friendSide: friendSide(board) === 1 ? -1 : 1,
    brook: board.brook && { ...board.brook, left: w - board.brook.right, right: w - board.brook.left },
    mounds: board.mounds?.map(flip), pads: board.pads?.map(flip), buttons: board.buttons?.map(flip),
    puffs: board.puffs?.map(p => ({ at: flip(p.at), half: p.half, push: [-p.push[0], p.push[1]] as Pt })),
    clouds: board.clouds?.map(c => ({ from: flip(c.from), to: flip(c.to) })),
    swings: board.swings?.map(s => ({ peg: flip(s.peg), length: s.length })),
    ideas: board.ideas.map(idea => idea.map(line => line.map(flip))),
  };
}

/* ── the yarn ─────────────────────────────────────────────────────────────── */

const GAP = 16;
/** Even beads along a line, whatever the finger's speed was. */
export function resample(line: readonly Pt[], gap = GAP): Pt[] {
  if (line.length < 2) return [...line];
  const out: Pt[] = [line[0]];
  let need = gap;
  for (let i = 1; i < line.length; i++) {
    let [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    let left = Math.hypot(bx - ax, by - ay);
    while (left >= need) {
      ax += (bx - ax) * need / left; ay += (by - ay) * need / left;
      out.push([ax, ay]);
      left -= need;
      need = gap;
    }
    need -= left;
  }
  const end = line[line.length - 1];
  if (dist(out[out.length - 1], end) > gap / 3) out.push(end);
  return out;
}

/** Takes the wobble out of a small hand and leaves the shape it meant. The ends stay put. */
export function smooth(line: readonly Pt[], passes = 5): Pt[] {
  let now = resample(line);
  for (let n = 0; n < passes; n++) now = now.map((p, i) => i === 0 || i === now.length - 1 ? p
    : [(now[i - 1][0] + 2 * p[0] + now[i + 1][0]) / 4, (now[i - 1][1] + 2 * p[1] + now[i + 1][1]) / 4]);
  return now;
}

/** As much of the line as the spool can give. */
export function cut(line: readonly Pt[], yarn: number): Pt[] {
  let left = yarn;
  for (let i = 1; i < line.length; i++) {
    const step = dist(line[i - 1], line[i]);
    if (step > left) {
      const t = left / step;
      return [...line.slice(0, i), [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]];
    }
    left -= step;
  }
  return [...line];
}

/** Children start their line ON the ball. Yarn laid there slips under it, onto the crest, and
 *  eases back to where it was drawn, so the ball always sets off on top. */
export function tuck(line: readonly Pt[], scene: Scene): Pt[] {
  const [cx, top] = scene.start;
  const band = BALL + 12, rest = top + YARN;
  const need = line.reduce((most, [x, y]) => Math.abs(x - cx) < band && y > top - 3 * BALL && y < rest ? Math.max(most, rest - y) : most, 0);
  if (!need) return [...line];
  return line.map(([x, y]) => {
    const u = clamp(1 - Math.max(0, Math.abs(x - cx) - band) / 190, 0, 1);
    return y > rest || y < top - 3 * BALL ? [x, y] : [x, Math.min(Math.max(y, rest), y + need * u * u * (3 - 2 * u))];
  });
}

/** Pull one end of a line somewhere new. The far end stays, the middle follows. */
export function pull(line: readonly Pt[], end: 0 | 1, to: Pt): Pt[] {
  const from = line[end ? line.length - 1 : 0];
  const dx = to[0] - from[0], dy = to[1] - from[1];
  return line.map(([x, y], i) => {
    const t = i / (line.length - 1), u = end ? t : 1 - t;
    return [x + dx * u, y + dy * u];
  });
}

/** Ready-made yarn is written as a few points; this draws the curve through them. */
export function curve(points: readonly Pt[]): Pt[] {
  const at = (i: number) => points[clamp(i, 0, points.length - 1)];
  const out: Pt[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 1; k <= 12; k++) {
      const t = k / 12;
      const mix = (n: 0 | 1) => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      out.push([mix(0), mix(1)]);
    }
  }
  return resample(out);
}

/* ── the run ──────────────────────────────────────────────────────────────── */

export type RunEvent =
  | { kind: "tap" | "pad" | "friend" | "plop" | "splash" | "grab" | "let-go" | "board" | "tip"; at: Pt; force: number; index?: number }
  | { kind: "button"; index: number };
export type Ending = "basket" | "ground" | "rest";
export interface Run {
  scene: Scene; shape: Shape; lines: readonly (readonly Pt[])[];
  dir: 1 | -1;
  t: number; x: number; y: number; vx: number; vy: number;
  /** Turning speed and how far the ball has turned. */
  spin: number; turn: number;
  /** The way out of the last soft bump, for squash. */
  hit: Pt; squash: number;
  onYarn: boolean;
  ride: { index: number; t: number; dx: number; done: boolean } | null;
  swing: { index: number; angle: number; speed: number } | null;
  /** Where each cloud is now. */
  clouds: Pt[];
  spent: Set<string>;
  sewn: Set<number>;
  slow: number; grounded: number;
  /** Rocking to and fro in a dip: the way it last went, and how often it has turned. */
  way: number; rocks: number;
  ending: Ending | null;
}

export function startRun(scene: Scene, shape: Shape, lines: readonly (readonly Pt[])[]): Run {
  const [x, y] = ballHome(scene);
  const dir = scene.dir ?? 1;
  return { scene, shape, lines, dir, t: 0, x, y, vx: SET_OFF * dir, vy: 0, spin: SET_OFF * dir / BALL, turn: 0, hit: [0, -1], squash: 0,
    onYarn: false, ride: null, swing: null, clouds: (scene.clouds ?? []).map(c => c.from), spent: new Set(), sewn: new Set(),
    slow: 0, grounded: 0, way: dir, rocks: 0, ending: null };
}

interface Touch { nx: number; ny: number; deep: number }
/** The longest bead of a line, so a far-away ball can skip most of it. */
const beads = new WeakMap<readonly Pt[], number>();
function nearest(line: readonly Pt[], x: number, y: number, reach: number): Touch | null {
  let best = reach * reach, px = 0, py = 0, found = false;
  let bead = beads.get(line);
  if (!bead) beads.set(line, bead = Math.max(1, ...line.slice(1).map((p, i) => dist(line[i], p))));
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const ex = bx - ax, ey = by - ay, size = ex * ex + ey * ey;
    const u = size ? clamp(((x - ax) * ex + (y - ay) * ey) / size, 0, 1) : 0;
    const qx = ax + ex * u, qy = ay + ey * u;
    const d = (x - qx) ** 2 + (y - qy) ** 2;
    if (d < best) { best = d; px = qx; py = qy; found = true; }
    else if (d > 4 * reach * reach) i += Math.max(0, Math.floor((Math.sqrt(d) - reach) / bead) - 1);
  }
  if (!found) return null;
  const d = Math.sqrt(best);
  return d < 1e-6 ? { nx: 0, ny: -1, deep: reach } : { nx: (x - px) / d, ny: (y - py) / d, deep: reach - d };
}

const hillLine = ([x, y]: Pt, floor: number): Pt[] =>
  [[x - HILL_HALF, floor], ...CREST.map(([dx, dy]): Pt => [x + dx, y + dy]), [x + HILL_HALF, floor]];
const capLine = ([x, y]: Pt): Pt[] => Array.from({ length: 13 }, (_, i): Pt => {
  const a = Math.PI * (1 - i / 12);
  return [x + Math.cos(a) * PAD.half, y + PAD.cap * (1 - Math.sin(a))];
});

const solids = new WeakMap<Scene, { hills: Pt[][]; caps: Pt[][]; sides: Pt[][]; friend: Pt[] }>();
function solidsOf(scene: Scene, floor: number) {
  let made = solids.get(scene);
  if (!made) {
    const [bx, by] = scene.basket;
    const fx = bx + friendSide(scene) * FRIEND.away;
    made = {
      friend: [[fx, by - FRIEND.tall], [fx, by]],
      hills: [
        scene.aloft ? CREST.slice(1, -1).map(([dx, dy]): Pt => [scene.start[0] + dx, scene.start[1] + dy]) : hillLine(scene.start, floor),
        ...[[bx, by + BASKET.tall] as Pt, ...(scene.mounds ?? [])].map(p => hillLine(p, floor)),
      ],
      caps: (scene.pads ?? []).map(capLine),
      sides: [[[bx - BASKET.half, by], [bx - BASKET.half + 16, by + BASKET.tall]], [[bx + BASKET.half, by], [bx + BASKET.half - 16, by + BASKET.tall]]],
    };
    solids.set(scene, made);
  }
  return made;
}

/** One soft bump: the normal part bounces, the rest turns into roll. */
function bump(run: Run, { nx, ny, deep }: Touch, bounce: number, grip = 1): number {
  run.x += nx * deep; run.y += ny * deep;
  const into = run.vx * nx + run.vy * ny;
  if (into >= 0) return 0;
  const force = -into;
  const push = force * (1 + (force > 150 ? bounce : 0));
  run.vx += push * nx; run.vy += push * ny;
  const slip = -run.vx * ny + run.vy * nx - run.spin * BALL;
  const turn = clamp(-slip / 3, -grip * push, grip * push);
  run.vx += -ny * turn; run.vy += nx * turn;
  run.spin -= turn * 2 / BALL;
  if (force > 110) { run.hit = [nx, ny]; run.squash = Math.max(run.squash, Math.min(1, force / 900)); }
  return force;
}

export function stepRun(run: Run): RunEvent[] {
  if (run.ending) return [];
  const { scene, shape, dir } = run;
  const { w, floor } = WORLD[shape];
  const events: RunEvent[] = [];
  const at = (): Pt => [run.x, run.y];
  run.t += STEP;
  run.squash *= .975;
  run.onYarn = false;

  scene.clouds?.forEach(({ from, to }, i) => {
    if (run.ride?.index !== i) return;
    const u = clamp(run.ride.t / 1.7, 0, 1), s = u * u * (3 - 2 * u);
    run.clouds[i] = [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s];
  });

  if (run.ride) {
    // Sitting on a cloud: the ball settles in the middle and goes where the cloud goes.
    const [cx, cy] = run.clouds[run.ride.index];
    run.ride.t += STEP;
    run.ride.dx *= 1 - 4 * STEP;
    run.x = cx + run.ride.dx; run.y += (cy - BALL + 8 - run.y) * Math.min(1, 26 * STEP);
    run.turn += run.spin * STEP; run.spin *= 1 - 3 * STEP;
    if (run.ride.t >= 1.95) {
      run.spent.add("cloud" + run.ride.index);
      run.ride = null;
      run.vx = 300 * dir; run.vy = -210; run.spin = run.vx / BALL;
      events.push({ kind: "tip", at: at(), force: 300 });
    }
  } else if (run.swing) {
    const s = run.swing, { peg, length: long } = scene.swings![s.index];
    s.speed += -(G / long) * Math.sin(s.angle) * STEP;
    s.angle += s.speed * STEP;
    run.x = peg[0] + Math.sin(s.angle) * long; run.y = peg[1] + Math.cos(s.angle) * long;
    run.vx = s.speed * long * Math.cos(s.angle); run.vy = -s.speed * long * Math.sin(s.angle);
    run.turn += s.speed * STEP;
    if (s.angle * dir >= .8) {
      run.spent.add("swing" + s.index);
      run.swing = null;
      run.spin = run.vx / BALL;
      events.push({ kind: "let-go", at: at(), force: Math.hypot(run.vx, run.vy) });
    }
  } else {
    let ax = 0, ay = G;
    // The felt ball displaces more water as it sinks. Wet drag settles it
    // near the surface; the current carries it towards the far bank.
    const water = scene.brook;
    if (water && run.x >= water.left && run.x <= water.right && run.y + BALL > water.surface) {
      const wet = clamp((run.y + BALL - water.surface) / (2 * BALL), 0, 1);
      ax += (water.current * dir - run.vx) * 6 * wet;
      ay -= (G * 2.6 + run.vy * 11) * wet;
      run.grounded = 0;
      if (!run.spent.has("splash")) {
        run.spent.add("splash");
        events.push({ kind: "splash", at: [run.x, water.surface], force: Math.abs(run.vy) });
      }
    }
    for (const { at: [px, py], half, push } of scene.puffs ?? []) {
      if (Math.abs(run.x - px) < half[0] && Math.abs(run.y - py) < half[1]) {
        // A breath, not a cannon: it stops pushing once the ball is sailing along.
        if (run.vx * Math.sign(push[0]) < 300) ax += push[0];
        if (run.vy > -600) ay += push[1];
        // Even a ball on the grass gets picked up again.
        run.grounded = 0;
      }
    }
    run.vx += ax * STEP; run.vy += ay * STEP;
    const slowBy = 1 - .06 * STEP;
    run.vx *= slowBy; run.vy *= slowBy;
    const speed = Math.hypot(run.vx, run.vy);
    if (speed > TOP_SPEED) { run.vx *= TOP_SPEED / speed; run.vy *= TOP_SPEED / speed; }
    run.x += run.vx * STEP; run.y += run.vy * STEP;
    run.turn += run.spin * STEP;

    const { hills, caps, sides, friend } = solidsOf(scene, floor);
    // Twice, so yarn laid against a hill settles instead of trembling.
    for (let pass = 0; pass < 2; pass++) {
      for (const line of run.lines) {
        const touch = nearest(line, run.x, run.y, BALL + YARN);
        if (!touch) continue;
        const force = bump(run, touch, .22);
        run.onYarn = true;
        if (force > 260) events.push({ kind: "tap", at: [run.x - touch.nx * BALL, run.y - touch.ny * BALL], force });
      }
      // The bare shoulder of a hill is grippy: without yarn the ball just tumbles off.
      for (const line of hills) {
        const touch = nearest(line, run.x, run.y, BALL);
        if (touch && !run.onYarn && Math.abs(touch.nx) > .4 && Math.hypot(run.vx, run.vy) > 130) { run.vx *= 1 - 14 * STEP; run.vy *= 1 - 14 * STEP; run.spin *= 1 - 14 * STEP; }
        if (touch) { const force = bump(run, touch, .25); if (force > 260) events.push({ kind: "tap", at: at(), force }); }
      }
      for (const line of sides) { const touch = nearest(line, run.x, run.y, BALL); if (touch) bump(run, touch, .2); }
      const hug = nearest(friend, run.x, run.y, BALL);
      if (hug) { const force = bump(run, hug, .12); if (force > 90) events.push({ kind: "friend", at: at(), force }); }
      caps.forEach((line, index) => {
        const touch = nearest(line, run.x, run.y, BALL);
        if (!touch) return;
        if (touch.ny > -.25 || run.vy < -40) { bump(run, touch, .3); return; }
        run.x += touch.nx * touch.deep; run.y += touch.ny * touch.deep;
        // A springy cap always gives the same good hop, up and onwards.
        run.vy = -1010;
        run.vx = clamp(run.vx * .82 + touch.nx * 160, -430, 430);
        if (run.vx * dir < 170) run.vx = 170 * dir;
        run.hit = [0, -1]; run.squash = 1;
        events.push({ kind: "pad", at: at(), force: 1010, index });
      });
    }
    run.clouds.forEach(([cx, cy], index) => {
      if (run.ride || run.spent.has("cloud" + index)) return;
      if (Math.abs(run.x - cx) < CLOUD.half && run.y + BALL > cy && run.y < cy + CLOUD.thick && run.vy > -60) {
        run.ride = { index, t: 0, dx: run.x - cx, done: false };
        run.squash = .8; run.hit = [0, -1]; run.vx = run.vy = 0;
        events.push({ kind: "board", at: at(), force: 500, index });
      }
    });
    scene.swings?.forEach(({ peg, length: long }, index) => {
      if (run.ride || run.swing || run.spent.has("swing" + index)) return;
      if (Math.hypot(run.x - peg[0], run.y - peg[1] - long) > BALL + 44) return;
      const angle = clamp(Math.atan2(run.x - peg[0], run.y - peg[1]), -.7, .7);
      const now = (run.vx * Math.cos(angle) - run.vy * Math.sin(angle)) / long * dir;
      // Enough swing to clear the far side, however gently the ball arrived.
      const least = Math.sqrt(Math.max(0, 2 * G / long * (Math.cos(angle) - Math.cos(1.12))));
      run.swing = { index, angle, speed: clamp(now, least, least * 1.12) * dir };
      events.push({ kind: "grab", at: at(), force: 300, index });
    });

    if (run.y < BALL) { run.y = BALL; run.vy = Math.max(0, run.vy); }
    if (run.x < BALL) { run.x = BALL; run.vx = Math.abs(run.vx) * .6; run.spin *= -.4; }
    if (run.x > w - BALL) { run.x = w - BALL; run.vx = -Math.abs(run.vx) * .6; run.spin *= -.4; }
    if (run.y > floor - BALL) {
      const force = run.vy;
      run.y = floor - BALL;
      if (!run.grounded) events.push({ kind: "plop", at: [run.x, floor], force });
      run.squash = Math.max(run.squash, Math.min(1, force / 800)); run.hit = [0, -1];
      run.vy = force > 120 ? -force * .34 : 0;
      run.vx *= force > 120 ? .7 : 1 - 2.4 * STEP;
      run.spin = run.vx / BALL;
      run.grounded = run.grounded || run.t;
    }
  }

  scene.buttons?.forEach(([bx, by], index) => {
    if (!run.sewn.has(index) && Math.hypot(run.x - bx, run.y - by) < BALL + 40) {
      run.sewn.add(index); events.push({ kind: "button", index });
    }
  });

  const [bx, by] = scene.basket;
  if (!run.ride && !run.swing && Math.abs(run.x - bx) < BASKET.half + 4 && run.y > by - BALL - 20 && run.y < by + 44) run.ending = "basket";
  else if (run.grounded && run.t - run.grounded > 1) run.ending = "ground";
  else {
    const still = !run.ride && !run.swing && Math.hypot(run.vx, run.vy) < 26;
    run.slow = still ? run.slow + STEP : 0;
    if (run.onYarn && Math.abs(run.vx) > 8 && Math.sign(run.vx) !== run.way) { run.way = -run.way; run.rocks++; }
    if (run.slow > .8 || run.rocks > 4 || run.t > 14) run.ending = "rest";
  }
  return events;
}

/** A whole run at once: the reduced-motion ending and the tests. */
export function play(scene: Scene, shape: Shape, lines: readonly (readonly Pt[])[]) {
  const run = startRun(scene, shape, lines);
  const path: Pt[] = [[run.x, run.y]];
  const events: RunEvent[] = [];
  for (let i = 0; !run.ending; i++) {
    events.push(...stepRun(run));
    if (i % 4 === 0) path.push([run.x, run.y]);
  }
  path.push([run.x, run.y]);
  return { ending: run.ending, path, events, seconds: run.t, sewn: run.sewn };
}

/** Yarn exactly as the board would lay it: smoothed, cut to the spool, tucked under the ball. */
export function lay(line: readonly Pt[], scene: Scene, yarn: number, dressed = false): Pt[] {
  return tuck(cut(dressed ? line : smooth(line), yarn), scene);
}
