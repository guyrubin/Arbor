/**
 * H29 — the account's phone-alert record: which phones may get Arbor's
 * family-plan asks and reminders, and what the job has already sent.
 *
 * ONE ACCOUNT-LEVEL RECORD per adult, `pushTokenIndex/{uid}`:
 *   devices   — up to five phones/browsers: the FCM registration token (raw:
 *               without it nothing can be delivered; C2 stored only a hash and
 *               so could never send), platform, when added and last seen;
 *   timeZone, locale, quietFrom, quietTo — from the phone (Settings › On your
 *               phone), so "19:00 the evening before" and quiet hours are the
 *               adult's own;
 *   sent      — hashed alert ids already handled (no path to a child), 3 days;
 *   sentCount — alerts sent per local day (the two-a-day cap), 3 days.
 * Plus `pushTokens/{sha256(token)}` → { uid }: one phone belongs to one
 * account, so signing in as someone else on the same phone moves it.
 *
 * Nothing about a child is stored here. Both collections are server-only
 * (firestore.rules has no match for them: clients are denied), carried in the
 * data export as `serverData.phoneAlerts` (tokens masked) and removed by
 * account deletion (accountDeletion `pushTokens` class) and, per phone, by
 * turning alerts off.
 */

import { createHash } from "crypto";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { DEFAULT_QUIET_FROM, DEFAULT_QUIET_TO, isHhmm, isTimeZone, type PhoneAlertLocale, type PhoneAlertRecipient } from "../lib/phoneAlerts.js";

export type PushPlatform = "web" | "ios" | "android";
export const PUSH_PLATFORMS: readonly PushPlatform[] = ["web", "ios", "android"];
export const MAX_PUSH_DEVICES = 5;
const KEEP_MS = 3 * 86_400_000;
export const PUSH_INDEX_COLLECTION = "pushTokenIndex";
export const PUSH_TOKEN_COLLECTION = "pushTokens";

export interface PushDevice {
  id: string;
  token: string;
  platform: PushPlatform;
  addedAt: string;
  seenAt: string;
}

export interface PushPrefs {
  timeZone: string;
  locale: PhoneAlertLocale;
  quietFrom: string;
  quietTo: string;
}

export interface PhoneAlertRecord extends PhoneAlertRecipient {
  devices: PushDevice[];
  updatedAt: string;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const deviceId = (token: string) => sha256(token).slice(0, 16);
/** The sent log key for an alert id: no child path is kept. */
export const alertKey = (id: string) => sha256(id).slice(0, 24);

export const DEFAULT_PUSH_PREFS: PushPrefs = { timeZone: "UTC", locale: "en", quietFrom: DEFAULT_QUIET_FROM, quietTo: DEFAULT_QUIET_TO };

/** Coerce request input into valid prefs (unknown → the previous value or the default). */
export function cleanPrefs(raw: unknown, prev: PushPrefs = DEFAULT_PUSH_PREFS): PushPrefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    timeZone: isTimeZone(r.timeZone) ? r.timeZone : prev.timeZone,
    locale: r.locale === "he" ? "he" : r.locale === "en" ? "en" : prev.locale,
    quietFrom: isHhmm(r.quietFrom) ? r.quietFrom : prev.quietFrom,
    quietTo: isHhmm(r.quietTo) ? r.quietTo : prev.quietTo,
  };
}

export const isPushPlatform = (v: unknown): v is PushPlatform => typeof v === "string" && (PUSH_PLATFORMS as readonly string[]).includes(v);
/** FCM registration tokens are long opaque strings; reject anything else. */
export const isPushToken = (v: unknown): v is string => typeof v === "string" && v.length >= 20 && v.length <= 4096 && /^[\w:.\-]+$/.test(v);

function normalizeRecord(uid: string, raw: unknown): PhoneAlertRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prefs = cleanPrefs(r);
  const devices = Array.isArray(r.devices)
    ? (r.devices as unknown[]).filter((d): d is PushDevice => !!d && typeof d === "object" && isPushToken((d as PushDevice).token) && isPushPlatform((d as PushDevice).platform))
    : [];
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const sent: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(r.sent))) if (typeof v === "string") sent[k] = v;
  const sentCount: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(r.sentCount))) if (typeof v === "number" && v >= 0) sentCount[k] = v;
  return { uid, ...prefs, devices, sent, sentCount, updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date(0).toISOString() };
}

/** Apply a registration to a record (pure: shared by both stores and the tests). */
export function withDevice(prev: PhoneAlertRecord | null, uid: string, token: string, platform: PushPlatform, prefsIn: unknown, nowIso: string): PhoneAlertRecord {
  const base: PhoneAlertRecord = prev ?? { uid, ...DEFAULT_PUSH_PREFS, devices: [], sent: {}, sentCount: {}, updatedAt: nowIso };
  const prefs = cleanPrefs(prefsIn, base);
  const id = deviceId(token);
  const existing = base.devices.find((d) => d.id === id);
  const others = base.devices.filter((d) => d.id !== id);
  const device: PushDevice = { id, token, platform, addedAt: existing?.addedAt ?? nowIso, seenAt: nowIso };
  const devices = [device, ...others.sort((a, b) => b.seenAt.localeCompare(a.seenAt))].slice(0, MAX_PUSH_DEVICES);
  return { ...base, ...prefs, devices, updatedAt: nowIso };
}

