import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { DsRoot } from "../../design/primitives";
import { goToRoute } from "../../hooks/useHashQuery";
import { track } from "../../lib/analytics";
import { isKidModeActive, subscribeKidMode } from "../../lib/kidModeGate";
import {
  KEEP_INBOUND_EVENT,
  admitKeepInbound,
  clearKeepInbound,
  holdKeepInbound,
  keepDecision,
  keepSwitchOn,
  peekKeepInbound,
  takeKeepInbound,
  type KeepInbound,
  type KeepVia,
} from "../../lib/keepInbound";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { Modal } from "../ui/Modal";
import { KeepHeardSheet } from "./KeepHeardSheet";
import { keepCopy } from "./keepCopy";
import { watchIOSShare } from "../../lib/iosShare";

/**
 * H26 / H30 — where words from outside the app go (lib/keepInbound).
 *
 * Mounted once inside ArborProvider (App.tsx). It never acts while Kid Mode
 * is open: the item stays held in this tab until a parent is back. The way
 * in must be switched on in Settings › On your phone (H32: `share` for the
 * share sheet, `voiceAssistant` for Siri / Google Assistant); when it is off
 * nothing is kept and one line says where the switch is.
 *  - family plan → `#/family-plan?view=inbox`; FamilyPlanView opens the
 *    review sheet with the words. Only the parent can request an AI read.
 *  - a spoken moment → KeepHeardSheet (CAP-Device 1).
 */
export default function KeepInboundGate() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [heard, setHeard] = useState<KeepInbound | null>(null);
  const [off, setOff] = useState<KeepVia | null>(null);
  const [kid, setKid] = useState(isKidModeActive);
  const [retry, setRetry] = useState(0);
  const [failedFor, setFailedFor] = useState<string | null>(null);

  const process = useCallback(() => {
    const item = peekKeepInbound(Date.now(), undefined, uid);
    const decision = keepDecision(item, { kidMode: isKidModeActive(), switchOn: !!item && keepSwitchOn(item, uid) });
    if (decision === "wait" || !item) return;
    if (decision === "off") {
      clearKeepInbound();
      track("keep_inbound_off", { via: item.via });
      setOff(item.via);
      return;
    }
    track("keep_inbound_opened", { via: item.via, route: item.to });
    if (decision === "plan") {
      if (!admitKeepInbound(Date.now(), undefined, uid)) return;
      goToRoute("family-plan", { view: "inbox" });
      return;
    }
    const moment = takeKeepInbound("moment");
    if (moment) setHeard(moment);
  }, [uid]);

  useEffect(() => {
    process();
    window.addEventListener(KEEP_INBOUND_EVENT, process);
    const unsub = subscribeKidMode(() => { setKid(isKidModeActive()); process(); });
    return () => { window.removeEventListener(KEEP_INBOUND_EVENT, process); unsub(); };
  }, [process]);

  useEffect(() => watchIOSShare(uid, () => setFailedFor(uid)), [uid, retry]);

  // Adults only: nothing of this renders inside Kid Mode.
  if (kid) return null;
  return (
    <>
      {heard && (
        <KeepHeardSheet
          words={heard.text}
          at={heard.at}
          onClose={() => setHeard(null)}
          onToPlan={() => {
            const item = heard;
            setHeard(null);
            holdKeepInbound({ ...item, to: "plan", at: Date.now() });
          }}
        />
      )}
      {uid && failedFor === uid && !off && (
        <KeepOffNotice via="share" onClose={() => setFailedFor(null)}
          retry={() => { setFailedFor(null); setRetry(n => n + 1); }} />
      )}
      {off && <KeepOffNotice via={off} onClose={() => setOff(null)} />}
    </>
  );
}

function KeepOffNotice({ via, onClose, retry }: { via: KeepVia; onClose: () => void; retry?: () => void }) {
  const { uiLang } = useLanguage();
  const c = keepCopy[uiLang === "he" ? "he" : "en"];
  const compact = useCompactSurface();
  const body = (
    <DsRoot composition={compact ? "phone" : "desk"} className="kp">
      <div className="kp-card" data-testid="keep-off">
        <p role="status" style={{ margin: 0 }}>{retry ? c.transferError : c.off[via]}</p>
        {retry && <button type="button" className="btn primary" onClick={retry}>{c.retry}</button>}
        <button type="button" className={retry ? "btn ghost" : "btn primary"} onClick={onClose}>{c.ok}</button>
      </div>
    </DsRoot>
  );
  return compact
    ? <Sheet open onClose={onClose} title={c.offTitle}>{body}</Sheet>
    : <Modal open onClose={onClose} title={c.offTitle} maxWidth="max-w-md">{body}</Modal>;
}
