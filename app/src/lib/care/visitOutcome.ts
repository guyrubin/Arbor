/**
 * H34 (Arbor 2.0, AB-Care-D "Visit outcome", AB-Care-Phone "After") — the
 * visit outcome in the parent's words, and the questions the parent keeps for
 * a visit.
 *
 * The outcome is the parent's ACCOUNT of the visit, labelled as theirs ("In
 * your words · not the therapist's record"): a summary, what they noted the
 * professional recommended, the answers to their questions, and next steps
 * Arbor drafts from those lines. Each step waits for the parent's yes and
 * lands in its place — practice (the daily cards), plan (a family-plan date
 * an adult accepts) or record (kept with this visit to notice) — with Undo.
 *
 * Storage: the outcome rides on the visit's follow-up (`apptFollowUps`, the
 * record that already closes a visit's loop: lib/careTrack visitAwaitingOutcome)
 * as an optional `outcome` field; its `note` keeps the summary so every older
 * reader still reads the parent's words. Questions are the child collection
 * the existing `apptQuestions` rows ("Questions for the next visit", which the
 * Line's answers already write as { id, text }); H21 adds the optional role,
 * order and answer fields. A row with no role is asked of whoever is next.
 *
 * Firewall: every line is the parent's own text; Arbor's only words are the
 * step drafts, made from the parent's lines by rule (no model), in pencil
 * until approved. Nothing scores, grades or describes the child.
 */
import type { AppointmentFollowUp, AppointmentProfession } from "../careTrack";

export const QUESTION_MAX = 200;
export const QUESTIONS_PER_ROLE_MAX = 12;
export const SUMMARY_MAX = 600;
export const REC_MAX = 200;
export const RECS_MAX = 6;

export interface VisitQuestion {
  id: string;
  /** Who it is for; absent on a question kept from an answer (asked of whoever is next). */
  role?: AppointmentProfession;
  text: string;
  /** Display order within the role (ascending); absent rows sort by id. */
  order?: number;
  createdAt?: string;
  /** Set when the parent marked it answered (in the room or in the outcome). */
  answeredAt?: string | null;
  /** The answer in the parent's words. */
  answer?: string;
  /** The visit it was answered at. */
  apptId?: string;
}

export type StepPlace = "practice" | "plan" | "record";
export type StepState = "open" | "approved" | "notnow";

export interface OutcomeStep {
  id: string;
  place: StepPlace;
  text: string;
  state: StepState;
  /** What the approval wrote (a home-program exercise id, a family-plan date id). */
  placedId?: string;
  /** Programs the approval retired, so Undo brings them back as they were (lib/care/stepPlacement). */
  retired?: StepRestore[];
  /** A plan step: the other adult was asked, or the parent takes it. */
  planned?: "asked" | "yours";
  at?: string;
}

export interface StepRestore {
  id: string;
  status: "active" | "paused";
  pausedAt?: string;
}

export interface VisitOutcome {
  summary: string;
  recs: string[];
  steps: OutcomeStep[];
  /** The next visit the parent named (YYYY-MM-DDTHH:MM local), if any. */
  nextVisit?: string;
  /** When the parent said it. */
  at: string;
}

export type OutcomeFollowUp = AppointmentFollowUp & { outcome?: VisitOutcome };

const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/* ── Questions ──────────────────────────────────────────────────────────── */

export function makeQuestion(role: AppointmentProfession, text: string, existing: readonly VisitQuestion[], id: string, nowIso: string): VisitQuestion | null {
  const t = clean(text, QUESTION_MAX);
  if (!t) return null;
  const mine = existing.filter((q) => q.role === role || !q.role);
  if (mine.length >= QUESTIONS_PER_ROLE_MAX) return null;
  const order = mine.reduce((m, q) => Math.max(m, q.order ?? 0), -1) + 1;
  return { id, role, text: t, order, createdAt: nowIso, answeredAt: null };
}

/** One role's questions (and the unassigned ones), open first in the parent's order, then answered. */
export function questionsFor(all: readonly VisitQuestion[], role: AppointmentProfession): VisitQuestion[] {
  return all
    .filter((q) => typeof q.text === "string" && q.text.trim() && (q.role === role || !q.role))
    .sort((a, b) => Number(!!a.answeredAt) - Number(!!b.answeredAt) || (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? a.id).localeCompare(b.createdAt ?? b.id));
}

