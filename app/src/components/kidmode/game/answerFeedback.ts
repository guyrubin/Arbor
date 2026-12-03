import { useCallback, useState, useSyncExternalStore } from 'react';
import { isKidModeActive, subscribeKidMode } from '../../../lib/kidModeGate';
import { kidSfx } from '../audio/kidAudio';
import { useGameVoice } from './useGameVoice';

/** KS3-I B5 (INT-08): right and wrong answers sound the same in every kid game.
 * A right answer plays the `correct` chime and the host looks happy; a wrong one
 * plays the gentle `tryAgain` pair (never a buzzer) and the host stays curious.
 * Either way the game's own line is spoken once, through the one game voice
 * (per-child mute, hush on navigation). Words never grade the child: the line
 * says what happened and what to try next. */
export type AnswerMood = 'happy' | 'curious';
export interface AnswerTone { sfx: 'correct' | 'tryAgain'; mood: AnswerMood }

export function answerTone(right: boolean): AnswerTone {
  return right ? { sfx: 'correct', mood: 'happy' } : { sfx: 'tryAgain', mood: 'curious' };
}

/** The feedback seam for a game's answer path. `answer(right, line)` plays the
 * sound at once and speaks `line`; it returns the tone for the host's face.
 * Inside Kid Mode only: the parent register stays silent. */
export function useAnswerFeedback({ childId, lang }: { childId: string; lang: 'en' | 'he' }) {
  const kid = useSyncExternalStore(subscribeKidMode, isKidModeActive, isKidModeActive);
  const [said, setSaid] = useState<{ line: string; n: number; mood: AnswerMood } | null>(null);
  useGameVoice({ childId, lang, text: said?.line ?? '', cueKey: `answer:${said?.n ?? 0}`, enabled: kid && !!said });
  /** `sound: false` when the answer piece already chimes itself (playkit ChoiceTile),
   *  so one answer never makes two sounds. */
  const answer = useCallback((right: boolean, line: string, { sound = true }: { sound?: boolean } = {}): AnswerTone => {
    const tone = answerTone(right);
    if (sound) kidSfx(tone.sfx);
    setSaid((prev) => ({ line, n: (prev?.n ?? 0) + 1, mood: tone.mood }));
    return tone;
  }, []);
  const clear = useCallback(() => setSaid(null), []);
  return { answer, clear, mood: said?.mood ?? null, line: said?.line ?? null };
}
