import React, { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../lib/domains/registry";
import { readDismissedOffers, shelfForArea, writeDismissedOffers } from "../../lib/areas/momentOffer";
import { waitingMoments, type WaitingMoment } from "./waiting";
import { journalCopy } from "./journalCopy";
import "./journal.css";

type Done = { kind: "kept" } | { kind: "skipped" } | { kind: "failed" };

/**
 * The shared filing queue (AB-Child-D rail "Waiting for you · N to file";
 * B-Portrait-D "From your words · waiting"): the parent's unfiled moments,
 * newest first, each with Arbor's area guess and Keep (files it on that
 * area's shelf, Undo restores the row). Portrait adds "Not this" (this device
 * stops suggesting it; the moment stays in the journal exactly as written).
 * The rows shown are held once the parent acts, so a tap never swaps the next
 * moment in under the finger.
 */
export default function WaitingQueue({ variant, limit = 3, now }: { variant: "rail" | "portrait"; limit?: number; now?: Date }) {
  const { childProfile, behaviorLogs, fileMomentOnShelf, restoreLog } = useArbor();
  const { t, uiLang } = useLanguage();
  const c = journalCopy(uiLang);
  const [dismissed, setDismissed] = useState(() => readDismissedOffers(childProfile.id));
  // Cheap and pure: read on every render so a keep elsewhere drops the row at once.
  const live = waitingMoments(behaviorLogs ?? [], dismissed, now ?? new Date());
  const [held, setHeld] = useState<WaitingMoment[] | null>(null);
  const [done, setDone] = useState<Record<string, Done>>({});
  const [picked, setPicked] = useState<Record<string, DomainId>>({});
  const areaOf = (item: WaitingMoment): DomainId | null => picked[item.log.id] ?? item.guess;
  const items = held ?? live.slice(0, limit);
  if (items.length === 0) return null;
  const hold = () => { if (!held) setHeld(items); };

  const keep = (item: WaitingMoment) => {
    const d = areaOf(item);
    if (!d) return;
    hold();
    fileMomentOnShelf(item.log.id, shelfForArea(d, item.words), undefined, item.log)
      .then(() => setDone((d) => ({ ...d, [item.log.id]: { kind: "kept" } })), () => setDone((d) => ({ ...d, [item.log.id]: { kind: "failed" } })));
  };
  const skip = (item: WaitingMoment) => {
    hold();
    const next = new Set(dismissed);
    next.add(item.log.id);
    writeDismissedOffers(childProfile.id, next);
    setDismissed(next);
    setDone((d) => ({ ...d, [item.log.id]: { kind: "skipped" } }));
  };
  const undo = (item: WaitingMoment) => {
    const state = done[item.log.id];
    if (state?.kind === "kept") void restoreLog(item.log);
    if (state?.kind === "skipped") {
      const next = new Set(dismissed);
      next.delete(item.log.id);
      writeDismissedOffers(childProfile.id, next);
      setDismissed(next);
    }
    setDone((d) => { const { [item.log.id]: _gone, ...rest } = d; return rest; });
  };
  const waitingN = live.filter((w) => !done[w.log.id]).length;

  return (
    <section className={`wq wq-${variant}`} aria-labelledby={`wq-h-${variant}`} data-testid={`waiting-${variant}`}>
      <div className="wq-head">
        <h2 className="jhd" id={`wq-h-${variant}`}><i aria-hidden="true" />{variant === "rail" ? c.waiting : c.waitingWords}</h2>
        {waitingN > 0 && <span className="jpill" data-testid="waiting-count">{c.toFile(waitingN)}</span>}
      </div>
      <ul className="wq-list">
        {items.map((item) => {
          const state = done[item.log.id];
          const d = areaOf(item);
          const area = d ? domainShortName(d, t) : "";
          return (
            <li key={item.log.id} className="wq-item" data-testid="waiting-item" data-state={state?.kind ?? "open"}>
              <p className="wq-q" dir="auto">{t("elev.loop.ms.quoted", { text: item.words })}</p>
              {state?.kind === "kept" || state?.kind === "skipped" ? (
                <div className="wq-row">
                  <span className="wq-done" role="status">{state.kind === "kept" ? c.keptUnder(d ? domainName(d, t) : "") : c.leftOut}</span>
                  <button type="button" className="jbtn ghost" onClick={() => undo(item)} data-testid="waiting-undo">{c.undo}</button>
                </div>
              ) : (
                <div className="wq-row">
                  {item.guess ? (
                    <span className="wq-m"><span>{c.thinks}</span> <b>{area}</b></span>
                  ) : (
                    <label className="wq-m wq-pick">
                      <span>{c.whichArea}</span>
                      <select value={picked[item.log.id] ?? ""} onChange={(e) => { const v = e.target.value as DomainId; setPicked((p) => ({ ...p, [item.log.id]: v })); }} data-testid="waiting-pick">
                        <option value="" disabled>{c.pickArea}</option>
                        {DOMAIN_IDS.map((id) => <option key={id} value={id}>{domainShortName(id, t)}</option>)}
                      </select>
                    </label>
                  )}
                  <button type="button" className="jbtn lav" onClick={() => keep(item)} disabled={!d} data-testid="waiting-keep" aria-label={d ? `${c.keep}: ${area}` : c.keep}>{c.keep}</button>
                  {variant === "portrait" && <button type="button" className="jbtn line" onClick={() => skip(item)} data-testid="waiting-skip">{c.notThis}</button>}
                </div>
              )}
              {state?.kind === "failed" && <p className="wq-failed" role="alert">{c.failed}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
