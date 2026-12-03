import { useSyncExternalStore } from "react";
import type { VoicePhase } from "./voiceChipAction";

/**
 * Polish 2 Dec (A-System §5.2, "Listening"): the conversation's voice phase and
 * the parent's own words as heard, published for the Arbor Line to draw.
 *
 * Read-only presentation: the conversation (CoachTab) owns the microphone, the
 * phases and every safety screen; nothing here starts, stops or sends anything.
 * The words are the parent's interim transcript only (never model output), the
 * same text VoiceOverlay already captions.
 */
export interface LineVoice { phase: VoicePhase; words: string }

const OFF: LineVoice = { phase: "off", words: "" };
let current: LineVoice = OFF;
const listeners = new Set<() => void>();

export function publishLineVoice(next: LineVoice): void {
  const value = next.phase === "off" ? OFF : next;
  if (value.phase === current.phase && value.words === current.words) return;
  current = value;
  listeners.forEach((fn) => fn());
}

export function readLineVoice(): LineVoice {
  return current;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The phases the Line draws as "Listening": the microphone is opening or open. */
export function lineListening(voice: LineVoice): boolean {
  return voice.phase === "connecting" || voice.phase === "listening";
}

export function useLineVoice(): LineVoice {
  return useSyncExternalStore(subscribe, readLineVoice, readLineVoice);
}
