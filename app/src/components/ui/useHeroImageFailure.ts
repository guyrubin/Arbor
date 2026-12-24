import { useEffect, useState } from "react";

/** Clear an offline failure once when connectivity returns. Never remember a
 * URL to fetch. The current render alone decides which approved image, if
 * any, to show. A decode failure while online keeps its normal fallback.
 * Use a stable empty value, including for pose maps. */
export function useHeroImageFailure<T>(empty: T) {
  const [failure, markFailed] = useState<T>(empty);
  useEffect(() => {
    if (failure === empty || typeof window === "undefined" || window.navigator.onLine !== false) return;
    const resume = () => markFailed(empty);
    window.addEventListener("online", resume, { once: true });
    return () => window.removeEventListener("online", resume);
  }, [failure, empty]);
  return [failure, markFailed] as const;
}
