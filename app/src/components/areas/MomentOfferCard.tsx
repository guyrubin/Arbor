import React, { useMemo, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { Icon } from "../ui/Icon";
import { useComposition } from "../../design/useComposition";
import { DOMAIN_IDS, domainName, type DomainId } from "../../lib/domains/registry";
import { momentOfferFor, readDismissedOffers, shelfForArea, writeDismissedOffers, type MomentOffer } from "../../lib/areas/momentOffer";
import type { BehaviorLog } from "../../types";
import type { AreaCopy } from "./areaCopy";

type Stage = { kind: "open" } | { kind: "picking" } | { kind: "kept"; to: DomainId; previous: BehaviorLog } | { kind: "skipped" } | { kind: "failed" };

/**
 * H17 (board CAP-Areas "Arbor heard, from your words this week") — the newest
 * unfiled moment in the parent's own words that sounds like this area, offered
 * to it: Keep here (files it on the area's shelf, Undo restores the row) ·
 * Another area (the eight areas; the pick files it there) · Not this (this
 * device stops offering it; the moment stays in the journal as written).
 * Arbor's guess is pencil: nothing is filed without the tap.
 */
export default function MomentOfferCard({ domain, copy }: { domain: DomainId; copy: AreaCopy }) {
  const { childProfile, behaviorLogs, fileMomentOnShelf, restoreLog } = useArbor();
  const { t } = useLanguage();
  const phone = useComposition() === "phone";
  const [dismissed, setDismissed] = useState(() => readDismissedOffers(childProfile.id));
  // The offer is held once shown, so a keep or a skip does not swap in the next moment under the finger.
  const live = useMemo(() => momentOfferFor(domain, behaviorLogs, dismissed), [domain, behaviorLogs, dismissed]);
  const [held, setHeld] = useState<MomentOffer | null>(null);
  const offer = held ?? live;
  const [stage, setStage] = useState<Stage>({ kind: "open" });
  if (!offer) return null;

  const keep = (to: DomainId) => {
    setHeld(offer);
    const previous = offer.log;
    fileMomentOnShelf(previous.id, shelfForArea(to, offer.words), undefined, previous)
      .then(() => setStage({ kind: "kept", to, previous }), () => setStage({ kind: "failed" }));
  };
  const skip = () => {
    setHeld(offer);
    const next = new Set(dismissed);
    next.add(offer.log.id);
    writeDismissedOffers(childProfile.id, next);
    setDismissed(next);
    setStage({ kind: "skipped" });
  };
  const undo = () => {
    if (stage.kind === "kept") {
      void restoreLog(stage.previous);
    } else if (stage.kind === "skipped") {
      const next = new Set(dismissed);
      next.delete(offer.log.id);
      writeDismissedOffers(childProfile.id, next);
      setDismissed(next);
    }
    setHeld(null);
    setStage({ kind: "open" });
  };

  const done = stage.kind === "kept" || stage.kind === "skipped";
  const label = stage.kind === "kept" ? copy.heard.keptLabel : stage.kind === "skipped" ? copy.heard.skippedLabel : phone ? copy.phone.heard : copy.heard.label;
  const line = stage.kind === "kept" ? copy.heard.kept(domainName(stage.to, t))
    : stage.kind === "skipped" ? copy.heard.skipped
    : copy.heard.thinks(domainName(offer.guess, t));

  return (
    <section className={`ar-heard${stage.kind === "kept" ? " kept" : ""}`} aria-labelledby="ar-heard-h" data-testid="area-heard" data-stage={stage.kind}>
      <span className="ar-heard-ic" aria-hidden="true"><Icon name="auto_awesome" size={20} /></span>
      <div className="ar-heard-text">
        <p id="ar-heard-h" className="ar-heard-label">{label}</p>
        <p className="ar-heard-q" dir="auto">{t("elev.loop.ms.quoted", { text: offer.words })}</p>
        <p className="ar-heard-line" role="status">{line}</p>
        {stage.kind === "failed" && <p className="ar-heard-line" role="alert">{copy.heard.failed}</p>}
        {stage.kind === "picking" && (
          <div className="ar-heard-pick" role="group" aria-label={copy.heard.pick}>
            {DOMAIN_IDS.filter((d) => d !== domain).map((d) => (
              <button key={d} type="button" className="ar-pill" onClick={() => keep(d)} data-pick={d}>{domainName(d, t)}</button>
            ))}
          </div>
        )}
      </div>
      <div className="ar-heard-actions">
        {(stage.kind === "open" || stage.kind === "failed") && (
          <>
            <button type="button" className="ar-btn primary" onClick={() => keep(domain)} data-testid="area-heard-keep">{copy.heard.keep}</button>
            <button type="button" className="ar-btn" onClick={() => setStage({ kind: "picking" })} data-testid="area-heard-another">{copy.heard.another}</button>
            <button type="button" className="ar-link-btn" onClick={skip} data-testid="area-heard-skip">{copy.heard.notThis}</button>
          </>
        )}
        {done && <button type="button" className="ar-link-btn" onClick={undo} data-testid="area-heard-undo">{copy.heard.undo}</button>}
      </div>
    </section>
  );
}
