import React, { useState } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { fmtDayTimeV10, fmtTimeV10 } from "../../../lib/formatDate";
import { PROFESSION_KEY } from "../../../lib/appointmentLabel";
import { isAppointmentProfession } from "../../../lib/careTrack";
import type { LedgerEntry } from "../../../lib/care/shareLedger";
import type { ShareGrant } from "../../../types";
import { careR2Copy } from "./careR2Copy";

/* H35 — ONE ledger of what was shared about the child (AB-Care-D "Shared
   about Dylan"): every row says its kind (shown in the room, PDF made, sent
   once, ongoing access), when, for whom, what, and what was kept. Ongoing
   access is a live professional or viewer grant with Stop; family adults are
   set under People and sharing. */

export type AccessState = { state: "signed-out" | "loading" | "failed" } | { state: "ready"; grants: ShareGrant[] };

export function whoLabel(who: string, t: (k: string, v?: Record<string, string | number>) => string, recordLabel: string): string {
  if (isAppointmentProfession(who)) return t(PROFESSION_KEY[who]);
  if (who.startsWith("reports")) return recordLabel;
  const key = `elev.carehonesty.consult.audience.${who}`;
  const label = t(key);
  return label === key ? who : label;
}

export default function LedgerCard({ childName, rows, access, onStop, onPeople }: {
  childName: string;
  rows: readonly LedgerEntry[];
  access: AccessState;
  onStop: (grant: ShareGrant) => Promise<void>;
  onPeople: () => void;
}) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang).ledger;
  const [stopping, setStopping] = useState<string | null>(null);
  const [msg, setMsg] = useState<"stopped" | "failed" | null>(null);
  const live = access.state === "ready" ? access.grants.filter((g) => !g.revokedAt && (!g.expiresAt || Date.parse(g.expiresAt) > Date.now()) && g.accessMode !== "family_workspace") : [];
  const stop = async (g: ShareGrant) => {
    setStopping(g.id);
    setMsg(null);
    try { await onStop(g); setMsg("stopped"); } catch { setMsg("failed"); } finally { setStopping(null); }
  };
  const what = (r: LedgerEntry) => (c.what[r.what as keyof typeof c.what] ?? c.what.summary)(r.lines ?? 0);
  const when = (r: LedgerEntry) => (r.kind === "shown" && r.endAt ? `${fmtDayTimeV10(r.at, lang)}–${fmtTimeV10(r.endAt, lang)}` : fmtDayTimeV10(r.at, lang));

  return (
    <section className="c2-card" aria-labelledby="c2-ledger-t" data-testid="care-ledger">
      <div className="c2-between">
        <h2 id="c2-ledger-t" className="c2-hd kicker"><i aria-hidden="true" />{c.title(childName)}</h2>
        <span className="c2-small" data-testid="care-ledger-live">{c.live(live.length)}</span>
      </div>
      {live.map((g) => (
        <div key={g.id} className="c2-lg" data-testid="care-ledger-row" data-kind="access">
          <div className="min-w-0 flex flex-col gap-1">
            <span className="c2-chip access" style={{ alignSelf: "flex-start" }}>{c.kind.access}</span>
            <p><bdi dir="ltr" className="font-bold break-all">{g.recipientEmail}</bdi> · {t(`share.role.${g.role}`)}</p>
            <p className="c2-small">{c.kept.access}{g.expiresAt ? ` · ${fmtDayTimeV10(g.expiresAt, lang)}` : ""}</p>
          </div>
          <button type="button" className="c2-btn line" disabled={stopping === g.id} onClick={() => void stop(g)} data-testid="care-ledger-stop">{stopping === g.id ? c.stopping : c.stop}</button>
        </div>
      ))}
      {rows.map((r) => (
        <div key={r.id} className="c2-lg" data-testid="care-ledger-row" data-kind={r.kind}>
          <div className="min-w-0 flex flex-col gap-1">
            <span className={`c2-chip ${r.kind}`} style={{ alignSelf: "flex-start" }}>{c.kind[r.kind]}</span>
            <p><b>{whoLabel(r.who, t, c.who.record)}</b> · {what(r)}</p>
            <p className="c2-small">{when(r)} · {c.kept[r.kind]}</p>
          </div>
        </div>
      ))}
      {rows.length === 0 && live.length === 0 && <p className="c2-small" data-testid="care-ledger-empty">{c.empty}</p>}
      {access.state === "failed" && <p className="c2-small">{c.unavailable}</p>}
      {msg && <p role="status" className="c2-small">{msg === "stopped" ? c.stopped : c.stopFailed}</p>}
      <p className="c2-small">{c.foot} <button type="button" className="c2-link" onClick={onPeople}>{c.people}</button></p>
    </section>
  );
}
