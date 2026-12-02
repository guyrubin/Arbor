/**
 * H04 — Now by the hour. Gated by G-HE (spec: Gated): every new Hebrew string
 * but the board's own is a draft, and the RTL mirror at 390/1440 is unreviewed,
 * so the default is ON in dev and the rendered sweep (the dev server,
 * `import.meta.env.DEV`; vitest too) and OFF in production builds. A device
 * opts in with `arbor.flags.nowByHour` = "1" and out with "0" (the
 * familyWaySync pattern); off brings back the v10.1 Now (the fixed lead order
 * and the Right now line). The production default flips in one commit once
 * G-HE signs off. An account-level UI flag, not child data
 * (lib/childDataSinks ACCOUNT_DEVICE_KEYS).
 */
export const NOW_BY_HOUR_FLAG = "arbor.flags.nowByHour";

type StorageLike = { getItem(key: string): string | null } | null | undefined;

function devDefault(): boolean {
  try {
    return !!import.meta.env?.DEV;
  } catch {
    return false;
  }
}

export function nowByHourOn(storage?: StorageLike, dev: boolean = devDefault()): boolean {
  try {
    const store = storage === undefined ? (typeof localStorage === "undefined" ? null : localStorage) : storage;
    const v = store?.getItem(NOW_BY_HOUR_FLAG);
    if (v === "1") return true;
    if (v === "0") return false;
    return dev;
  } catch {
    return dev;
  }
}