/** The two rows to write when a question moves one place (up = -1). Empty when it cannot move. */
export function moveQuestion(list: readonly VisitQuestion[], id: string, dir: -1 | 1): VisitQuestion[] {
  const open = list.filter((q) => !q.answeredAt);
  const i = open.findIndex((q) => q.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= open.length) return [];
  // Re-number the open list so legacy rows (no order) move too.
  const ids = open.map((q) => q.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return open.map((q) => ({ ...q, order: ids.indexOf(q.id) })).filter((q, k) => q.order !== (open[k].order ?? -1));
}

export function answerQuestion(q: VisitQuestion, answer: string, apptId: string | undefined, nowIso: string, role?: AppointmentProfession): VisitQuestion {
  const a = clean(answer, QUESTION_MAX);
  return { ...q, ...(role && !q.role ? { role } : {}), answeredAt: nowIso, ...(a ? { answer: a } : {}), ...(apptId ? { apptId } : {}) };
}

export function reopenQuestion(q: VisitQuestion): VisitQuestion {
  const { answer: _a, apptId: _b, ...rest } = q;
  return { ...rest, answeredAt: null };
}

/* ── Next steps, drafted from the parent's lines ───────────────────────── */

/** A recommendation that asks the family to look out for something goes to the record. */
const NOTICE = /^(notice|watch|look out|listen for|keep an eye|note (when|how|if)|שימו לב|לשים לב|להקשיב|לראות אם|לעקוב)/i;

/** Lines from what the parent typed: one per line, or sentence by sentence. */
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n|(?<=[.!?])\s+(?=\S)/)
    .map((s) => clean(s.replace(/^[-•*\d.)\s]+/, ""), REC_MAX))
    .filter((s) => s.length > 1)
    .slice(0, RECS_MAX);
}

/** Where this person's steps can land. H34 fix: a role with no home profession
 *  (a teacher, an "other" contact) has no daily cards, so its recommendations
 *  go to the record; a person with no visit role has no plan to place a date in. */
export interface StepPlaces {
  practice: boolean;
  plan: boolean;
}
const ALL_PLACES: StepPlaces = { practice: true, plan: true };

/** Arbor's draft steps (pencil): each recommendation to practice or record, and the next visit to the plan. */
export function draftSteps(recs: readonly string[], nextVisit: string | undefined, nextLabel: string, idOf: (i: number) => string, places: StepPlaces = ALL_PLACES): OutcomeStep[] {
  const steps: OutcomeStep[] = recs.map((r, i) => ({ id: idOf(i), place: places.practice && !NOTICE.test(r) ? "practice" : "record", text: r, state: "open" }));
  if (nextVisit && places.plan) steps.push({ id: idOf(steps.length), place: "plan", text: nextLabel, state: "open" });
  return steps;
}

export function makeOutcome(input: { summary: string; recs: string; nextVisit?: string; nextLabel: string }, idOf: (i: number) => string, nowIso: string, places: StepPlaces = ALL_PLACES): VisitOutcome | null {
  const summary = clean(input.summary, SUMMARY_MAX);
  const recs = splitLines(input.recs);
  if (!summary && !recs.length) return null;
  const next = input.nextVisit && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.nextVisit) ? input.nextVisit : undefined;
  return { summary, recs, steps: draftSteps(recs, next, input.nextLabel, idOf, places), ...(next ? { nextVisit: next } : {}), at: nowIso };
}

export function setStep(outcome: VisitOutcome, stepId: string, patch: Partial<Pick<OutcomeStep, "state" | "placedId" | "retired" | "planned" | "at">>): VisitOutcome {
  return { ...outcome, steps: outcome.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)) };
}

/** Undo: the step waits again, and forgets what it wrote. */
export function undoStep(outcome: VisitOutcome, stepId: string): VisitOutcome {
  return { ...outcome, steps: outcome.steps.map((s) => (s.id === stepId ? { id: s.id, place: s.place, text: s.text, state: "open" as const } : s)) };
}

/** The visit's follow-up carrying the outcome (the note keeps the summary for every older reader). */
export function outcomeFollowUp(apptId: string, outcome: VisitOutcome, id: string): OutcomeFollowUp {
  return { id, apptId, note: outcome.summary || outcome.recs.join(" · "), createdAt: outcome.at, outcome };
}

/** The latest outcome among a role's past visits. */
export function latestOutcome(followUps: readonly OutcomeFollowUp[], apptIds: ReadonlySet<string>): OutcomeFollowUp | null {
  return followUps.filter((f) => apptIds.has(f.apptId) && f.outcome).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}
