/**
 * V15 UX-05 — the clock of one AI wait. While `active`, `elapsedMs` ticks once
 * a second from the moment the wait began (reset on each new wait), and
 * `slow` turns on after the surface's honest threshold (aiWaitPolicy). Local
 * state only: the request itself is untouched, nothing is re-sent.
 */
import { useEffect, useState } from "react";
import { AI_WAIT, type AiWaitSurface } from "../../lib/aiWaitPolicy";

export function useAiWait(active: boolean, surface: AiWaitSurface): { elapsedMs: number; slow: boolean } {
  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    if (!active) { setElapsedMs(0); return; }
    const startedAt = Date.now();
    setElapsedMs(0);
    const timer = window.setInterval(() => setElapsedMs(Date.now() - startedAt), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return { elapsedMs, slow: active && elapsedMs >= AI_WAIT[surface].slowAfterMs };
}
