/**
 * Family plan v1: this week's plan, derived from the stored dates.
 *
 * The week the screen draws is seven days, two before today and four after
 * (the ribbon), plus the dates later in the plan window (14 days ahead) in one
 * "later" column. The counts are counts of dates (with units in words on the
 * screen): how many, how many have an adult, how many nobody has yet. An asked
 * date with no answer counts as nobody yet: "No answer is not covered".
 *
 * Reminders show in the app (H29 sends the same moments to the phone, through
 * lib/phoneAlerts and the server job): one per open date,
 * the evening before at 19:00, for the adult who has it (or for the family
 * when nobody does). They are derived from the date as it stands, so applying
 * a change re-derives the reminder for the new time and the old one stops
 * (the change also writes a "reminder stopped" history line).
 */
import { ICS_DEFAULT_DURATION_MS } from "../careTrack";
import { addDays, bySoonest, dayKey, isCovered, parseDay, startMs, stateOf, type FamilyPlanAdult, type FamilyPlanDate, type FamilyPlanPrep, type FamilyPlanState } from "./model";

export const RIBBON_BEFORE = 2;
export const RIBBON_AFTER = 4;
export const PLAN_AHEAD_DAYS = 14;
export const REMINDER_HOUR = 19;
/** H06: an unanswered ask tells the asker once, at 18:00 the day before the date. */
export const ASK_REMINDER_HOUR = 18;
/** H06: two timed dates for the same adult clash when they start within the
 *  calendar file's one-hour default (the plan stores no end time). */
export const CLASH_WINDOW_MS = ICS_DEFAULT_DURATION_MS;

export interface PlanWindow {
  today: string;
  /** The seven ribbon days, oldest first. */
  days: string[];
  /** Last day in the plan window (inclusive). */
  until: string;
}

export function planWindow(now: Date): PlanWindow {
  const today = dayKey(now);
  const days = Array.from({ length: RIBBON_BEFORE + RIBBON_AFTER + 1 }, (_, i) => addDays(today, i - RIBBON_BEFORE));
  return { today, days, until: addDays(today, PLAN_AHEAD_DAYS - 1) };
}

/** The open (not cancelled) dates inside the plan window, soonest first. Done dates stay: they happened this week. */
export function datesInWindow(items: readonly FamilyPlanDate[], w: PlanWindow): FamilyPlanDate[] {
  return items.filter((d) => d.status !== "cancelled" && d.date >= w.days[0] && d.date <= w.until).sort(bySoonest);
}

export interface PlanCounts {
  dates: number;
  withAdult: number;
  nobodyYet: number;
  /** H06: open dates that clash with another date of the same adult. */
  clash: number;
}

export function planCounts(items: readonly FamilyPlanDate[]): PlanCounts {
  const withAdult = items.filter((d) => stateOf(d) === "has").length;
  return { dates: items.length, withAdult, nobodyYet: items.length - withAdult, clash: clashes(items).size };
}

/* ── H06 · clashes, the fortnight, get ready, what Arbor caught ──────────── */

/** Whose the date is for a clash: the adult who has it, else the adult asked (an ask is a claim on their time). */
export function responsibleUid(item: FamilyPlanDate): string | null {
  // H05 S3: an adult who left (uid "") is nobody's time: never a clash between two of their old dates.
  if (item.holder) return item.holder.uid || null;
  if (item.request?.status === "asked") return item.request.toUid || null;
  return null;
}

export interface PlanClash {
  /** The other date it clashes with. */
  otherId: string;
  /** The adult both dates are on. */
  uid: string;
}

/**
 * Open, timed dates on the same day for the same adult whose starts fall
 * within one hour of each other. Both dates are marked, each naming the
 * other. Untimed dates never clash, and Arbor reads no one's calendar: a
 * clash is only ever between two dates already in this plan.
 */
