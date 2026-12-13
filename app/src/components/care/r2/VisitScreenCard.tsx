import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../../../context/LanguageContext";
import { Icon } from "../../ui/Icon";
import { useDialog } from "../../../hooks/useDialog";
import { fmtDayV10, fmtTimeV10, fmtDayTimeV10 } from "../../../lib/formatDate";
import { openPrintableReport } from "../../../lib/reportExport";
import { sendTextShare } from "../../../lib/share";
import { sendSheetText } from "../../share/SendSheet";
import { appendLedger, shareStateOf, type LedgerEntry } from "../../../lib/care/shareLedger";
import { visitScreenPrintDoc, type ScreenLine } from "../../../lib/care/visitScreen";
import { careR2Copy, type CareR2Copy } from "./careR2Copy";

/* H21 + H35 — the visit screen (AB-Care-D "The visit screen", AB-Care-Phone
   step 2). Switches pick the lines (selected is not shown); the live preview
   is exactly what the professional will see; every share says its kind:
   Previewed, Shown in the room (temporary, with its times), PDF made, Sent
   once. Showing opens the room: a full screen on this phone that closes on
   Close, lock or leaving the app, and leaves one ledger row. The PDF uses the
   one A4 grammar (lib/reportExport); Send is the phone's own share sheet,
   text only (B-SHELL-29). */

export type LineView = ScreenLine & { t: string; s: string; on: boolean };

export function lineViews(lines: readonly ScreenLine[], switches: Readonly<Record<string, boolean>>, c: CareR2Copy, sinceLabel: string): LineView[] {
  return lines.map((l) => ({ ...l, t: c.screen.lines[l.id].t, s: c.screen.lines[l.id].s(sinceLabel), on: switches[l.id] ?? l.defaultOn }));
}

export function stateLine(row: LedgerEntry | null, c: CareR2Copy, lang: string): { text: string; cls: string } {
  if (!row) return { text: c.state.previewed, cls: "previewed" };
  if (row.kind === "shown") return { text: c.state.shown(fmtTimeV10(row.at, lang as "en"), fmtTimeV10(row.endAt ?? row.at, lang as "en")), cls: "shown" };
  if (row.kind === "pdf") return { text: c.state.pdf, cls: "pdf" };
  return { text: c.state.sent(fmtDayTimeV10(row.at, lang as "en")), cls: "sent" };
}