/** Record what a job run handled, and prune the log (pure). */
export function withSent(rec: PhoneAlertRecord, keys: readonly string[], day: string, sentNow: number, nowMs: number): PhoneAlertRecord {
  const nowIso = new Date(nowMs).toISOString();
  const sent: Record<string, string> = {};
  for (const [k, at] of Object.entries(rec.sent)) if (nowMs - Date.parse(at) < KEEP_MS) sent[k] = at;
  for (const k of keys) sent[k] = nowIso;
  const sentCount: Record<string, number> = {};
  const oldest = new Date(nowMs - KEEP_MS).toISOString().slice(0, 10);
  for (const [d, n] of Object.entries(rec.sentCount)) if (d >= oldest) sentCount[d] = n;
  if (sentNow > 0) sentCount[day] = (sentCount[day] ?? 0) + sentNow;
  return { ...rec, sent, sentCount, updatedAt: nowIso };
}

/** The Art. 15/20 view: everything kept, the tokens masked to their last six characters. */
export function phoneAlertsExport(rec: PhoneAlertRecord | null) {
  if (!rec) return null;
  return {
    timeZone: rec.timeZone,
    locale: rec.locale,
    quietFrom: rec.quietFrom,
    quietTo: rec.quietTo,
    devices: rec.devices.map((d) => ({ platform: d.platform, addedAt: d.addedAt, seenAt: d.seenAt, token: `…${d.token.slice(-6)}` })),
    alertsSentByDay: rec.sentCount,
    alertsHandled: Object.keys(rec.sent).length,
    updatedAt: rec.updatedAt,
  };
}

export interface PushTokenStore {
  /** Add or refresh this phone for `uid` (and take it from any other account). */
  register(uid: string, token: string, platform: PushPlatform, prefs: unknown): Promise<PhoneAlertRecord>;
  /** Update quiet hours / time zone / language. False when the account has no record. */
  setPrefs(uid: string, prefs: unknown): Promise<boolean>;
  /** Alerts off on one phone. */
  removeDevice(uid: string, token: string): Promise<void>;
  /** The whole record (account deletion, or Off with no token). */
  remove(uid: string): Promise<void>;
  get(uid: string): Promise<PhoneAlertRecord | null>;
  /** Accounts with at least one phone (the job's recipients). */
  list(limit: number): Promise<PhoneAlertRecord[]>;
  markSent(uid: string, keys: readonly string[], day: string, sentNow: number, nowMs: number): Promise<void>;
  /** FCM said these tokens are dead. */
  dropTokens(uid: string, tokens: readonly string[]): Promise<void>;
}

// -- Local (dev/test) --------------------------------------------------------

export class LocalPushTokenStore implements PushTokenStore {
  private records = new Map<string, PhoneAlertRecord>();
  private owners = new Map<string, string>();

  async register(uid: string, token: string, platform: PushPlatform, prefs: unknown) {
    const hash = sha256(token);
    const prevOwner = this.owners.get(hash);
    if (prevOwner && prevOwner !== uid) await this.removeDevice(prevOwner, token);
    const rec = withDevice(this.records.get(uid) ?? null, uid, token, platform, prefs, new Date().toISOString());
    this.records.set(uid, rec);
    this.owners.set(hash, uid);
    return rec;
  }
  async setPrefs(uid: string, prefs: unknown) {
    const rec = this.records.get(uid);
    if (!rec) return false;
    this.records.set(uid, { ...rec, ...cleanPrefs(prefs, rec), updatedAt: new Date().toISOString() });
    return true;
  }
  async removeDevice(uid: string, token: string) {
    const rec = this.records.get(uid);
    this.owners.delete(sha256(token));
    if (!rec) return;
    const devices = rec.devices.filter((d) => d.id !== deviceId(token));
    if (devices.length === 0) this.records.delete(uid);
    else this.records.set(uid, { ...rec, devices });
  }
  async remove(uid: string) {
    const rec = this.records.get(uid);
    for (const d of rec?.devices ?? []) this.owners.delete(sha256(d.token));
    this.records.delete(uid);
  }
  async get(uid: string) {
    return this.records.get(uid) ?? null;
  }
  async list(limit: number) {
    return [...this.records.values()].filter((r) => r.devices.length > 0).slice(0, limit);
  }
  async markSent(uid: string, keys: readonly string[], day: string, sentNow: number, nowMs: number) {
    const rec = this.records.get(uid);
    if (rec) this.records.set(uid, withSent(rec, keys, day, sentNow, nowMs));
  }
  async dropTokens(uid: string, tokens: readonly string[]) {
    for (const t of tokens) await this.removeDevice(uid, t);
  }
}

