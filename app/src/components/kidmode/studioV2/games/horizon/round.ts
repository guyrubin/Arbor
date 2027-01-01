import type { HorizonId, Pace } from "./catalogue";

/** Simulation coordinates are 960 × 540 regardless of device pixel density.
 * The only clock is foreground play. Inputs, traces and points live for one mount. */
export const step = 1 / 120;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
export type Point = { x: number; y: number };
export type Cue =
  | "lift"
  | "rush"
  | "star"
  | "gate-clear"
  | "miss"
  | "flip"
  | "puff"
  | "berry"
  | "hat"
  | "plate"
  | "gem"
  | "bank"
  | "drop"
  | "dash"
  | "finish";
export type Signal = Point & { cue: Cue; points: number; pitch: number };
export type Emit = (signal: Signal) => void;
const silent: Emit = () => {};
class Base {
  time = 0;
  points = 0;
  done = false;
  target: Point | null = null;
  held = false;
  constructor(readonly emit: Emit = silent, readonly pace: Pace = "expert") {}
  award(cue: Cue, x: number, y: number, points = 0, pitch = 0) {
    this.points += points;
    this.emit({ cue, x, y, points, pitch });
  }
  end() {
    this.done = true;
    this.award("finish", 480, 270);
  }
  release() {
    this.held = false;
  }
  clear() {
    this.release();
    this.target = null;
  }
}
const altitudes = [270, 216, 315, 285, 188, 295, 205, 306, 265, 174, 257, 287, 316, 230, 267, 186, 270, 262];
export const gates = altitudes.map((y, i) => ({
  x: 523 + 433 * i - 1.5 * i * (i - 1),
  y,
  i,
  fork: [3, 7, 11, 14, 17].includes(i),
  drift: [5, 9, 10, 12, 15, 16].includes(i),
}));
// Render and hit-test the same openings. A gold route always stays inside the playfield.
export function doors(a: (typeof gates)[number], time: number, pace: Pace = "expert") {
  const extra = pace === "gentle" ? 33 : pace === "classic" ? 16 : 0;
  const y = a.y + (a.drift ? Math.sin(2.35 * time + a.i) * 45 : 0);
  if (!a.fork) return [[y, 109 - a.i * 2.35 + extra, 0]];
  const sign = a.i === 14 ? -1 : 1;
  return [
    [259 + sign * 104, 86 + extra * 0.4, 0],
    [259 - sign * 104, 52 + extra * 0.4, 1],
  ];
}
export class SkyshiftRound extends Base {
  readonly id = "skyshift";
  readonly gates = this.pace === "gentle"
    ? gates.slice(0, 9).map(gate => ({ ...gate, drift: false, y: 270 + (gate.y - 270) * 0.62 }))
    : this.pace === "classic" ? gates.slice(0, 14) : gates;
  readonly shields = this.pace === "gentle" ? null : this.pace === "classic" ? 5 : 3;
  readonly speed = this.pace === "gentle" ? 0.68 : this.pace === "classic" ? 0.85 : 1;
  y = 283;
  vy = 0;
  run = 0;
  hits = 0;
  streak = 0;
  rush = 0;
  stars = 0;
  gold = 0;
  passed = 0;
  hurt = 0;
  tail: Point[] = [];
  // Blue lends a flight guide for two crossings. A missed gate offers the
  // same help for one crossing. Neither changes the scoring or the controls.
  guide = 0;
  celebrate = 0;
  route: "gulls" | "valley" | null = null;
  flightGuide() {
    const gate = this.gates[this.passed];
    if (this.done || !gate || (!this.guide && this.pace !== "gentle")) return null;
    const eta = Math.max(0, (gate.x - this.run - 210) / (this.speed * (226 + 4.4 * this.passed)));
    const lead = this.y + this.vy * Math.min(0.19, eta);
    const holes = doors(gate, this.time + eta, this.pace);
    // At a fork, support the pilot's own line instead of always pointing at blue.
    const [target, radius, gold] = holes.reduce((best, p) =>
      Math.abs(p[0] - lead) < Math.abs(best[0] - lead) ? p : best);
    return { target, gold, direction: Math.abs(target - lead) < radius * 0.52 ? 0 : Math.sign(target - lead) };
  }
  action() {
    if (this.done) return;
    this.held = true;
    this.vy = Math.max(-300, Math.min(0, this.vy) - 92);
    this.award("lift", 170, this.y + 20);
  }
  tick() {
    if (this.done) return;
    this.time += step;
    this.run += step * this.speed * (226 + 4.4 * this.passed);
    if (this.pace === "gentle") {
      // Soft glide between presses. Holding still climbs, tapping gives a short bounce.
      this.vy = clamp(this.vy + step * (this.held ? -430 : 260), -158, 118);
    } else {
      this.vy = clamp(this.vy + step * this.speed * (this.held ? -810 : 700), -324 * this.speed, 399 * this.speed);
    }
    this.y += step * this.vy;
    if (this.y < 79 || this.y > 489) {
      this.y = clamp(this.y, 79, 489);
      this.vy = 0;
    }
    this.hurt -= step;
    this.celebrate = Math.max(0, this.celebrate - step);
    if (!this.tail.length || this.run - this.tail[0].x > 4) {
      this.tail.unshift({ x: this.run, y: this.y });
      if (this.tail.length > 32) this.tail.pop();
    }
    const a = this.gates[this.passed];
    if (a.x - this.run > 210) return;
    const opening = doors(a, this.time, this.pace).find(([y, r]) => Math.abs(y - this.y) <= r);
    // A rush consumes exactly three crossings, including a miss. It cannot compound itself.
    const powered = this.rush > 0;
    if (powered) this.rush--;
    if (this.guide) this.guide--;
    if (opening) {
      const [y, , gold] = opening,
        star = Math.abs(y - this.y) <= (this.pace === "gentle" ? 52 : this.pace === "classic" ? 36 : 27);
      if (a.fork) {
        this.route = gold ? "gulls" : "valley";
        if (!gold) this.guide = Math.min(2, this.gates.length - this.passed - 1);
      }
      if (gold || star) this.celebrate = 0.38;
      this.gold += gold;
      this.stars += Number(star);
      this.streak = star && !powered ? this.streak + 1 : 0;
      const rush = this.streak === 3;
      if (rush) {
        this.streak = 0;
        this.rush = 3;
      }
      this.award(
        rush ? "rush" : star ? "star" : "gate-clear",
        260,
        this.y,
        ((gold ? 250 : 100) + (star ? 50 : 0)) * (powered ? 2 : 1),
        this.streak,
      );
    } else {
      this.streak = 0;
      this.hits++;
      this.hurt = 0.48;
      this.guide = Math.max(1, this.guide);
      this.award("miss", 265, this.y);
    }
    if (++this.passed === this.gates.length || this.hits === this.shields) this.end();
  }
}
export const orders = [0, 1, 1, 0, 1, 0, 0, 1];
export const panX = 153,
  panY = 346,
  T = 1.36,
  gravity = 1000;
