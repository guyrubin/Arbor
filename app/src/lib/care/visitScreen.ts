/**
 * H21 / H18 (Arbor 2.0, AB-Care-D, CAP-Speech) — the between-visits strip and
 * the visit screen's lines.
 *
 * The strip: fifteen days, from the last visit with this person (when it was
 * at most two weeks ago) to two weeks on, each day marked with what the family
 * did — a day the home sheet was practised, the visit, the next visit, today.
 * Calendar facts and the parent's own taps.
 *
 * The visit screen: COUNTS of what the parent recorded since the last visit,
 * one line each, every line switchable. Counts only (board: "counts, not a
 * grade"); no line describes the child, no line compares or grades. A line
 * with nothing to count is left out rather than shown as a zero.
 *
 * PURE. Unit tested in care.test.ts.
 */
import { appointmentStartMs, type Appointment, type AppointmentProfession } from "../careTrack";
import { dayKey } from "../programs/enrolment";
import type { HomeProgramEnrolment } from "../../content/programs/homeProgram";
import { homeProgramProfession, type HomeProfession } from "../../content/programs/homeProgram";
import type { BehaviorLog, Milestone, SleepLogEntry } from "../../types";
import type { LangObservation } from "../../growth/vocabAgg";
import { parentWords } from "../recordCounts";

export const STRIP_DAYS = 15;
const DAY_MS = 86_400_000;

export type StripMark = "visit" | "next" | "practice" | null;

export interface StripDay {
  key: string;
  /** Day of the month. */
  n: number;
  /** 0 Sunday … 6 Saturday. */
  weekday: number;
  mark: StripMark;
  today: boolean;
  future: boolean;
}

export interface BetweenStrip {
  days: StripDay[];
  fromKey: string;
  toKey: string;
  /** Days marked practised so far (counted from taps). */
  practiced: number;
  /** Whole days from today to the next visit, or null with none in the strip. */
  toGo: number | null;
  hasLast: boolean;
}

/** The home-program profession a visit role practises at home (the consult intake ids). */
export function homeProfessionForRole(role: AppointmentProfession): HomeProfession | null {
  switch (role) {
    case "slp": return "slp";
    case "ot": return "ot";
    case "pt": return "pt";
    case "psychologist": return "psychology";
    case "pediatrician": return "pediatrician";
    default: return null;
  }
}

/** H34: where a person's outcome steps can land (lib/care/visitOutcome StepPlaces).
 *  Daily cards only for a role with a home profession; a plan date only with a role. */
export function stepPlacesForRole(role: AppointmentProfession | null): { practice: boolean; plan: boolean } {
  return { practice: !!role && !!homeProfessionForRole(role), plan: !!role };
}

/** Every day key any exercise of this role's home programs was marked done. */
export function practiceDays(programs: readonly HomeProgramEnrolment[], role: AppointmentProfession): Set<string> {
  const prof = homeProfessionForRole(role);
  const out = new Set<string>();
  if (!prof) return out;
  for (const p of programs) {
    if (homeProgramProfession(p.programId) !== prof) continue;
    for (const days of Object.values(p.home.done ?? {})) for (const d of days) out.add(d);
  }
  return out;
}

const startOf = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function betweenStrip(input: { last: Appointment | null; next: Appointment | null; practice: ReadonlySet<string>; nowMs: number }): BetweenStrip {
  const today = startOf(input.nowMs);
  const lastMs = input.last ? appointmentStartMs(input.last) : null;
  const nextMs = input.next ? appointmentStartMs(input.next) : null;
  const lastDay = lastMs != null ? startOf(lastMs) : null;
  const hasLast = lastDay != null && today - lastDay <= 14 * DAY_MS;
  // Start at the last visit when it is close, else a few days back so today sits early.
  let from = hasLast ? lastDay! : today - 5 * DAY_MS;
  // A next visit beyond the strip pulls the window forward, keeping today in it.
  const nextDay = nextMs != null ? startOf(nextMs) : null;
  if (nextDay != null && nextDay > from + (STRIP_DAYS - 1) * DAY_MS) from = Math.min(today, nextDay - (STRIP_DAYS - 1) * DAY_MS);
  const days: StripDay[] = [];
  for (let i = 0; i < STRIP_DAYS; i++) {
    // Calendar days (setDate) so a clock change never skips or repeats a day.
    const d = new Date(from); d.setDate(d.getDate() + i);
    const ms = d.getTime();
    const key = dayKey(d);
    const mark: StripMark = lastDay != null && ms === lastDay ? "visit" : nextDay != null && ms === nextDay ? "next" : ms <= today && input.practice.has(key) ? "practice" : null;
    days.push({ key, n: d.getDate(), weekday: d.getDay(), mark, today: ms === today, future: ms > today });
  }
  const practiced = days.filter((d) => d.mark === "practice").length;
  const toGo = nextDay != null && nextDay >= today ? Math.round((nextDay - today) / DAY_MS) : null;
  return { days, fromKey: days[0].key, toKey: days[days.length - 1].key, practiced, toGo, hasLast };
}

