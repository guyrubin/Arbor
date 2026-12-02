import { describe, it, expect } from "vitest";
import { BEAT_ROUNDS, BEAT_SETS, PATTERN_PUZZLES, PATTERN_ROUNDS_PER_DAY, POSE_CARDS, POSE_ROUNDS_PER_SESSION, scoreBeatTaps, selectPatternSession, selectPoseSession } from "./newGames";

describe("scoreBeatTaps", () => {
  it("scores perfectly-timed taps as 100", () => {
    const expected = [900, 1800, 2700];
    expect(scoreBeatTaps(expected, [900, 1800, 2700])).toBe(100);
  });

  it("returns 0 with no taps", () => {
    expect(scoreBeatTaps([900, 1800], [])).toBe(0);
  });

  it("gives partial credit for near-misses and none for way-off taps", () => {
    const expected = [1000, 2000];
    const near = scoreBeatTaps(expected, [1080, 2080]); // 80ms off, within tol
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(100);
    expect(scoreBeatTaps(expected, [5000, 6000])).toBe(0); // outside tolerance
  });

  it("does not let one tap claim two beats", () => {
    // A single tap can only score one beat, so 1 of 2 beats → at most ~50.
    expect(scoreBeatTaps([1000, 1010], [1005])).toBeLessThanOrEqual(50);
  });
});

describe("B-KID-04 · gradeStars is gone (flat stars on completion)", () => {
  it("newGames exports no star grader", async () => {
    const mod = await import("./newGames");
    expect("gradeStars" in mod).toBe(false);
  });
});

describe("PATTERN_PUZZLES", () => {
  it("every puzzle includes its answer among the options", () => {
    for (const p of PATTERN_PUZZLES) {
      expect(p.options).toContain(p.answer);
    }
  });
});

describe("expanded deterministic game banks", () => {
  it("keeps every original pattern ID while making eighteen unique, answerable puzzles reachable", () => {
    expect(PATTERN_PUZZLES).toHaveLength(18);
    expect(new Set(PATTERN_PUZZLES.map((p) => p.id)).size).toBe(PATTERN_PUZZLES.length);
    for (const id of ["p1", "p2", "p3", "p4", "p5", "p6"]) expect(PATTERN_PUZZLES.some((p) => p.id === id)).toBe(true);
    for (const puzzle of PATTERN_PUZZLES) expect(puzzle.options).toContain(puzzle.answer);
  });

  it("selects a stable, bounded and varied six-puzzle session", () => {
    const first = selectPatternSession("2026-09-22");
    expect(first).toHaveLength(PATTERN_ROUNDS_PER_DAY);
    expect(selectPatternSession("2026-09-22").map((p) => p.id)).toEqual(first.map((p) => p.id));
    expect(new Set(first.map((p) => p.id)).size).toBe(PATTERN_ROUNDS_PER_DAY);
    const sampled = new Set(["2026-09-22", "2026-09-23", "2026-09-24"].flatMap((seed) => selectPatternSession(seed).map((p) => p.id)));
    expect(sampled.size).toBeGreaterThan(PATTERN_ROUNDS_PER_DAY);
  });

  it("selects six stable pose cards from a twelve-card, adaptable bank", () => {
    expect(POSE_CARDS).toHaveLength(12);
    expect(new Set(POSE_CARDS.map((p) => p.id)).size).toBe(POSE_CARDS.length);
    expect(POSE_CARDS.every((p) => p.adaptedCue.length > 0 && p.adaptedCueHe.length > 0)).toBe(true);
    const session = selectPoseSession("2026-09-22");
    expect(session).toHaveLength(POSE_ROUNDS_PER_SESSION);
    expect(selectPoseSession("2026-09-22").map((p) => p.id)).toEqual(session.map((p) => p.id));
    expect(new Set(session.map((p) => p.id)).size).toBe(POSE_ROUNDS_PER_SESSION);
  });

  it("keeps the gentle legacy default while each named beat set has a distinct pace", () => {
    expect(BEAT_SETS.map((set) => set.id)).toEqual(["gentle-rain", "walking-parade", "star-signals"]);
    expect(BEAT_SETS[0].rounds).toBe(BEAT_ROUNDS);
    expect(BEAT_ROUNDS).toEqual([
      { beats: 6, intervalMs: 900 }, { beats: 8, intervalMs: 760 }, { beats: 8, intervalMs: 640 },
    ]);
    expect(BEAT_SETS[1].rounds).toEqual([
      { beats: 6, intervalMs: 800 }, { beats: 8, intervalMs: 800 }, { beats: 8, intervalMs: 800 },
    ]);
    expect(BEAT_SETS[2].rounds).toEqual([
      { beats: 4, intervalMs: 1200 }, { beats: 5, intervalMs: 1100 }, { beats: 6, intervalMs: 1000 },
    ]);
    const signatures = new Set(BEAT_SETS.map((set) => set.rounds.map((round) => `${round.beats}@${round.intervalMs}`).join("|")));
    expect(signatures.size).toBe(BEAT_SETS.length);
    for (const set of BEAT_SETS) {
      expect(set.rounds).toHaveLength(3);
      expect(set.label.en).not.toHaveLength(0);
      expect(set.label.he).not.toHaveLength(0);
    }
  });
});

import { POSE_STORIES, poseStoryCards, selectPoseStory } from "./newGames";
import { ownBeatPlayback, OWN_BEAT_MAX_MS } from "./beatOwnCopy";

describe("H23 · pose stories and the child's own beat", () => {
  it("every pose story is four of the twelve poses, titled and ended in EN and HE", () => {
    expect(POSE_STORIES.length).toBeGreaterThanOrEqual(4);
    for (const story of POSE_STORIES) {
      expect(story.steps).toHaveLength(4);
      expect(poseStoryCards(story)).toHaveLength(4);
      for (const field of [story.title, story.end, ...story.steps.map((s) => s.line)]) {
        expect(field.en.trim()).not.toBe("");
        expect(field.he).toMatch(/[֐-׿]/);
        expect(field.he).not.toMatch(/[A-Za-z]|\//);
      }
    }
  });
  it("a sitting's story is stable for the seed and Play again opens the next", () => {
    expect(selectPoseStory("2026-12-02:Aster").id).toBe(selectPoseStory("2026-12-02:Aster").id);
    expect(selectPoseStory("2026-12-02:Aster", 1).id).not.toBe(selectPoseStory("2026-12-02:Aster", 0).id);
  });
  it("Sprout copies the child's beat at its own spacing, never longer than the cap", () => {
    const plan = ownBeatPlayback([{ pad: 0, at: 1000 }, { pad: 2, at: 1300 }, { pad: 1, at: 9000 }]);
    expect(plan.map((p) => p.pad)).toEqual([0, 2, 1]);
    expect(plan[2].delay - plan[0].delay).toBeLessThanOrEqual(OWN_BEAT_MAX_MS);
    expect(ownBeatPlayback([])).toEqual([]);
  });
});
