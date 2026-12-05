/**
 * H29 — Arbor's phone-alert worker (Web Push through FCM).
 *
 * Registered by lib/push.ts at its OWN scope (/firebase-cloud-messaging-push-scope),
 * so it never replaces the app's offline worker (sw.js at "/").
 *
 * No remote scripts: the server sends a DATA-ONLY FCM message
 * (server/phoneAlertSender.ts) and this worker shows exactly its words. Those
 * words are built server-side from fixed, name-free templates
 * (lib/phoneAlerts.ts alertText): a kind and a day/time, never a child's name,
 * a date's title, a message line or a note. Anything else in a payload is
 * ignored; a payload without text shows the generic line below.
 *
 * PRIVACY: nothing is cached or stored here. A tap opens the family plan.
 */
const FALLBACK = {
  en: { title: "Arbor · Family plan", body: "Something in the family plan is waiting for you." },
  he: { title: "ארבור · התוכנית המשפחתית", body: "משהו בתוכנית המשפחתית מחכה לך." },
};
const SAFE_LINK = /^\/(#\/[a-z0-9-]+)?$/;

const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

function readPayload(event) {
  if (!event.data) return {};
  try {
    const raw = event.data.json();
    // FCM web delivers { data: {...}, from, ... }; also accept a bare object.
    return (raw && typeof raw === "object" && raw.data && typeof raw.data === "object") ? raw.data : (raw || {});
  } catch {
    return {};
  }
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = readPayload(event);
  const lang = data.lang === "he" ? "he" : "en";
  const title = text(data.title, 80) || FALLBACK[lang].title;
  const body = text(data.body, 240) || FALLBACK[lang].body;
  const link = SAFE_LINK.test(text(data.link, 64)) ? data.link : "/#/family-plan";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-96.png",
      tag: text(data.tag, 40) || "arbor-family-plan",
      lang,
      dir: lang === "he" ? "rtl" : "ltr",
      data: { url: link },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/#/family-plan";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (w.url.startsWith(self.location.origin) && "focus" in w) {
          if ("navigate" in w) w.navigate(url).catch(() => {});
          return w.focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
    }),
  );
});
