/**
 * H31 (Arbor 2.0 R3, CAP-Device "Tonight still works") — the page side of
 * keeping Arbor on this phone for no signal.
 *
 * The service worker (public/sw.js) precaches the app shell on install. The
 * OFFLINE PLACES (Now, the week, Family week, For you › Your playbook, the
 * Care visit sheet, the portrait, routines, Safety, the kid studio and reader)
 * are kept while Settings › On your phone › offline is on (H32, default on).
 * The worker cannot read localStorage, so the page tells it: on → warm the
 * places; off → let go of them and of the kid art and narration.
 *
 * Device-local only: the message carries a boolean, never a child's data.
 */
import { getPhoneSetting, subscribePhoneSettings } from "./phoneSettingsShim";

let account: string | null = null;

/** The signed-in account whose phone settings apply (OfflineKeeper sets it). */
export function setOfflineKeepingAccount(uid: string | null): void {
  account = uid;
}

/** Is keeping things for offline on for this account on this phone? */
export function offlineKeepingOn(uid: string | null = account): boolean {
  return getPhoneSetting("offline", uid).on;
}

type WorkerLike = { postMessage: (msg: unknown) => void };

/** Tell the active worker (no-op without one). */
export function tellWorkerOfflinePlaces(on: boolean, worker?: WorkerLike | null): boolean {
  try {
    const target = worker !== undefined ? worker : (globalThis.navigator as Navigator | undefined)?.serviceWorker?.controller;
    if (!target) return false;
    target.postMessage({ type: "offline-places", on });
    return true;
  } catch {
    return false;
  }
}

/** The phone asked to save data (Data Saver / Low Data Mode): keep nothing extra. */
export function saveDataOn(nav: unknown = globalThis.navigator): boolean {
  try {
    return (nav as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData === true;
  } catch {
    return false;
  }
}

type IdleScheduler = (run: () => void) => () => void;

/** After the page has loaded and gone idle: warming the places (several MB)
 *  must never compete with the first paint or the first route's chunks. */
export const afterLoadAndIdle: IdleScheduler = (run) => {
  if (typeof window === "undefined") return () => {};
  let cancelled = false;
  let idleId: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const idle = () => {
    if (cancelled) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (typeof w.requestIdleCallback === "function") idleId = w.requestIdleCallback(() => { if (!cancelled) run(); }, { timeout: 10_000 });
    else timer = setTimeout(() => { if (!cancelled) run(); }, 3_000);
  };
  const loaded = typeof document === "undefined" || document.readyState === "complete";
  if (loaded) idle();
  else window.addEventListener("load", idle, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", idle);
    if (idleId !== undefined) (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleId);
    if (timer !== undefined) clearTimeout(timer);
  };
};

/**
 * Keep the worker in step with the setting: on load, whenever a worker takes
 * control (a first visit, a new release), and whenever the setting changes.
 * "Off" is told at once; "on" (a download) waits until the page has loaded
 * and is idle, and is not sent while the phone asks to save data.
 * Returns the cleanup.
 */
export function syncOfflineKeeping(uid: string | null, schedule: IdleScheduler = afterLoadAndIdle): () => void {
  setOfflineKeepingAccount(uid);
  let cancelPending: (() => void) | null = null;
  const tell = () => {
    cancelPending?.();
    cancelPending = null;
    if (!offlineKeepingOn(uid)) { tellWorkerOfflinePlaces(false); return; }
    cancelPending = schedule(() => {
      cancelPending = null;
      if (offlineKeepingOn(uid) && !saveDataOn()) tellWorkerOfflinePlaces(true);
    });
  };
  tell();
  const sw = (globalThis.navigator as Navigator | undefined)?.serviceWorker;
  sw?.addEventListener?.("controllerchange", tell);
  const unsub = subscribePhoneSettings(tell);
  return () => {
    cancelPending?.();
    sw?.removeEventListener?.("controllerchange", tell);
    unsub();
  };
}
