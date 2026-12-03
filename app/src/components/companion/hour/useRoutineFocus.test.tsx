import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { routineDayKey, routineTemplatesForAge, routineToPlan, toggleRoutineStep } from "../../../lib/routineTemplates";
import type { ActionPlan } from "../../../types";

/* H04 risk "a pending write is never unmounted mid-save": the routine finished
   from the Focus keeps it for ROUTINE_LEASE_MS, then leaves the list. */

const state = vi.hoisted(() => ({ plans: [] as unknown[], refs: [] as { current: unknown }[], at: 0 }));
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  // One persistent ref per call site across renders (a mounted component's refs).
  const useRef = (value: unknown) => (state.refs[state.at++] ??= { current: value });
  return { ...real, default: { ...real, useRef }, useRef };
});
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Dylan", age: 3 }, actionPlans: state.plans }) }));
import { ROUTINE_LEASE_MS, useRoutineFocus } from "./useRoutineNow";

function Probe({ now }: { now: Date }) {
  const card = useRoutineFocus(now, "en");
  return <p>{card ? `${card.complete ? "done" : "open"}:${card.plan.id}` : "none"}</p>;
}
const read = (now: Date) => { state.at = 0; return renderToStaticMarkup(<Probe now={now} />).replace(/<\/?p>/g, ""); };

describe("H04 · the routine Focus lease", () => {
  it("holds a routine finished from the Focus for the lease, then lets it go; a routine finished elsewhere never leads", () => {
    const routine = routineTemplatesForAge(36).find((r) => r.id === "morning")!;
    const t0 = new Date(2026, 10, 16, 7, 41);
    const plan = routineToPlan(routine, "en", "Dylan", t0.getTime() - 86_400_000);
    state.plans = [plan];
    expect(read(t0)).toBe(`open:${plan.id}`);
    const day = routineDayKey(t0);
    const done = routine.steps.reduce<ActionPlan>((p, _s, i) => toggleRoutineStep(p, day, i), plan);
    state.plans = [done];
    expect(read(new Date(t0.getTime() + 5_000))).toBe(`done:${plan.id}`);
    expect(read(new Date(t0.getTime() + 5_000 + ROUTINE_LEASE_MS - 1_000))).toBe(`done:${plan.id}`);
    expect(read(new Date(t0.getTime() + 5_000 + ROUTINE_LEASE_MS + 1_000))).toBe("none");
    // A fresh mount (no lease) with the run already complete: nothing leads.
    state.refs = [];
    expect(read(new Date(t0.getTime() + 10_000))).toBe("none");
  });
});
