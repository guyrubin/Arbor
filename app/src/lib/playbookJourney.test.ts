import { describe, expect, it } from "vitest";
import type { InsightRecord } from "../types";
import {
  EMPTY_JOURNEY, activeAttempt, activeCorrection, approaches, correct, decide, journeyCounts, journeyOf, journeyStage, nextAfterKeep,
  notForUs, proposal, reflect, restore, stepIndex, stopTrying, suggestions, tryEndsOn, tryIt, undoCorrection,
} from "./playbookJourney";

/* H33 (Arbor 2.0, AB-ForYou-D › Your playbook): understand, choose, try, reflect, adapt;
   attempts, set-asides and corrections persist; "did not happen" is kept apart from "did not work". */

const row: InsightRecord = {
  id: "saved-answer-1", kind: "saved-answer", dateKey: "2026-11-08", createdAt: "2026-11-08T08:00:00Z", title: "Goodbyes at kindergarten",
  lines: [
    { field: "todayPlan", text: "Use the same four words, then go." },
    { field: "todayPlan", text: "Practise the goodbye with his bear." },
    { field: "parentScript", text: "I love you. I'll be back after lunch." },
    { field: "observe", text: "How long settling takes." },
  ],
};
const at = (d: number) => new Date(2026, 10, d, 9, 0);

describe("H33 · the suggestions are the answer's own lines", () => {
  it("Try lines first, then Say lines; Notice lines are not approaches", () => {
    expect(approaches(row)).toEqual(["Use the same four words, then go.", "Practise the goodbye with his bear.", "I love you. I'll be back after lunch."]);
    expect(journeyStage(row, EMPTY_JOURNEY)).toBe("choose");
    expect(stepIndex("choose")).toBe(1);
  });
  it("an old row with no journey reads as empty, never crashes", () => {
    expect(journeyOf(row)).toEqual(EMPTY_JOURNEY);
    expect(journeyOf({ journey: { attempts: "x" } as never })).toEqual(EMPTY_JOURNEY);
  });
});

describe("H33 · choose → try → reflect → adapt, each step persisted", () => {
  it("Try it this week starts ONE dated week; Sunday asks; Easier proposes keep; Keep adds a tool", () => {
    let j = tryIt(EMPTY_JOURNEY, approaches(row)[0], at(22));
    expect(activeAttempt(j)?.endsOn).toBe("2026-11-29");
    expect(journeyStage(row, j)).toBe("try");
    expect(tryIt(j, approaches(row)[1], at(23))).toBe(j); // one try at a time
    j = reflect(j, "easier", at(29));
    expect(journeyStage(row, j)).toBe("adapt");
    expect(proposal(activeAttempt(j)?.reflection)).toBe("keep");
    j = decide(j, "keep", at(29));
    expect(j.kept.map((k) => k.text)).toEqual([approaches(row)[0]]);
    expect(journeyStage(row, j)).toBe("done");
    j = nextAfterKeep(j);
    expect(suggestions(row, j)[0]).toBe(approaches(row)[1]);
  });

  it("Same proposes adjust: a second dated week, marked adjusted", () => {
    let j = reflect(tryIt(EMPTY_JOURNEY, approaches(row)[0], at(22)), "same", at(29));
    expect(proposal(activeAttempt(j)?.reflection)).toBe("adjusted");
    j = decide(j, "adjusted", at(29));
    expect(j.attempts).toHaveLength(2);
    expect(activeAttempt(j)?.adjusted).toBe(true);
    expect(j.attempts[0].decision).toBe("adjusted");
  });

  it("Harder proposes set aside; set aside is never suggested again until restored", () => {
    let j = reflect(tryIt(EMPTY_JOURNEY, approaches(row)[0], at(22)), "harder", at(29));
    expect(proposal(activeAttempt(j)?.reflection)).toBe("aside");
    j = decide(j, "aside", at(29));
    expect(j.aside).toEqual([{ text: approaches(row)[0], at: at(29).toISOString(), why: "harder" }]);
    expect(suggestions(row, j)).not.toContain(approaches(row)[0]);
    j = restore(j, approaches(row)[0]);
    expect(suggestions(row, j)[0]).toBe(approaches(row)[0]);
    expect(j.aside).toEqual([]);
  });

  it("Not for us is remembered and never suggested again; the last one empties the list", () => {
    let j = EMPTY_JOURNEY;
    for (const a of approaches(row)) j = notForUs(j, a, at(22));
    expect(j.declined).toHaveLength(3);
    expect(journeyStage(row, j)).toBe("empty");
  });
});

