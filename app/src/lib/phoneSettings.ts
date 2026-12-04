/**
 * H32 — Settings › On your phone: the ONE store and API for every phone switch.
 *
 * Every switch Release 3 adds for the phone lives once, in Settings › On your
 * phone (components/layout/PhoneSettingsSection.tsx). Every other module —
 * push alerts (H29), the lock-screen bedtime card (H27), widgets (H28), share
 * to Arbor (H26), the voice assistant (H30), offline (H31), read-aloud voice
 * and translation — READS them here and never keeps a switch of its own.
 *
 * Storage: localStorage `arbor.phone`, a map uid → settings, so one account's
 * choices never answer for another account signed in later on the same
 * device ("per account and device"). Before sign-in the anonymous slot `_`
 * applies. The key is registered in lib/childDataSinks ACCOUNT_DEVICE_KEYS:
 * it holds preferences only, never a child's id, name or content; account
 * deletion's `arbor*` sweep removes it.
 *
 * D2 (1 Dec): the lock-screen card and widgets are OFF by default and show no
 * child's name unless the parent chose it (`showChildName`, default false).
 * Health, watch and car listening are not stored: they are honest "not on this phone yet"
 * states (phoneCapabilityStatus) until a native integration exists.
 *
 * Pure apart from localStorage and a window event; no Firebase, no React
 * (the hook lives in lib/usePhoneSettings.ts).
 */

import { loadPrefs, type JitaiPrefs } from "../growth/jitaiPrefs";
import { ARBOR_VOICES, DEFAULT_ARBOR_VOICE, isArborVoice, type ArborVoice } from "./arborVoices.js";

export const PHONE_SETTINGS_KEY = "arbor.phone";
/** Same-tab change event (the `storage` event covers other tabs). */
export const PHONE_SETTINGS_EVENT = "arbor:phone-settings";
const ANON = "_";

/* ── Voice (B-PROV-05 → H32) ────────────────────────────────────────────── */

/** The choosable voices live in lib/arborVoices.ts (shared with the server);
 *  these are the names the other streams import from here. */
export const PHONE_VOICES = ARBOR_VOICES;
export type PhoneVoice = ArborVoice;
export const DEFAULT_PHONE_VOICE: PhoneVoice = DEFAULT_ARBOR_VOICE;
export const isPhoneVoice = isArborVoice;

/* ── The settings ───────────────────────────────────────────────────────── */

export type CalendarKind = "familyPlan" | "care" | "routines";

export interface PhoneSettings {
  /** Arbor's read-aloud voice for this account on this device. */
  voice: PhoneVoice;
  /** Translation: text shared or pasted in another language is shown in the
   *  app language beside the original (the original is always kept). */
  translation: boolean;
  /** Calendar subscription (CAP-Device 3): which kinds go to the family's
   *  own calendar, and whether titles may carry the child's name. Routines
   *  stay off by default; no name unless chosen. */
  calendar: { kinds: Record<CalendarKind, boolean>; showChildName: boolean };
  /** H29 phone alerts: family-plan asks and reminders as push, at most two
   *  name-free a day. Quiet hours are NOT stored here: they are the Gentle
   *  reminders' quiet hours (growth/jitaiPrefs, one home), read by inQuietHours. */
  alerts: { on: boolean };
  /** H27 lock-screen bedtime card (Live Activity / ongoing notification),
   *  19:30–21:00. D2: off by default, no child's name unless chosen. */
  lockScreen: { on: boolean; showChildName: boolean };
  /** H28 widgets: tonight's one-tap question and the newest leaf. D2 rule. */
  widgets: { on: boolean; showChildName: boolean };
  /** H26 "Keep to Arbor" from the share sheet. */
  share: { on: boolean };
  /** H30 "Keep in Arbor" through Siri / Google Assistant (adult voice). */
  voiceAssistant: { on: boolean };
  /** H31 tonight with no signal: cache Now, the story and the portrait. */
  offline: { on: boolean };
}

