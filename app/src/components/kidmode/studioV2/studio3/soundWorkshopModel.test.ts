/** KS-06 Sound Workshop: the beat grid model (toggle, playhead, remix bounds, tempo gate, keep). */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, error: null, isCurrent: () => true, upsert: async () => undefined }) }));

import {
  BEAT_KEEP_OFFERED, BEAT_ROWS, BEAT_SPOT_ROW, BEAT_START, BEAT_STEPS, BEAT_STEP_MS, BEAT_STOPPED, BEAT_TEMPOS, beatHits, beatStepMs, beatTempoOffered,
  nextBeatStep, pendingStrums, remixBeat, soundWorkshopCopy, toggleBeat, validBeat, type BeatGrid,
} from "./soundWorkshopModel";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO3_ROOMS } from "./studio3Rooms";
import { validStudioCreation } from "../studioCreations";

const count = (g: BeatGrid, r: number) => g[r].filter(Boolean).length;

describe("Sound Workshop grid", () => {
  it("is 3 × 8: the star harp, the chimes and the drum, eight steps each, at 320 ms (the board)", () => {
    expect(BEAT_ROWS).toEqual(["star", "chimes", "drum"]);
    expect(BEAT_STEPS).toBe(8);
    expect(BEAT_STEP_MS).toBe(320);
    expect(validBeat(BEAT_START)).toBe(true);
    expect(BEAT_START.map((row) => row.map(Number))).toEqual([[1, 0, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 0, 1, 0], [1, 0, 1, 1, 0, 1, 0, 1]]);
    expect(validBeat([[true]])).toBe(false);
    expect(validBeat(null)).toBe(false);
  });

  it("toggle: one tap turns one pad on or off and leaves the rest; out of range changes nothing", () => {
    const on = toggleBeat(BEAT_START, 1, 0);
    expect(on[1][0]).toBe(true);
    expect(on).not.toBe(BEAT_START);
    expect(BEAT_START[1][0]).toBe(false);
    expect(on.filter((_, r) => r !== 1)).toEqual(BEAT_START.filter((_, r) => r !== 1));
    expect(toggleBeat(on, 1, 0)).toEqual(BEAT_START);
    for (const [r, s] of [[-1, 0], [3, 0], [0, -1], [0, 8], [0.5, 1]]) expect(toggleBeat(BEAT_START, r, s)).toBe(BEAT_START);
  });

  it("playhead: stopped is -1, Play starts at step 0, each tick moves one step round the loop", () => {
    expect(BEAT_STOPPED).toBe(-1);
    expect(nextBeatStep(BEAT_STOPPED)).toBe(0);
    const seen: number[] = [];
    let s = BEAT_STOPPED;
    for (let i = 0; i < 10; i++) { s = nextBeatStep(s); seen.push(s); }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
  });

  it("hits: the instruments on the playhead's step, none while stopped", () => {
    expect(beatHits(BEAT_START, 0)).toEqual(["star", "drum"]);
    expect(beatHits(BEAT_START, 2)).toEqual(["chimes", "drum"]);
    expect(beatHits(BEAT_START, 1)).toEqual([]);
    expect(beatHits(BEAT_START, BEAT_STOPPED)).toEqual([]);
    expect(beatHits(BEAT_START, 8)).toEqual([]);
  });

  it("Mix it up is bounded: every row exactly two hits, a valid grid, repeatable, and it keeps changing", () => {
    let g: BeatGrid = BEAT_START;
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const next = remixBeat(g, i);
      expect(validBeat(next)).toBe(true);
      BEAT_ROWS.forEach((_, r) => expect(count(next, r)).toBe(2));
      expect(remixBeat(g, i)).toEqual(next);
      expect(next).not.toEqual(g);
      seen.add(JSON.stringify(next));
      g = next;
    }
    expect(seen.size).toBe(4);
    // The board's own rule on the first press (KS-Prototype remix(), seed from the star-harp hits).
    expect(remixBeat(BEAT_START).map((row) => row.map(Number))).toEqual(BEAT_ROWS.map((_, r) => Array.from({ length: 8 }, (_, c) => ((c * 3 + r * 5 + 3) % 4 === 0 ? 1 : 0))));
    // From any grid, even an empty or full one.
    const empty = BEAT_ROWS.map(() => Array(8).fill(false));
    const full = BEAT_ROWS.map(() => Array(8).fill(true));
    for (const from of [empty, full]) BEAT_ROWS.forEach((_, r) => expect(count(remixBeat(from), r)).toBe(2));
  });

  it("tempo: offered at 5–8 only (unknown age: none); everyone else plays at 320 ms", () => {
    expect([null, 36, 59, 60, 84, 107, 108, 140, Number.NaN].map(beatTempoOffered)).toEqual([false, false, false, true, true, true, false, false, false]);
    expect(BEAT_TEMPOS).toContain(BEAT_STEP_MS);
    for (const t of BEAT_TEMPOS) {
      expect(beatStepMs(t, true)).toBe(t);
      expect(beatStepMs(t, false)).toBe(BEAT_STEP_MS);
    }
    expect(beatStepMs(100, true)).toBe(BEAT_STEP_MS);
  });

  it("keep: no existing saved music kind holds a beat, so Keep my beat is not offered (no false receipt)", () => {
    expect(BEAT_KEEP_OFFERED).toBe(false);
    // The melody kind: one note per step, no rests, 500/760/1000 ms only. A beat with a rest or
    // two instruments on one step, at 320 ms, is not a melody.
    expect(validStudioCreation({ kind: "melody", notes: [0, 2], tempo: BEAT_STEP_MS })).toBe(false);
    expect(validStudioCreation({ kind: "melody", notes: [0, null, 1], tempo: 500 })).toBe(false);
    expect(validStudioCreation({ kind: "melody", notes: [[0, 2], 1], tempo: 500 })).toBe(false);
  });

  it("room objects that are crew instruments exist in the Sound Workshop", () => {
    const keys = STUDIO3_ROOMS.sound.map((s) => s.key);
    for (const [key, row] of Object.entries(BEAT_SPOT_ROW)) {
      expect(keys).toContain(key);
      expect(BEAT_ROWS).toContain(row);
    }
  });

  it("copy: EN and HE for every string, the board's words, kid Hebrew gender-free", () => {
    const en = soundWorkshopCopy("en"), he = soundWorkshopCopy("he");
    expect([en.play, en.stop, en.remix, en.soundOff]).toEqual(["Play", "Stop", "Mix it up", "Sound off · pictures move instead"]);
    expect(he.names).toEqual({ star: "נבל כוכב", chimes: "פעמונים", drum: "תוף" });
    expect([he.play, he.remix, he.soundOff]).toEqual(["לנגן", "לערבב", "בלי צליל · התמונות זזות"]);
    expect(he.stop).toBe("לעצור");
    expect(en.pad(en.names.star, 3)).toBe("Star harp 3");
    for (const c of [en, he]) for (const t of BEAT_TEMPOS) expect(c.speeds[t]).toBeTruthy();
    expect(JSON.stringify([en, he])).not.toMatch(/score|great|wrong|right|\d+%/i);
  });
});

