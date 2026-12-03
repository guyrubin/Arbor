/**
 * H04 — Now by the hour. ON everywhere, production included (Arbor 2.0
 * Release 1, 2 Dec 2026; G-HE lifted for Release 2). A device opts in with
 * `arbor.flags.nowByHour` = "1" and out with "0" (the familyWaySync pattern);
 * off brings back the v10.1 Now (the fixed lead order and the Right now line).
 * An account-level UI flag, not child data (lib/childDataSinks ACCOUNT_DEVICE_KEYS).
 */
export const NOW_BY_HOUR_FLAG = "arbor.flags.nowByHour";

type StorageLike = { getItem(key: string): string | null } | null | undefined;

function devDefault(): boolean {
  return true;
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