/** Defaults. D2 surfaces (lockScreen, widgets) are off; names are off. */
export const DEFAULT_PHONE_SETTINGS: Readonly<PhoneSettings> = Object.freeze({
  voice: DEFAULT_PHONE_VOICE,
  translation: false,
  calendar: { kinds: { familyPlan: true, care: true, routines: false }, showChildName: false },
  alerts: { on: true },
  lockScreen: { on: false, showChildName: false },
  widgets: { on: false, showChildName: false },
  share: { on: true },
  voiceAssistant: { on: true },
  offline: { on: true },
});

export type PhoneSettingKey = keyof PhoneSettings;

/* ── Health and watch: honest states ────────────────────────────────────── */

/** "car": read-aloud and stories as a CarPlay / Android Auto audio source (H32). */
export type PhoneCapability = "health" | "watch" | "car";
/** "not-yet": nothing on this phone reads or writes it yet (the row says so
 *  plainly, with no switch). Change to "available" only with a native
 *  integration behind it. */
export function phoneCapabilityStatus(_cap: PhoneCapability): "not-yet" {
  return "not-yet";
}

/* ── Account binding ────────────────────────────────────────────────────── */

let boundUid: string | null = null;

/** Bind the signed-in account (null on sign-out). AuthContext calls this; a
 *  getter without an explicit uid reads the bound account's settings. */
export function bindPhoneSettingsAccount(uid: string | null): void {
  if (boundUid === uid) return;
  boundUid = uid;
  emit();
}
export const phoneSettingsAccount = (): string | null => boundUid;

/* ── Read / write ───────────────────────────────────────────────────────── */

