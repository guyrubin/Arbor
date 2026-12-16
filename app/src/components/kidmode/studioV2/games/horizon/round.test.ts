import { describe, it, expect } from "vitest";
import { SkyshiftRound, EchoRound, FlipRound, gates, orders, doors, step, value } from "./round";
import { studio3RoomForActivity, studio3SheetSections, studio3Spots } from "../../studio3/studio3Rooms";
import { studioActivityFits, studioMenuActivities, STUDIO_V2_WORLDS } from "../../studioCatalog";
import { HORIZON, horizonCopy, horizonFor, horizonPace, horizonRoom } from "./catalogue";

const tick = (g: { tick(): void }, count: number) => {
  for (let i = 0; i < count; i++) g.tick();
};

describe("Horizon catalogue", () => {
  const now = new Date("2026-12-13T14:00:00Z");
  const child = (ageMonths: number) => ({ id: "synthetic", age: Math.floor(ageMonths / 12), ageMonths, ageMonthsAsOf: "2026-12-13" });
  it("uses the chosen rooms, never treating a closed Trail as a preschool exception", () => {
    expect(horizonFor(child(60), ["toybox"], now).map(g => g.id)).toEqual(["skyshift", "flip-fever"]);
    expect(horizonFor(child(72), ["toybox"], now).map(g => g.id)).toEqual(["flip-fever"]);
    expect(horizonFor(child(120), ["story"], now).map(g => g.id)).toEqual(["echo-heist"]);
    expect(horizonFor(child(60), ["cozy"], now)).toEqual([]);
    expect(horizonFor(null, ["toybox", "story", "trail"], now)).toEqual([]);
    expect([36, 71, 72, 107, 108, 144].map(m => horizonPace(child(m), now))).toEqual(
      ["gentle", "gentle", "classic", "classic", "expert", "expert"]);
  });
  for (const lang of ["en", "he"] as const)
    for (const game of HORIZON) {
      it(game.id + " in " + lang + " has one shelf tile and a reachable room", () => {
        for (const profile of [null, child(35)])
          expect(studioActivityFits(game.id, profile, lang, now)).toBe(false);
        for (const profile of [child(36), child(48), child(60), child(71), child(72), child(107), child(108), child(120), child(144)]) {
          expect(studioActivityFits(game.id, profile, lang, now)).toBe(true);
          if (horizonPace(profile, now) === "expert") expect(
            studio3Spots(game.room, profile, lang, {}, now).find((s) => s.key === game.anchor)?.target,
          ).toEqual({ kind: "activity", id: game.id });
          expect(
            studio3SheetSections(profile, lang, {}, now)
              .filter(s => s.room === horizonRoom(game, profile, now))
              .flatMap((s) => s.tiles)
              .filter((t) => t.kind === "activity" && t.id === game.id),
          ).toHaveLength(1);
          expect(
            STUDIO_V2_WORLDS.flatMap((w) => studioMenuActivities(w, profile, lang, now)).filter(
              (g) => g.id === game.id,
            ),
          ).toHaveLength(1);
        }
        expect(studio3RoomForActivity(game.id)).toBe(game.room);
        expect(horizonCopy[lang][game.id].instruction.length).toBeGreaterThan(15);
      });
    }
});
describe("Skyshift", () => {
  it.each([false, true])("clears every gate by steering, gold route %s", (gold) => {
    const g = new SkyshiftRound();
    for (let n = 0; n < 800 && !g.done; n++) {
      const a = gates[g.passed];
      const eta = (a.x - g.run - 210) / (226 + 4.4 * g.passed);
      const target = doors(a, g.time + eta).at(gold ? -1 : 0)![0];
      if (g.y + g.vy * 0.19 > target + 4) {
        if (!g.held) g.action();
      } else g.release();
      tick(g, 8);
    }
    expect(g.done).toBe(true);
    expect(g.hits).toBe(0);
    expect(g.passed).toBe(18);
    expect(g.gold).toBe(gold ? 5 : 0);
    expect(g.points).toBe(gold ? 2900 : 2000);
  });
  it("links stars, doubles a gold gate, spends rush on a miss and ends on the third miss", () => {
    const g = new SkyshiftRound();
    for (const a of gates.slice(0, 4)) {
      g.run = a.x - 211;
      g.y = doors(a, g.time).at(-1)![0];
      g.vy = 0;
      g.tick();
    }
    expect([g.points, g.rush]).toEqual([1050, 2]);
    tick(g, 1800);
    expect([g.done, g.hits, g.rush]).toEqual([true, 3, 0]);
    const points = g.points;
    g.action();
    tick(g, 100);
    expect(g.points).toBe(points);
  });
});
describe("Flip Fever", () => {
  it("one puff only, plus two berries and a bullseye", () => {
    const g = new FlipRound();
    g.action();
    tick(g, 151);
    g.action();
    const vx = g.ball!.vx;
    g.action();
    expect(g.ball!.vx).toBe(vx);
    tick(g, 175);
    expect([g.points, g.bonus, g.exact]).toEqual([250, 1, 1]);
  });
  it("all eight moving orders are reachable, ending exactly once", () => {
    const g = new FlipRound();
    for (const order of orders) {
      const target = order ? 794 : 518;
      for (let j = 0; j < 800 && Math.abs(g.aimX() - target) > 5; j++) g.tick();
      g.action();
      tick(g, 297);
    }
    expect(g.done).toBe(true);
    expect(g.served).toBe(8);
    expect(g.cakes).toEqual([4, 4]);
    const points = g.points;
    g.action();
    tick(g, 80);
    expect(g.points).toBe(points);
  });
  it("a well-timed puff trades a short toss for a hat", () => {
    const g = new FlipRound();
    while (g.aimX() < 677) g.tick();
    g.action();
    tick(g, 65);
    g.action();
    tick(g, 200);
    expect(g.cakes).toEqual([0, 1]);
    expect(g.served).toBe(0);
  });
});
describe("Echo Heist", () => {
  function go(g: EchoRound, x: number, y: number) {
    g.action({ x, y });
    tick(g, 1 + Math.ceil(Math.hypot(x - g.x, y - g.y) / (284 * step)));
  }
  it("drops the bag without immediately re-awarding a gem underfoot", () => {
    const g = new EchoRound();
    go(g, 174, 160);
    expect(g.carried).toBe(1);
    tick(g, 301);
    expect([g.hits, g.carried, g.points]).toEqual([1, 0, 0]);
    go(g, 260, 240);
    go(g, 174, 160);
    expect(g.carried).toBe(1);
  });
  it("banks whole laps and caps echoes, time and history", () => {
    const g = new EchoRound();
    expect([1, 2, 3, 4, 5].map(value)).toEqual([100, 300, 600, 1000, 1500]);
    for (let i = 0; i < 3; i++) {
      for (const d of g.diamonds) go(g, d.x, d.y);
      go(g, 480, 277);
    }
    expect(g.points).toBe(4500);
    expect(g.copies).toHaveLength(3);
    go(g, 306, 179);
    tick(g, 5400);
    expect(g.time).toBeCloseTo(45, 5);
    expect(g.done).toBe(true);
    expect(g.points).toBe(4500);
    expect(g.history.length).toBeLessThanOrEqual(737);
    expect(new EchoRound().history).toHaveLength(0);
  });
});

