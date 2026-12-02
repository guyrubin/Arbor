/**
 * H04 — Now by the hour. ON by default (Arbor 2.0 Release 1); a device opts
 * out with `arbor.flags.nowByHour` = "0" (the familyWaySync pattern), which
 * brings back the v10.1 Now (the fixed lead order and the Right now line).
 * An account-level UI flag, not child data (lib/childDataSinks ACCOUNT_DEVICE_KEYS).
 */
export const NOW_BY_HOUR_FLAG = "arbor.flags.nowByHour";

type StorageLike = { getItem(key: string): string | null } | null | undefined;

export function nowByHourOn(storage?: StorageLike): boolean {
  try {
    const store = storage === undefined ? (typeof localStorage === "undefined" ? null : localStorage) : storage;
    return store?.getItem(NOW_BY_HOUR_FLAG) !== "0";
  } catch {
    return true;
  }
}
