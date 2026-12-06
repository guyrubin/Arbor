/**
 * H36 (Arbor 2.0 Release 2) — the caregiver task view (AB-FamilyWeek-Phone 4,
 * "The everyday caregiver"). A carer is an adult who is not a parent (a
 * grandparent, a sitter). They see ONE ask — the date their grant names
 * (`taskId`) — its instructions (the asker's note and the get-ready lines),
 * "Yes, I'll take it" / "Can't this time", then "Picked up", and access that
 * ends. Never the child's record, portrait, Care or the rest of the plan: the
 * view carries the child's FIRST name only, the date's own fields and nothing
 * else. Shared by the server (which builds it from the owner's row on a live
 * carer grant) and the carer's client.
 */
import { HISTORY_MAX, answerRequest, markDone, type FamilyPlanAdult, type FamilyPlanDate } from "./model";

/** The plan identity of a carer grant: stable before and after the carer signs in. */
export const carerUid = (grantId: string): string => `carer:${grantId}`;

export interface CarerTask {
  grantId: string;
  /** The child's first name only (who the pickup is for). */
  childFirstName: string;
  /** Who asked (the owner's display name or email). */
  askedBy: string;
  title: string;
  date: string;
  time?: string;
  /** The date's version the ask is for (a changed date asks again). */
  version: number;
  /** asked → accepted → done; declined / handed_back end it; changed = the date moved, asked again. */
  status: "asked" | "accepted" | "declined" | "done" | "handed_back" | "closed";
  /** The asker's own words, as sent. */
  note?: string;
  /** Only what the task needs: the get-ready lines. */
  instructions: string[];
  doneAt?: string;
  /** When access ends (the grant's expiry). */
  endsAt: string | null;
}

export type CarerError = "not_found" | "not_asked" | "not_for_you" | "date_changed" | "not_yours" | "access_ended";

const first = (name: string | null | undefined): string => (typeof name === "string" ? name.trim().split(/\s+/)[0] ?? "" : "").slice(0, 60);

/** The ONE ask a carer sees. Null when the row is not their task. Pure. */
export function carerTaskView(item: FamilyPlanDate | null, grant: { id: string; taskId?: string; childId?: string; expiresAt: string | null; ownerName?: string; ownerEmail: string | null }, childName: string | null): CarerTask | null {
  if (!item || item.id !== grant.taskId || item.status === "cancelled") return null;
  const me = carerUid(grant.id);
  const req = item.request && item.request.toUid === me ? item.request : null;
  const last = item.history[item.history.length - 1];
  const holds = item.holder?.uid === me;
  // Never asked this carer (or the ask was withdrawn before a yes): nothing to show.
  if (!req && !holds && !(last?.by === me)) return null;
  const status: CarerTask["status"] = item.status === "done" && holds ? "done"
    : holds && req?.status === "accepted" ? "accepted"
    : holds ? "accepted"
    : req?.status === "asked" ? "asked"
    : req?.status === "declined" ? "declined"
    : last?.kind === "declined" && last.by === me ? "handed_back"
    : "closed";
  return {
    grantId: grant.id,
    // A2-03: a household date names its own children; the grant's child is named only when the
    // date does not name other children (a grant filed under another child never misnames it).
    childFirstName: Array.isArray(item.childIds) && item.childIds.length > 0 && grant.childId && !item.childIds.includes(grant.childId) ? "" : first(childName),
    askedBy: (grant.ownerName || grant.ownerEmail || "").slice(0, 80),
    title: item.title,
    date: item.date,
    ...(item.time ? { time: item.time } : {}),
    version: item.version,
    status,
    ...(req?.note ? { note: req.note } : {}),
    instructions: (item.prep ?? []).map((p) => p.text),
    ...(item.status === "done" && item.doneAt ? { doneAt: item.doneAt } : {}),
    endsAt: grant.expiresAt,
  };
}

type Outcome = { ok: true; item: FamilyPlanDate; changed: boolean; ends: boolean } | { ok: false; error: CarerError };

const adultOf = (grantId: string, email: string): FamilyPlanAdult => ({ uid: carerUid(grantId), role: "carer", email, grantId });

/** "Yes, I'll take it" / "Can't this time" — for the version asked. A no ends the access. */
export function carerAnswer(item: FamilyPlanDate | null, grant: { id: string; taskId?: string; recipientEmail: string }, answer: "yes" | "no", version: number, nowIso: string): Outcome {
  if (!item || item.id !== grant.taskId || item.status !== "open") return { ok: false, error: "not_found" };
  const r = answerRequest(item, adultOf(grant.id, grant.recipientEmail), answer, version, nowIso);
  if ("error" in r) return { ok: false, error: r.error };
  return { ok: true, item: r.item, changed: r.changed, ends: answer === "no" };
}

/** "Picked up" — the one tap; the parent sees the time. Access ends with it. */
export function carerPickedUp(item: FamilyPlanDate | null, grant: { id: string; taskId?: string }, nowIso: string): Outcome {
  if (!item || item.id !== grant.taskId || item.status === "cancelled") return { ok: false, error: "not_found" };
  const me = carerUid(grant.id);
  if (item.holder?.uid !== me) return { ok: false, error: "not_yours" };
  if (item.status === "done") return { ok: true, item, changed: false, ends: true };
  return { ok: true, item: markDone(item, me, nowIso), changed: true, ends: true };
}

/** "Hand it back": Nobody has it again and the parents see it at once. Access ends. */
export function carerHandBack(item: FamilyPlanDate | null, grant: { id: string; taskId?: string }, nowIso: string): Outcome {
  if (!item || item.id !== grant.taskId || item.status !== "open") return { ok: false, error: "not_found" };
  const me = carerUid(grant.id);
  if (item.holder?.uid !== me) return { ok: false, error: "not_yours" };
  const request = item.request ? { ...item.request, status: "closed" as const, answeredAt: item.request.answeredAt ?? nowIso } : null;
  return {
    ok: true, changed: true, ends: true,
    item: { ...item, holder: null, request, updatedAt: nowIso,
      history: [...item.history, { at: nowIso, kind: "declined" as const, by: me, version: item.version }].slice(-HISTORY_MAX) },
  };
}

const DAY_MS = 86_400_000;
/** The longest a carer grant can live, from the ask, however far the date moves. */
export const CARER_MAX_MS = 30 * DAY_MS;

/**
 * When a carer's access ends, from the LIVE date of their task: two days after
 * the date (UTC day start + 2 days), never later than 30 days after the ask.
 * The owner may move the date (applyChange re-asks the carer), so the end
 * follows the row, not the day the grant was made. Null when the date is not a day.
 */
export function carerEndsAt(date: string | null | undefined, createdAt: string): string | null {
  const m = typeof date === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  const created = Date.parse(createdAt);
  if (!m || !Number.isFinite(created)) return null;
  const day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(Math.min(day + 2 * DAY_MS, created + CARER_MAX_MS)).toISOString();
}
