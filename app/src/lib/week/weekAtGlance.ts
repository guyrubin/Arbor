/**
 * H14 (Arbor 2.0) — Now › Week: everything at a glance (board AB-Week-D,
 * DS-Objects). A pure model over what each child's record already stores:
 *
 *   - needs: the ONE queue of decisions waiting for a person (DS-Objects
 *     "Decision": its home is Now › Week · Needs you; Now shows its count as
 *     the badge on the Week tab). A family-plan date nobody has, an ask with no
 *     answer, a clash, a change to review, a deadline the parent holds this
 *     week, a visit inside its prepare window, notes Arbor wrote that wait to
 *     be checked.
 *   - coming: the next seven days across the children, with who takes each.
 *   - coverage: this week's dates that have passed, and how many had nobody
 *     (the board's "0 missed of the 7 dates in Arbor's plan this week").
 *   - one line per child: moments kept this week, the newest in the parent's
 *     own words, and how many queue rows are theirs.
 *   - five place tiles: counts over the last six weeks, this week last.
 *
 * Counts, never a grade: nothing here is a share of a whole about a child, a
 * trend verdict or a colour that grades. Synthetic data only in tests.
 */
import type { ActionLoopEntry } from "../../actionLoop/model";
import type { Appointment } from "../careTrack";
import { appointmentStartMs, appointmentStatus, isPrepareDue } from "../careTrack";
import { addDays, bySoonest, dayKey, isCovered, isDay, parseDay, startMs, stateOf, type FamilyPlanDate } from "../familyPlan/model";
import { clashes, PLAN_AHEAD_DAYS } from "../familyPlan/week";

const DAY_MS = 86_400_000;
/** The tiles' bars: the last six weeks, this week last. */
export const BAR_WEEKS = 6;
/** The "Last 4 weeks" range sums the last four bars. */
export const RANGE_MONTH_WEEKS = 4;
/** Coming up looks seven days ahead (the fortnight is one tap away). */
export const COMING_DAYS = 7;
export const COMING_MAX = 5;
/** A deadline the parent holds joins the queue this many days before it. */
export const DEADLINE_LEAD_DAYS = 7;

export type WeekRange = "week" | "month";

export interface WeekLog {
  id: string;
  /** ISO time the moment was kept. */
  timestamp: string;
  /** The parent's own words ("" when the moment has none: a photo, a structured answer, another provenance). */
  words: string;
}

export interface WeekRoutineRuns {
  /** The routine plan's ticked step indices per local day (YYYY-MM-DD). */
  runs: Readonly<Record<string, readonly number[]>>;
  steps: number;
}

export interface WeekChildInput {
  id: string;
  /** First name as the family wrote it. */
  name: string;
  active: boolean;
  plan: readonly FamilyPlanDate[];
  appointments: readonly Appointment[];
  /** Newest first or any order; only `timestamp` and `words` are read. */
  logs: readonly WeekLog[];
  /** acceptedAt of each practice the parent did (actionLoops, never "not today"). */
  practiceAts: readonly string[];
  routines: readonly WeekRoutineRuns[];
  /** readAt of each For you read opened for this child. */
  readAts: readonly string[];
  /** Notes Arbor wrote that still wait for the parent (the active child's review queue). */
  notesToCheck: number;
}

export type NeedKind = "nobody" | "asked" | "clash" | "change" | "deadline" | "visit" | "notes";
/** take / done act in place with a receipt and Undo; the rest open the thing's home. */
export type NeedAction = "take" | "done" | "plan" | "prepare" | "review";

export interface NeedRow {
  childId: string;
  dateId: string;
}

export interface NeedItem {
  key: string;
  kind: NeedKind;
  action: NeedAction;
  childIds: string[];
  /** A2-03: a household date that names no child (the family's): the screen names no child. */
  family?: true;
  /** The date's own title, or "" for a visit or notes (the screen words those). */
  title: string;
  /** When it happens (ms), or null (notes). */
  at: number | null;
  /** The date has a time of day. */
  timed: boolean;
  /** The family-plan rows the item stands for (one per child for a shared date). */
  rows: NeedRow[];
  /** asked: the adult asked (email or uid); clash: nothing. */
  askedTo?: string | null;
  /** visit: the appointment. */
  appointment?: Appointment;
  /** notes: how many. */
  count?: number;
}

export type ComingWho = { kind: "adult"; uid: string; email: string | null } | { kind: "asked"; uid: string; email: string | null } | { kind: "nobody" } | { kind: "visit" };

