import { useSyncExternalStore } from "react";

// Space for the record ledger or visit summary, its action and the fixed composer.
// Listen only at the breakpoint; the document keeps a single action and tab order.
const query = "(max-height: 919px)";

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const media = window.matchMedia(query);
  media.addEventListener?.("change", onChange);
  return () => media.removeEventListener?.("change", onChange);
}

const read = () => typeof window !== "undefined" && !!window.matchMedia?.(query).matches;

export function useShortCareViewport(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
