/**
 * H03 · B-ASKJB-49 — after a crisis stop, the helplines show on the Arbor Line.
 *
 * An in-memory store (never storage: nothing about a crisis is written to the device,
 * so the childLocalStateSweep guard holds). Raised where an existing crisis path already
 * answers: the conversation's proposals 409 (CoachTab proposalCrisis); the Live stop
 * (CoachTab onCrisis: the lexical VC-8 hit and the /live/turn stop_crisis verdict both land
 * there, lib/liveTurnGuard); the /voice fallback loop's done escalation (handleVoiceDone's
 * onEscalation); the /chat and /council in-band crisis answers (ArborContext, after the
 * payload settles); the explainer 409 and the behaviors / plans crisis card (ArborContext);
 * and the capture sheet's /extract-log 409 (QuickLogModal). Cleared on the card's close or
 * its Safety door, on any arrival at #/safety, on a child switch (CompanionWorkspace), and on
 * sign-out or any account change (AuthContext).
 * The Line renders the helplines in the REQUEST's language with tel: links, as one card
 * above the bar, until the parent closes it, opens Safety, or the child or account changes.
 * It never starts the microphone (no auto-listen), and it never renders in Kid Mode (the
 * Line is not mounted there).
 */
import { useSyncExternalStore } from "react";

export type LineCrisis = { childId: string; requestLang: string; at: number };

let current: LineCrisis | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const fn of listeners) fn(); };

export function raiseLineCrisis({ childId, requestLang }: { childId: string; requestLang: string }, now: number = Date.now()): void {
  current = { childId, requestLang, at: now };
  emit();
}

/** An in-band crisis answer (/chat, /council: HTTP 200 with `escalationCategory`, the
 *  server's renderEscalationMarkdown resources) raises it too. True when it did. */
export function raiseLineCrisisForPayload(payload: unknown, childId: string, requestLang: string): boolean {
  const category = (payload as { escalationCategory?: unknown } | null)?.escalationCategory;
  if (typeof category !== "string" || !category) return false;
  raiseLineCrisis({ childId, requestLang });
  return true;
}

export function clearLineCrisis(): void {
  if (!current) return;
  current = null;
  emit();
}

export function readLineCrisis(): LineCrisis | null {
  return current;
}

export function subscribeLineCrisis(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The crisis for this child only: another child's (or a signed-out) stop never shows. */
export function useLineCrisis(childId: string): LineCrisis | null {
  const crisis = useSyncExternalStore(subscribeLineCrisis, readLineCrisis, readLineCrisis);
  return crisis && crisis.childId === childId ? crisis : null;
}
