import React from "react";
import { usePhoneAlerts } from "../../hooks/usePhoneAlerts";
import { phoneAlertsCopy } from "./phoneAlertsCopy";

/**
 * H29 — the honest phone-alert line (DS-Handoff: "FamilyPlanView · reminders").
 *
 * It says what this phone will actually get: off, not deliverable here (no
 * sender, no Web Push, or the native app before its update), blocked by the
 * browser, ready to allow (one outlined button: the browser prompt only ever
 * follows this tap), or on (two a day, quiet hours, never a name). The switch
 * itself lives once, in Settings › On your phone; this line never toggles it.
 *
 * Mounted under the family plan's reminders and in Next two weeks; the
 * settings page mounts it under the Phone alerts switch (`variant="settings"`
 * drops the pointer to Settings).
 */
export function PhoneAlertsStatus({ lang, variant = "plan" }: { lang: "en" | "he"; variant?: "plan" | "settings" }) {
  const c = phoneAlertsCopy[lang];
  const { state, pending, quietFrom, quietTo, allow } = usePhoneAlerts();
  const text = state === "on" ? c.onLine(quietFrom, quietTo) : state === "off" && variant === "settings" ? c.offInSettings : c.line[state];
  return (
    <div className="phone-alerts" data-testid="phone-alerts-status" data-state={state} dir={lang === "he" ? "rtl" : "ltr"}>
      <p className="small" style={{ margin: 0 }}>
        {text}
      </p>
      {state === "ask" && (
        <button
          type="button"
          className="btn ghost sm"
          style={{ minHeight: 44, marginTop: 8 }}
          onClick={() => void allow()}
          disabled={pending}
          aria-busy={pending || undefined}
          data-testid="phone-alerts-allow"
        >
          {pending ? c.allowing : c.allow}
        </button>
      )}
    </div>
  );
}

export default PhoneAlertsStatus;
