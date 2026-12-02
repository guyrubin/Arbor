/**
 * H31 — a NARROW stand-in for lib/phoneSettings.ts (H32, the settings stream),
 * which is not on this branch yet. Same names and storage as the published API
 * (specs/r3-phoneSettings-api.md): localStorage `arbor.phone` =
 * `{ [uid | "_"]: PhoneSettings }`, `offline.on` defaulting to true.
 *
 * INTEGRATOR: once lib/phoneSettings.ts is merged, delete this file and import
 * `getPhoneSetting` / `subscribePhoneSettings` from "../phoneSettings" in
 * lib/offline/offlineKeeping.ts (the only importer).
 */
export const PHONE_SETTINGS_KEY = "arbor.phone";
export const PHONE_SETTINGS_EVENT = "arbor:phone-settings";

type OfflineSlice = { offline: { on: boolean } };
type StorageLike = Pick<Storage, "getItem">;

const store = (s?: StorageLike | null): StorageLike | null => {
  if (s !== undefined) return s;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function getPhoneSetting(key: "offline", uid?: string | null, storage?: StorageLike | null): OfflineSlice["offline"] {
  const fallback = { on: true };
  try {
    const raw = store(storage)?.getItem(PHONE_SETTINGS_KEY);
    if (!raw) return fallback;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const entry = map && typeof map === "object" ? (map[uid || "_"] as Record<string, unknown> | undefined) : undefined;
    const slice = entry && typeof entry === "object" ? (entry[key] as Record<string, unknown> | undefined) : undefined;
    return { on: typeof slice?.on === "boolean" ? slice.on : true };
  } catch {
    return fallback;
  }
}

export function subscribePhoneSettings(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === PHONE_SETTINGS_KEY) onChange(); };
  window.addEventListener(PHONE_SETTINGS_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PHONE_SETTINGS_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
