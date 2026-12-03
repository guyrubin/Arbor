/**
 * H29 — this phone's half of phone alerts (C2's helpers, rebuilt).
 *
 * The switch is Settings › On your phone (lib/phoneSettings `alerts.on`);
 * quiet hours are Gentle reminders' (growth/jitaiPrefs). This module only
 * does what the switch says, on this device:
 *  - `pushSupport()`   — can this device receive Arbor's alerts at all?
 *  - `registerPush()`  — ask the browser (only from a tap), get the FCM web
 *                        token through Arbor's own messaging worker, and tell
 *                        the server with the prefs the alerts need;
 *  - `refreshPush()`   — the same without ever prompting (permission already
 *                        granted): keeps the token, time zone and quiet hours fresh;
 *  - `unregisterPush()`— alerts off on this phone.
 *
 * The messaging worker (public/firebase-messaging-sw.js) is registered at its
 * OWN scope, so it never replaces the app's offline worker (sw.js at "/").
 *
 * Native shells: @capacitor/push-notifications is not a dependency yet, and a
 * WebView cannot hold a Web Push subscription, so inside the iOS/Android app
 * `pushSupport()` is "native-pending" and the Settings line says so plainly
 * (app/MOBILE.md › Phone alerts lists what the native side needs).
 *
 * LAZY: firebase/messaging is imported only inside register/refresh/unregister.
 * AADC: never auto-prompts, no streak or guilt words, no child data.
 */
import { trackPushPrompted, trackPushOutcome } from "./kpiEvents";
import { apiUrl, isNativePlatform } from "./runtime";
import { authHeaders, getAiLanguage } from "./api";
import { loadPrefs } from "../growth/jitaiPrefs";

/** The worker's own scope (the Firebase default, apart from the app's sw.js). */
export const PUSH_SW_URL = "/firebase-messaging-sw.js";
export const PUSH_SW_SCOPE = "/firebase-cloud-messaging-push-scope";

export type PushSupport = "ok" | "no-vapid" | "native-pending" | "unsupported";

export const pushCapable = (): boolean => Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY);

export function pushSupport(): PushSupport {
  if (isNativePlatform) return "native-pending";
  if (!pushCapable()) return "no-vapid";
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  return "ok";
}

const pad = (n: number) => String(Math.max(0, Math.min(23, Math.trunc(n)))).padStart(2, "0");

/** What the server needs to time alerts for this adult. */
export function pushPrefs() {
  const jitai = loadPrefs();
  let timeZone = "UTC";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch { /* keep UTC */ }
  return { timeZone, locale: getAiLanguage(), quietFrom: `${pad(jitai.quietStart)}:00`, quietTo: `${pad(jitai.quietEnd)}:00` };
}

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(apiUrl(`/api${path}`), { method, headers: await authHeaders(), ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}

export interface PushServerStatus {
  sender: "fcm" | "none";
  enabled: boolean;
  devices: number;
}

/** Does the server have a sender, and how many phones does this account have? */
export async function pushServerStatus(): Promise<PushServerStatus | null> {
  try {
    const res = await call("GET", "/push/status");
    if (!res.ok) return null;
    const j = (await res.json()) as PushServerStatus;
    return { sender: j.sender === "fcm" ? "fcm" : "none", enabled: !!j.enabled, devices: Number(j.devices) || 0 };
  } catch {
    return null;
  }
}

async function fcmToken(): Promise<string | null> {
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) return null;
  const { getMessaging, getToken } = await import("firebase/messaging");
  const { app } = await import("./firebase.js");
  if (!app) return null;
  const swReg = await navigator.serviceWorker.register(PUSH_SW_URL, { scope: PUSH_SW_SCOPE });
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: swReg });
  return token || null;
}

const LAST_TOKEN_KEY = "arbor.push.token";

async function sendToken(token: string): Promise<boolean> {
  const res = await call("POST", "/push/register", { token, platform: "web", prefs: pushPrefs() });
  if (res.ok) {
    try { localStorage.setItem(LAST_TOKEN_KEY, token); } catch { /* storage blocked */ }
  }
  return res.ok;
}

/** From a tap only: ask the browser, then register this phone. */
export async function registerPush(): Promise<"granted" | "denied" | "unavailable" | "no-vapid"> {
  const support = pushSupport();
  if (support === "no-vapid") return "no-vapid";
  if (support !== "ok") return "unavailable";
  // ENG-22: prompted is the denominator of the opt-in rate.
  trackPushPrompted();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    trackPushOutcome(false);
    return "denied";
  }
  trackPushOutcome(true);
  try {
    const token = await fcmToken();
    if (!token) return "unavailable";
    return (await sendToken(token)) ? "granted" : "unavailable";
  } catch {
    return "unavailable";
  }
}

/** Keep this phone's registration fresh. Never prompts: a no-op without permission. */
export async function refreshPush(): Promise<boolean> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return false;
  try {
    const token = await fcmToken();
    return token ? await sendToken(token) : false;
  } catch {
    return false;
  }
}

/** Alerts off on this phone: the server forgets this token, the browser drops it. */
export async function unregisterPush(): Promise<void> {
  let token: string | null = null;
  try { token = localStorage.getItem(LAST_TOKEN_KEY); } catch { /* storage blocked */ }
  if (!token && pushSupport() === "ok" && Notification.permission === "granted") {
    try { token = await fcmToken(); } catch { /* none */ }
  }
  // Only THIS phone: without its token there is nothing of this phone's to remove
  // (a DELETE without a token would turn alerts off on every phone).
  if (token) {
    try {
      await call("DELETE", "/push/register", { token });
    } catch { /* best-effort */ }
  }
  try { localStorage.removeItem(LAST_TOKEN_KEY); } catch { /* storage blocked */ }
  if (pushSupport() !== "ok") return;
  try {
    const { getMessaging, deleteToken } = await import("firebase/messaging");
    const { app } = await import("./firebase.js");
    if (app && (await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE))) await deleteToken(getMessaging(app));
  } catch { /* best-effort */ }
}
