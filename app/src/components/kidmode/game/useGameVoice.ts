import { useCallback, useEffect, useRef, useState } from 'react';
import { isActive, stopVoice, subscribeVoice, voiceState } from '../../../lib/voice';
import { kidHush, kidSay, onKidHush, useKidReadAloudMuted } from '../audio/kidAudio';

/** KS3-I B1 (INT-01): the ONE contextual voice of every kid game, maker, room
 * and garage, never a second engine. It speaks through kidSay (per-child mute,
 * gesture and hidden-tab rules), once per `cueKey`: a new cue cancels the
 * previous line, navigation (kidHush), mute and unmount cancel pending lines
 * as well as playback. A list of lines is spoken as one queue. No idle
 * reminders or loops. (Moved from adventures/AdventureGuide useAdventureVoice,
 * which stays as this hook's name for the adventures.) */
export interface GameVoiceOptions {
  childId: string;
  lang: 'en' | 'he';
  /** One line, or a queue of lines spoken one after another. */
  text: string | readonly string[];
  /** A new key says the text again (a new round, phase or line). */
  cueKey: string;
  enabled?: boolean;
}

/** The text's identity, so a fresh array with the same lines is the same cue. */
const SEP = '\u0001';
function linesKey(text: string | readonly string[]): string {
  return typeof text === 'string' ? text : text.join(SEP);
}

export function useGameVoice({ childId, lang, text, cueKey, enabled = true }: GameVoiceOptions) {
  const muted = useKidReadAloudMuted(childId);
  const mutedRef = useRef(muted); mutedRef.current = muted;
  const utterance = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const key = linesKey(text);
  /** True while a queue this hook started may still be running: its later lines get
   *  their own utterance ids, so only kidHush (the queue's token) stops them. */
  const queued = useRef(false);
  const cancel = useCallback(() => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    // An engine that cannot say (no `speaking` flag) counts as still speaking: hush to be safe.
    const queueLive = queued.current && voiceState().speaking !== false;
    queued.current = false;
    if (isActive(utterance.current)) stopVoice();
    utterance.current = 0;
    if (queueLive) kidHush();
    setSpeaking(false);
  }, []);
  const replay = useCallback(() => {
    cancel();
    if (!enabled || mutedRef.current || !key) return;
    const lines = key.includes(SEP) ? key.split(SEP) : key;
    utterance.current = kidSay(childId, lines, lang);
    queued.current = typeof lines !== 'string' && utterance.current !== 0;
    setSpeaking(isActive(utterance.current) && voiceState().speaking);
  }, [cancel, childId, enabled, lang, key]);
  useEffect(() => subscribeVoice(state => setSpeaking(state.speaking && isActive(utterance.current))), []);
  // A navigation hush stops what is playing. A cue scheduled in the SAME commit belongs to the
  // screen being arrived at: React runs the new screen's effects before its parent's
  // view-change hush, so that hush must not swallow the arrival line.
  const fresh = useRef(false);
  useEffect(() => onKidHush(() => {
    if (!fresh.current) { cancel(); return; }
    if (isActive(utterance.current)) stopVoice();
  }), [cancel]);
  useEffect(() => {
    if (enabled && key && !mutedRef.current) {
      pending.current = setTimeout(replay, 180);
      fresh.current = true;
      queueMicrotask(() => { fresh.current = false; });
    }
    return cancel;
  }, [cueKey, replay, cancel, enabled, key]);
  // Turning sound back on does not unexpectedly replay an old line.
  useEffect(() => { if (muted) cancel(); }, [muted, cancel]);
  return { speaking, replay, cancel, muted };
}