// -- Firestore (prod) --------------------------------------------------------

export class FirestorePushTokenStore implements PushTokenStore {
  private readonly db: Firestore;

  constructor(config: ArborConfig) {
    if (!getApps().length) {
      initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    }
    // STORE-4: the configured database id, as every other store.
    this.db = getFirestore(config.firestoreDatabaseId);
  }

  private index(uid: string) {
    return this.db.collection(PUSH_INDEX_COLLECTION).doc(uid);
  }

  async register(uid: string, token: string, platform: PushPlatform, prefs: unknown) {
    const hash = sha256(token);
    const nowIso = new Date().toISOString();
    return this.db.runTransaction(async (tx) => {
      const ownerRef = this.db.collection(PUSH_TOKEN_COLLECTION).doc(hash);
      const ownerSnap = await tx.get(ownerRef);
      const prevOwner = ownerSnap.exists ? (ownerSnap.data()?.uid as string | undefined) : undefined;
      const mineRef = this.index(uid);
      const mineSnap = await tx.get(mineRef);
      let prevRec: PhoneAlertRecord | null = null;
      if (prevOwner && prevOwner !== uid) {
        const prevSnap = await tx.get(this.index(prevOwner));
        prevRec = normalizeRecord(prevOwner, prevSnap.data());
      }
      const rec = withDevice(normalizeRecord(uid, mineSnap.data()), uid, token, platform, prefs, nowIso);
      if (prevOwner && prevOwner !== uid && prevRec) {
        const devices = prevRec.devices.filter((d) => d.id !== deviceId(token));
        if (devices.length === 0) tx.delete(this.index(prevOwner));
        else tx.set(this.index(prevOwner), { ...prevRec, devices, updatedAt: nowIso });
      }
      tx.set(mineRef, rec);
      tx.set(ownerRef, { uid, updatedAt: nowIso });
      return rec;
    });
  }

  async setPrefs(uid: string, prefs: unknown) {
    const ref = this.index(uid);
    return this.db.runTransaction(async (tx) => {
      const rec = normalizeRecord(uid, (await tx.get(ref)).data());
      if (!rec) return false;
      tx.set(ref, { ...rec, ...cleanPrefs(prefs, rec), updatedAt: new Date().toISOString() });
      return true;
    });
  }

  async removeDevice(uid: string, token: string) {
    const ref = this.index(uid);
    await this.db.runTransaction(async (tx) => {
      const rec = normalizeRecord(uid, (await tx.get(ref)).data());
      tx.delete(this.db.collection(PUSH_TOKEN_COLLECTION).doc(sha256(token)));
      if (!rec) return;
      const devices = rec.devices.filter((d) => d.id !== deviceId(token));
      if (devices.length === 0) tx.delete(ref);
      else tx.set(ref, { ...rec, devices, updatedAt: new Date().toISOString() });
    });
  }

  async remove(uid: string) {
    const ref = this.index(uid);
    const rec = normalizeRecord(uid, (await ref.get()).data());
    for (const d of rec?.devices ?? []) await this.db.collection(PUSH_TOKEN_COLLECTION).doc(sha256(d.token)).delete();
    // C2 legacy rows: hash-keyed docs that point at this uid.
    const legacy = await this.db.collection(PUSH_TOKEN_COLLECTION).where("uid", "==", uid).get();
    for (const doc of legacy.docs) await doc.ref.delete();
    await ref.delete();
  }

  async get(uid: string) {
    return normalizeRecord(uid, (await this.index(uid).get()).data());
  }

  async list(limit: number) {
    const snap = await this.db.collection(PUSH_INDEX_COLLECTION).limit(limit).get();
    return snap.docs.map((d) => normalizeRecord(d.id, d.data())).filter((r): r is PhoneAlertRecord => !!r && r.devices.length > 0);
  }

  async markSent(uid: string, keys: readonly string[], day: string, sentNow: number, nowMs: number) {
    const ref = this.index(uid);
    await this.db.runTransaction(async (tx) => {
      const rec = normalizeRecord(uid, (await tx.get(ref)).data());
      if (rec) tx.set(ref, withSent(rec, keys, day, sentNow, nowMs));
    });
  }

  async dropTokens(uid: string, tokens: readonly string[]) {
    for (const t of tokens) await this.removeDevice(uid, t);
  }
}

export const createPushTokenStore = (config: ArborConfig): PushTokenStore =>
  config.memoryAdapter === "firestore"
    ? new FirestorePushTokenStore(config)
    : new LocalPushTokenStore();

/** Notification look on the web (the service worker reads these from the data payload). */
export const WEB_ALERT_LOOK = {
  icon: "/icons/icon-192.png",
  badge: "/icons/icon-96.png",
} as const;
