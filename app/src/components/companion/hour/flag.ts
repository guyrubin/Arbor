/**
 * H04 — Now by the hour. Gated by G-HE (spec: Gated): every new Hebrew string
 * but the board's own is a draft, and the RTL mirror at 390/1440 is unreviewed,
 * Arbor 2.0 Release 1 (2 Dec 2026, integration): ON everywhere, production
 * included, like the rest of the shell it sits in; G-HE runs as a post-release
 * review of the live strings (the shell's and the Line's are drafts too). A device
 * opts in with `arbor.flags.nowByHour` = "1" and out with "0" (the
 * familyWaySync pattern); off brings back the v10.1 Now (the fixed lead order
 * and the Right now line). The production default flips in one commit once
 * G-HE signs off. An account-level UI flag, not child data
 * (lib/childDataSinks ACCOUNT_DEVICE_KEYS).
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