describe("Age-adaptive rounds", () => {
  it.each(["gentle", "classic"] as const)("makes a full flight possible with %s controls", pace => {
    const g = new SkyshiftRound(undefined, pace);
    while (!g.done && g.time < 45) {
      const gate = g.gates[g.passed];
      const y = doors(gate, g.time, pace)[0][0];
      if (g.y + g.vy * 0.21 > y + 4) {
        if (!g.held) g.action();
      } else g.release();
      tick(g, 9);
    }
    expect(g.done).toBe(true);
    expect(g.passed).toBe(pace === "gentle" ? 9 : 14);
    expect(g.hits).toBe(0);
    expect(g.points).toBeGreaterThanOrEqual(900);
  });
  it("allows a complete first flight even when every gate is missed", () => {
    const g = new SkyshiftRound(undefined, "gentle");
    tick(g, 5400);
    expect([g.done, g.passed, g.hits]).toEqual([true, 9, 9]);
  });
  it("helps a late preschool toss land on the requested target, including the hat", () => {
    const g = new FlipRound(undefined, "gentle");
    for (let i = 0; i < g.tosses; i++) {
      tick(g, 133);
      g.action();
      tick(g, 65);
      g.action();
      tick(g, 230);
    }
    expect([g.done, g.served, g.bonus]).toEqual([true, 5, 5]);
  });
  it("keeps all classic orders reachable", () => {
    const g = new FlipRound(undefined, "classic");
    for (const order of orders) {
      const target = order ? 794 : 518;
      for (let j = 0; j < 800 && Math.abs(g.aimX() - target) > 5; j++) g.tick();
      g.action();
      tick(g, 297);
    }
    expect([g.done, g.served]).toEqual([true, 8]);
  });
  it("a preschool shadow can catch up but never takes gems, even after a pause", () => {
    const g = new EchoRound(undefined, "gentle");
    g.action({ x: 174, y: 160 });
    tick(g, 600);
    expect(g.copies).toHaveLength(1);
    expect(g.carried).toBe(1);
    g.clear();
    g.action();
    tick(g, 170);
    expect([g.hits, g.banks, g.points]).toEqual([0, 1, 100]);
    tick(g, 6500);
    expect(g.done).toBe(true);
    expect(g.time).toBeCloseTo(60);
  });
  it("a classic shadow arrives later, and a third shadow never appears", () => {
    const g = new EchoRound(undefined, "classic");
    g.banks = 3;
    tick(g, 310);
    expect(g.copies).toHaveLength(0);
    tick(g, 520);
    expect(g.copies).toHaveLength(2);
    expect(g.hits).toBeGreaterThan(0);
  });
});
