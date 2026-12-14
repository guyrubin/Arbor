import { useEffect, useState } from "react";

/** One render clock for identity, visit window and the evening door. The dev
 * clock seam already shifts Date; refresh on minute boundaries and re-entry. */
export function useNowClock(): Date {
  const [, tick] = useState(0);
  useEffect(() => {
    const refresh = () => tick(n => n + 1);
    // A screen opened at 23:59:54 must retire its guide six seconds later.
    // Re-align after each tick so a sleeping tab cannot shift the boundary.
    const schedule = (): ReturnType<typeof setTimeout> => setTimeout(() => {
      refresh();
      timer = schedule();
    }, 60_000 - (Date.now() % 60_000));
    let timer = schedule();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return new Date();
}