describe("A2-09 follow-up: every pending strum is cleared on Stop and unmount", () => {
  /** SoundWorkshop's BEAT_STRUM_MS (the component is not imported into this model test). */
  const BEAT_STRUM_MS = 70;
  it("clears all pending strums, not only the last one", () => {
    vi.useFakeTimers();
    try {
      const strums = pendingStrums();
      const played = vi.fn();
      strums.later(() => played("a"), BEAT_STRUM_MS);
      strums.later(() => played("b"), BEAT_STRUM_MS);
      strums.later(() => played("c"), BEAT_STRUM_MS);
      expect(strums.size).toBe(3);
      strums.clear();
      expect(strums.size).toBe(0);
      vi.advanceTimersByTime(BEAT_STRUM_MS * 10);
      expect(played).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it("a strum that sounds leaves the pending set", () => {
    vi.useFakeTimers();
    try {
      const strums = pendingStrums();
      const played = vi.fn();
      strums.later(played, BEAT_STRUM_MS);
      vi.advanceTimersByTime(BEAT_STRUM_MS);
      expect(played).toHaveBeenCalledTimes(1);
      expect(strums.size).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it("the tray clears them on Stop and when it unmounts", () => {
    const src = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "SoundWorkshop.tsx"), "utf8");
    expect(src).toMatch(/if \(playing\) \{ strums\.clear\(\);/);
    expect(src).toMatch(/useEffect\(\(\) => \(\) => \{ strums\.clear\(\);/);
    expect(src).not.toMatch(/strum\.current = setTimeout/);
  });
});
