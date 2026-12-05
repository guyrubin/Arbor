/**
 * Family plan v1: what a co-parent sees of the family plan, and the pure
 * rules for what they may change. Shared by the server (which builds the view
 * from the owner's rows on a live share grant) and the co-parent's client.
 *
 * A co-parent reads the plan's dates (name, day, time, the message line, who
 * has it) and, for a request addressed to them, the asker's note. They may
 * answer a request addressed to them (yes / not this one) for the version it
 * was asked for, and mark done a date they have. Nothing else.
 */
import { HISTORY_MAX, answerRequest, markDone, stateOf, type FamilyPlanAdult, type FamilyPlanDate, type FamilyPlanState } from "./model";

export interface CoParentPlanDate {
  id: string;
  kind: FamilyPlanDate["kind"];
  title: string;
  date: string;
  time?: string;
  sourceLine?: string;
  version: number;
  status: FamilyPlanDate["status"];
  /** H36: when it was marked done (the "Done · 13:04" line). */
  doneAt?: string;
  state: FamilyPlanState;
  holderIsYou: boolean;
  /** The sign-in email of the adult who has it, when it is not you. */
  holderEmail?: string | null;
  /** A request: full detail only when it is addressed to you. */
  request?: {
    forYou: boolean;
    status: "asked" | "accepted" | "declined" | "closed";
    askedAt: string;
    forVersion: number;
    note?: string;
  };
  prep: { text: string; done: boolean }[];
  /** Earlier days/times, oldest first (the change the adult is asked again for). */
  previous: { date: string; time?: string }[];
}

export interface CoParentFamilyPlan {
  childName: string;
  ownerEmail: string | null;
  dates: CoParentPlanDate[];
}

export function coParentDateView(item: FamilyPlanDate, actorUid: string): CoParentPlanDate {
  const req = item.request ?? null;
  const forYou = req?.toUid === actorUid;
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    date: item.date,
    ...(item.time ? { time: item.time } : {}),
    ...(item.sourceLine ? { sourceLine: item.sourceLine } : {}),
    version: item.version,
    status: item.status,
    ...(item.status === "done" && item.doneAt ? { doneAt: item.doneAt } : {}),
    state: stateOf(item),
    holderIsYou: item.holder?.uid === actorUid,
    ...(item.holder && item.holder.uid !== actorUid ? { holderEmail: item.holder.email ?? null } : {}),
    ...(req
      ? { request: { forYou, status: req.status, askedAt: req.askedAt, forVersion: req.forVersion, ...(forYou && req.note ? { note: req.note } : {}) } }
      : {}),
    prep: (item.prep ?? []).map((p) => ({ text: p.text, done: p.done })),
    previous: (item.previous ?? []).map((p) => ({ date: p.date, ...(p.time ? { time: p.time } : {}) })),
  };
}

export type CoParentPlanError = "not_found" | "not_asked" | "not_for_you" | "date_changed" | "not_yours";

/** The co-parent answers a request addressed to them. */
export function coParentAnswer(item: FamilyPlanDate | null, actor: FamilyPlanAdult, answer: "yes" | "no", version: number, nowIso: string):
  { ok: true; item: FamilyPlanDate; changed: boolean } | { ok: false; error: CoParentPlanError } {
  if (!item || item.status !== "open") return { ok: false, error: "not_found" };
  return answerRequest(item, actor, answer, version, nowIso);
}

/** The co-parent marks done a date they have. */
export function coParentDone(item: FamilyPlanDate | null, actorUid: string, nowIso: string):
  { ok: true; item: FamilyPlanDate; changed: boolean } | { ok: false; error: CoParentPlanError } {
  if (!item || item.status === "cancelled") return { ok: false, error: "not_found" };
  if (item.holder?.uid !== actorUid) return { ok: false, error: "not_yours" };
  if (item.status === "done") return { ok: true, item, changed: false };
  return { ok: true, item: markDone(item, actorUid, nowIso), changed: true };
}

/**
 * H36 — the co-parent hands back a date they have ("Can't make it after
 * all"). Nobody has it again, the request (if any) closes, and the history
 * says they cannot take it (the existing "declined" line, so no new kind).
 * The owner sees it in Nobody yet; nothing is sent outside Arbor.
 */
