import { PILOT_BETA_UNTIL } from "./pilotWindow";

const deadline = Date.parse(PILOT_BETA_UNTIL);

/** Keep an open guide current at the editorial cutoff, including offline.
 * Suspended pages may miss timers. Recheck at their first resume signal. */
export function watchPublicGuideClock(publish: (now: Date) => void) {
  let timer: ReturnType<typeof setTimeout>;
  const refresh = () => {
    clearTimeout(timer);
    const now = new Date();
    publish(now);
    const remaining = deadline - now.getTime();
    // Retain the existing sweep for other publication requirements and clock changes.
    timer = setTimeout(refresh, remaining > 0 ? Math.min(30_000, remaining) : 30_000);
  };
  refresh();
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("pageshow", refresh);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("online", refresh);
  };
}