type Toss = Point & { vx: number; vy: number; age: number; puff: boolean; puffAt: number };
export function landing(b: Toss) {
  const sec = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * gravity * (panY - b.y)))) / gravity;
  return b.x + b.vx * sec;
}
// Each order has one fruit. The first pancake keeps the familiar arc.
// Fruit changes an optional puff, never the line the child has already aimed.
export const fruitTray = ["blueberry", "strawberry", "lemon"] as const;
export class FlipRound extends Base {
  get fruit() { return fruitTray[this.shot % fruitTray.length]; }
  get puffPower() {
    return (this.pace === "classic" ? 88 : 114) *
      (this.fruit === "strawberry" ? 0.72 : this.fruit === "lemon" ? 1.25 : 1);
  }
  missedOrders = 0;
  get steady() { return this.missedOrders >= (this.pace === "gentle" ? 1 : 2) && this.pace !== "expert"; }
  // A double catch springs a fruit off the stack for Pep to juggle.
  relay = false;
  get caught() { return Number(this.blue[0].off) + Number(this.blue[1].off); }

  readonly id = "flip-fever";
  readonly tosses = this.pace === "gentle" ? 5 : orders.length;
  cakes = [0, 0];
  shot = 0;
  // Keep the landing on screen for Pep's relay. Once it settles, no new
  // target or input should appear until the next order actually opens.
  get lastToss() { return this.shot + 1 === this.tosses; }
  get settling() { return this.wait > 0 && this.lastToss; }
  get canPuff() { return !!this.ball && !this.ball.puff && this.ball.y <= panY; }
  get canAct() { return !this.done && this.wait <= 0 && (!this.ball || this.canPuff); }
  combo = 0;
  exact = 0;
  served = 0;
  bonus = 0;
  wait = 0;
  elapsed = 0;
  ball: Toss | null = null;
  trail: Point[] = [];
  splash = 0;
  landed = 0;
  berries() {
    const goal = orders[this.shot] ? 794 : 518;
    return [0.47, 0.69].map((k, i) => ({
      x: panX + (goal - panX) * k,
      y: panY - 0.5 * gravity * T * T * k * (1 - k) + (((this.shot + i) % 3) - 1) * 15,
      off: false,
    }));
  }
  blue = this.berries();
  plateX() {
    if (this.pace === "gentle") return 518;
    if (this.pace === "classic") return this.shot < 4 ? 518 : 518 + 32 * Math.sin(this.time * 1.15);
    return (
      518 +
      (this.shot < 2 ? 0 : (this.shot < 5 ? 53 : 84) * Math.sin(this.time * (this.shot < 5 ? 1.67 : 2.08)))
    );
  }
  // A tap uses the moving sight. Dragging takes over the same trajectory,
  // so berries, stack height and the second tap still use the same physics.
  manualAim: number | null = null;
  aim(x: number) {
    if (!this.done && !this.ball && this.wait <= 0) this.manualAim = clamp(x, 355, 884);
  }
  clear() {
    super.clear();
    this.manualAim = null;
  }
  aimX() {
    if (this.manualAim !== null) return this.manualAim;
    if (this.pace === "gentle") {
      const centre = orders[this.shot] ? 794 : 518;
      return centre + (this.steady ? 44 : 90) * Math.sin(this.elapsed * 1.32);
    }
    if (this.pace === "classic") return 619 + 203 * Math.sin(this.elapsed * (this.steady ? 0.84 : 1.32) - 0.52);
    return 619 + 216 * Math.sin(this.elapsed * (1.85 + this.shot * 0.16) - 0.485);
  }
  targetY(i: number) {
    return panY - 6 * Math.min(4, this.cakes[i]);
  }
  action() {
    if (!this.canAct) return;
    const b = this.ball;
    if (b) {
      b.puff = true;
      b.puffAt = b.age;
      if (this.pace === "gentle") {
        // A second tap rescues a short or long toss without overshooting the highlighted ring.
        const goal = orders[this.shot] ? 794 : 518;
        b.vx = (goal - b.x) / Math.max(T - b.age, 0.05);
      } else {
        b.vx += this.puffPower;
        b.vy -= 58;
      }
      this.award("puff", b.x, b.y);
    } else {
      this.trail = [];
      this.ball = {
        x: panX,
        y: panY,
        vy: -0.5 * gravity * T,
        vx: (this.aimX() - panX) / T,
        age: 0,
        puff: false,
        puffAt: 0,
      };
      this.manualAim = null;
      this.award("flip", panX, panY);
    }
  }
  tick() {
    if (this.done) return;
    this.time += step;
    this.splash -= step;
    if (this.wait > 0) {
      this.wait -= step;
      if (this.wait <= 0) {
        this.relay = false;
        this.shot++;
        this.elapsed = 0;
        if (this.shot === this.tosses) this.end();
        else this.blue = this.berries();
      }
      return;
    }
    this.elapsed += step;
    const b = this.ball;
    if (!b) return;
    if (!this.trail.length || b.x-this.trail.at(-1)!.x>5) {
      this.trail.push({x:b.x,y:b.y});
      if (this.trail.length>15) this.trail.shift();
    }
    b.age += step;
    b.y += b.vy * step + 0.5 * gravity * step * step;
    b.vy += gravity * step;
    b.x += b.vx * step;
    for (const berry of this.blue)
      if (!berry.off && Math.hypot(berry.x - b.x, berry.y - b.y) < 37) {
        berry.off = true;
        this.award("berry", berry.x, berry.y, 25);
      }
    if (b.vy <= 0) return;
    const dx = Math.abs(b.x - this.plateX()),
      dh = Math.abs(b.x - 794);
    const tolerance = this.pace === "gentle" ? 16 : this.pace === "classic" ? 8 : 0;
    const on = dx <= 64 + tolerance ? 0 : dh <= 53 + tolerance ? 1 : -1;
    if (b.y < (on >= 0 ? this.targetY(on) - 2 : panY + 103)) return;
    const ok = on === orders[this.shot],
      exact = ok && Math.min(dx, dh) <= 18;
    this.missedOrders = ok ? 0 : this.missedOrders + 1;
    this.relay = on >= 0 && this.caught === 2;
    this.combo = ok ? this.combo + 1 : 0;
    let points = on < 0 ? 0 : ok ? 100 : 50;
    if (this.combo === 3) {
      this.combo = 0;
      points += 150;
    }
    if (exact) {
      points += 50;
      this.exact++;
    }
    if (ok) {
      this.served++;
      if (b.puff) {
        points += 50;
        this.bonus++;
      }
    }
    if (on >= 0) {
      this.cakes[on]++;
      this.landed = on;
      this.splash = 0.45;
    }
    this.award(on < 0 ? "miss" : on ? "hat" : "plate", b.x, b.y, points, Number(exact));
    this.wait = 1.03;
    this.ball = null;
  }
}
const maps = [
  [
    [174, 160],
    [450, 132],
    [786, 190],
    [697, 399],
    [225, 407],
  ],
  [
    [115, 280],
    [337, 141],
    [729, 167],
    [837, 393],
    [405, 384],
  ],
  [
    [306, 179],
    [575, 148],
    [766, 333],
    [502, 418],
    [152, 336],
  ],
  [
    [102, 363],
    [231, 147],
    [789, 129],
    [633, 335],
    [405, 423],
  ],
];
export const value = (n: number) => n * (n + 1) * 50;
type Skate = Point & { f: number };
export class EchoRound extends Base {
  readonly id = "echo-heist";
  readonly seconds = this.pace === "gentle" ? 60 : this.pace === "classic" ? 52 : 45;
  readonly echoDelay = this.pace === "expert" ? 240 : 360;
  readonly pickup = this.pace === "gentle" ? 60 : this.pace === "classic" ? 48 : 40;
  x = 480;
  y = 277;
  face = 1;
  banks = 0;
  private touchingShadow = false;
  private firstPickup = true;
  private collecting = false;
  dropped = false;
  private course = 0;
  private losses = 0;
  // The second echo on alternate courses skates across the vertical mirror.
  // Rendering, preview and collisions all sample the same transformed recording.
  mirrors(index: number) {
    return this.pace !== "gentle" && this.course % 2 === 1 && index === 2;
  }
  skateAt(index: number, frame: number): Skate {
    const point = this.history[frame];
    return this.mirrors(index) ? { x: 960 - point.x, y: point.y, f: -point.f } : point;
  }
  get danger() {
    if (!this.carried || this.pace === "gentle" || this.safe > .4) return false;
    return this.copies.some((echo, i) => {
      if (Math.hypot(echo.x - this.x, echo.y - this.y) < 108) return true;
      const ahead = this.skateAt(i + 1, this.history.length - (i + 1) * this.echoDelay - 1 + 44);
      return Math.hypot(ahead.x - this.x, ahead.y - this.y) < 72;
    });
  }
  // A partner can guard a trip without overriding the skater's route. Shield
  // and dash share one recharge, so this is a choice rather than a free bonus.
  guardLeft = 0;
  guard() {
    if (this.done || this.pace === "gentle" || !this.carried || this.recharge > 0 ||
        this.safe > .4 || !this.copies.length) return false;
    this.guardLeft = this.safe = 1.6;
    this.recharge = this.cooldown;
    return true;
  }
  get recovering() { return this.losses >= 2; }
  // A fresh route on replay, with the same five choices and gentle pace.
  startCourse(sitting: number) {
    if (this.time || this.done) return;
    this.course = sitting % maps.length;
    this.diamonds = this.gems();
  }
  carried = 0;
  total = 0;
  hits = 0;
  safe = 0;
  pop = 0;
  history: Skate[] = [];
  copies: Skate[] = [];
  direction = { x: 0, y: 0 };
  dashLeft = 0;
  recharge = 0;
  readonly cooldown = this.pace === "gentle" ? 2 : 3.5;
  dash(point?: Point) {
    if (this.done || this.recharge > 0) return false;
    const steering = this.direction.x || this.direction.y;
    const goal = point ?? (steering ? null : this.target);
    if (!steering && (!goal || Math.hypot(goal.x - this.x, goal.y - this.y) < 10)) return false;
    if (point) {
      this.collecting = false;
      this.direction = { x: 0, y: 0 };
    }
    this.target = goal;
    this.recharge = this.cooldown;
    this.dashLeft = .29;
    this.safe = Math.max(this.safe, .42);
    this.award("dash", this.x, this.y);
    return true;
  }
  // Dash accelerates a chosen route. Without a heading it starts a
  // pickup, never an automatic return trip to the bank.
  quickDash() {
    if (this.target || this.direction.x || this.direction.y) return this.dash();
    const gem = this.nextGem();
    if (!gem) return false;
    const started = this.dash(gem);
    if (started) this.collecting = true;
    return started;
  }
  destination() {
    if (this.carried) return { x: 480, y: 277 };
    return this.nextGem() ?? { x: 480, y: 277 };
  }
  private nextGem() {
    const distance = (p: Point) => (p.x - this.x) ** 2 + (p.y - this.y) ** 2;
    let closest: Point | undefined;
    for (const d of this.diamonds) {
      if (!d.off && !d.blocked && (!closest || distance(d) < distance(closest))) closest = d;
    }
    return closest;
  }
  // A pickup and a deposit are different decisions, even with a keyboard.
  // A route to another gem can cross the vault without cashing out a chain.
  collect() {
    const gem = this.nextGem();
    if (!gem || this.done) return;
    this.collecting = true;
    this.target = gem;
  }
  bank() {
    if (this.carried) this.action({ x: 480, y: 277 });
  }
  gems() {
    return maps[(this.course + this.banks) % maps.length].map(([x, y]) => ({
      x,
      y,
      off: false,
      blocked: Math.hypot(this.x - x, this.y - y) < this.pickup,
    }));
  }
  diamonds = this.gems();
  action(p?: Point) {
    if (this.done) return;
    this.collecting = false;
    this.target = p ?? this.destination();
  }
  clear() {
    super.clear();
    this.direction = { x: 0, y: 0 };
  }
  tick() {
    if (this.done) return;
    this.time += step;
    let { x: dx, y: dy } = this.direction,
      speed = (this.dashLeft > 0 ? 895 : 284) * step;
    this.dashLeft = Math.max(0, this.dashLeft - step);
    this.recharge = Math.max(0, this.recharge - step);
    if (dx || dy) { this.target = null; this.collecting = false; }
    else if (this.target) {
      dx = this.target.x - this.x;
      dy = this.target.y - this.y;
      speed = Math.min(speed, Math.hypot(dx, dy));
      if (speed < 0.01) this.target = null;
    }
    const len = Math.hypot(dx, dy);
    if (len > 0.001) {
      this.x = clamp(this.x + (speed * dx) / len, 67, 893);
      this.y = clamp(this.y + (speed * dy) / len, 102, 461);
      if (Math.abs(dx) > 0.01) this.face = Math.sign(dx);
    }
    this.guardLeft = Math.max(0, this.guardLeft - step);
    this.safe -= step;
    this.pop -= step;
    // Bounded foreground history. One friendly echo, up to two slower echoes or three fast ones.
    this.history.push({ x: this.x, y: this.y, f: this.face });
    if (this.history.length > 737) this.history.shift();
    const limit = this.pace === "gentle" ? 1 : this.pace === "classic" ? 2 : 3;
    this.copies = [1, 2, 3]
      .slice(0, Math.min(limit, this.banks + 1))
      .filter(n => this.history.length > n * this.echoDelay)
      .map(n => this.skateAt(n, this.history.length - 1 - n * this.echoDelay));
    // Contact is a geometric fact. An empty crossing never spends a shield,
    // clears pickups, triggers loss sounds or penalises the next trip.
    const contact = this.pace !== "gentle" && this.copies.some(h => Math.hypot(h.x - this.x, h.y - this.y) < 36);
    if (contact && !this.touchingShadow) this.hits++;
    this.touchingShadow = contact;
    if (this.carried > 0 && contact && this.safe <= 0) {
      this.safe = 1.5;
      this.losses++;
      this.dropped = true;
      this.award("drop", this.x, this.y);
      this.carried = 0;
      this.diamonds = this.gems();
    }
    for (const d of this.diamonds) {
      const distance = Math.hypot(this.x - d.x, this.y - d.y);
      if (distance > this.pickup + 6) d.blocked = false;
      if (d.off || d.blocked || distance >= this.pickup) continue;
      // Readers can take as long as they need after a loss. Start the
      // recovery shield on the next pickup, not while reading the cue.
      // The opening Collect control introduces a second decision. Allow a
      // full read of both controls before the first shadow can take a bag.
      if (this.firstPickup || this.dropped) this.safe = Math.max(this.safe, (this.firstPickup && this.collecting) || this.recovering ? 4 : 2.5);
      this.firstPickup = false;
      this.dropped = false;
      this.carried++;
      d.off = true;
      this.award("gem", d.x, d.y, 0, this.carried);
    }
    if (this.carried && !this.collecting && Math.hypot(this.x - 480, this.y - 277) <= (this.pace === "gentle" ? 80 : 58)) {
      this.award("bank", 480, 245, value(this.carried));
      this.losses = 0;
      this.guardLeft = 0;
      this.banks++;
      this.total += this.carried;
      this.carried = 0;
      this.safe = 1.25;
      this.pop = 0.55;
      this.diamonds = this.gems();
    }
    if (this.time >= this.seconds - 1e-8) {
      this.time = this.seconds;
      this.end();
    }
  }
}
export function newRound(id: HorizonId, emit?: Emit, pace: Pace = "expert") {
  return id === "skyshift"
    ? new SkyshiftRound(emit, pace)
    : id === "flip-fever"
      ? new FlipRound(emit, pace)
      : new EchoRound(emit, pace);
}
export type Round = ReturnType<typeof newRound>;
