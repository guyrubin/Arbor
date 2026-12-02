import React, { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { useLanguage } from "../../context/LanguageContext";
import { useSyncStatus } from "../../hooks/useSyncStatus";
import { track } from "../../lib/analytics";
import { en as syncEn, he as syncHe } from "../../lib/i18nElevation/syncstatus";
import { asOfLabel, pendingLabel } from "../../lib/offline/freshness";
import { syncOfflineKeeping } from "../../lib/offline/offlineKeeping";
import { useAuth } from "../../context/AuthContext";

/**
 * SyncStatusBanner — W0.5 + W0.6: the ONE global data-freshness banner,
 * mounted once in Shell (inside the .arbor-parent <main>, above content).
 *
 * States (offline wins — it usually explains the sync errors too):
 *   offline    → H31 (CAP-Device): the navy strip "Offline. Saved on this
 *                phone · As of 14:02", and "N changes saved on this phone ·
 *                will sync" while writes wait. A state, not a message: no
 *                dismiss (it clears itself when the connection returns).
 *   sending    → H31: back online with changes still on their way.
 *   sync-error → "Couldn't refresh some data" + Retry (re-mounts listeners)
 *
 * ADDITIVE by contract: cached/local data keeps rendering underneath — this
 * is a calm strip, never a screen takeover. Dismissible per kind per session
 * (sessionStorage). Strings come straight from the i18nElevation/syncstatus
 * module (en/he by uiLang), so the banner localizes without touching the
 * i18n registry. RTL-safe: flex + gap only, no directional margins.
 */

type BannerKind = "offline" | "sync-error";

/** H31: the offline strip (CAP-Device "Tonight still works"). */
function OfflineStrip({ lang, lastSyncedAt, pending, online }: { lang: "en" | "he"; lastSyncedAt: number | null; pending: number; online: boolean }) {
  const s = lang === "he" ? syncHe : syncEn;
  // Re-read the clock each minute so "As of yesterday" turns over honestly.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const asOf = asOfLabel(lastSyncedAt, lang, now);
  const waiting = pendingLabel(pending, lang, online);
  return (
    <div
      role="status"
      aria-live="polite"
      data-offline-strip={online ? "sending" : "offline"}
      className="mb-6 flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5"
      style={{ background: "var(--arbor-ink)", color: "var(--arbor-paper)" }}
    >
      <Icon name={online ? "sync" : "cloud_off"} size={18} className="flex-none" />
      <span className="min-w-0 flex-1 text-[13px] leading-[1.35] [overflow-wrap:anywhere]">
        {online ? (
          waiting
        ) : (
          <>
            <b>{s["elev.sync.offlineLead"]}</b> {s["elev.sync.offlineSaved"]}
            {asOf ? <> · <span data-as-of>{asOf}</span></> : null}
            {waiting ? <span className="block" data-pending>{waiting}</span> : null}
          </>
        )}
      </span>
    </div>
  );
}

const dismissKey = (kind: BannerKind) => `arbor.syncBanner.dismissed.${kind}`;

const readDismissed = (kind: BannerKind): boolean => {
  try {
    return sessionStorage.getItem(dismissKey(kind)) === "1";
  } catch {
    return false;
  }
};

export default function SyncStatusBanner() {
  const { online, hasSyncError, retry, lastSyncedAt, pending } = useSyncStatus();
  // H31: mounted once in Shell, so it also keeps the service worker in step
  // with Settings › On your phone › offline for the signed-in account.
  const uid = useAuth().user?.uid ?? null;
  useEffect(() => syncOfflineKeeping(uid), [uid]);
  const { uiLang } = useLanguage();
  const s = uiLang === "he" ? syncHe : syncEn;
  // H31: "Back online. Sending N changes…" only after this session was offline.
  const [wasOffline, setWasOffline] = useState(!online);
  useEffect(() => {
    if (!online) setWasOffline(true);
    else if (pending === 0) setWasOffline(false);
  }, [online, pending]);

  const kind: BannerKind | null = !online ? "offline" : hasSyncError ? "sync-error" : null;

  const [dismissed, setDismissed] = useState<Record<BannerKind, boolean>>(() => ({
    offline: readDismissed("offline"),
    "sync-error": readDismissed("sync-error"),
  }));

  const visible = kind !== null && !dismissed[kind];

  // One shown event per appearance (kind change or reappearance after clear).
  const shownFor = useRef<BannerKind | null>(null);
  useEffect(() => {
    if (visible && kind && shownFor.current !== kind) {
      shownFor.current = kind;
      track("sync_banner_shown", { kind });
    }
    if (!visible) shownFor.current = null;
  }, [visible, kind]);

  if (!online || (wasOffline && pending > 0)) {
    return <OfflineStrip lang={uiLang === "he" ? "he" : "en"} lastSyncedAt={lastSyncedAt} pending={pending} online={online} />;
  }
  if (!visible || !kind) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(dismissKey(kind), "1");
    } catch {
      /* private mode — dismissal just won't survive a reload */
    }
    setDismissed((d) => ({ ...d, [kind]: true }));
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-6 flex min-h-[44px] items-center gap-3 rounded-2xl px-4 py-1.5"
      style={{
        background: "var(--arbor-paper-elevated)",
        border: "1px solid var(--arbor-rule)",
        color: "var(--arbor-ink)",
      }}
    >
      <Icon
        name={kind === "offline" ? "cloud_off" : "sync_problem"}
        size={18}
        style={{ color: "var(--arbor-muted)" }}
      />
      <span className="min-w-0 flex-1 text-xs font-medium">
        {kind === "offline" ? s["elev.sync.offline"] : s["elev.sync.error"]}
      </span>
      {kind === "sync-error" && (
        <button
          onClick={() => {
            track("sync_banner_retry");
            retry();
          }}
          className="flex-shrink-0 rounded-xl px-3 py-2 min-h-[44px] text-[12px] font-bold transition"
          style={{
            background: "var(--arbor-paper)",
            color: "var(--arbor-ink)",
            border: "1px solid var(--arbor-rule)",
          }}
        >
          {s["elev.sync.retry"]}
        </button>
      )}
      <button
        onClick={dismiss}
        aria-label={s["elev.sync.dismiss"]}
        title={s["elev.sync.dismiss"]}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl transition"
        style={{ color: "var(--arbor-muted)" }}
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
