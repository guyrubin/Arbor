import { describe, it, expect } from "vitest";
import type { PlanBookDoc } from "../library/plans/planBookDoc";
import { checkInSummary, changeCheckIn, readCheckIns } from "./planFeedback";

const day = "2027-01-01";
const at = day + "T10:00:00Z";
const doc = { id: "p", approvedAt: at, status: "active", nights: ["2026-12-30"] } as PlanBookDoc;

describe("parent check-ins", () => {
  it("deduplicates by local day, bounds retention and strips unknown data", () => {
    const input = Array.from({ length: 16 }, (_, i) => ({ day: "2026-12-" + (10 + i), answer: "hard", note: "private" }));
    const history = readCheckIns([...input, { day: "2026-12-25", answer: "helped" }, { day: "2026-12-40", answer: "hard" }, { day, answer: "invalid" }]);
    expect(history).toHaveLength(14);
    expect(history.at(-1)).toEqual({ day: "2026-12-25", answer: "helped" });
    expect(history[0]).toEqual({ day: "2026-12-12", answer: "hard" });
  });

  it("changes the suggestion only from recent explicit answers", () => {
    expect(checkInSummary(undefined, day).focus).toBe("prepare");
    expect(checkInSummary([{ day: "2026-12-25", answer: "hard" }, { day: "2027-01-02", answer: "hard" }], day).focus).toBe("prepare");
    expect(checkInSummary([{ day, answer: "hard" }], day).focus).toBe("comfort");
    expect(checkInSummary([{ day: "2026-12-26", answer: "hard" }, { day, answer: "hard" }], day).focus).toBe("review");
    expect(checkInSummary([{ day, answer: "noTime" }], day).focus).toBe("rehearse");
    expect(checkInSummary([{ day, answer: "helped" }], day).focus).toBe("repeat");
  });

  it("preserves other writes, allows corrections and clears without altering nights", () => {
    const stored = { ...doc, tries: [day] };
    const first = changeCheckIn(stored, doc, day, "helped", at).write!;
    expect(first.tries).toEqual([day]);
    expect(changeCheckIn(first, doc, day, "helped", at)).toEqual({ result: false });
    expect(() => changeCheckIn(first, doc, day, "hard", at)).toThrow();
    const corrected = changeCheckIn(first, first, day, "hard", at).write!;
    expect(corrected.parentCheckIns).toEqual([{ day, answer: "hard" }]);
    const cleared = changeCheckIn(corrected, corrected, day, null, at).write!;
    expect(cleared.parentCheckIns).toEqual([]);
    expect(cleared.nights).toEqual(doc.nights);
  });

  it("refuses a stale plan, changed edition, removed row or another child", () => {
    expect(() => changeCheckIn({ ...doc, status: "closed" }, doc, day, "hard", at)).toThrow();
    expect(() => changeCheckIn({ ...doc, approvedAt: "changed" }, doc, day, "hard", at)).toThrow();
    expect(() => changeCheckIn(undefined, doc, day, "hard", at)).toThrow();
    expect(() => changeCheckIn({ ...doc, id: "other" }, doc, day, "hard", at)).toThrow();
  });
});
