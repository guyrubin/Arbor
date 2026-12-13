import { dayKey } from "../practice/signals";
import { isTodayActionId, isUrgentOnboardingAction, planAcceptedAction, todayActionId, type ActionLoopEntry } from "./model";
import { sameLocalHistoryRows } from "../lib/historyWindow";
import type { ChildCollection } from "../hooks/useChildCollection";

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
  ledger: Pick<ChildCollection<ActionLoopEntry>, "items" | "confirmed" | "replaceIfCurrent">,
  childId: string,
  current: () => boolean,
  clock = () => new Date(),
  topicId?: string,
): Promise<"saved" | "conflict"> {
  const valid = () => current() && input.childId === childId && input.day === dayKey(clock());
  if (!ledger.confirmed || !childId || !valid() || !input.cardId.trim() || !input.requestId.trim() || !input.recommendation.trim()) return "conflict";
  const now = clock();
  const id = todayActionId(childId, now);
  const rows = ledger.items.filter(row => isTodayActionId(row.id, id));
  const open = rows.filter(row => row.status === "accepted" && !row.outcome);
  const key = "learn." + input.requestId;
  if (open.length > 1 || open.some(isUrgentOnboardingAction)) return "conflict";
  const previous = open[0] ?? null;
  if (previous?.source === "learn-read" && previous.learnCardId === input.cardId) return "saved";
  // An older request must never undo a later decision, including completion.
  if (rows.some(row => row.acceptanceKey === key)) return "conflict";
  if (previous?.source === "learn-read" && !previous.learnCardId) return "conflict";
  if (!sameLocalHistoryRows([previous], JSON.stringify([input.expected]))) return "conflict";
  const { entry } = planAcceptedAction(rows, { recommendation: input.recommendation, source: "learn-read", capacity: "tiny" }, id, now);
  const changed = await ledger.replaceIfCurrent(null,
    { ...entry, learnCardId: input.cardId, acceptanceKey: key, ...(topicId ? { topicId } : {}) },
    { valid, also: previous ? [{ before: previous, after: { ...previous, status: "superseded" } }] : [] });
  return changed && valid() ? "saved" : "conflict";
}
