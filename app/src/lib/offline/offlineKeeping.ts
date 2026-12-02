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

/**
 * Keep the worker in step with the setting: now, whenever a worker takes
 * control (a first visit, a new release), and whenever the setting changes.
 * Returns the cleanup.
 */
export function syncOfflineKeeping(uid: string | null): () => void {
  setOfflineKeepingAccount(uid);
  const tell = () => { tellWorkerOfflinePlaces(offlineKeepingOn(uid)); };
  tell();
  const sw = (globalThis.navigator as Navigator | undefined)?.serviceWorker;
  sw?.addEventListener?.("controllerchange", tell);
  const unsub = subscribePhoneSettings(tell);
  return () => {
    sw?.removeEventListener?.("controllerchange", tell);
    unsub();
  };
}