describe("H33 · “Didn't happen” is kept apart from “did not work”", () => {
  it("it proposes the same week again, sets nothing aside and counts as missed, not as an answer about the approach", () => {
    let j = reflect(tryIt(EMPTY_JOURNEY, approaches(row)[0], at(22)), "did_not_happen", at(29));
    expect(journeyStage(row, j)).toBe("reflect-missed");
    expect(proposal("did_not_happen")).toBe("again");
    j = decide(j, "again", at(29));
    expect(j.aside).toEqual([]);
    expect(j.declined).toEqual([]);
    expect(activeAttempt(j)?.text).toBe(approaches(row)[0]);
    expect(activeAttempt(j)?.reflection).toBeUndefined();
    const c = journeyCounts(j);
    expect(c.missed).toBe(1);
    expect(c.aside).toBe(0);
    expect(c.easier).toBe(0);
  });
  it("Stop trying ends a try with no verdict: nothing set aside, the approach can be chosen again", () => {
    const j = stopTrying(tryIt(EMPTY_JOURNEY, approaches(row)[0], at(22)), at(24));
    expect(activeAttempt(j)).toBeNull();
    expect(j.aside).toEqual([]);
    expect(suggestions(row, j)[0]).toBe(approaches(row)[0]);
  });
});

describe("H33 · corrections of Arbor's reading persist and can be undone", () => {
  it("the latest live correction wins; Undo keeps it on the record as undone", () => {
    let j = correct(EMPTY_JOURNEY, "wrong_reason", at(22));
    expect(activeCorrection(j)).toBe("wrong_reason");
    j = undoCorrection(j);
    expect(activeCorrection(j)).toBeNull();
    expect(j.corrections).toEqual([{ at: at(22).toISOString(), kind: "wrong_reason", undone: true }]);
  });
  it("the journey survives a JSON round trip (Firestore rows are plain JSON)", () => {
    const j = decide(reflect(tryIt(correct(EMPTY_JOURNEY, "not_about_this", at(21)), approaches(row)[0], at(22)), "easier", at(29)), "keep", at(29));
    expect(journeyOf({ journey: JSON.parse(JSON.stringify(j)) })).toEqual(j);
  });
});

describe("FORYOU-07 · a try ends on the Sunday at least seven days out (the Sunday ask)", () => {
  it("started Fri 4 Dec → Sun 13 Dec; started Sun 22 Nov → Sun 29 Nov; started Mon 23 Nov → Sun 6 Dec", () => {
    expect(tryEndsOn(new Date(2026, 11, 4, 17, 0))).toBe("2026-12-13");
    expect(tryEndsOn(new Date(2026, 10, 22, 9, 0))).toBe("2026-11-29");
    expect(tryEndsOn(new Date(2026, 10, 23, 9, 0))).toBe("2026-12-06");
    expect(activeAttempt(tryIt(EMPTY_JOURNEY, "x", new Date(2026, 11, 4)))?.endsOn).toBe("2026-12-13");
    for (let d = 1; d <= 14; d++) {
      const end = tryEndsOn(new Date(2026, 11, d));
      const [y, m, day] = end.split("-").map(Number);
      const e = new Date(y, m - 1, day);
      expect(e.getDay()).toBe(0);
      const gap = Math.round((e.getTime() - new Date(2026, 11, d).getTime()) / 86_400_000);
      expect(gap).toBeGreaterThanOrEqual(7);
      expect(gap).toBeLessThanOrEqual(13);
    }
  });
});
