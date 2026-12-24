import { describe, expect, it } from "vitest";
import { type Level, type SneakState, startSitting, step, view } from "./rules";
import { mergeArt } from "./sneakArt";
import { courtyardArt, eveningFor } from "./courtyardArt";
import { cueAnchor, cueEvents, cueLine } from "./courtyardSignals";

function second(seed: string, level: Level, prior?: SneakState) {
  let s = startSitting({ seed, track: "B", level, intro: false,
    after: prior?.prizeOrder[0], priorChant: prior?.secondChant });
  expect(s.phase).toBe("ready");
  const down = step(s, 0, { holding: true });
  expect(down.beats).toBe(2);
  expect(view(down).progress).toBeGreaterThan(0);
  expect(view(down).holding).toBe(true);
  s = step(down, 0, { holding: false });
  expect(view(s).holding).toBe(false);
  expect(view(s).progress).toEqual(view(down).progress);
  for (let i = 0; i < 200 && s.secondChant === undefined; ++i) {
    s = step(s, 50, { holding: s.phase === "waiting" });
  }
  expect(s.secondChant).toBeDefined();
  return s;
}

describe("Sneak courtyard", () => {
  it.each([1, 2, 3] as const)("answers a quick replay press and changes both target and listening challenge at level %i", level => {
    for (let i = 0; i < 10; i++) {
      const first = second(String(i), level);
      const next = second(String(i), level, first);
      expect(next.prizeOrder[0]).not.toBe(first.prizeOrder[0]);
      expect(next.secondChant).not.toBe(first.secondChant);
      if (level === 1) expect(next.steadyBeats).toBe(next.secondChant);
    }
  });

  it("does not voice a false stop during a sunglasses turn or ask for a hold during a stop", () => {
    const s = startSitting({ seed: "glasses", track: "B", level: 2, intro: false });
    const v = view({ ...s, sunglasses: true, phase: "tell", events: ["tell", "look"] });
    expect(cueEvents(v, "go")).toEqual(["look"]);
    expect(cueLine(v, "go", false)).toMatch(/Keep going/);
    expect(cueLine(v, "go", true)).toMatch(/להמשיך/);
    const stop = view({ ...s, sunglasses: false, phase: "tell", events: ["hint", "tell"] });
    expect(cueEvents(stop, "stop")).toEqual(["tell"]);
    expect(cueLine(stop, "stop", true)).toMatch(/לשחרר/);
  });

  it("only changes the bundled plates and keeps supplied assets on replay", () => {
    const day = courtyardArt(false);
    expect(eveningFor(day)).toBe(courtyardArt(true));
    const proof = mergeArt(day, { plate: { portrait: "/synthetic.webp" },
      watcher: { counting: { ...day.watcher.counting, url: "/other.webp" } } }, "proof");
    const next = eveningFor(proof);
    expect(next.source).toBe("proof");
    expect(next.plate.portrait).toBe("/synthetic.webp");
    expect(next.plate.landscape).toEqual(courtyardArt(true).plate.landscape);
    expect(next.watcher.counting.url).toBe("/other.webp");
    expect(next.covers).toBe(proof.covers);
  });

  it("protects the pad edges even at the short end of a landscape phone", () => {
    for (const [width, height] of [[320, 510], [568, 220], [720, 290]]) {
      for (const x of [0, width]) for (const y of [0, height]) {
        const p = cueAnchor({ width, height }, { x, y }, 76);
        expect(Math.min(p.x, p.y, width - p.x, height - p.y)).toBeGreaterThan(42);
      }
    }
  });
});
