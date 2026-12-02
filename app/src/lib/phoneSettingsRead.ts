/**
 * H27/H28 — a NARROW read of Settings › On your phone (H32) for the
 * lock-screen card and the widgets, until lib/phoneSettings.ts (built by the
 * settings stream, H32) is on this branch.
 *
 * Integrator: when lib/phoneSettings.ts lands, point the imports of this file
 * (lib/phoneSnapshot.ts, components/companion/hour/usePhoneSurfaces.ts) at
 * "./phoneSettings" (same names, same signatures) and delete this file. It
 * reads the SAME device key and shape (`arbor.phone`: uid → settings), so the
 * two agree while both exist. Nothing here writes: every phone switch lives
 * once, in Settings › On your phone.
 *
 * D2 (1 Dec): both surfaces are off by default and show no child's name
 * unless the parent chose it.
 */

export const PHONE_SETTINGS_KEY = "arbor.phone";
/** Same-tab change event the settings module emits (the `storage` event covers other tabs). */
export const PHONE_SETTINGS_EVENT = "arbor:phone-settings";
const ANON = "_";

/** The two switches H27 and H28 read (a subset of H32's PhoneSettings). */
export interface PhoneSettings {
  /** H27 lock-screen bedtime card, 19:30–21:00. */
  lockScreen: { on: boolean; showChildName: boolean };
  /** H28 widgets: tonight's one-tap question and the newest leaf. */
  widgets: { on: boolean; showChildName: boolean };
}

export const DEFAULT_PHONE_SETTINGS: Readonly<PhoneSettings> = Object.freeze({
  lockScreen: { on: false, showChildName: false },
  widgets: { on: false, showChildName: false },
});

type StorageLike = Pick<Storage, "getItem">;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

function deviceStore(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The account's lock-screen and widget switches on this device (defaults: off, no name). */
export function getPhoneSettings(uid?: string | null, storage: StorageLike | null = deviceStore()): PhoneSettings {
  let all: Record<string, unknown> = {};
  try {
    all = obj(JSON.parse(storage?.getItem(PHONE_SETTINGS_KEY) ?? "{}"));
  } catch {
    all = {};
  }
  const mine = obj(all[uid ?? ANON]);
  const ls = obj(mine.lockScreen);
  const wd = obj(mine.widgets);
  const d = DEFAULT_PHONE_SETTINGS;
  return {
    lockScreen: { on: bool(ls.on, d.lockScreen.on), showChildName: bool(ls.showChildName, d.lockScreen.showChildName) },
    widgets: { on: bool(wd.on, d.widgets.on), showChildName: bool(wd.showChildName, d.widgets.showChildName) },
  };
}

/** Called on any change (this tab or another). */
export function subscribePhoneSettings(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === PHONE_SETTINGS_KEY) onChange(); };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PHONE_SETTINGS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PHONE_SETTINGS_EVENT, onChange);
  };
}

/** The name a phone surface may show: the child's name only when the parent chose it, else the neutral label. */
export function phoneSurfaceName(surface: "lockScreen" | "widgets", childName: string, neutral: string, s: PhoneSettings): string {
  return s[surface].showChildName && childName.trim() ? childName : neutral;
}
