import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { activePlans, recordNight, unrecordNight, type ActivePlan } from "../../../lib/plans/planWeek";
import type { PlanBookDoc } from "../../../lib/library/plans/planBookDoc";

/* H04 critic r2: tonight's night of the plan book, answered from the Focus, keeps
   the Focus for the rest of that evening, so its receipt and Undo render in place
   (the same hold useRoutineFocus gives a finished routine). */

const state = vi.hoisted(() => ({ refs: [] as { current: unknown }[], at: 0 }));
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  // One persistent ref per call site across renders (a mounted component's refs).
  const useRef = (value: unknown) => (state.refs[state.at++] ??= { current: value });
  return { ...real, default: { ...real, useRef }, useRef };
});
import { usePlanNightFocus } from "./usePlanNightFocus";

const doc = (over: Partial<PlanBookDoc> = {}): PlanBookDoc => ({
  id: "plan-dropoff.c1", bookId: "plan-dropoff.c1", kind: "plan", pattern: "plan-dropoff", lang: "en",
  stepMenuIds: ["goodbye-ritual", "thing-from-home", "door-opens-again"], minutes: 5, time: "evening", boxItemIds: ["book"], durationDays: 14,
  approvedAt: new Date(2026, 10, 8, 18).toISOString(), approvedBy: "p", createdAt: new Date(2026, 10, 8, 18).toISOString(), updatedAt: "t", status: "active", ...over,
} as PlanBookDoc);
const planOf = (d: PlanBookDoc, now: Date): ActivePlan => activePlans([d], now)[0];

function Probe({ plan, now }: { plan: ActivePlan | null; now: Date }) {
  return <p>{usePlanNightFocus(plan, now) ? "focus" : "none"}</p>;
}
const read = (plan: ActivePlan | null, now: Date) => { state.at = 0; return renderToStaticMarkup(<Probe plan={plan} now={now} />).replace(/<\/?p>/g, ""); };

describe("H04 · the plan-night Focus hold", () => {
  it("a night recorded during this mount keeps the Focus for the evening; Undo reopens it; the next day lets it go", () => {
    state.refs = [];
    const t0 = new Date(2026, 10, 16, 19, 40);
    const open = doc();
    expect(read(planOf(open, t0), t0)).toBe("focus");
    const kept = recordNight(open, t0);
    expect(read(planOf(kept, t0), new Date(2026, 10, 16, 19, 41))).toBe("focus");
    expect(read(planOf(kept, t0), new Date(2026, 10, 16, 23, 30))).toBe("focus");
    expect(read(planOf(unrecordNight(kept, t0), t0), t0)).toBe("focus");
    // Another book (a different id) is not held by this one's answer.
    expect(read(planOf({ ...kept, id: "plan-other.c1", bookId: "plan-other.c1" }, t0), t0)).toBe("none");
    // The next day the hold is gone: a night recorded then, not seen open that day, does not lead.
    const t1 = new Date(2026, 10, 17, 19, 40);
    expect(read(planOf(recordNight(kept, t1), t1), t1)).toBe("none");
  });
  it("a fresh mount with tonight already recorded (answered elsewhere, or earlier) does not take the Focus", () => {
    state.refs = [];
    const t0 = new Date(2026, 10, 16, 19, 40);
    expect(read(planOf(recordNight(doc(), t0), t0), t0)).toBe("none");
  });
  it("no plan, or a plan in review: no Focus", () => {
    state.refs = [];
    const t0 = new Date(2026, 10, 16, 19, 40);
    expect(read(null, t0)).toBe("none");
    const review = { ...planOf(doc(), t0), review: true };
    expect(read(review, t0)).toBe("none");
  });
});
