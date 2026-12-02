import { describe, expect, it } from "vitest";
import { newestOwnWords, routineBedtime } from "./usePhoneSurfaces";
import type { RhythmCard } from "../togetherRhythm";
import type { BehaviorLog } from "../../../types";

/** H27/H28 — synthetic records only. */
const card = (over: Partial<RhythmCard> = {}): RhythmCard => ({
  routine: {
    id: "bedtime", title: { en: "Bedtime", he: "שגרת שינה" },
    steps: [{ label: { en: "Wind down", he: "נרגעים" } }, { label: { en: "Story", he: "סיפור" } }, { label: { en: "Diary", he: "יומן" } }],
  } as unknown as RhythmCard["routine"],
  plan: { id: "p", phases: [] } as unknown as RhythmCard["plan"],
  slot: "evening", total: 3, done: [0], complete: false, nextIndex: 1, nextStep: "Story", nextIcon: null, nextUp: true,
  ...over,
});

describe("H27: the bedtime routine for the lock screen", () => {
  it("reads the evening routine's steps in the reader's language", () => {
    expect(routineBedtime(card(), "en")).toEqual({ kind: "routine", title: "Bedtime", steps: ["Wind down", "Story", "Diary"], done: [0] });
    expect(routineBedtime(card(), "he")).toMatchObject({ steps: ["נרגעים", "סיפור", "יומן"] });
  });

  it("is only the evening's routine", () => {
    expect(routineBedtime(card({ slot: "morning" }), "en")).toBeNull();
    expect(routineBedtime(null, "en")).toBeNull();
  });
});

describe("H28: the newest leaf in the parent's own words", () => {
  const log = (id: string, timestamp: string, over: Partial<BehaviorLog> = {}) =>
    ({ id, timestamp, behaviorType: "Moment", trigger: `words ${id}`, ...over }) as unknown as BehaviorLog;
  it("takes the newest moment that has the parent's words", () => {
    const logs = [log("a", "2026-11-14T10:00:00Z"), log("b", "2026-11-15T10:00:00Z"), log("c", "2026-11-16T10:00:00Z", { trigger: "", notes: "" })];
    expect(newestOwnWords(logs)?.id).toBe("b");
    expect(newestOwnWords([])).toBeNull();
  });
});
