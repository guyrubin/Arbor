import { describe, expect, it } from "vitest";
import { CO_PARENT_ASK_DAYS, resolveLifecycle, type LifecycleInput } from "./lifecycle";
import { LIFECYCLE_STICKY_KINDS } from "../components/overview/useLifecycleMoment";

/** JOURNEY-05 (AB-FirstWeek Day 5): "Works best with two" is asked once, only when a kept
 *  routine has run on two days, nobody else is linked (a known no), and Now is not in a
 *  hard moment. Local-time fixtures. */
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).getTime();
const iso = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).toISOString();
const NOW = at(2026, 12, 4, 19);

const base: LifecycleInput = {
  onboardingCompletedAt: iso(2026, 11, 30, 18),
  previousVisitAt: iso(2026, 12, 3, 19),
  birthDate: null,
  ageMonths: 40,
  band: "preschool",
  recordedBand: "preschool",
  interestCount: 2,
  totalMoments: 4,
  weekMoments: 4,
  noticedMilestones: 0,
  seen: [],
  now: NOW,
  routineDaysDone: CO_PARENT_ASK_DAYS,
  coParentLinked: false,
  hardMoment: false,
};

const kind = (input: LifecycleInput) => resolveLifecycle(input).moment?.kind ?? null;

describe("lifecycle · co-parent-ask", () => {
  it("asks once a kept routine has run on two days and nobody else is linked", () => {
    expect(kind(base)).toBe("co-parent-ask");
  });
  it("negative controls: one day, a linked co-parent, an unknown link, a hard moment, or already shown", () => {
    expect(kind({ ...base, routineDaysDone: CO_PARENT_ASK_DAYS - 1 })).not.toBe("co-parent-ask");
    expect(kind({ ...base, coParentLinked: true })).not.toBe("co-parent-ask");
    expect(kind({ ...base, coParentLinked: null })).not.toBe("co-parent-ask");
    expect(kind({ ...base, hardMoment: true })).not.toBe("co-parent-ask");
    expect(kind({ ...base, seen: ["co-parent-ask"] })).not.toBe("co-parent-ask");
  });
  it("stays on the page once shown (sticky), so the invitation it creates is not lost mid-answer", () => {
    expect(LIFECYCLE_STICKY_KINDS.has("co-parent-ask")).toBe(true);
  });
});
