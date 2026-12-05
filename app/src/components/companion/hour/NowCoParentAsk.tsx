import React, { useEffect, useId, useState } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { api } from "../../../lib/api";
import { isolate } from "../../../lib/bidi";
import Icon from "../../ui/Icon";
import { Receipt } from "../../ui/Receipt";
import { FIRST_WEEK_COPY } from "../firstWeekCopy";

/**
 * JOURNEY-05 (board AB-FirstWeek Day 5): "Works best with two", asked once on Now
 * when a kept routine has run on two days and nobody else is linked (lib/lifecycle
 * "co-parent-ask"). The receipt of the routine's days, the serif question, three
 * rows of what sharing gives and keeps private, one filled "Send a link" (it opens
 * the email field; the invitation is the existing co-parent share, api.createShare),
 * a text "Not now" that retires the ask for good, and "Free on every plan" (the
 * registered freeSharing claim). Arbor sends no email: the parent shares the link.
 */
export function NowCoParentAsk({ childId, childName, routine, days, onDone, onSent }: {
  childId: string;
  childName: string;
  routine: string;
  days: number;
  /** "Not now": retire the ask for good and take it off the page. */
  onDone: () => void;
  /** The invitation exists: retired for the next open, still shown now (its link to copy). */
  onSent: () => void;
}) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = FIRST_WEEK_COPY[lang];
  const id = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = `${typeof window === "undefined" ? "" : window.location.origin}/#/sharing`;
  // Once the invitation exists the ask is answered: it does not come back on the next open.
  useEffect(() => { if (ready) onSent(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const send = async () => {
    if (!valid || busy) return;
    setBusy(true); setFailed(false);
    try {
      await api.createShare({ childId, childName, recipientEmail: email.trim(), role: "co_parent" });
      setReady(true);
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${t("elev.coParent.inviteMessage")} ${link}`); setCopied(true); } catch { setCopied(false); }
  };
  const rows = c.shareRows(routine);
  const icons = ["routine", "mic", "lock"];
  return <section className="nh-share" data-testid="now-coparent-ask" aria-labelledby={`${id}-t`}>
    <Receipt testId="now-coparent-days" size="sm">{c.shareDone(routine, days)}</Receipt>
    <div className="nh-share-card">
      <p className="nh-share-eyebrow">{c.shareEyebrow}</p>
      <h2 id={`${id}-t`} className="nh-share-title" dir="auto">{c.shareTitle(isolate(childName, lang))}</h2>
      <ul className="nh-share-rows">
        {rows.map((row, i) => <li key={i}><span className="nh-share-ico" aria-hidden="true"><Icon name={icons[i]} size={18} /></span><span dir="auto">{row}</span></li>)}
      </ul>
      {ready ? <div className="nh-share-ready" data-testid="now-coparent-ready">
        <Receipt testId="now-coparent-ready-receipt">{t("elev.coParent.ready")}</Receipt>
        <p className="nh-item-sub">{t("elev.coParent.sendHint")}</p>
        <button type="button" className="nh-btn sec" onClick={() => void copy()}>{copied ? t("elev.coParent.copied") : t("elev.coParent.copy")}</button>
      </div> : open ? <form className="nh-share-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label htmlFor={`${id}-email`} className="nh-share-label">{t("elev.coParent.email")}</label>
        <input id={`${id}-email`} type="email" dir="ltr" autoComplete="email" className="nh-share-input" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        <p className="nh-item-sub">{t("elev.coParent.consent")}</p>
        <div className="nh-share-actions">
          <button type="submit" className="nh-btn pri" disabled={!valid || busy} aria-busy={busy}>{busy ? t("elev.coParent.creating") : t("elev.coParent.invite")}</button>
          <button type="button" className="nh-btn text" onClick={onDone}>{c.shareNotNow}</button>
        </div>
        {failed && <p role="alert" className="now-inline-status">{t("elev.coParent.createError")}</p>}
      </form> : <div className="nh-share-actions">
        <button type="button" className="nh-btn pri" data-testid="now-coparent-send" onClick={() => setOpen(true)}>{c.shareSend}</button>
        <button type="button" className="nh-btn text" data-testid="now-coparent-later" onClick={onDone}>{c.shareNotNow}</button>
      </div>}
      <p className="nh-share-free">{t("elev.coParent.free")}</p>
    </div>
  </section>;
}