export function clashes(items: readonly FamilyPlanDate[]): Map<string, PlanClash> {
  const out = new Map<string, PlanClash>();
  const timed = items.filter((d) => d.status === "open" && !!d.time && responsibleUid(d)).sort(bySoonest);
  for (let i = 0; i < timed.length; i += 1) {
    for (let j = i + 1; j < timed.length; j += 1) {
      const a = timed[i];
      const b = timed[j];
      if (a.date !== b.date) continue;
      const uid = responsibleUid(a);
      if (!uid || uid !== responsibleUid(b)) continue;
      if (Math.abs(startMs(a) - startMs(b)) >= CLASH_WINDOW_MS) continue;
      if (!out.has(a.id)) out.set(a.id, { otherId: b.id, uid });
      if (!out.has(b.id)) out.set(b.id, { otherId: a.id, uid });
    }
  }
  return out;
}

/** A date's state in the fortnight: drawn by shape, word and its state colour (FAMILY-01) — logistics of the adults, never a verdict about the child. */
export type FortnightState = "none" | "asked" | "clash" | "covered" | "done";

export interface FortnightRow {
  item: FamilyPlanDate;
  state: FortnightState;
  clash?: PlanClash;
}

export interface Fortnight {
  /** The fourteen days from today, in order. */
  days: string[];
  /** Needs someone (nobody yet, asked with no answer, or a clash), soonest first. */
  needs: FortnightRow[];
  /** Covered (an adult has it) or done, soonest first. */
  covered: FortnightRow[];
}

export function fortnightState(item: FamilyPlanDate, clash: PlanClash | undefined): FortnightState {
  if (item.status === "done") return "done";
  if (clash) return "clash";
  if (isCovered(item)) return "covered";
  if (item.request?.status === "asked") return "asked";
  return "none";
}

/** The fourteen days from today: what needs someone first, then what is covered. Cancelled dates are left out. */
export function fortnight(items: readonly FamilyPlanDate[], today: string): Fortnight {
  const days = Array.from({ length: PLAN_AHEAD_DAYS }, (_, i) => addDays(today, i));
  const last = days[days.length - 1];
  const inside = items.filter((d) => d.status !== "cancelled" && d.date >= today && d.date <= last).sort(bySoonest);
  const cl = clashes(inside);
  const rows = inside.map((item): FortnightRow => {
    const clash = cl.get(item.id);
    return { item, state: fortnightState(item, clash), ...(clash ? { clash } : {}) };
  });
  return {
    days,
    needs: rows.filter((r) => r.state === "none" || r.state === "asked" || r.state === "clash"),
    covered: rows.filter((r) => r.state === "covered" || r.state === "done"),
  };
}

export interface PrepDay {
  /** The day to get it ready: the day before the date (today when that has passed). */
  day: string;
  lines: { item: FamilyPlanDate; prep: FamilyPlanPrep }[];
}

/** "Get ready, by day": each open date's prep, due the day before the date, soonest first. */
export function prepByDay(items: readonly FamilyPlanDate[], today: string): PrepDay[] {
  const byDay = new Map<string, PrepDay["lines"]>();
  for (const item of [...items].filter((d) => d.status === "open" && d.date >= today).sort(bySoonest)) {
    const before = addDays(item.date, -1);
    const day = before < today ? today : before;
    for (const prep of item.prep ?? []) byDay.set(day, [...(byDay.get(day) ?? []), { item, prep }]);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, lines]) => ({ day, lines }));
}

export interface CaughtCounts {
  /** Dates kept from a message in the period. */
  datesKept: number;
  /** Times a date moved (a change applied) in the period. */
  timesChanged: number;
  /** Things to bring on the dates kept in the period. */
  toBring: number;
}

/**
 * "Arbor caught this week": counts of what the plan handled since `sinceMs`.
 * Only what the rows store: a duplicate the review skipped is not stored, so
 * it is not counted here.
 */
