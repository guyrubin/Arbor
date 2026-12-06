/**
 * Arbor 3.0 V15 CC-03 — a second caregiver and a stale step index.
 *
 * Two simulated clients share ONE store (the sandbox half of
 * useChildCollection.transact: transactRows over the rows as just read; online
 * it is a Firestore transaction with the same pure step). Each client acts from
 * its own possibly stale snapshot; the owner applies the write to the row AS
 * STORED. Routine steps, the challenge night and program pause/resume.
 */
import { describe, expect, it } from "vitest";
import { transactRows, type TransactFn } from "./rowTransact";
import { applyRoutineStep, routineRunToday, routineToPlan, toggleRoutineStep, type RoutineStepRef, type RoutineStepResult } from "./routineTemplates";
import { routineById } from "./routines";
import { nightSet, nightsCount, recordNight } from "./plans/planWeek";
import { enrolInProgram, pauseEnrolment, resumeEnrolmentSet, type ProgramEnrolment } from "./programs/enrolment";
import type { PlanBookDoc } from "./library/plans/planBookDoc";
import type { ActionPlan } from "../types";

/** One shared store; each `act` is one atomic read-modify-write (the transaction). */
function store<T extends { id: string }>(rows: T[]) {
  let current = rows;
  let writes = 0;
  return {
    get: (id: string) => current.find((r) => r.id === id)!,
    get writes() { return writes; },
    act<R>(id: string, fn: TransactFn<T, R>): R {
      const { rows: next, result } = transactRows(current, id, fn);
      if (next) { current = next; writes++; }
      return result;
    },
  };
}

const DAY = "2026-10-12";
const NOW = new Date(2026, 9, 12, 8, 0).getTime();
const texts = (p: ActionPlan) => (p.phases ?? []).flatMap((ph) => (ph.steps ?? []).map((s) => s.text));
const setStep = (ref: RoutineStepRef, done: boolean): TransactFn<ActionPlan, RoutineStepResult> => (stored) => {
  const r = applyRoutineStep(stored, DAY, ref, done);
  return { write: r.outcome === "set" ? r.plan : undefined, result: r };
};

describe("CC-03 · routine: two caregivers on the same plan and day", () => {
  const plan = routineToPlan(routineById("bedtime"), "en", "Noa", NOW);

  it("different steps from two stale views: no lost update (both ticks survive)", () => {
    const db = store([plan]);
    const viewA = db.get(plan.id), viewB = db.get(plan.id);
    expect(db.act(plan.id, setStep({ idx: 0, text: texts(viewA)[0] }, true)).outcome).toBe("set");
    expect(db.act(plan.id, setStep({ idx: 2, text: texts(viewB)[2] }, true)).outcome).toBe("set");
    expect(routineRunToday(db.get(plan.id), DAY)).toEqual([0, 2]);
  });

  it("double mark: both mark the same step; one write, the second is a no-op, never a toggle-off", () => {
    const db = store([plan]);
    const ref = { idx: 1, text: texts(plan)[1] };
    expect(db.act(plan.id, setStep(ref, true)).outcome).toBe("set");
    expect(db.act(plan.id, setStep(ref, true)).outcome).toBe("noop");
    expect(db.writes).toBe(1);
    expect(routineRunToday(db.get(plan.id), DAY)).toEqual([1]);
  });

  it("stale index: the words at that index changed; refused, nothing written to any step", () => {
    const steps = plan.phases![0].steps!;
    const reordered: ActionPlan = { ...plan, phases: [{ ...plan.phases![0], steps: [steps[1], steps[0], steps[2], steps[3]] }] };
    const db = store([reordered]);
    const r = db.act(plan.id, setStep({ idx: 0, text: steps[0].text }, true)); // the stale view's step 0
    expect(r.outcome).toBe("stale");
    expect(db.writes).toBe(0);
    expect(routineRunToday(db.get(plan.id), DAY)).toEqual([]);
  });

  it("undo by the other client: A's later Undo of the same step is a no-op; it never ticks it back on", () => {
    const db = store([toggleRoutineStep(plan, DAY, 1)]);
    const ref = { idx: 1, text: texts(plan)[1] };
    expect(db.act(plan.id, setStep(ref, false)).outcome).toBe("set"); // B unmarks
    expect(db.act(plan.id, setStep(ref, false)).outcome).toBe("noop"); // A's stale Undo
    expect(routineRunToday(db.get(plan.id), DAY)).toEqual([]);
  });

  it("A's Undo removes only its own step, never B's tick on another step", () => {
    const db = store([plan]);
    db.act(plan.id, setStep({ idx: 0, text: texts(plan)[0] }, true)); // A
    db.act(plan.id, setStep({ idx: 1, text: texts(plan)[1] }, true)); // B
    db.act(plan.id, setStep({ idx: 0, text: texts(plan)[0] }, false)); // A's Undo
    expect(routineRunToday(db.get(plan.id), DAY)).toEqual([1]);
  });

  it("the day is celebrated once: the write that finishes it, from the stored plan", () => {
    const db = store([[0, 1, 2].reduce((p, i) => toggleRoutineStep(p, DAY, i), plan)]);
    const last = { idx: 3, text: texts(plan)[3] };
    expect(db.act(plan.id, setStep(last, true)).celebrates).toBe(true);
    expect(db.act(plan.id, setStep(last, true))).toMatchObject({ outcome: "noop", celebrates: false });
    expect(db.get(plan.id).routineCelebratedOn).toBe(DAY);
  });
});

