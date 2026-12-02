/**
 * H37 (Arbor 2.0, board CAP-Areas "How did it go?") — tried it: the parent's
 * one tap on an area's activity (Did it · Easier · Same · Harder). It writes
 * ONE row per activity per day on the actionLoops ledger (registered
 * subcollection), id `areaTry.<child>.<activity>.<day>`: never the daily
 * practice dose id (`practice.<child>.<day>`), so Now's practice, the program
 * counts and the chooser's recency are untouched. A practice row carries its
 * practiceId and shelf, so the record shows a practice day on that shelf.
 *
 * The answer decides what Arbor offers next (`changeOrder`): after "harder"
 * the easier version leads; after "easier" the harder one. How it felt to the
 * family, never a score of the child. Pure.
 */
import type { ActionLoopEntry } from "../../actionLoop/model";
import { dayKey } from "../programs/enrolment";
import type { AreaActivity } from "./activity";

export type TriedIt = NonNullable<ActionLoopEntry["triedIt"]>;
export const TRIED_IT: readonly TriedIt[] = ["did", "easier", "same", "harder"];

export const triedItPrefix = (childId: string, activityId: string): string => `areaTry.${childId}.${activityId}.`;
export const triedItId = (childId: string, activityId: string, at: Date = new Date()): string => `${triedItPrefix(childId, activityId)}${dayKey(at)}`;

export function triedItEntry(activity: Pick<AreaActivity, "id" | "kind" | "shelf" | "minutes" | "title" | "say">, answer: TriedIt, childId: string, at: Date = new Date()): ActionLoopEntry {
  const iso = at.toISOString();
  return {
    id: triedItId(childId, activity.id, at),
    recommendation: (activity.say || activity.title).slice(0, 240),
    source: "practice",
    capacity: activity.minutes <= 5 ? "tiny" : activity.minutes <= 10 ? "standard" : "roomy",
    status: "completed",
    acceptedAt: iso,
    triedIt: answer,
    ...(activity.kind === "practice" ? { practiceId: activity.id } : { activityId: activity.id }),
    ...(activity.shelf ? { shelf: activity.shelf } : {}),
  };
}

/** Today's tap on this activity, if any. */
export function triedToday(rows: readonly ActionLoopEntry[], childId: string, activityId: string, at: Date = new Date()): ActionLoopEntry | null {
  const id = triedItId(childId, activityId, at);
  return rows.find((r) => r.id === id) ?? null;
}

/** The newest earlier tap on this activity (before today), if any. */
export function lastTried(rows: readonly ActionLoopEntry[], childId: string, activityId: string, at: Date = new Date()): TriedIt | null {
  const prefix = triedItPrefix(childId, activityId);
  const today = triedItId(childId, activityId, at);
  let best: ActionLoopEntry | null = null;
  for (const r of rows) {
    if (!r.id.startsWith(prefix) || r.id === today || !r.triedIt) continue;
    if (!best || r.id > best.id) best = r;
  }
  return best?.triedIt ?? null;
}

/** Which variation leads: after "harder" the easier one; after "easier" the harder one. */
export function changeOrder(last: TriedIt | null): "easier-first" | "harder-first" {
  return last === "easier" ? "harder-first" : "easier-first";
}