export function caughtCounts(items: readonly FamilyPlanDate[], sinceMs: number): CaughtCounts {
  const since = (iso: string | undefined) => !!iso && Date.parse(iso) >= sinceMs;
  const kept = items.filter((d) => d.origin === "message" && d.status !== "cancelled" && since(d.createdAt));
  return {
    datesKept: kept.length,
    timesChanged: items.reduce((n, d) => n + d.history.filter((h) => h.kind === "changed" && since(h.at)).length, 0),
    toBring: kept.reduce((n, d) => n + (d.prep ?? []).length, 0),
  };
}

/** "Who's carrying the fortnight": how many open, covered dates each adult has. A count, not a score. */
export function adultCounts(items: readonly FamilyPlanDate[], adults: readonly FamilyPlanAdult[]): { adult: FamilyPlanAdult; dates: number }[] {
  const n = new Map<string, number>();
  for (const d of items) if (isCovered(d)) n.set(d.holder!.uid, (n.get(d.holder!.uid) ?? 0) + 1);
  return adults.map((adult) => ({ adult, dates: n.get(adult.uid) ?? 0 }));
}

export interface Lane {
  /** The adult's uid, or "nobody" for the nobody-yet lane. */
  key: string;
  adult: FamilyPlanAdult | null;
  /** Dates in this lane with their state in THIS lane (an asked date is open in the asked adult's lane). */
  dates: { item: FamilyPlanDate; state: FamilyPlanState }[];
}

/**
 * One lane per adult in the family (the owner first, then co-parents who
 * joined), then the nobody-yet lane. A date an adult has sits in their lane;
 * an asked date sits open in the asked adult's lane AND in nobody yet, because
 * an unanswered request is not cover. An adult who left the family keeps
 * their dates visible in their own lane.
 */
export function lanes(items: readonly FamilyPlanDate[], adults: readonly FamilyPlanAdult[]): Lane[] {
  const out = new Map<string, Lane>();
  for (const a of adults) out.set(a.uid, { key: a.uid, adult: a, dates: [] });
  const laneFor = (adult: FamilyPlanAdult): Lane => {
    const existing = out.get(adult.uid);
    if (existing) return existing;
    const lane: Lane = { key: adult.uid, adult, dates: [] };
    out.set(adult.uid, lane);
    return lane;
  };
  const nobody: Lane = { key: "nobody", adult: null, dates: [] };
  for (const item of [...items].sort(bySoonest)) {
    const state = stateOf(item);
    if (state === "has" && item.holder) laneFor(item.holder).dates.push({ item, state });
    else {
      if (state === "asked" && item.request) {
        laneFor({ uid: item.request.toUid, role: "co_parent", email: item.request.toEmail ?? null, ...(item.request.grantId ? { grantId: item.request.grantId } : {}) }).dates.push({ item, state });
      }
      nobody.dates.push({ item, state: "none" });
    }
  }
  return [...out.values(), nobody];
}

export interface PlanReminder {
  id: string;
  /** evening = the evening-before reminder · ask_unanswered = H06: an ask with no answer, once, to the asker. */
  kind: "evening" | "ask_unanswered";
  dateId: string;
  /** When the reminder shows in the app (local ms). */
  atMs: number;
  /** queued = still ahead · due = its time has come and the date has not passed. */
  status: "queued" | "due";
  /** Whom it is for: the adult who has the date, or null for the family. */
  forUid: string | null;
  item: FamilyPlanDate;
}

/** The evening-before reminder for one open date (19:00 the day before; for a date today, today at 07:00). */
export function reminderAt(item: Pick<FamilyPlanDate, "date" | "time">, now: Date): number {
  const eve = parseDay(addDays(item.date, -1));
  eve.setHours(REMINDER_HOUR, 0, 0, 0);
  if (eve.getTime() > now.getTime() || item.date !== dayKey(now)) return eve.getTime();
  const morning = parseDay(item.date);
  morning.setHours(7, 0, 0, 0);
  return morning.getTime();
}

/**
 * H06 — "No answer by 18:00 the day before, and Arbor tells you once": one
 * in-app reminder per unanswered request, to the adult who asked, for the
 * version asked. None when the ask came after that moment (it would only
 * nag), and none once the date has started. Never repeated: the id is the
 * request's, so a list keyed by id shows it once.
 */
