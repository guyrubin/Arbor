import { Capacitor, registerPlugin } from "@capacitor/core";
import { isNativePlatform } from "./runtime";
import { parseQueuedAnswers, type PhoneSnapshot, type QueuedPhoneAnswer } from "./phoneSnapshot";

/**
 * H27/H28 — the bridge to Arbor's own native plugin, `ArborPhone`, that the
 * lock-screen bedtime card and the widgets read from.
 *
 *  - Android: app/android/app/src/main/java/com/arborparenting/app/phone/
 *    (ArborPhonePlugin, registered in MainActivity). The snapshot lives in the
 *    app's private SharedPreferences `arbor_phone`.
 *  - iOS: app/ios/ArborWidgets/ (ArborPhonePlugin.swift, added to the App
 *    target with the widget extension; app/MOBILE.md "Lock screen and
 *    widgets"). The snapshot lives in the App Group's UserDefaults.
 *
 * Bound by name, so this is inert on the web (no lock screen, no widget:
 * Web/PWA has none) and in a binary without the plugin. Every call is best
 * effort: a phone surface never breaks the app.
 *
 * The native store is a device copy of the active child's evening (the
 * registered sink `device:phoneSurfaces`); `clearPhoneSurfaces` empties it
 * and the child's erase calls it (lib/childData.ts).
 */
export const PHONE_PLUGIN = "ArborPhone";

interface ArborPhonePlugin {
  /** Store the snapshot, refresh the widgets, post / update / end the Tonight card. */
  setSnapshot(options: { json: string }): Promise<void>;
  /** Remove the snapshot and the queued answers; widgets show their "off" line; the Tonight card ends. */
  clear(): Promise<void>;
  /** The answers tapped outside the app since the last call (and remove them from the queue). */
  takeAnswers(): Promise<{ answers: unknown[] }>;
  /** Ask for the notification permission the Tonight card needs (Android 13+, iOS Live Activities settings). */
  requestPermission(): Promise<{ granted: boolean }>;
}

let plugin: ArborPhonePlugin | null = null;
const native = (): ArborPhonePlugin => (plugin ??= registerPlugin<ArborPhonePlugin>(PHONE_PLUGIN));

/** True only in a native shell whose binary ships the ArborPhone plugin. */
export function phoneSurfacesAvailable(): boolean {
  try {
    return isNativePlatform && Capacitor.isPluginAvailable(PHONE_PLUGIN);
  } catch {
    return false;
  }
}

export async function writePhoneSnapshot(snapshot: PhoneSnapshot): Promise<boolean> {
  if (!phoneSurfacesAvailable()) return false;
  try {
    await native().setSnapshot({ json: JSON.stringify(snapshot) });
    return true;
  } catch {
    return false;
  }
}

/**
 * Empty the native store (snapshot and queued answers) and end both surfaces.
 * Never throws. Resolves false only when a native store exists and could not
 * be cleared, so the erase receipt does not claim a clear it did not make.
 */
export async function clearPhoneSurfaces(): Promise<boolean> {
  if (!phoneSurfacesAvailable()) return true;
  try {
    await native().clear();
    return true;
  } catch {
    return false;
  }
}

export async function takePhoneAnswers(): Promise<QueuedPhoneAnswer[]> {
  if (!phoneSurfacesAvailable()) return [];
  try {
    const { answers } = await native().takeAnswers();
    return parseQueuedAnswers(answers);
  } catch {
    return [];
  }
}

export async function requestPhoneSurfacePermission(): Promise<boolean> {
  if (!phoneSurfacesAvailable()) return false;
  try {
    return (await native().requestPermission()).granted;
  } catch {
    return false;
  }
}
