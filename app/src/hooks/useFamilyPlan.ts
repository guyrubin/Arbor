/**
 * Family plan v1 — the client side of the plan.
 *
 * `useFamilyPlanDates(childId)` is the cheap read the Now screen uses for its
 * one line (the week's dates, their states, the counts, the queued in-app
 * reminders and the open requests); it rides the same child collection the
 * Family plan screen reads, so both share one listener's cache.
 *
 * `useFamilyPlan(childId)` adds the adults in the family (the owner and the
 * co-parents who joined on a share grant, from the existing sharing model)
 * and every parent action. Each action writes the row through the child
 * collection (Firestore when signed in, this device in the sandbox), returns
 * one receipt with Undo (B-STATUS-01: one receipt and Undo for parent
 * actions), and fires a counts-only analytics event (no names, no text).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChildCollection } from "./useChildCollection";
import { useScopedCollection } from "./useScopedCollection";
import { useProfileOptional } from "../context/ProfileContext";
import { HOUSEHOLD_PLAN_COLLECTION, stampChild } from "../lib/scopeMigration";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { track } from "../lib/analytics";
import { trackPlanDateCovered } from "../lib/arborEvents";
import {
  USUAL_WEEK_ID, childrenNamedIn, isPlanDate, mergePlanWrites, isUsualWeek, setUsualWeek, addPrep, applyChange, askAdult, cancelDate, createDate, dropPendingChange, editDate, holdChange, isCovered, markDone, takeIt, togglePrep, withdrawAsk,
  type FamilyPlanAdult, type FamilyPlanDate, type FamilyPlanKind, type FamilyUsualWeek, type DateChange,
} from "../lib/familyPlan/model";
import {
  adultCounts, caughtCounts, clashes, datesInWindow, fortnight, lanes, openRequests, planCounts, planWindow, prepByDay, reminders,
  type CaughtCounts, type Fortnight, type PlanClash, type PlanCounts, type PlanReminder, type PlanWindow, type PrepDay, type Lane,
} from "../lib/familyPlan/week";
import { addDays, parseDay, SHARED_MESSAGE_PREFIX, VOICE_MESSAGE_PREFIX } from "../lib/familyPlan/model";
import { prepareDates, type ReviewKeep } from "../lib/familyPlan/draft";
import { carerUid } from "../lib/familyPlan/carerView";
import type { ShareGrant } from "../types";

/** Firestore refuses `undefined`; rows are plain JSON. */
const plain = <T,>(row: T): T => JSON.parse(JSON.stringify(row)) as T;

