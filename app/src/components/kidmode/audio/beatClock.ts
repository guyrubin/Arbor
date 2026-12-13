import type { KidSoundBank } from "./kidSoundBank";

interface BeatClock {
  bank: KidSoundBank | null;
  stepMs: number;
  /** A finite performance ends on this step. The workshop loops until Stop. */
  endStep?: number;
  onEnd?: () => void;
  play: (n: number, at: number | undefined) => void;
  draw: (n: number) => void;
}

/** One timeline for both the workshop and the band. Queue a single chord just
 *  ahead of its picture. A late JS callback can skip beats, never play a burst.
 *  Muted or unavailable audio leaves the same visual clock running. */
export function runBeatClock({ bank, stepMs, endStep = Infinity, onEnd, play, draw }: BeatClock): () => void {
  const started = performance.now();
  const aheadMs = 60;
  let timer: ReturnType<typeof setTimeout>;
  let drawn = -1;
  let scheduled = -1;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    const elapsed = Math.max(0, performance.now() - started);
    const n = Math.floor(elapsed / stepMs);
    if (n >= endStep) { onEnd?.(); return; }
    const audio = bank?.audioTime?.() ?? null;
    if (n !== drawn) {
      drawn = n;
      draw(n);
      // A stalled tab resumes here. The next beat still lands on its original timestamp.
      if (scheduled < n && elapsed - n * stepMs < aheadMs) play(n, audio ?? undefined);
    }
    const remaining = (n + 1) * stepMs - elapsed;
    const prepare = audio !== null && n + 1 < endStep && scheduled < n + 1;
    if (prepare && remaining <= aheadMs) {
      scheduled = n + 1;
      play(scheduled, audio + remaining / 1000);
    }
    const wait = prepare && remaining > aheadMs ? remaining - aheadMs : remaining;
    timer = setTimeout(tick, Math.max(1, Math.ceil(wait)));
  };
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
    bank?.stopNotes?.();
  };
}
