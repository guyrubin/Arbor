/**
 * H31 — honest freshness labels: "As of 14:02" from the last time this phone
 * had data from the server (lib/syncStore lastSyncedAt), and the count of
 * changes kept on this phone that will sync. Pure; strings come from
 * i18nElevation/syncstatus.
 */
import { en as syncEn, he as syncHe } from "../i18nElevation/syncstatus";

type Lang = "en" | "he";
const dict = (lang: Lang) => (lang === "he" ? syncHe : syncEn);

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** "As of 14:02", "As of yesterday 21:40", or "As of 28 Nov, 09:05"; null when never synced. */
export function asOfLabel(lastSyncedAt: number | null, lang: Lang, now: Date = new Date()): string | null {
  if (lastSyncedAt === null || !Number.isFinite(lastSyncedAt)) return null;
  const at = new Date(Math.min(lastSyncedAt, now.getTime()));
  const locale = lang === "he" ? "he-IL" : "en-GB";
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
  const s = dict(lang);
  if (dayKey(at) === dayKey(now)) return s["elev.sync.asOf"].replace("{time}", time);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(at) === dayKey(yesterday)) return s["elev.sync.asOfYesterday"].replace("{time}", time);
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(at);
  return s["elev.sync.asOf"].replace("{time}", `${date}, ${time}`);
}

/** "3 changes saved on this phone · will sync" (offline) / "Back online. Sending 3 changes…". */
export function pendingLabel(pending: number, lang: Lang, online: boolean): string | null {
  if (!Number.isFinite(pending) || pending <= 0) return null;
  const s = dict(lang);
  const key = online ? (pending === 1 ? "elev.sync.sendingOne" : "elev.sync.sendingMany") : pending === 1 ? "elev.sync.pendingOne" : "elev.sync.pendingMany";
  return s[key].replace("{n}", String(Math.floor(pending)));
}