const newId = (prefix: string) => `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

/** Re-render once a minute so "queued" turns into "due" and the window rolls at midnight. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export interface FamilyPlanWeek {
  loaded: boolean;
  /** Every stored row (any status, any day). */
  all: FamilyPlanDate[];
  window: PlanWindow;
  /** The dates in the plan window, soonest first (cancelled left out). */
  dates: FamilyPlanDate[];
  counts: PlanCounts;
  reminders: PlanReminder[];
  openRequests: FamilyPlanDate[];
  /** D5: each adult's usual week as a parent entered it (uid → line); never inferred. */
  usual: Record<string, string>;
  usualRecord: FamilyUsualWeek | null;
}

/** A2-03: an old per-child row carried into the household names its child (dates only). */
const stampPlanRow = (row: FamilyPlanDate, childId: string): FamilyPlanDate => (isPlanDate(row) ? stampChild(row, childId) : row);
/** A2-03 review (A): a late old write and the household's copy made one; two usual weeks keep every adult's line (model.ts). */
const mergePlanRows = mergePlanWrites;

/**
 * A2-03 (household scope): the household's plan, whichever child is in view. Reads the
 * household home first, falling back to (and carrying forward) each child's old rows.
 * `childId` only orders the fallback (the active child's old row wins a shared id).
 */
export function useHouseholdPlan(childId: string, opts: { enabled?: boolean } = {}): ChildCollection<FamilyPlanDate> {
  const profiles = useProfileOptional()?.profiles;
  const ids = useMemo(() => [childId, ...(profiles ?? []).map((p) => p.id).filter((id) => id !== childId)].filter(Boolean), [childId, profiles]);
  return useScopedCollection<FamilyPlanDate>(HOUSEHOLD_PLAN_COLLECTION, ids, { trackConfirmation: true, stamp: stampPlanRow, merge: mergePlanRows, enabled: opts.enabled ?? true });
}

/** The week's dates and states of the household (cheap: one cached household listener). */
export function useFamilyPlanDates(childId: string): FamilyPlanWeek & { collection: ChildCollection<FamilyPlanDate>; now: Date } {
  const collection = useHouseholdPlan(childId);
  const now = useMinuteClock();
  const minute = Math.floor(now.getTime() / 60_000);
  // D5: the usual-week record shares the collection; every date reader sees dates only.
  const all = useMemo(() => collection.items.filter(isPlanDate), [collection.items]);
  const usualRecord = useMemo(() => (collection.items as unknown[]).find(isUsualWeek) ?? null, [collection.items]);
  const derived = useMemo(() => {
    const w = planWindow(now);
    const dates = datesInWindow(all, w);
    return { window: w, dates, counts: planCounts(dates), reminders: reminders(dates, now), openRequests: openRequests(dates) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, minute]);
  return { loaded: collection.loaded, all, ...derived, usual: usualRecord?.usual ?? {}, usualRecord, collection, now };
}

export type FamilyPlanAdults = {
  state: "loading" | "ready" | "failed" | "signed-out"; adults: FamilyPlanAdult[]; invited: ShareGrant[];
  /** FAMILY-09: the reader's own account name, for their avatar initial (display only, never written to a date). */ selfName?: string | null;
  /** A2-03: each joined co-parent's uid → the children their live grants name (a date naming another child is not theirs to see). */
  grantedChildren?: Readonly<Record<string, readonly string[]>>;
};

/**
 * The owner, then the co-parents who joined the family on a share grant. A2-03 (household
 * scope): the roster reads every grant the owner made (one adult once), and keeps the
 * children each co-parent's grants name: a co-parent sees only dates naming those children
 * (or the family's own dates), so the owner is offered them only for such dates (askableAdults).
 */
export function useFamilyAdults(childId: string): FamilyPlanAdults & { me: FamilyPlanAdult } {
  const { user } = useAuth();
  const uid = user?.uid ?? "local-sandbox";
  const me = useMemo<FamilyPlanAdult>(() => ({ uid, role: "owner", email: user?.email ?? null }), [uid, user?.email]);
  const signedIn = !!user && uid !== "local-sandbox";
  const [roster, setRoster] = useState<{ state: FamilyPlanAdults["state"]; grants: ShareGrant[] }>({ state: signedIn ? "loading" : "signed-out", grants: [] });
  useEffect(() => {
    if (!signedIn) { setRoster({ state: "signed-out", grants: [] }); return; }
    let live = true;
    setRoster({ state: "loading", grants: [] });
    api.listShares()
      .then((r) => { if (live) setRoster({ state: "ready", grants: r.shares || [] }); })
      .catch(() => { if (live) setRoster({ state: "failed", grants: [] }); });
    return () => { live = false; };
  }, [signedIn]);
  const family = roster.grants.filter((g) => g.accessMode === "family_workspace" && g.role === "co_parent" && !g.revokedAt);
  const once = <T,>(rows: T[], key: (r: T) => string) => rows.filter((r, i) => rows.findIndex((o) => key(o) === key(r)) === i);
  const joined: FamilyPlanAdult[] = once(family.filter((g) => g.acceptedAt && g.recipientUid), (g) => g.recipientUid!)
    .map((g) => ({ uid: g.recipientUid!, role: "co_parent", email: g.recipientEmail, grantId: g.id }));
  const joinedEmails = new Set(joined.map((a) => (a.email ?? "").toLowerCase()));
  // H36 (Release 2): a carer asked for one date is an adult in that date's lane, under a stable
  // plan identity (carer:<grant>), live or not, so a done or handed-back date still names who.
  const carers: FamilyPlanAdult[] = roster.grants
    .filter((g) => g.role === "carer" && g.taskId)
    .map((g) => ({ uid: carerUid(g.id), role: "carer", email: g.recipientEmail, grantId: g.id }));
  const grantedChildren: Record<string, string[]> = {};
  for (const g of family) if (g.acceptedAt && g.recipientUid && g.childId) grantedChildren[g.recipientUid] = [...new Set([...(grantedChildren[g.recipientUid] ?? []), g.childId])];
  return { state: roster.state, adults: [me, ...joined, ...carers], grantedChildren, invited: once(family.filter((g) => !g.acceptedAt && !joinedEmails.has(g.recipientEmail.toLowerCase())), (g) => g.recipientEmail.toLowerCase()), me, selfName: user?.displayName ?? null };
}

/** One receipt for the last parent action, with Undo. */
export interface FamilyPlanReceipt {
  id: number;
  /** What happened, as a copy key the screen renders. */
  kind: "added" | "took" | "asked" | "changed" | "held" | "done" | "cancelled" | "prep" | "edited" | "undone" | "kept_note" | "withdrawn" | "usual";
  count: number;
  undo?: () => Promise<void>;
}

export type { ReviewKeep } from "../lib/familyPlan/draft";

export function useFamilyPlan(childId: string) {
  const week = useFamilyPlanDates(childId);
  // A2-03: a new date names the children it concerns (childrenNamedIn), so a child's erase takes it.
  const profiles = useProfileOptional()?.profiles;
  const kidsRef = useRef<{ id: string; name?: string | null }[]>([]);
  kidsRef.current = profiles?.length ? profiles.map((p) => ({ id: p.id, name: p.name })) : childId ? [{ id: childId }] : [];
  const childrenForTitle = useCallback((title: string) => childrenNamedIn(title, kidsRef.current), []);
  const roster = useFamilyAdults(childId);
  const { collection } = week;
  const { me } = roster;
  const [receipt, setReceipt] = useState<FamilyPlanReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const seq = useRef(0);
  const allRef = useRef(week.all);
  allRef.current = week.all;

  /** Write rows; on success the receipt's Undo restores exactly the rows before. */
  const commit = useCallback(async (kind: FamilyPlanReceipt["kind"], next: FamilyPlanDate[], count = next.length) => {
    const before = new Map(allRef.current.map((d) => [d.id, d] as const));
    setBusy(true);
    setError(false);
    try {
      for (const row of next) await collection.upsert(plain(row));
      const created = next.filter((r) => !before.has(r.id)).map((r) => r.id);
      const restored = next.map((r) => before.get(r.id)).filter((r): r is FamilyPlanDate => !!r);
      const id = ++seq.current;
      setReceipt({
        id,
        kind,
        count,
        // B-STATUS-01: a refused undo throws on to the Receipt, which keeps the
        // line with its "still kept · Try again" answer (not the save-error alert).
        undo: async () => {
          setBusy(true);
          try {
            for (const rid of created) await collection.remove(rid);
            for (const row of restored) await collection.upsert(plain(row));
            track("family_plan_undo", { action: kind, count });
            setReceipt({ id: ++seq.current, kind: "undone", count });
          } finally {
            setBusy(false);
          }
        },
      });
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setBusy(false);
    }
  }, [collection]);

  const find = (id: string) => allRef.current.find((d) => d.id === id) ?? null;

  /** Keep exactly what was reviewed. A changed match sends the whole selection back to review. */
  const addDates = useCallback(async (rows: ReviewKeep[], origin: "message" | "manual", via?: "share" | "voice") => {
    const now = new Date().toISOString();
    // H26: a message shared to Arbor from a chat app groups under a `shared` id (the inbox names it).
    const messageId = origin === "message" ? newId(via === "share" ? SHARED_MESSAGE_PREFIX : via === "voice" ? VOICE_MESSAGE_PREFIX : "msg") : undefined;
    const { inputs, duplicates, needsReview } = prepareDates(rows, allRef.current, childrenForTitle);
    if (needsReview) {
      setError(true);
      return { added: 0, duplicates };
    }
    const fresh = inputs.map((input) => createDate({ ...input, id: newId("fp"), messageId, origin }, me.uid, now));
    track("family_plan_dates_added", { count: fresh.length, duplicates_skipped: duplicates, source: via === "share" ? "share" : origin });
    if (!fresh.length) return { added: 0, duplicates };
    const ok = await commit("added", fresh);
    return { added: ok ? fresh.length : 0, duplicates };
  }, [childrenForTitle, commit, me.uid]);

  const take = useCallback(async (id: string) => {
    const item = find(id);
    if (!item) return false;
    track("family_plan_took", { had_request: item.request?.status === "asked" });
    const wasCovered = isCovered(item);
    const next = takeIt(item, me, new Date().toISOString());
    const ok = await commit("took", [next], 1);
    // A2-01: the date is now covered (it was not before, and the write landed).
    if (ok && !wasCovered && isCovered(next)) trackPlanDateCovered("self");
    return ok;
  }, [commit, me]);

  const ask = useCallback(async (id: string, to: FamilyPlanAdult, note: string) => {
    const item = find(id);
    if (!item) return false;
    track("family_plan_asked", { to_role: to.role });
    return commit("asked", [askAdult(item, me.uid, to, note, new Date().toISOString())], 1);
  }, [commit, me.uid]);

  const change = useCallback(async (id: string, to: DateChange, reaskNote: string, version: number) => {
    const item = find(id);
    if (!item || item.status !== "open" || item.version !== version || item.pendingChange) {
      setError(true);
      return false;
    }
    const next = applyChange(item, to, me.uid, new Date().toISOString(), reaskNote);
    track("family_plan_change_applied", { asked_again: next.request?.status === "asked", time_changed: (item.time ?? "") !== (to.time ?? ""), day_changed: item.date !== to.date });
    return commit("changed", [next], 1);
  }, [commit, me.uid]);

  /** A newer message moved a date and the parent has not decided yet: hold it ("One change to review"). */
  const hold = useCallback(async (id: string, to: DateChange, version: number) => {
    const item = find(id);
    if (!item || item.status !== "open" || item.version !== version || item.pendingChange) {
      setError(true);
      return false;
    }
    track("family_plan_change_held", {});
    return commit("held", [holdChange(item, to, new Date().toISOString())], 1);
  }, [commit]);

  /** Apply the held change: the old version is kept, the old reminder stops, the adult is asked again. */
  const applyHeld = useCallback(async (id: string, reaskNote: string) => {
    const item = find(id);
    if (!item?.pendingChange) return false;
    const { date, time } = item.pendingChange;
    const next = applyChange(item, item.pendingChange, me.uid, new Date().toISOString(), reaskNote);
    track("family_plan_change_applied", { asked_again: next.request?.status === "asked", time_changed: (item.time ?? "") !== (time ?? ""), day_changed: item.date !== date });
    return commit("changed", [next], 1);
  }, [commit, me.uid]);

  /** Keep both dates: the held change becomes a date of its own, the original stays as it is. */
  const keepBoth = useCallback(async (id: string) => {
    const item = find(id);
    if (!item?.pendingChange) return false;
    const now = new Date().toISOString();
    const p = item.pendingChange;
    const input = { kind: p.kind ?? item.kind, title: p.title ?? item.title, date: p.date, time: p.time, sourceLine: p.sourceLine };
    // The parent already chose to keep the held proposal. Guard against another copy
    // arriving in the meantime, without blocking a third distinct occurrence.
    const { duplicates } = prepareDates([input], allRef.current.filter((d) => d.id !== id), () => item.childIds ?? []);
    if (duplicates) { setError(true); return false; }
    const twin = createDate({ ...input, id: newId("fp"), messageId: item.messageId, origin: item.origin, childIds: item.childIds }, me.uid, now);
    track("family_plan_dates_added", { count: 1, duplicates_skipped: 0, source: "kept_both" });
    return commit("added", [dropPendingChange(item, now), twin], 1);
  }, [commit, me.uid]);

  const edit = useCallback(async (id: string, patch: { title?: string; kind?: FamilyPlanKind; date?: string; time?: string }, reaskNote: string) => {
    const item = find(id);
    if (!item) return false;
    try {
      // A2-03: an edit keeps the children the date names. A new title never adds one: that
      // would show the date to an adult whose consent covers only the added child.
      const next = editDate(item, patch, me.uid, new Date().toISOString(), reaskNote);
      return commit("edited", [next], 1);
    } catch {
      setError(true);
      return false;
    }
  }, [commit, me.uid]);

  const done = useCallback(async (id: string) => {
    const item = find(id);
    if (!item) return false;
    track("family_plan_done", { by_role: "owner" });
    return commit("done", [markDone(item, me.uid, new Date().toISOString())], 1);
  }, [commit, me.uid]);

  const cancel = useCallback(async (id: string) => {
    const item = find(id);
    if (!item) return false;
    track("family_plan_cancelled", {});
    return commit("cancelled", [cancelDate(item, me.uid, new Date().toISOString())], 1);
  }, [commit, me.uid]);

  const prep = useCallback(async (id: string, text: string) => {
    const item = find(id);
    if (!item) return false;
    return commit("prep", [addPrep(item, text, newId("prep"), me.uid, new Date().toISOString())], 1);
  }, [commit, me.uid]);

  /** Ticking a prep line saves quietly (no receipt: it is a checklist tick). */
  const tickPrep = useCallback(async (id: string, prepId: string) => {
    const item = find(id);
    if (!item) return;
    try { await collection.upsert(plain(togglePrep(item, prepId, new Date().toISOString()))); } catch { setError(true); }
  }, [collection]);

  /** H06: withdraw an unanswered ask; the date is open again (it was never theirs). */
  const withdraw = useCallback(async (id: string) => {
    const item = find(id);
    if (!item || item.request?.status !== "asked") return false;
    track("family_plan_withdrawn", {});
    return commit("withdrawn", [withdrawAsk(item, me.uid, new Date().toISOString())], 1);
  }, [commit, me.uid]);

  /** D5: a parent enters (or clears) one adult's usual week. One receipt with Undo. */
  const usualRef = useRef(week.usualRecord);
  usualRef.current = week.usualRecord;
  const setUsual = useCallback(async (uid: string, text: string) => {
    const before = usualRef.current;
    const next = setUsualWeek(before, uid, text, me.uid, new Date().toISOString());
    setBusy(true);
    setError(false);
    try {
      await collection.upsert(plain(next) as unknown as FamilyPlanDate);
      track("family_plan_usual_set", { cleared: !next.usual[uid] });
      setReceipt({
        id: ++seq.current, kind: "usual", count: 1,
        undo: async () => {
          setBusy(true);
          try {
            if (before) await collection.upsert(plain(before) as unknown as FamilyPlanDate); else await collection.remove(USUAL_WEEK_ID);
            setReceipt({ id: ++seq.current, kind: "undone", count: 1 });
          } finally { setBusy(false); }
        },
      });
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setBusy(false);
    }
  }, [collection, me.uid]);

  const laneList: Lane[] = useMemo(() => lanes(week.dates, roster.adults), [week.dates, roster.adults]);
  // H06 / H08: the fourteen days from today, the clashes in them, get-ready by day, and what Arbor caught this week.
  const two = useMemo(() => {
    const f = fortnight(week.all, week.window.today);
    const inside = [...f.needs, ...f.covered].map((r) => r.item);
    return {
      fortnight: f,
      fortnightLanes: lanes(inside.filter((d) => d.status === "open"), roster.adults),
      clash: clashes(inside),
      prepDays: prepByDay(inside, week.window.today),
      caught: caughtCounts(week.all, parseDay(addDays(week.window.today, -6)).getTime()),
      carry: adultCounts(inside, roster.adults),
    };
  }, [week.all, week.window.today, roster.adults]);

  return {
    ...week,
    roster,
    me,
    lanes: laneList,
    ...two,
    receipt,
    dismissReceipt: () => setReceipt(null),
    busy,
    error,
    clearError: () => setError(false),
    childrenForTitle,
    addDates,
    take,
    ask,
    change,
    hold,
    applyHeld,
    keepBoth,
    edit,
    done,
    cancel,
    prep,
    tickPrep,
    withdraw,
    setUsual,
  };
}

export type { CaughtCounts, Fortnight, PlanClash, PrepDay };

export type FamilyPlanApi = ReturnType<typeof useFamilyPlan>;
