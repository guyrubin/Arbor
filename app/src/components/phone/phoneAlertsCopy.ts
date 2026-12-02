/**
 * H29 — the phone-alert status line: the one decision (which state this phone
 * is in) and its words, EN and HE. Pure, so the honesty is testable without a
 * DOM: a state that cannot deliver never says anything will arrive.
 */
import type { PushSupport } from "../../lib/push";

export type PhoneAlertsState = "off" | "native" | "unavailable" | "blocked" | "ask" | "on";

export interface PhoneAlertsInputs {
  /** Settings › On your phone › Phone alerts. */
  on: boolean;
  support: PushSupport;
  /** Notification permission as the browser reports it. */
  permission: "unsupported" | "default" | "granted" | "denied";
  /** The server's sender: true/false once known, null while unknown. */
  serverEnabled: boolean | null;
}

/** Capability first: what cannot deliver never offers a button. */
export function phoneAlertsState(i: PhoneAlertsInputs): PhoneAlertsState {
  if (!i.on) return "off";
  if (i.support === "native-pending") return "native";
  if (i.support !== "ok" || i.permission === "unsupported" || i.serverEnabled === false) return "unavailable";
  if (i.permission === "denied") return "blocked";
  if (i.permission === "granted") return "on";
  return "ask";
}

export interface PhoneAlertsCopy {
  line: Record<PhoneAlertsState, string>;
  /** The "on" line, with Gentle reminders' quiet hours. */
  onLine: (from: string, to: string) => string;
  allow: string;
  allowing: string;
  /** The off line under the switch itself (Settings needs no pointer to Settings). */
  offInSettings: string;
}

export const phoneAlertsCopy: Record<"en" | "he", PhoneAlertsCopy> = {
  en: {
    line: {
      off: "Phone alerts are off, so reminders show here in Arbor. You can turn them on in Settings › On your phone.",
      native: "Phone alerts come with the next update of the Arbor app. Until then, reminders show here.",
      unavailable: "Phone alerts can’t reach this phone yet, so reminders show here in Arbor.",
      blocked: "This browser blocks Arbor’s alerts. Allow them in the site settings; until then, reminders show here.",
      ask: "Asks and reminders can also come to this phone, with no child’s name in them.",
      on: "",
    },
    onLine: (from, to) => `Asks and reminders also come to this phone: at most two a day, none between ${from} and ${to}, never a child’s name.`,
    allow: "Allow on this phone",
    allowing: "Asking this phone…",
    offInSettings: "Off: reminders show in Arbor only.",
  },
  he: {
    line: {
      off: "ההתראות לטלפון כבויות, ולכן התזכורות מופיעות כאן ב-Arbor. אפשר להפעיל אותן בהגדרות › בטלפון שלכם.",
      native: "התראות לטלפון יגיעו בעדכון הבא של אפליקציית Arbor. עד אז התזכורות מופיעות כאן.",
      unavailable: "התראות עדיין לא יכולות להגיע לטלפון הזה, ולכן התזכורות מופיעות כאן ב-Arbor.",
      blocked: "הדפדפן הזה חוסם את ההתראות של Arbor. אפשר לאשר אותן בהגדרות האתר; עד אז התזכורות מופיעות כאן.",
      ask: "בקשות ותזכורות יכולות להגיע גם לטלפון הזה, בלי שם של ילד או ילדה.",
      on: "",
    },
    onLine: (from, to) => `בקשות ותזכורות מגיעות גם לטלפון הזה: לכל היותר שתיים ביום, אף פעם לא בין ${from} ל-${to}, ואף פעם לא שם של ילד או ילדה.`,
    allow: "לאשר בטלפון הזה",
    allowing: "מבקשים אישור מהטלפון…",
    offInSettings: "כבוי: התזכורות מופיעות רק ב-Arbor.",
  },
};