/* ── The visit screen ─────────────────────────────────────────────────── */

export type ScreenLineId = "practice" | "words" | "questions" | "clips" | "talking" | "moments" | "sleep" | "steps";

export interface ScreenLine {
  id: ScreenLineId;
  n: number;
  /** On before the parent switches anything. */
  defaultOn: boolean;
}

export interface ScreenInput {
  role: AppointmentProfession;
  /** The last visit's start, or null (then everything kept so far counts). */
  sinceMs: number | null;
  nowMs: number;
  programs: readonly HomeProgramEnrolment[];
  langObs: readonly LangObservation[];
  questionsOpen: number;
  clips: number;
  milestones: readonly Milestone[];
  logs: readonly BehaviorLog[];
  sleep: readonly SleepLogEntry[];
  /** Steps approved after the last visit that were tried since. */
  stepsKept: number;
}

const inWindow = (iso: string | undefined | null, since: number | null, now: number) => {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t <= now && (since == null || t >= since);
};

/** The lines the visit screen can show for this person, in board order. */
export function visitScreenLines(input: ScreenInput): ScreenLine[] {
  const { role, sinceMs, nowMs } = input;
  const sinceKey = sinceMs != null ? dayKey(new Date(sinceMs)) : null;
  const todayKey = dayKey(new Date(nowMs));
  const practice = [...practiceDays(input.programs, role)].filter((d) => (sinceKey == null || d >= sinceKey) && d <= todayKey).length;
  const words = input.langObs.filter((o) => (o.phrase ?? "").trim() && inWindow(o.timestamp, sinceMs, nowMs)).length;
  const talking = input.milestones.filter((m) => m.domain === "language_communication" && (m.checked || m.observationStatus === "yes") && inWindow(m.observationUpdatedAt, sinceMs, nowMs)).length;
  const moments = input.logs.filter((l) => parentWords(l) !== "" && inWindow(l.timestamp, sinceMs, nowMs)).length;
  const sleep = input.sleep.filter((s) => s.bedtime && inWindow(`${s.date}T12:00:00`, sinceMs == null ? null : startOf(sinceMs), nowMs)).length;
  const lines: ScreenLine[] = [];
  const push = (id: ScreenLineId, n: number, defaultOn: boolean) => { if (n > 0) lines.push({ id, n, defaultOn }); };
  push("practice", practice, true);
  push("steps", input.stepsKept, true);
  if (role === "slp") {
    push("words", words, true);
    push("questions", input.questionsOpen, true);
    push("clips", input.clips, false);
    push("talking", talking, false);
  } else if (role === "pediatrician") {
    push("sleep", sleep, true);
    push("questions", input.questionsOpen, true);
    push("moments", moments, false);
  } else {
    push("moments", moments, role === "teacher");
    push("questions", input.questionsOpen, true);
    push("words", words, false);
  }
  return lines;
}

/** The lines switched on, given the parent's switches (missing = the default). */
export function shownLines(lines: readonly ScreenLine[], switches: Readonly<Record<string, boolean>>): ScreenLine[] {
  return lines.filter((l) => switches[l.id] ?? l.defaultOn);
}

/**
 * H35 — the visit screen as an A4 page through the one print shell
 * (lib/reportExport): the title, the line saying these are counts, and one
 * row per switched-on line ("4 · Practice days (since Wed 11, from your
 * taps)"). It accepts the counted rows and authored labels ONLY — no record,
 * no plan, no free text — so no clinical field can reach the page.
 */
export function visitScreenPrintDoc(input: { title: string; subtitle: string; lead: string; heading: string; rows: ReadonlyArray<{ n: number; t: string; s: string }> }) {
  return {
    title: input.title,
    subtitle: input.subtitle,
    sections: [
      { heading: "", body: input.lead, lead: true },
      { heading: input.heading, body: input.rows.map((r) => `${Math.max(0, Math.trunc(r.n))} · ${r.t} (${r.s})`) },
    ],
  };
}