export interface ComingItem {
  key: string;
  title: string;
  at: number;
  timed: boolean;
  childIds: string[];
  /** A2-03: a household date that names no child (the family's). */
  family?: true;
  who: ComingWho;
  done: boolean;
  appointment?: Appointment;
}

export interface Coverage {
  /** Dates in the plan this week that have already started. */
  dates: number;
  /** Of those, the ones nobody had and nobody ticked. */
  missed: number;
}

export interface ChildWeekLine {
  id: string;
  name: string;
  active: boolean;
  /** Moments kept since the week began. */
  moments: number;
  newest: { words: string; at: number } | null;
  /** Rows of the queue that are this child's. */
  needs: number;
}

export type PlaceId = "child" | "together" | "family" | "care" | "foryou";

export interface PlaceTile {
  id: PlaceId;
  /** The tile's figure for the range. */
  n: number;
  /** family only: dates in the fortnight (n is how many have an adult). */
  of?: number;
  /** Six weekly counts, oldest first, this week last. */
  bars: number[];
  /** family only: dates nobody has yet in the fortnight. */
  open?: number;
}

export interface FamilyWeekModel {
  weekStartMs: number;
  needs: NeedItem[];
  coming: ComingItem[];
  /** Every date and visit of the next seven days, today's started ones too, uncapped: a day drawn empty is empty. */
  seven: ComingItem[];
  coverage: Coverage;
  lines: ChildWeekLine[];
  places: PlaceTile[];
  /** Dates in the next fourteen days and how many nobody has yet (the brief and the Family tile). */
  fortnight: { dates: number; covered: number; nobody: number; clash: number };
  /** The soonest visit inside its prepare window, with its child. */
  visit: { childId: string; appointment: Appointment; at: number } | null;
}

/* ── shared dates: one family date kept in each child's plan reads once ──── */

interface Merged {
  key: string;
  item: FamilyPlanDate;
  rows: NeedRow[];
  childIds: string[];
}

// Critic (2 Dec): twins merge only when they stand the same way (state and holder), so one
// action never rewrites a sibling's date that another adult already holds.
// A proposal or unanswered request belongs to exactly one stored date. Two
// pickups with the same current time can have entirely different proposals.
const twinKey = (d: FamilyPlanDate) => d.pendingChange || d.request?.status === "asked"
  ? `id:${d.id}`
  : JSON.stringify([d.date, d.time, d.title.trim().toLocaleLowerCase(), d.kind, d.status, stateOf(d), d.holder?.uid]);

/** Every child's dates, a date kept for several children read once (the first child's row leads). */
export function mergeDates(children: readonly WeekChildInput[]): Merged[] {
  const out = new Map<string, Merged>();
  for (const c of children) {
    for (const d of c.plan) {
      // A row that is not a plan date (a malformed or foreign row) is not read.
      if (!d || typeof d.title !== "string" || !isDay(d.date) || d.status === "cancelled" || !Array.isArray(d.history)) continue;
      const k = twinKey(d);
      const m = out.get(k);
      if (m) {
        // A2-03: one household row listed under several children is still ONE row to write.
        if (!m.rows.some((r) => r.dateId === d.id)) m.rows.push({ childId: c.id, dateId: d.id });
        if (!m.childIds.includes(c.id)) m.childIds.push(c.id);
      } else {
        out.set(k, { key: k, item: d, rows: [{ childId: c.id, dateId: d.id }], childIds: [c.id] });
      }
    }
  }
  return [...out.values()].sort((a, b) => bySoonest(a.item, b.item));
}

/** A2-03: a household date with an explicit empty childIds is the family's, not any one child's. */
const familyOnly = (d: FamilyPlanDate): { family?: true } => (Array.isArray(d.childIds) && d.childIds.length === 0 ? { family: true } : {});

/** Daily answers and tried area practices share the practice ledger. An open
 * plan, a Learn step, a skipped day or a removed answer is not a practice. */
export function practiceTimes(rows: readonly ActionLoopEntry[]): string[] {
  return rows.filter(r => r.source === "practice" && r.status === "completed" &&
    !!r.shelf && !!r.practiceId && r.outcome !== "not_today").map(r => r.acceptedAt);
}

/* ── week buckets ───────────────────────────────────────────────────────── */

/** The start of each of the six bar weeks, oldest first; the last is `weekStartMs`. */
export function barWeekStarts(weekStartMs: number): number[] {
  const start = new Date(weekStartMs);
  return Array.from({ length: BAR_WEEKS }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() - 7 * (BAR_WEEKS - 1 - i));
    return d.getTime();
  });
}

