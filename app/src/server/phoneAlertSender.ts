/**
 * H29 — the phone-alert sender: env-gated, a no-op when unconfigured.
 *
 * FCM through firebase-admin messaging (an existing dependency, ADC on Cloud
 * Run) is the one sender for every phone: the PWA's Web Push subscription is
 * an FCM web token (lib/push.ts, VITE_FIREBASE_VAPID_KEY), and the native
 * shells will register FCM tokens the same way (app/MOBILE.md › Phone alerts).
 *
 * Enabled when the server runs on Firestore (firebase-admin is initialised
 * with the project's credentials) and `PHONE_ALERTS_SENDER` is not `off`.
 * Anywhere else `enabled` is false and `send` delivers nothing: GET
 * /push/status says so, and every alert surface tells the parent plainly that
 * alerts cannot reach the phone (components/phone/PhoneAlertsStatus.tsx).
 *
 * Web tokens get a DATA-ONLY message: public/firebase-messaging-sw.js shows
 * it, so the words on screen are exactly the server's name-free text. Native
 * tokens get the same words as a notification block (the OS shows it).
 */
import type { ArborConfig } from "../config/env.js";
import type { PhoneAlertText } from "../lib/phoneAlerts.js";
import { PHONE_ALERT_LINK } from "../lib/phoneAlerts.js";
import { logger } from "./logger.js";
import { WEB_ALERT_LOOK, type PushDevice } from "./pushTokens.js";

export interface PhoneAlertMessage extends PhoneAlertText {
  /** Groups alerts on the phone (one per kind of thing). */
  tag: string;
  locale: "en" | "he";
}

export interface SendResult {
  delivered: number;
  failed: number;
  /** Tokens FCM says are gone: the store drops them. */
  deadTokens: string[];
}

export interface PhoneAlertSender {
  enabled: boolean;
  /** "fcm" or "none": what GET /push/status reports. */
  kind: "fcm" | "none";
  send(devices: readonly PushDevice[], msg: PhoneAlertMessage): Promise<SendResult>;
}

export const noopPhoneAlertSender: PhoneAlertSender = {
  enabled: false,
  kind: "none",
  async send(devices) {
    return { delivered: 0, failed: devices.length, deadTokens: [] };
  },
};

const DEAD = new Set(["messaging/registration-token-not-registered", "messaging/invalid-registration-token", "messaging/invalid-argument"]);

type MulticastFn = (message: Record<string, unknown>) => Promise<{ responses: Array<{ success: boolean; error?: { code?: string } }> }>;

/** The FCM sender. `multicast` is injectable for tests. */
export function createFcmPhoneAlertSender(multicast?: MulticastFn): PhoneAlertSender {
  const run: MulticastFn = multicast ?? (async (message) => {
    const { getMessaging } = await import("firebase-admin/messaging");
    return getMessaging().sendEachForMulticast(message as never) as never;
  });
  return {
    enabled: true,
    kind: "fcm",
    async send(devices, msg) {
      const out: SendResult = { delivered: 0, failed: 0, deadTokens: [] };
      const data = { title: msg.title, body: msg.body, link: PHONE_ALERT_LINK, tag: msg.tag, lang: msg.locale, icon: WEB_ALERT_LOOK.icon, badge: WEB_ALERT_LOOK.badge };
      const groups: Array<{ tokens: string[]; message: Record<string, unknown> }> = [];
      const web = devices.filter((d) => d.platform === "web").map((d) => d.token);
      const native = devices.filter((d) => d.platform !== "web").map((d) => d.token);
      if (web.length) groups.push({ tokens: web, message: { data, webpush: { headers: { TTL: "43200", Urgency: "normal" } } } });
      if (native.length) {
        groups.push({
          tokens: native,
          message: {
            data,
            notification: { title: msg.title, body: msg.body },
            android: { priority: "normal", ttl: 43_200_000, notification: { tag: msg.tag } },
            apns: { headers: { "apns-priority": "5" }, payload: { aps: { "thread-id": msg.tag } } },
          },
        });
      }
      for (const g of groups) {
        try {
          const res = await run({ ...g.message, tokens: g.tokens });
          res.responses.forEach((r, i) => {
            if (r.success) out.delivered += 1;
            else {
              out.failed += 1;
              if (r.error?.code && DEAD.has(r.error.code)) out.deadTokens.push(g.tokens[i]);
            }
          });
        } catch (err) {
          out.failed += g.tokens.length;
          logger.error("Phone alert send failed", err as Error);
        }
      }
      return out;
    },
  };
}

/** The env gate. */
export function createPhoneAlertSenderFromEnv(config: Pick<ArborConfig, "memoryAdapter">, env: Record<string, string | undefined> = process.env): PhoneAlertSender {
  const setting = (env.PHONE_ALERTS_SENDER ?? "").trim().toLowerCase();
  if (setting === "off") return noopPhoneAlertSender;
  if (config.memoryAdapter !== "firestore") return noopPhoneAlertSender;
  return createFcmPhoneAlertSender();
}
