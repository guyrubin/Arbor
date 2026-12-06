/**
 * Arbor 3.0 V15 E02 (lane C) — the Learn editorial pilot at the exact expiry instant
 * (2027-03-01T00:00:00+02:00 = 2027-02-28T22:00:00Z), on the default wall clock.
 * The live registry (learnCards.ts) is assembled at module load, so this pins the
 * gate it is assembled through; expiry takes effect on the next load by design.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LEARN_CARDS_BATCH4A } from "./learnCardsBatch4a";
import { LEARN_CARDS_BATCH4B } from "./learnCardsBatch4b";
import { LEARN_PILOT, isLearnPilotPublishable, publishedLearnPilotCards } from "./learnPilotRelease";

const BATCH4 = [...LEARN_CARDS_BATCH4A, ...LEARN_CARDS_BATCH4B];
const EXPIRY_UTC = Date.UTC(2027, 1, 28, 22, 0, 0, 0);
afterEach(() => { vi.useRealTimers(); });

describe("LL-B4 pilot expiry boundary", () => {
  it("expiresAt is the +02:00 instant", () => {
    expect(Date.parse(LEARN_PILOT.expiresAt)).toBe(EXPIRY_UTC);
  });
  it("every batch-4 card publishes at the last millisecond and none at the instant (default clock)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(EXPIRY_UTC - 1));
    expect(publishedLearnPilotCards(BATCH4)).toHaveLength(BATCH4.length);
    vi.setSystemTime(new Date(EXPIRY_UTC));
    expect(publishedLearnPilotCards(BATCH4)).toEqual([]);
    for (const card of BATCH4) expect(isLearnPilotPublishable(card)).toBe(false);
  });
  it("a card with an out-of-range or non-integer age window is refused", () => {
    const card = BATCH4[0];
    const inside = new Date(EXPIRY_UTC - 1);
    for (const patch of [{ ageMin: -1 }, { ageMax: 19 }, { ageMin: 1.5 }, { ageMin: NaN }, { ageMin: 9, ageMax: 2 }]) {
      expect(isLearnPilotPublishable({ ...card, ...patch }, inside)).toBe(false);
    }
  });
});