export default function VisitScreenCard({ childId, childName, who, roleLabel, dateLabel, kind, lines, switches, onSwitch, ledger, sinceIso, fromLabel, toLabel, sinceLabel, hasClips, primaryMoveStamp, phone = false, onBack }: {
  childId: string;
  childName: string;
  /** The ledger's who: the role id. */
  who: string;
  roleLabel: string;
  dateLabel: string;
  kind: "shown" | "sent";
  lines: readonly ScreenLine[];
  switches: Readonly<Record<string, boolean>>;
  onSwitch: (id: string, on: boolean) => void;
  ledger: readonly LedgerEntry[];
  sinceIso: string | null;
  fromLabel: string;
  toLabel: string;
  sinceLabel: string;
  hasClips: boolean;
  /** The leaf's primary-move stamp: on the card's one filled action (Show in the room; the PDF for a teacher). */
  primaryMoveStamp?: Readonly<Record<string, string>>;
  /** polish 2 Dec — AB-Care-Phone step 2: the visit screen is its own step on the phone. */
  phone?: boolean;
  onBack?: () => void;
}) {
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang);
  const views = lineViews(lines, switches, c, sinceLabel);
  const shown = views.filter((v) => v.on);
  const { row } = shareStateOf(ledger, who, "visit-screen", sinceIso);
  const st = stateLine(row, c, uiLang);
  const [room, setRoom] = useState<{ at: string } | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const whoLine = sinceIso ? c.preview.who(childName, fromLabel, toLabel) : c.preview.whoSince(childName);

  const roomRef = useRef<{ at: string } | null>(null);
  const openRoom = () => { const r = { at: new Date().toISOString() }; roomRef.current = r; setRoom(r); };
  const closeRoom = useCallback(() => {
    const r = roomRef.current;
    if (!r) return;
    roomRef.current = null;
    appendLedger(childId, { kind: "shown", at: r.at, endAt: new Date().toISOString(), who, what: "visit-screen", lines: shown.length });
    setRoom(null);
  }, [childId, who, shown.length]);
  // Leaving the app's Care screen while the room is open closes it (and records it).
  const closeLatest = useRef(closeRoom);
  closeLatest.current = closeRoom;
  useEffect(() => () => closeLatest.current(), []);

  const makePdf = async () => {
    setPdfError(false);
    try {
      await openPrintableReport(visitScreenPrintDoc({
        title: c.room.pdfTitle(roleLabel),
        subtitle: whoLine.replace(/[\u2066-\u2069]/g, ""),
        lead: c.room.pdfLead,
        heading: roleLabel,
        rows: shown,
      }), childName, uiLang === "he" ? "he" : "en");
      appendLedger(childId, { kind: "pdf", at: new Date().toISOString(), who, what: "visit-screen", lines: shown.length, how: "file" });
    } catch {
      setPdfError(true);
    }
  };
  const send = async () => {
    const text = sendSheetText([c.room.sendText(childName, fromLabel, toLabel), ...shown.map((v) => `${v.n} · ${v.t} (${v.s})`), c.room.pdfLead], c.room.sendClose(childName));
    const r = await sendTextShare({ artifact: "story", surface: "care_visit_screen", text });
    if (r === "shared" || r === "copied") appendLedger(childId, { kind: "sent", at: new Date().toISOString(), who, what: "visit-screen", lines: shown.length, how: r === "shared" ? "share" : "copy" });
  };

  const lineList = views.length === 0 ? <p className="c2-body" data-testid="care-screen-none">{c.screen.none}</p> : (
    <ul className="c2-lines">
      {views.map((v) => (
        <li key={v.id} className={`c2-line${v.on ? "" : " off"}`} data-testid="care-screen-line" data-line={v.id}>
          <span className="n" aria-hidden="true">{v.n}</span>
          <span className="lt min-w-0"><b>{v.t}</b><span className="s">{v.on ? v.s : c.screen.notShown}</span></span>
          <button type="button" role="switch" aria-checked={v.on} aria-label={v.on ? c.screen.hide(v.t) : c.screen.show(v.t)} className="c2-tg" onClick={() => onSwitch(v.id, !v.on)}><i aria-hidden="true" /></button>
        </li>
      ))}
    </ul>
  );
  const room$ = room && <Room childName={childName} title={whoLine} rows={shown} onClose={closeRoom} primaryMoveStamp={primaryMoveStamp} />;

  /* AB-Care-Phone step 2: the title and the count, the state, the lines, what showing does, the actions. */
  if (phone) return (
    <>
      <section className="c2-vs-phone" aria-labelledby="c2-screen-t" data-testid="care-visit-screen" data-step="screen">
        {onBack && <button type="button" className="c2-crumb c2-back" onClick={onBack} data-testid="care-step-back"><Icon name={uiLang === "he" ? "chevron_right" : "chevron_left"} size={18} /><span>{c.phone.back}</span></button>}
        <div className="c2-between" style={{ alignItems: "baseline" }}>
          <h2 id="c2-screen-t" className="c2-t c2-vs-title">{c.phone.screenTitle}</h2>
          <span className="c2-small">{c.preview.nOfM(shown.length, views.length)}</span>
        </div>
        <span className={`c2-state c2-chip ${st.cls}`} data-testid="care-share-state" data-state={row?.kind ?? "previewed"}>{st.text}</span>
        <div className="c2-pv">{lineList}</div>
        {kind === "shown" && <p className="c2-small">{c.phone.roomNote}</p>}
        {kind === "shown" && <button type="button" className="c2-btn fill wide" disabled={shown.length === 0} onClick={openRoom} data-testid="care-show-room" {...(room ? {} : primaryMoveStamp)}>{c.act.show}</button>}
        <div className="c2-row c2-vs-two">
          <button type="button" className={`c2-btn ${row?.kind === "pdf" ? "ok" : kind === "sent" ? "fill" : "line"}`} disabled={shown.length === 0} onClick={() => void makePdf()} data-testid="care-make-pdf" {...(kind === "sent" ? primaryMoveStamp : {})}>{row?.kind === "pdf" ? c.act.pdfMade : c.act.pdf}</button>
          <button type="button" className={`c2-btn ${row?.kind === "sent" ? "sent" : "line"}`} disabled={shown.length === 0} onClick={() => void send()} data-testid="care-send">{c.act.send}</button>
        </div>
        {pdfError && <p role="alert" className="c2-small">{c.act.pdfFailed}</p>}
        <p className="c2-small" style={{ textAlign: "center" }}>{c.act.sendNote}</p>
      </section>
      {room$}
    </>
  );

  return (
    <>
      <section className="c2-card" aria-labelledby="c2-screen-t" data-testid="care-visit-screen">
        <div className="c2-between c2-screen-hd">
          <span className="c2-row" style={{ gap: 10 }}>
            <h3 id="c2-screen-t" className="c2-hd kicker"><i aria-hidden="true" />{c.screen.title(dateLabel)}</h3>
            <span className={`c2-chip ${kind === "sent" ? "sent" : "shown"}`}>{kind === "sent" ? c.screen.kindSent : c.screen.kindRoom}</span>
          </span>
          <span className="c2-small">{c.screen.hint}</span>
        </div>
        <div className="c2-screen">
          <div className="c2-pv">
            <div className="c2-between">
              <b className="c2-pv-who"><i aria-hidden="true" />{whoLine}</b>
              <span className="c2-small">{c.preview.nOfM(shown.length, views.length)}</span>
            </div>
            {lineList}
          </div>
          <div className="c2-act">
            <span className={`c2-state c2-chip ${st.cls}`} data-testid="care-share-state" data-state={row?.kind ?? "previewed"}>{st.text}</span>
            <h4 className="c2-hd kicker" style={{ marginTop: 4 }}>{c.preview.happens}</h4>
            <p className="c2-body">{kind === "shown" ? c.preview.shown : c.act.sendNote}</p>
            {hasClips && <p className="c2-small">{c.preview.clips}</p>}
            <div className="c2-see" data-testid="care-preview" aria-labelledby="c2-pv-t" role="group">
              <span id="c2-pv-t" className="k">{c.preview.title}</span>
              {shown.length === 0 ? <span className="e" data-testid="care-preview-empty">{c.preview.empty}</span> : shown.map((v) => (
                <span key={v.id} className="r"><b>{v.n}</b>{v.t}</span>
              ))}
            </div>
            {kind === "shown" && <button type="button" className="c2-btn fill wide" disabled={shown.length === 0} onClick={openRoom} data-testid="care-show-room" {...(room ? {} : primaryMoveStamp)}>{c.act.show}</button>}
            <div className="c2-row">
              <button type="button" className={`c2-btn ${row?.kind === "pdf" ? "ok" : kind === "sent" ? "fill" : "line"}`} disabled={shown.length === 0} onClick={() => void makePdf()} data-testid="care-make-pdf" {...(kind === "sent" ? primaryMoveStamp : {})}>{row?.kind === "pdf" ? c.act.pdfMade : c.act.pdf}</button>
              <button type="button" className={`c2-btn ${row?.kind === "sent" ? "sent" : "line"}`} disabled={shown.length === 0} onClick={() => void send()} data-testid="care-send">{c.act.send}</button>
            </div>
            {pdfError && <p role="alert" className="c2-small">{c.act.pdfFailed}</p>}
            <p className="c2-small">{c.act.sendNote}</p>
          </div>
        </div>
      </section>
      {room$}
    </>
  );
}