function bucketOf(ms: number, starts: readonly number[], endMs: number): number {
  if (!Number.isFinite(ms) || ms < starts[0] || ms > endMs) return -1;
  for (let i = starts.length - 1; i >= 0; i -= 1) if (ms >= starts[i]) return i;
  return -1;
}

const countInto = (bars: number[], ms: number, starts: readonly number[], endMs: number) => {
  const i = bucketOf(ms, starts, endMs);
  if (i >= 0) bars[i] += 1;
};

/** A local day key's noon, so a day sits in one week whatever the clock change. */
const dayNoon = (key: string) => parseDay(key).getTime() + DAY_MS / 2;

/** The figure a tile shows for the range: this week, or the last four weeks summed. */
export function rangeSum(bars: readonly number[], range: WeekRange): number {
  return range === "week" ? bars[bars.length - 1] ?? 0 : bars.slice(-RANGE_MONTH_WEEKS).reduce((n, v) => n + v, 0);
}

/* ── the model ──────────────────────────────────────────────────────────── */

export function familyWeek(input: { children: readonly WeekChildInput[]; now: Date; weekStartMs: number; meUid: string; range?: WeekRange }): FamilyWeekModel {
  const { children, now, weekStartMs, meUid } = input;
  const range = input.range ?? "week";
  const nowMs = now.getTime();
  const today = dayKey(now);
  const fortnightLast = addDays(today, PLAN_AHEAD_DAYS - 1);
  const merged = mergeDates(children);

  /* The fortnight: open dates from today, the queue's dates and the Family tile. */
  const ahead = merged.filter((m) => m.item.date >= today && m.item.date <= fortnightLast);
  const openAhead = ahead.filter((m) => m.item.status === "open" && (m.item.date > today || !m.item.time || startMs(m.item) > nowMs));
  const clashMap = clashes(openAhead.map((m) => m.item));

  const needs: NeedItem[] = [];
  for (const m of openAhead) {
    const d = m.item;
    const at = startMs(d);
    const base = { childIds: m.childIds, ...familyOnly(d), title: d.title, at, timed: !!d.time, rows: m.rows };
    if (d.pendingChange) {
      needs.push({ ...base, key: `change:${m.key}`, kind: "change", action: "plan" });
      continue;
    }
    if (clashMap.has(d.id)) {
      needs.push({ ...base, key: `clash:${m.key}`, kind: "clash", action: "plan" });
      continue;
    }
    const state = stateOf(d);
    if (state === "none") needs.push({ ...base, key: `nobody:${m.key}`, kind: "nobody", action: "take" });
    else if (state === "asked") needs.push({ ...base, key: `asked:${m.key}`, kind: "asked", action: "plan", askedTo: d.request?.toEmail ?? d.request?.toUid ?? null });
    else if (d.kind === "deadline" && isCovered(d) && d.holder?.uid === meUid && at - nowMs <= DEADLINE_LEAD_DAYS * DAY_MS) {
      needs.push({ ...base, key: `deadline:${m.key}`, kind: "deadline", action: "done" });
    }
  }

  /* The soonest visit in its prepare window, across the children. */
  let visit: FamilyWeekModel["visit"] = null;
  for (const c of children) {
    for (const a of c.appointments) {
      if (!isPrepareDue(a, nowMs)) continue;
      const at = appointmentStartMs(a)!;
      if (!visit || at < visit.at) visit = { childId: c.id, appointment: a, at };
    }
  }
  if (visit) needs.push({ key: `visit:${visit.appointment.id}`, kind: "visit", action: "prepare", childIds: [visit.childId], title: "", at: visit.at, timed: true, rows: [], appointment: visit.appointment });

  for (const c of children) {
    if (c.active && c.notesToCheck > 0) needs.push({ key: `notes:${c.id}`, kind: "notes", action: "review", childIds: [c.id], title: "", at: null, timed: false, rows: [], count: c.notesToCheck });
  }
  // Soonest first; notes (no date) last.
  needs.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));

  /* Coming up: the next seven days, dates and visits, with who takes each. */
  const comingLast = addDays(today, COMING_DAYS - 1);
  const seven: ComingItem[] = merged
    .filter((m) => m.item.date >= today && m.item.date <= comingLast)
    .map((m): ComingItem => {
      const d = m.item;
      const state = stateOf(d);
      const who: ComingWho = state === "has" && d.holder ? { kind: "adult", uid: d.holder.uid, email: d.holder.email }
        : state === "asked" && d.request ? { kind: "asked", uid: d.request.toUid, email: d.request.toEmail ?? null }
        : { kind: "nobody" };
      return { key: `date:${m.key}`, title: d.title, at: startMs(d), timed: !!d.time, childIds: m.childIds, ...familyOnly(d), who, done: d.status === "done" };
    });
  const todayMs = parseDay(today).getTime();
  const comingEnd = parseDay(addDays(comingLast, 1)).getTime();
  for (const c of children) {
    for (const a of c.appointments) {
      const at = appointmentStartMs(a);
      if (at === null || at < todayMs || at >= comingEnd || appointmentStatus(a) === "done") continue;
      seven.push({ key: `visit:${a.id}`, title: "", at, timed: true, childIds: [c.id], who: { kind: "visit" }, done: false, appointment: a });
    }
  }
  seven.sort((a, b) => a.at - b.at);
  // The list looks forward: what already started today has left it.
  const tomorrowMs = parseDay(addDays(today, 1)).getTime();
  const coming = seven.filter((x) => x.at >= tomorrowMs || !x.timed || (x.who.kind === "visit" ? x.at >= nowMs : x.at > nowMs));

  /* Coverage: this week's dates that have started; missed = open with nobody, never ticked. */
  const started = merged.filter((m) => {
    const at = startMs(m.item);
    return at >= weekStartMs && at <= nowMs;
  });
  const missed = started.filter((m) => m.item.status === "open" && !m.item.holder).length;

  /* One line per child. */
  const lines: ChildWeekLine[] = children.map((c) => {
    const week = c.logs.filter((l) => {
      const ms = Date.parse(l.timestamp);
      return Number.isFinite(ms) && ms >= weekStartMs && ms <= nowMs;
    });
    const withWords = c.logs
      .filter((l) => l.words && Number.isFinite(Date.parse(l.timestamp)))
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
    return {
      id: c.id,
      name: c.name,
      active: c.active,
      moments: week.length,
      newest: withWords ? { words: withWords.words, at: Date.parse(withWords.timestamp) } : null,
      needs: needs.filter((n) => n.childIds.includes(c.id)).length,
    };
  });

  /* The tiles: six weekly counts each, this week last. */
  const starts = barWeekStarts(weekStartMs);
  const zero = () => Array.from({ length: BAR_WEEKS }, () => 0);
  const moments = zero();
  const steps = zero();
  const dates = zero();
  const reads = zero();
  const practiceDays: Set<string>[] = Array.from({ length: BAR_WEEKS }, () => new Set<string>());
  for (const c of children) {
    for (const l of c.logs) countInto(moments, Date.parse(l.timestamp), starts, nowMs);
    for (const r of c.readAts) countInto(reads, Date.parse(r), starts, nowMs);
    for (const p of c.practiceAts) {
      const ms = Date.parse(p);
      const i = bucketOf(ms, starts, nowMs);
      if (i >= 0) practiceDays[i].add(`${c.id}:${dayKey(new Date(ms))}`);
    }
    for (const r of c.routines) {
      for (const [key, run] of Object.entries(r.runs)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(run)) continue;
        const ticked = new Set(run.filter((i) => Number.isInteger(i) && i >= 0 && i < r.steps)).size;
        const i = bucketOf(dayNoon(key), starts, Math.max(nowMs, dayNoon(today)));
        if (i >= 0) steps[i] += ticked;
      }
    }
  }
  for (const m of merged) countInto(dates, startMs(m.item), starts, starts[starts.length - 1] + 7 * DAY_MS);
  const care = practiceDays.map((s) => s.size);

  const fortnightCovered = ahead.filter((m) => m.item.status === "done" || isCovered(m.item)).length;
  const fortnight = { dates: ahead.length, covered: fortnightCovered, nobody: openAhead.filter((m) => stateOf(m.item) !== "has").length, clash: new Set([...clashMap.keys()]).size };

  const places: PlaceTile[] = [
    { id: "child", n: rangeSum(moments, range), bars: moments },
    { id: "together", n: rangeSum(steps, range), bars: steps },
    { id: "family", n: fortnight.covered, of: fortnight.dates, bars: dates, open: fortnight.nobody },
    { id: "care", n: rangeSum(care, range), bars: care },
    { id: "foryou", n: rangeSum(reads, range), bars: reads },
  ];

  return { weekStartMs, needs, coming: coming.slice(0, COMING_MAX), seven, coverage: { dates: started.length, missed }, lines, places, fortnight, visit };
}
