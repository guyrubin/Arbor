import { dayKey } from "../practice/signals";
import { isTodayActionId, isUrgentOnboardingAction, planAcceptedAction, todayActionId, type ActionLoopEntry } from "./model";
import { sameLocalHistoryRows } from "../lib/historyWindow";
import type { ChildCollection } from "../hooks/useChildCollection";

// The listener is ordered by acceptedAt. A full window entirely from today
// cannot prove an earlier step is absent. Never expose a hidden first-run row.
export const ACTION_LOOP_WINDOW = 100;
export function learnWindowReady(
  rows: readonly ActionLoopEntry[], childId: string, now: Date, remote: boolean,
): boolean {
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  if (remote && rows.length >= ACTION_LOOP_WINDOW &&
      !rows.some(row => Date.parse(row.acceptedAt) < dayStart.getTime())) return false;
  const id = todayActionId(childId, now);
  return !rows.some(row => row.status === "accepted" && !row.outcome &&
    isTodayActionId(row.id, id) && isUrgentOnboardingAction(row));
}

export interface LearnActionRequest {
  childId: string;
  day: string;
  cardId: string;
  recommendation: string;
  requestId: string;
  expected: ActionLoopEntry | null;
}

/** The Atlas comparison is an optimistic read. Re-validate its exact version
 * and the unused destination together so no interruption can retire a plan
 * without also accepting its replacement. No new document type or collection. */
export async function commitLearnStep(
  input: LearnActionRequest,
  ledger: Pick<ChildCollection<ActionLoopEntry>, "items" | "confirmed" | "replaceIfCurrent"> & { remote?: boolean },
  childId: string,
  current: () => boolean,
  clock = () => new Date(),
  topicId?: string,
): Promise<"saved" | "conflict"> {
  const valid = () => current() && input.childId === childId && input.day === dayKey(clock());
  if (!ledger.confirmed || !childId || !valid() || !input.cardId.trim() || !input.requestId.trim() || !input.recommendation.trim()) return "conflict";
  const now = clock();
  if (!learnWindowReady(ledger.items, childId, now, !!ledger.remote)) return "conflict";
  const id = todayActionId(childId, now);
  const rows = ledger.items.filter(row => isTodayActionId(row.id, id));
  const open = rows.filter(row => row.status === "accepted" && !row.outcome);
  const key = "learn." + input.requestId;
  if (open.length > 1 || open.some(row => !row.recommendation?.trim())) return "conflict";
  const previous = open[0] ?? null;
  if (previous?.source === "learn-read" && previous.learnCardId === input.cardId) return "saved";
  // An older request must never undo a later decision, including completion.
  if (rows.some(row => row.acceptanceKey === key)) return "conflict";
  if (previous?.source === "learn-read" && !previous.learnCardId?.trim()) return "conflict";
  if (!sameLocalHistoryRows([previous], JSON.stringify([input.expected]))) return "conflict";
  const { entry } = planAcceptedAction(rows, { recommendation: input.recommendation, source: "learn-read", capacity: "tiny" }, id, now);
  const changed = await ledger.replaceIfCurrent(null,
    { ...entry, learnCardId: input.cardId, acceptanceKey: key, ...(topicId ? { topicId } : {}) },
    { valid, also: previous ? [{ before: previous, after: { ...previous, status: "superseded" } }] : [] });
  return changed && valid() ? "saved" : "conflict";
}
