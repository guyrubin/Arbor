import React, { useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { DsRoot } from "../../design/primitives";
import { DOMAIN_IDS, domainName, type DomainId } from "../../lib/domains/registry";
import { areaGuess, shelfForArea } from "../../lib/areas/momentOffer";
import { track } from "../../lib/analytics";
import type { BehaviorLog } from "../../types";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { Modal } from "../ui/Modal";
import { Receipt, undoThen } from "../ui/Receipt";
import { keepCopy } from "./keepCopy";
import "./keep.css";

type Stage = { at: "open" } | { at: "picking" } | { at: "saving" } | { at: "kept"; log: BehaviorLog; area: DomainId | null } | { at: "failed" };

const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** The dashed leaf: Arbor's pencil (CAP-Device 1). */
function PencilLeaf() {
  return (
    <svg className="kp-leaf" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 C17 7 17 17 12 21 C7 17 7 7 12 3Z" />
    </svg>
  );
}

/**
 * H30 (board CAP-Device 1) — "Keep in Arbor: …" from Siri / Google Assistant.
 * The words arrive as text (Arbor never hears the voice), are shown exactly
 * as heard, and wait in pencil with Arbor's guess of the area (lib/areas
 * momentOffer, on the device, no model call). Keep writes ONE moment in the
 * parent's words on that area's shelf (receipt + Undo); Another area picks
 * from the eight; a date goes to the family plan's review instead. Closing
 * the sheet keeps nothing. Adults only: KeepInboundGate never opens it while
 * Kid Mode is open.
 */
export function KeepHeardSheet({ words, at, onClose, onToPlan }: { words: string; at: number; onClose: () => void; onToPlan: () => void }) {
  const { addMoment, deleteLog } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = keepCopy[lang];
  const compact = useCompactSurface();
  const [guess] = useState<DomainId | null>(() => areaGuess(words));
  const [stage, setStage] = useState<Stage>({ at: "open" });
  const time = c.today(hhmm(at));

  const keep = async (area: DomainId | null) => {
    setStage({ at: "saving" });
    const log = await addMoment(words, { ...(area ? { shelf: shelfForArea(area, words) } : {}), callerShowsFailure: true });
    if (!log) { setStage({ at: "failed" }); return; }
    track("keep_inbound_kept", { via: "voice", filed: area ? "area" : "none" });
    setStage({ at: "kept", log, area });
  };

  const kept = stage.at === "kept" ? stage : null;
  const body = (
    <DsRoot composition={compact ? "phone" : "desk"} className="kp">
      <div className="kp-card" data-testid="keep-heard" data-stage={stage.at}>
        {/* The sheet's title already names Arbor (board: "Arbor · in pencil until you keep it"). */}
        {!kept && (
          <div className="kp-head">
            <span className="small">{c.pencil}</span>
          </div>
        )}
        <div className={kept ? "kp-draft kept" : "kp-draft"}>
          <PencilLeaf />
          <div className="kp-draft-text">
            <span className="kp-meta">{guess ? c.meta(domainName(guess, t), time) : c.noArea(time)}</span>
            {/* The words exactly as the assistant heard them: the parent's ink, never rewritten. */}
            <q className="kp-words" dir="auto" aria-label={c.heardLabel}>{words}</q>
          </div>
        </div>
        {stage.at === "picking" && (
          <div className="kp-pick" role="group" aria-label={c.pick}>
            {DOMAIN_IDS.map((d) => (
              <button key={d} type="button" className="btn ghost sm" onClick={() => void keep(d)} data-pick={d}>{domainName(d, t)}</button>
            ))}
          </div>
        )}
        {stage.at === "failed" && <p role="alert" className="small kp-err">{c.failed}</p>}
        {kept ? (
          <>
            <Receipt
              testId="keep-heard-receipt"
              undo={{ label: c.undo, testId: "keep-heard-undo", onUndo: undoThen(() => deleteLog(kept.log.id), () => setStage({ at: "open" })) }}
            >
              {kept.area ? c.kept(domainName(kept.area, t)) : c.keptNoArea}
            </Receipt>
            <button type="button" className="btn primary" onClick={onClose} data-testid="keep-heard-done">{c.done}</button>
          </>
        ) : (
          <>
            <div className="kp-actions">
              <button type="button" className="btn primary" disabled={stage.at === "saving"} onClick={() => void keep(guess)} data-testid="keep-heard-keep">{c.keep}</button>
              <button type="button" className="btn ghost" disabled={stage.at === "saving"} aria-expanded={stage.at === "picking"} onClick={() => setStage(stage.at === "picking" ? { at: "open" } : { at: "picking" })} data-testid="keep-heard-another">{c.another}</button>
            </div>
            <button type="button" className="ds-link kp-plan" disabled={stage.at === "saving"} onClick={onToPlan} data-testid="keep-heard-plan">{c.toPlan}</button>
            <span className="small kp-foot">{c.foot}</span>
          </>
        )}
      </div>
    </DsRoot>
  );
  return compact ? (
    <Sheet open onClose={onClose} title={c.title}>{body}</Sheet>
  ) : (
    <Modal open onClose={onClose} title={c.title} maxWidth="max-w-md">{body}</Modal>
  );
}
