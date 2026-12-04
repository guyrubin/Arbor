/** One reader for the device switches the kid Studio keeps in browser storage (KS3-I C2, DUP-05).
 *  A switch is `localStorage[key]`, set once from the page query (`?<param>=1` or `?<param>=0`,
 *  any other value is ignored) and read once per page, so a tile and the game it opens always
 *  agree. A default-on switch is on unless the device stored "0"; a default-off switch is on only
 *  when the device stored "1". Without browser storage (the node test runner) or when storage
 *  refuses, every switch is off, so tests keep their own path. */
export interface DeviceFlag {
  /** The switch for this page load. */
  on(): boolean;
  /** Forget the page's answer, so the next on() reads storage and the query again. */
  resetForTests(): void;
}

export function deviceFlag(key: string, param: string, defaultOn: boolean): DeviceFlag {
  let cached: boolean | null = null;
  const read = (): boolean => {
    try {
      if (typeof localStorage === "undefined") return false;
      const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get(param);
      if (asked === "1" || asked === "0") localStorage.setItem(key, asked);
      const stored = localStorage.getItem(key);
      return defaultOn ? stored !== "0" : stored === "1";
    } catch {
      return false;
    }
  };
  return {
    on: () => (cached ??= read()),
    resetForTests: () => { cached = null; },
  };
}
