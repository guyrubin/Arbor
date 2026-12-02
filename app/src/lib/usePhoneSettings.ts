import { useSyncExternalStore } from "react";
import { getPhoneSettings, subscribePhoneSettings, type PhoneSettings } from "./phoneSettings";

/**
 * H32 — React read of lib/phoneSettings.ts for the bound account. The
 * snapshot is cached by its JSON so useSyncExternalStore sees a stable object
 * until something actually changes.
 */
let cacheKey = "";
let cacheVal: PhoneSettings | null = null;

function snapshot(): PhoneSettings {
  const next = getPhoneSettings();
  const key = JSON.stringify(next);
  if (key !== cacheKey || !cacheVal) {
    cacheKey = key;
    cacheVal = next;
  }
  return cacheVal;
}

export function usePhoneSettings(): PhoneSettings {
  return useSyncExternalStore(subscribePhoneSettings, snapshot, snapshot);
}
