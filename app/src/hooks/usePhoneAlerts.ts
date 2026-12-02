import { useCallback, useEffect, useState } from "react";
import { usePhoneSettings } from "../lib/usePhoneSettings";
import { readPushPermission, type PushPermission } from "../lib/pushPriming";
import type { PushSupport } from "../lib/push";
import { loadPrefs } from "../growth/jitaiPrefs";
import { phoneAlertsState, type PhoneAlertsState } from "../components/phone/phoneAlertsCopy";

/**
 * H29 — this phone's phone-alert state, following Settings › On your phone.
 *
 * - Alerts ON and permission already granted: the registration is refreshed
 *   once per app session (token, time zone, language, Gentle reminders' quiet
 *   hours), with no prompt.
 * - Alerts OFF: this phone is removed from the account once per session.
 * - The browser prompt only ever follows a tap (`allow`).
 * lib/push is imported lazily so firebase/messaging stays out of the main bundle.
 */
let refreshedThisSession = false;
let removedThisSession = false;

export interface PhoneAlertsView {
  state: PhoneAlertsState;
  pending: boolean;
  quietFrom: string;
  quietTo: string;
  allow: () => Promise<void>;
}

const pad = (n: number) => `${String(n).padStart(2, "0")}:00`;

export function usePhoneAlerts(): PhoneAlertsView {
  const on = usePhoneSettings().alerts.on;
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [permission, setPermission] = useState<PushPermission>(() => readPushPermission());
  const [serverEnabled, setServerEnabled] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let alive = true;
    void import("../lib/push.js").then(async (push) => {
      const s = push.pushSupport();
      if (!alive) return;
      setSupport(s);
      if (s !== "ok") return;
      const status = await push.pushServerStatus();
      if (alive) setServerEnabled(status ? status.enabled : null);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (support !== "ok" || serverEnabled !== true) return;
    void import("../lib/push.js").then((push) => {
      if (on && permission === "granted" && !refreshedThisSession) {
        refreshedThisSession = true;
        removedThisSession = false;
        void push.refreshPush();
      } else if (!on && !removedThisSession) {
        removedThisSession = true;
        refreshedThisSession = false;
        void push.unregisterPush();
      }
    });
  }, [on, permission, support, serverEnabled]);

  const allow = useCallback(async () => {
    setPending(true);
    try {
      const push = await import("../lib/push.js");
      await push.registerPush();
      refreshedThisSession = true;
    } finally {
      setPermission(readPushPermission());
      setPending(false);
    }
  }, []);

  const prefs = loadPrefs();
  return {
    state: phoneAlertsState({ on, support, permission, serverEnabled }),
    pending,
    quietFrom: pad(prefs.quietStart),
    quietTo: pad(prefs.quietEnd),
    allow,
  };
}