/** The room: temporary full screen on the shared dialog layer. Close, Escape,
 *  a lock (the page hides) or leaving the app closes it. */
export function Room({ title, rows, onClose, primaryMoveStamp }: { childName: string; title: string; rows: readonly LineView[]; onClose: () => void; primaryMoveStamp?: Readonly<Record<string, string>> }) {
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang);
  const closed = useRef(false);
  const close = useCallback(() => { if (closed.current) return; closed.current = true; onClose(); }, [onClose]);
  const { ref: dialogRef, requestClose, onBackdropClick } = useDialog<HTMLElement>({ open: true, onClose: close });
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") close(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", close);
    // Leaving the screen is handled by the owner (VisitScreenCard's unmount); a
    // cleanup here would close the room on React's development double mount.
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", close);
    };
  }, [close]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div data-arbor-dialog-layer onClick={onBackdropClick} className="arbor-app c2-room-layer">
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="c2-room-t" dir={uiLang === "he" ? "rtl" : "ltr"}
        onClick={(event) => event.stopPropagation()} className="c2-room" data-testid="care-room">
        {/* AB-Care-D (polish 2 Dec): a white sheet over a navy scrim — the kind chip and how it closes, the title, the counts, the foot, Close. */}
        <div className="c2-room-hd">
          <span className="c2-chip shown">{c.room.kicker}</span>
          <span className="k">{c.room.closes}</span>
        </div>
        <h2 id="c2-room-t">{title}</h2>
        <ul>
          {rows.map((r) => <li key={r.id}><b>{r.n}</b><span><strong>{r.t}</strong><small>{r.s}</small></span></li>)}
        </ul>
        <p>{c.room.foot}</p>
        <button type="button" onClick={requestClose} data-testid="care-room-close" {...primaryMoveStamp}>{c.room.close}</button>
      </section>
    </div>,
    document.body,
  );
}

export const fmtShort = (iso: string, lang: string) => fmtDayV10(iso, lang === "he" ? "he" : "en");