describe("CC-03 · challenge night: count today at most once", () => {
  const now = new Date(2026, 9, 27, 20, 0, 0);
  const doc: PlanBookDoc = {
    id: "plan-poo-sit.c1", bookId: "plan-poo-sit.c1", kind: "plan", pattern: "plan-poo-sit", lang: "en",
    stepMenuIds: ["sit-after-meal", "the-box", "just-try"], minutes: 5, time: "evening", boxItemIds: ["book"], durationDays: 21,
    approvedAt: "2026-10-20T18:00:00.000Z", approvedBy: "p", createdAt: "t", updatedAt: "t", status: "active",
  } as PlanBookDoc;

  it("two caregivers both record tonight: one count, the second is a no-op with no write", () => {
    const db = store([doc]);
    expect(db.act(doc.id, (s) => nightSet(s, "record", now))).toBe("set");
    expect(db.act(doc.id, (s) => nightSet(s, "record", now))).toBe("noop");
    expect(db.writes).toBe(1);
    expect(nightsCount(db.get(doc.id))).toBe(1);
  });

  it("an Undo after the other caregiver already removed tonight is a no-op; earlier nights stay", () => {
    const earlier = recordNight(doc, new Date(2026, 9, 26, 20));
    const db = store([recordNight(earlier, now)]);
    expect(db.act(doc.id, (s) => nightSet(s, "undo", now))).toBe("set");
    expect(db.act(doc.id, (s) => nightSet(s, "undo", now))).toBe("noop");
    expect(nightsCount(db.get(doc.id))).toBe(1);
  });

  it("a stale whole-row copy no longer overwrites: the other tab's night survives an Undo of nothing", () => {
    const db = store([doc]);
    db.act(doc.id, (s) => nightSet(s, "record", now)); // tab B
    // Tab A still shows tonight as not counted; its Undo would previously have written its stale row.
    expect(db.act(doc.id, (s) => nightSet(s, "undo", new Date(2026, 9, 26, 20)))).toBe("noop");
    expect(nightsCount(db.get(doc.id))).toBe(1);
  });
});

describe("CC-03 · program pause / resume: a no-op when already in that state", () => {
  const at = (d: number) => new Date(2026, 9, d, 9, 0);
  const started = (() => { const r = enrolInProgram([], "talk-together", at(6)); if ("reason" in r) throw new Error(r.reason); return r.enrolment; })();
  const pause = (now: Date): TransactFn<ProgramEnrolment, void> => (stored) => {
    const next = stored ? pauseEnrolment(stored, now) : stored;
    return next && next !== stored ? { write: next, result: undefined } : { result: undefined };
  };
  const resume = (now: Date): TransactFn<ProgramEnrolment, void> => (stored) => {
    const r = resumeEnrolmentSet([], stored, now);
    if ("reason" in r) throw new Error(r.reason);
    return r.write ? { write: r.write, result: undefined } : { result: undefined };
  };

  it("pause when already paused: no write, pausedAt never moves later", () => {
    const db = store([started]);
    db.act(started.id, pause(at(10)));
    db.act(started.id, pause(at(12))); // the second caregiver's stale "active" view
    expect(db.writes).toBe(1);
    expect(db.get(started.id)).toMatchObject({ status: "paused", pausedAt: "2026-10-10" });
  });

  it("resume twice from two stale paused views: startedAt moves forward once", () => {
    const db = store([pauseEnrolment(started, at(10))]);
    db.act(started.id, resume(at(13)));
    const once = db.get(started.id).startedAt;
    db.act(started.id, resume(at(13)));
    expect(db.writes).toBe(1);
    expect(db.get(started.id)).toMatchObject({ status: "active", startedAt: once });
    expect(once).toBe("2026-10-09");
  });

  it("negative control: the old path (resume from the stale paused copy) would move startedAt twice", () => {
    const paused = pauseEnrolment(started, at(10));
    const first = resumeEnrolmentSet([], paused, at(13));
    const second = resumeEnrolmentSet([], paused, at(13));
    expect("write" in first && first.write?.startedAt).toBe("2026-10-09");
    // Applied to the already-resumed row it would shift again; the stored-row set refuses that.
    expect("write" in second && resumeEnrolmentSet([], { ...second.write!, startedAt: "2026-10-09" }, at(13))).toEqual({ ok: true });
  });
});