export function askReminderAt(item: Pick<FamilyPlanDate, "date">): number {
  const eve = parseDay(addDays(item.date, -1));
  eve.setHours(ASK_REMINDER_HOUR, 0, 0, 0);
  return eve.getTime();
}

export function unansweredAskReminders(items: readonly FamilyPlanDate[], now: Date): PlanReminder[] {
  const nowMs = now.getTime();
  return items
    .filter((d) => d.status === "open" && d.request?.status === "asked" && startMs(d) > nowMs)
    .flatMap((item) => {
      const atMs = askReminderAt(item);
      if (Date.parse(item.request!.askedAt) >= atMs) return [];
      return [{ id: `${item.id}@ask@v${item.request!.forVersion}`, kind: "ask_unanswered" as const, dateId: item.id, atMs, status: atMs > nowMs ? ("queued" as const) : ("due" as const), forUid: item.request!.fromUid, item }];
    });
}

/** In-app reminders for the open dates that have not happened yet (and any unanswered ask), soonest first. */
export function reminders(items: readonly FamilyPlanDate[], now: Date): PlanReminder[] {
  const nowMs = now.getTime();
  const today = dayKey(now);
  const evening = items
    .filter((d) => d.status === "open" && d.date >= today && (d.date > today || !d.time || startMs(d) > nowMs))
    .map((item) => {
      const atMs = reminderAt(item, now);
      return { id: `${item.id}@v${item.version}`, kind: "evening" as const, dateId: item.id, atMs, status: atMs > nowMs ? ("queued" as const) : ("due" as const), forUid: item.holder?.uid ?? null, item };
    });
  return [...evening, ...unansweredAskReminders(items, now)].sort((a, b) => a.atMs - b.atMs);
}

/** Open requests (sent, no answer yet), oldest first. */
export function openRequests(items: readonly FamilyPlanDate[]): FamilyPlanDate[] {
  return items.filter((d) => d.status === "open" && d.request?.status === "asked").sort((a, b) => (a.request!.askedAt).localeCompare(b.request!.askedAt));
}

/** Where each thing stands: asked (no answer), accepted (an adult has it, not done), done. */
export function standing(items: readonly FamilyPlanDate[]): { asked: FamilyPlanDate[]; accepted: FamilyPlanDate[]; done: FamilyPlanDate[] } {
  return {
    asked: items.filter((d) => d.status === "open" && stateOf(d) === "asked"),
    accepted: items.filter((d) => d.status === "open" && stateOf(d) === "has"),
    done: items.filter((d) => d.status === "done"),
  };
}

/**
 * AB-Family-Week "Arbor suggests" (FAMILY-07): who could take a date that
 * needs someone, from what a parent ENTERED as each adult's usual week (D5)
 * and the plan itself — never a calendar read, never a guess. A candidate is
 * an adult other than the reader with a usual week entered, who is not the
 * one who has it or said "not this one" to it, and has nothing else of theirs in the
 * plan that day. It is a suggestion: nothing is asked until the parent sends.
 */
export function suggestAdults(
  item: FamilyPlanDate,
  adults: readonly FamilyPlanAdult[],
  usual: Readonly<Record<string, string>>,
  items: readonly FamilyPlanDate[],
  meUid: string,
): { adult: FamilyPlanAdult; line: string }[] {
  // A covered date is only reopened by a clash; its holder is never the suggestion.
  if (item.status !== "open") return [];
  const declined = item.request?.status === "declined" ? item.request.toUid : null;
  const busy = new Set(items.filter((d) => d.id !== item.id && d.status === "open" && d.date === item.date).map(responsibleUid).filter((u): u is string => !!u));
  return adults
    .filter((a) => a.uid !== meUid && a.uid !== item.holder?.uid && a.uid !== declined && !busy.has(a.uid) && (usual[a.uid] ?? "").trim())
    .map((adult) => ({ adult, line: usual[adult.uid].trim() }));
}
