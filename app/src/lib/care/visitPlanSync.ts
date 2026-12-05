/**
 * H20 (Arbor 2.0, CAP-Device "Visits in your own calendar", AB-Family-Week
 * "Speech · Maya") — visits are first-class events in the family calendar and
 * the week, with who takes the child.
 *
 * Each upcoming, dated, not-done Care visit is mirrored into the Family plan
 * as a date of its own (origin "visit", id `visit-<apptId>`), so it gets the
 * plan's whole machinery: an adult takes it or is asked ("asked is not
 * accepted"), it sits in the fortnight, the week's lanes, the reminders and the
 * calendar file. The appointment stays the source of truth for the day and
 * time; the plan date owns who takes the child.
 *
 * Rules (pure; care.test.ts):
 *  - a new visit inside the plan's horizon → a new date nobody has yet;
 *  - the visit moved → the date moves with a version change and KEEPS who
 *    takes it (the board: "A version change (10:00 to 11:30) updates the
 *    event and keeps who takes it"); its earlier time stays in `previous`;
 *  - the visit removed or marked done before it started → the date is
 *    cancelled (its history stays);
 *  - a date the parent cancelled by hand is never re-opened.
 *
 * A2-03 (household scope): the plan is the household's, the appointments are one
 * child's. With `childId`, only that child's visit dates are in play (their childIds
 * name the child, or, for a row that names no child, its appointment is one of this
 * child's); a sibling's visit date is never moved or cancelled from here. A new
 * visit date names its child.
 */
import { appointmentStartMs, appointmentStatus, type Appointment } from "../careTrack";
import { createDate, cancelDate, dayKey, HISTORY_MAX, type FamilyPlanDate } from "../familyPlan/model";

/** How far ahead a visit joins the plan (the fortnight view plus a week). */
export const VISIT_PLAN_HORIZON_DAYS = 21;
export const visitDateId = (apptId: string) => `visit-${apptId}`;

const pad = (n: number) => String(n).padStart(2, "0");
const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The plan rows to write so the plan mirrors the visits. */
export function visitPlanWrites(input: {
  appts: readonly Appointment[];
  dates: readonly FamilyPlanDate[];
  /** The Family plan's title for a visit ("Speech therapist"). */
  titleOf: (a: Appointment) => string;
  byUid: string;
  nowMs: number;
  /** A2-03: the child whose appointments these are (the plan is the household's). */
  childId?: string;
}): FamilyPlanDate[] {
  const { nowMs, byUid, childId } = input;
  const nowIso = new Date(nowMs).toISOString();
  const byAppt = new Map(visitDatesOf(input.dates, input.appts, childId).map((d) => [d.apptId!, d]));
  const writes: FamilyPlanDate[] = [];
  const live = new Set<string>();
  for (const a of input.appts) {
    const start = appointmentStartMs(a);
    if (start == null || start < nowMs || appointmentStatus(a) === "done") continue;
    if (start - nowMs > VISIT_PLAN_HORIZON_DAYS * 86_400_000) continue;
    live.add(a.id);
    const at = new Date(start);
    const date = dayKey(at);
    const time = timeOf(at);
    const existing = byAppt.get(a.id);
    if (!existing) {
      const title = (input.titleOf(a) || "").trim() || "Visit";
      writes.push(createDate({ id: visitDateId(a.id), kind: "event", title, date, time, origin: "visit", apptId: a.id, ...(childId ? { childIds: [childId] } : {}) }, byUid, nowIso));
      continue;
    }
    if (existing.status === "cancelled") continue;
    if (existing.date !== date || existing.time !== time) writes.push(moveKeepingHolder(existing, date, time, byUid, nowIso));
  }
  for (const [apptId, d] of byAppt) {
    if (live.has(apptId) || d.status !== "open") continue;
    const appt = input.appts.find((a) => a.id === apptId);
    const start = appt ? appointmentStartMs(appt) : null;
    // A visit that simply happened stays as it was (the plan's own day passes it); a removed or
    // cancelled-early visit is cancelled.
    if (appt && start != null && start < nowMs) continue;
    if (appt && start != null && start - nowMs > VISIT_PLAN_HORIZON_DAYS * 86_400_000) continue;
    writes.push(cancelDate(d, byUid, nowIso));
  }
  return writes;
}

/** The visit dates the sync may write: every one in a child's own plan, only this child's in the household's. */
export function visitDatesOf(dates: readonly FamilyPlanDate[], appts: readonly Pick<Appointment, "id">[], childId?: string): FamilyPlanDate[] {
  const visits = dates.filter((d) => d.origin === "visit" && d.apptId);
  if (!childId) return visits;
  const mine = new Set(appts.map((a) => a.id));
  return visits.filter((d) => {
    const named = Array.isArray(d.childIds) ? d.childIds : [];
    return named.length ? named.includes(childId) : mine.has(d.apptId!);
  });
}

/** A moved visit: the version changes, the earlier time is kept, and who takes it stays. */
export function moveKeepingHolder(item: FamilyPlanDate, date: string, time: string | undefined, byUid: string, nowIso: string): FamilyPlanDate {
  const version = item.version + 1;
  const request = item.request && (item.request.status === "asked" || item.request.status === "accepted") ? { ...item.request, forVersion: version } : item.request ?? null;
  return {
    ...item,
    date,
    time: time || undefined,
    version,
    previous: [...(item.previous ?? []), { version: item.version, date: item.date, ...(item.time ? { time: item.time } : {}), replacedAt: nowIso }].slice(-10),
    pendingChange: null,
    request,
    history: [...item.history, { at: nowIso, kind: "changed" as const, by: byUid, version, date: item.date, ...(item.time ? { time: item.time } : {}) }].slice(-HISTORY_MAX),
    updatedAt: nowIso,
  };
}

/** The plan date mirroring a visit, if any. */
export function planDateForVisit(dates: readonly FamilyPlanDate[], apptId: string | undefined | null): FamilyPlanDate | null {
  if (!apptId) return null;
  return dates.find((d) => d.origin === "visit" && d.apptId === apptId && d.status !== "cancelled") ?? null;
}
