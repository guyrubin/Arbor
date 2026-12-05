/**
 * H34 (Arbor 2.0 R2) — where an approved outcome step lands, and how Undo
 * takes it back out. Pure; the screen (care/r2/CareHome) writes the rows.
 *
 *  - practice: the step joins the active home program's daily cards. When the
 *    cards are already full (HOME_EXERCISES_MAX) the approval is refused
 *    ("full") — never a new one-card program that would retire the full one.
 *    With no active program a new one starts; any paused program it retires is
 *    remembered on the step (`retired`) so Undo brings it back as it was.
 *  - plan: the next visit is written and mirrored into the Family plan at once,
 *    whatever its distance (the plan sync's horizon only governs visits it
 *    finds by itself). The other adult is asked ("asked"), or with no other
 *    adult the parent takes it ("yours"); the step remembers which, so the
 *    receipt never claims an ask that did not happen.
 */
import { createDate, askAdult, takeIt, dayKey, type FamilyPlanAdult, type FamilyPlanDate } from "../familyPlan/model";
import {
  activeHomeEnrolmentFor, homeEnrolments, HOME_EXERCISES_MAX, HOME_PROFESSION_SHELF, startHomeProgram,
  type HomeProfession, type HomeProgramEnrolment,
} from "../../content/programs/homeProgram";
import { visitDateId } from "./visitPlanSync";
import type { OutcomeStep, StepRestore } from "./visitOutcome";

export type StepPlaced = Pick<OutcomeStep, "placedId" | "retired" | "planned">;

export type PracticePlacement =
  | { ok: true; writes: HomeProgramEnrolment[]; placed: StepPlaced }
  | { ok: false; reason: "full" | "invalid" };

export function placePractice(rows: readonly unknown[], prof: HomeProfession, text: string, nextVisit: string | null, now: Date = new Date()): PracticePlacement {
  const cur = activeHomeEnrolmentFor(rows, prof);
  const iso = now.toISOString();
  if (cur) {
    if (cur.home.exercises.length >= HOME_EXERCISES_MAX) return { ok: false, reason: "full" };
    const id = `ex-${cur.home.exercises.reduce((m, e) => Math.max(m, Number(e.id.slice(3)) || 0), 0) + 1}`;
    return {
      ok: true,
      writes: [{ ...cur, home: { ...cur.home, exercises: [...cur.home.exercises, { id, text, shelf: HOME_PROFESSION_SHELF[prof] }] }, updatedAt: iso }],
      placed: { placedId: `${cur.id}#${id}` },
    };
  }
  const started = startHomeProgram(rows, { profession: prof, exercises: [{ text }], nextVisit }, now);
  if (!("enrolment" in started)) return { ok: false, reason: "invalid" };
  const before = homeEnrolments(rows);
  const retired: StepRestore[] = started.superseded.flatMap((s) => {
    const was = before.find((b) => b.id === s.id);
    if (!was || was.status === "done") return [];
    return [{ id: was.id, status: was.status, ...(was.pausedAt ? { pausedAt: was.pausedAt } : {}) }];
  });
  return {
    ok: true,
    writes: [...started.superseded, started.enrolment],
    placed: { placedId: `${started.enrolment.id}#ex-1`, ...(retired.length ? { retired } : {}) },
  };
}

/** Undo of a practice step: the rows to write back and the enrolment to remove. */
export function unplacePractice(rows: readonly unknown[], step: Pick<OutcomeStep, "placedId" | "retired">, now: Date = new Date()): { upserts: HomeProgramEnrolment[]; remove: string | null } {
  if (!step.placedId) return { upserts: [], remove: null };
  const [enrolmentId, exId] = step.placedId.split("#");
  const all = homeEnrolments(rows);
  const cur = all.find((p) => p.id === enrolmentId);
  const iso = now.toISOString();
  const restored = (step.retired ?? []).flatMap((r): HomeProgramEnrolment[] => {
    const row = all.find((p) => p.id === r.id);
    if (!row) return [];
    const { finishedAt: _f, pausedAt: _p, ...rest } = row as HomeProgramEnrolment & { finishedAt?: string; pausedAt?: string };
    return [{ ...rest, status: r.status, ...(r.pausedAt ? { pausedAt: r.pausedAt } : {}), updatedAt: iso } as HomeProgramEnrolment];
  });
  if (!cur) return { upserts: restored, remove: null };
  const rest = cur.home.exercises.filter((e) => e.id !== exId);
  if (rest.length) return { upserts: [{ ...cur, home: { ...cur.home, exercises: rest }, updatedAt: iso }, ...restored], remove: null };
  return { upserts: restored, remove: cur.id };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The Family plan date for a visit the parent just named, with who takes it. */
export function placeVisitDate(input: { apptId: string; whenIso: string; title: string; me: FamilyPlanAdult; adults: readonly FamilyPlanAdult[]; nowIso: string; /** A2-03: the child the visit is for. */ childId?: string }): { date: FamilyPlanDate; planned: "asked" | "yours" } {
  const at = new Date(input.whenIso);
  const made = createDate({ id: visitDateId(input.apptId), kind: "event", title: input.title.trim() || "Visit", date: dayKey(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, origin: "visit", apptId: input.apptId, ...(input.childId ? { childIds: [input.childId] } : {}) }, input.me.uid, input.nowIso);
  const other = input.adults.find((a) => a.uid !== input.me.uid);
  return other
    ? { date: askAdult(made, input.me.uid, other, "", input.nowIso), planned: "asked" }
    : { date: takeIt(made, input.me, input.nowIso), planned: "yours" };
}
