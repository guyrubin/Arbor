import type { ChatMessage } from "../context/ArborContext";
import type { EntitlementInfo } from "./api";

/**
 * H12 (board AB-Plus, screen 3: "Calm, never a wall") — pure reducers for the
 * after-trial ask card in the conversation thread.
 *
 * After the trial an everyday question answers 402 trial_ended; instead of a
 * modal over the thread, ONE calm card joins it (the question kept, See plans,
 * Keep as a moment, Not now, and the door to the free hard-moment guides).
 * The card is a UI moment: it carries no model text, and ArborContext drops
 * it when it saves the conversation. One card at a time: a new one replaces
 * any earlier one.
 */
export const appendTrialEndedAsk = (msgs: ChatMessage[], question: string): ChatMessage[] => [
  ...msgs.filter((m) => m.kind !== "trialEndedAsk"),
  { sender: "ai", text: "", kind: "trialEndedAsk", question: question.trim().slice(0, 600) },
];

/** "Not now": the card leaves the thread. */
export const removeTrialEndedAsk = (msgs: ChatMessage[]): ChatMessage[] =>
  msgs.some((m) => m.kind === "trialEndedAsk") ? msgs.filter((m) => m.kind !== "trialEndedAsk") : msgs;

/** H12 · D3: mark the settled answer (the last AI turn) as a governed Right-now answer. */
export const markLastAnswerRightNow = (msgs: ChatMessage[]): ChatMessage[] => {
  for (let i = msgs.length - 1; i >= 0; i -= 1) {
    if (msgs[i].sender !== "ai" || msgs[i].kind) continue;
    const next = msgs.slice();
    next[i] = { ...msgs[i], answerKind: "right_now" };
    return next;
  }
  return msgs;
};

/** The card in the thread, if any. The server's 402 trial_ended is the
 *  authority: the card is drawn whenever it is in the thread, whatever the
 *  cached entitlement says (a trial can end while the app is open, and a
 *  fallback read knows nothing). */
export const findTrialEndedAsk = (msgs: ChatMessage[]): ChatMessage | null =>
  msgs.find((m) => m.kind === "trialEndedAsk") ?? null;

/**
 * H12: the one way the card leaves without a tap — a NEWER verified
 * entitlement (not the one on screen when the card appeared) says access is
 * open again because the family subscribed. A client fallback never lifts it;
 * neither does a trial-source "still running" read, which contradicts the
 * server's 402 and loses to it.
 */
export const trialAskLifted = (current: EntitlementInfo, seenWithCard: EntitlementInfo): boolean =>
  current !== seenWithCard && current.source !== "client_fallback" && current.source !== "trial" && current.accessEnded !== true;