type StorageLike = Pick<Storage, "getItem" | "setItem">;
const store = (s?: StorageLike | null): StorageLike | null => {
  if (s !== undefined) return s;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Coerce anything stored into a full, valid PhoneSettings (unknown fields
 *  dropped, bad values fall back to the default). */
export function normalizePhoneSettings(raw: unknown): PhoneSettings {
  const r = obj(raw);
  const d = DEFAULT_PHONE_SETTINGS;
  const cal = obj(r.calendar);
  const kinds = obj(cal.kinds);
  const al = obj(r.alerts);
  const ls = obj(r.lockScreen);
  const wd = obj(r.widgets);
  return {
    voice: isPhoneVoice(r.voice) ? r.voice : d.voice,
    translation: bool(r.translation, d.translation),
    calendar: {
      kinds: {
        familyPlan: bool(kinds.familyPlan, d.calendar.kinds.familyPlan),
        care: bool(kinds.care, d.calendar.kinds.care),
        routines: bool(kinds.routines, d.calendar.kinds.routines),
      },
      showChildName: bool(cal.showChildName, d.calendar.showChildName),
    },
    alerts: { on: bool(al.on, d.alerts.on) },
    lockScreen: { on: bool(ls.on, d.lockScreen.on), showChildName: bool(ls.showChildName, d.lockScreen.showChildName) },
    widgets: { on: bool(wd.on, d.widgets.on), showChildName: bool(wd.showChildName, d.widgets.showChildName) },
    share: { on: bool(obj(r.share).on, d.share.on) },
    voiceAssistant: { on: bool(obj(r.voiceAssistant).on, d.voiceAssistant.on) },
    offline: { on: bool(obj(r.offline).on, d.offline.on) },
  };
}

function readAll(s: StorageLike | null): Record<string, unknown> {
  if (!s) return {};
  try {
    return obj(JSON.parse(s.getItem(PHONE_SETTINGS_KEY) ?? "{}"));
  } catch {
    return {};
  }
}

const slot = (uid: string | null | undefined) => (uid === undefined ? boundUid : uid) ?? ANON;

/** Every phone setting for `uid` (default: the bound account) on this device. */
export function getPhoneSettings(uid?: string | null, storage?: StorageLike | null): PhoneSettings {
  return normalizePhoneSettings(readAll(store(storage))[slot(uid)]);
}

/** One setting. */
export function getPhoneSetting<K extends PhoneSettingKey>(key: K, uid?: string | null, storage?: StorageLike | null): PhoneSettings[K] {
  return getPhoneSettings(uid, storage)[key];
}

/** Set one setting (whole value for that key; nested objects are merged one
 *  level deep, so `setPhoneSetting("lockScreen", { on: true })` keeps
 *  showChildName). Returns false when the device could not store it. */
export function setPhoneSetting<K extends PhoneSettingKey>(
  key: K,
  value: PhoneSettings[K] extends object ? Partial<PhoneSettings[K]> : PhoneSettings[K],
  uid?: string | null,
  storage?: StorageLike | null,
): boolean {
  const s = store(storage);
  if (!s) return false;
  const all = readAll(s);
  const id = slot(uid);
  const cur = normalizePhoneSettings(all[id]);
  const prev = cur[key] as unknown;
  const nextVal =
    prev && typeof prev === "object" && value && typeof value === "object"
      ? key === "calendar"
        ? { ...(prev as object), ...(value as object), kinds: { ...(prev as PhoneSettings["calendar"]).kinds, ...obj((value as { kinds?: unknown }).kinds) } }
        : { ...(prev as object), ...(value as object) }
      : value;
  all[id] = normalizePhoneSettings({ ...cur, [key]: nextVal });
  try {
    s.setItem(PHONE_SETTINGS_KEY, JSON.stringify(all));
  } catch {
    return false;
  }
  emit();
  return true;
}

/** Back to the defaults for this account on this device. */
export function resetPhoneSettings(uid?: string | null, storage?: StorageLike | null): void {
  const s = store(storage);
  if (!s) return;
  const all = readAll(s);
  delete all[slot(uid)];
  try {
    s.setItem(PHONE_SETTINGS_KEY, JSON.stringify(all));
  } catch {
    return;
  }
  emit();
}

/* ── Subscribe ──────────────────────────────────────────────────────────── */

const listeners = new Set<() => void>();
let windowBound = false;

function emit(): void {
  for (const fn of [...listeners]) fn();
}

function bindWindow(): void {
  if (windowBound || typeof window === "undefined") return;
  windowBound = true;
  window.addEventListener("storage", (e) => {
    if (e.key === null || e.key === PHONE_SETTINGS_KEY) emit();
  });
}

/** Called on any change (this tab, another tab, or an account switch). */
export function subscribePhoneSettings(onChange: () => void): () => void {
  bindWindow();
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/* ── Derived reads the other streams use ────────────────────────────────── */

/** True when `at` (local time) falls inside the parent's quiet hours: the
 *  Gentle reminders' quiet hours (growth/jitaiPrefs quietStart/quietEnd, whole
 *  local hours, wrapping midnight), the one home for them. */
export function inQuietHours(at: Date, prefs: Pick<JitaiPrefs, "quietStart" | "quietEnd"> = loadPrefs()): boolean {
  const h = at.getHours();
  const { quietStart: from, quietEnd: to } = prefs;
  if (from === to) return false;
  return from < to ? h >= from && h < to : h >= from || h < to;
}

/** The name a phone surface (lock screen, widget, calendar title) may show:
 *  the child's name only when the parent chose it, else a neutral label. */
export function phoneSurfaceName(surface: "lockScreen" | "widgets" | "calendar", childName: string, neutral: string, s: PhoneSettings = getPhoneSettings()): string {
  return s[surface].showChildName && childName.trim() ? childName : neutral;
}

/** The plain-JSON snapshot handed to the native shells (widgets, Live
 *  Activity, App Intents) through the Capacitor bridge. Never carries a
 *  child's name: the caller adds one only through phoneSurfaceName. */
export function phoneSettingsNativeSnapshot(s: PhoneSettings = getPhoneSettings()): PhoneSettings {
  return JSON.parse(JSON.stringify(s)) as PhoneSettings;
}