export function coParentHandBack(item: FamilyPlanDate | null, actorUid: string, nowIso: string):
  { ok: true; item: FamilyPlanDate; changed: boolean } | { ok: false; error: CoParentPlanError } {
  if (!item || item.status === "cancelled") return { ok: false, error: "not_found" };
  if (item.status === "done") return { ok: false, error: "not_yours" };
  if (item.holder?.uid !== actorUid) {
    // Handing back twice is the same answer: already back with nobody, and the last line is this adult's.
    const last = item.history[item.history.length - 1];
    if (!item.holder && last?.kind === "declined" && last.by === actorUid) return { ok: true, item, changed: false };
    return { ok: false, error: "not_yours" };
  }
  const request = item.request ? { ...item.request, status: "closed" as const, answeredAt: item.request.answeredAt ?? nowIso } : null;
  return {
    ok: true,
    changed: true,
    item: {
      ...item,
      holder: null,
      request,
      history: [...item.history, { at: nowIso, kind: "declined" as const, by: actorUid, version: item.version }].slice(-HISTORY_MAX),
      updatedAt: nowIso,
    },
  };
}

/**
 * A2-03 (household scope) — which household dates a co-parent may see. A co-parent's consent
 * was given per child (a family_workspace grant names one child), so the household plan does
 * not widen it to a sibling's dates:
 *   - a date that names a child is theirs only when it names a child one of their live grants
 *     covers (the per-child consent, exactly as before the household);
 *   - a date that names no child (the family's) is theirs when their grants cover every one of
 *     the owner's children, or when the owner put them on that one date (they have it, were
 *     asked, or asked): it concerns no child by name, and the owner chose to share it.
 * The co-parent's list and writes (server/familyPlanCoParent.ts), the phone alerts
 * (server/phoneAlertsJob.ts) and the owner's "ask" choices (coParentMayBeAsked) apply this rule.
 */
export function coParentSeesDate(
  item: Pick<FamilyPlanDate, "childIds" | "holder" | "request">,
  uid: string,
  grantedChildIds: readonly string[],
  ownerChildIds: readonly string[],
): boolean {
  if (!uid) return false;
  const named = namedChildren(item);
  if (named.length) return named.some((c) => grantedChildIds.includes(c));
  if (item.holder?.uid === uid || item.request?.toUid === uid || item.request?.fromUid === uid) return true;
  return ownerChildIds.length > 0 && ownerChildIds.every((c) => grantedChildIds.includes(c));
}

/** Whether the owner may put this co-parent on this date: it names no child, or names one their grants cover. */
export function coParentMayBeAsked(item: Pick<FamilyPlanDate, "childIds">, grantedChildIds: readonly string[]): boolean {
  const named = namedChildren(item);
  return named.length === 0 || named.some((c) => grantedChildIds.includes(c));
}

const namedChildren = (item: Pick<FamilyPlanDate, "childIds">): string[] =>
  Array.isArray(item.childIds) ? item.childIds.filter((c): c is string => typeof c === "string" && !!c) : [];

/** The children an adult's live co-parent (family_workspace) grants from this owner cover. */
export function coParentGrantedChildren(
  grants: readonly { ownerUid: string; childId: string; role: string; accessMode?: string; recipientUid?: string | null; revokedAt?: string | null; expiresAt?: string | null }[],
  ownerUid: string,
  uid: string,
  isActive: (g: { revokedAt?: string | null; expiresAt?: string | null }) => boolean,
): string[] {
  return [...new Set(grants
    .filter((g) => g.ownerUid === ownerUid && g.recipientUid === uid && g.role === "co_parent" && g.accessMode === "family_workspace" && isActive(g) && !!g.childId)
    .map((g) => g.childId))];
}

/**
 * The adults the owner may put on this date: a co-parent only when their grants cover a child
 * the date names, or it names none (coParentMayBeAsked). Everyone else (the owner, carers)
 * passes through. `grantedChildren`: each joined co-parent's uid → the children their live
 * grants name (hooks/useFamilyPlan useFamilyAdults).
 */
export function askableAdults(
  item: Pick<FamilyPlanDate, "childIds">,
  roster: { adults: readonly FamilyPlanAdult[]; grantedChildren?: Readonly<Record<string, readonly string[]>> },
): FamilyPlanAdult[] {
  return roster.adults.filter((a) => a.role !== "co_parent" || coParentMayBeAsked(item, roster.grantedChildren?.[a.uid] ?? []));
}
