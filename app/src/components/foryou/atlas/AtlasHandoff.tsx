import React, { useEffect, useRef, useState } from "react";
import type { LearnActionRequest } from "../../../actionLoop/learnAction";
import { useArbor } from "../../../context/ArborContext";
import { useOnline } from "../../../hooks/useSyncStatus";
import { goToRoute } from "../../../hooks/useHashQuery";
import { learnCardById } from "../../../learn/learnCards";
import type { LearnCard } from "../../../learn/learnLibrary";
import { track } from "../../../lib/analytics";
import type { DomainId } from "../../../lib/domains/registry";
import { sameLocalHistoryRows } from "../../../lib/historyWindow";
import { dayKey } from "../../../practice/signals";
import { useAskAbout } from "../../coach/objects/askAbout";
import { useNowClock } from "../../companion/useNowClock";
import { Icon } from "../../ui/Icon";
import { AtlasNote } from "./AtlasNote";
import { AtlasPractice } from "./AtlasPracticeLink";
import { atlasCopy } from "./atlasCopy";
import { handoffCopy } from "./atlasHandoffCopy";
import { learnSlot } from "./atlasHandoffModel";
import { hasPracticeLink } from "./atlasPractice";
import "./atlasHandoff.css";

interface Props {
  lang: "en" | "he";
  name: string;
  slash: (text: string) => string;
  card: LearnCard;
  compact?: boolean;
  area?: DomainId;
  remember: (key: string) => void;
}

type State =
  | { kind: "idle" | "kept" | "conflict" | "withdrawn" }
  | { kind: "comparing" | "saving" | "failed" | "saved"; request: LearnActionRequest };

export function AtlasHandoff(props: Props) {
  const { childProfile, activeFamilyTopic } = useArbor();
  const now = useNowClock();
  // Resizing, editing a draft or changing language never restarts a write.
  // A new child, topic, day or read never inherits another comparison or note.
  const key = JSON.stringify([childProfile.id, activeFamilyTopic?.id, dayKey(now), props.card.id, props.area]);
  return <StepChoice key={key} {...props} now={now} />;
}

function StepChoice({ card, lang, name, slash, compact, area, remember, now }: Props & { now: Date }) {
  const { childProfile, actionLoop, actionLoopConfirmed, learnSlotReady, commitLearnAction, requestLearnRead } = useArbor();
  const askAbout = useAskAbout();
  const online = useOnline();
  const statusId = React.useId();
  const copy = atlasCopy(lang).r5;
  const c = handoffCopy[lang];
  const [state, setState] = useState<State>({ kind: "idle" });
  const [noteSession, setNoteSession] = useState(0);
  const mounted = useRef(true);
  const busy = useRef(false);
  const restoreRetryFocus = useRef(false);
  const primary = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const viewButton = useRef<HTMLButtonElement>(null);
  const slot = learnSlot(actionLoop ?? [], actionLoopConfirmed && learnSlotReady?.(now) !== false, childProfile.id, now, card.id);
  const current = slot.kind === "compare" ? slot.current : null;
  const pending = "request" in state ? state.request : null;
  const changed = pending && current !== pending.expected
    && !sameLocalHistoryRows([current], JSON.stringify([pending.expected]));
  const saving = state.kind === "saving";
  const added = !saving && (slot.kind === "added" || (state.kind === "saved" && !changed
    && !(actionLoop ?? []).some(row => row.acceptanceKey === "learn." + state.request.requestId)));
  const viewOnly = slot.kind === "view" || added;
  const comparing = !viewOnly && !changed && !!pending?.expected;
  const conflict = state.kind === "conflict" || (changed && !saving && !added);
  const failed = state.kind === "failed" && !conflict && !added;
  const day = dayKey(now);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (state.kind === "comparing") keepButton.current?.focus();
    // Disabling a pending action can drop focus onto the document. A
    // delayed result must not steal focus from another control or dialog.
    if (document.activeElement === document.body) {
      if (state.kind === "saved") viewButton.current?.focus();
      if (state.kind === "failed" && restoreRetryFocus.current) primary.current?.focus();
    }
    if (state.kind === "kept" || state.kind === "conflict") primary.current?.focus();
  }, [state.kind]);
  useEffect(() => {
    // Once the listener catches up it alone owns the receipt, including undo.
    if (!saving && pending && slot.kind === "added") setState({ kind: "idle" });
    else if (!saving && pending && changed) setState({ kind: "conflict" });
  }, [saving, pending, changed, slot.kind]);

  const live = () => {
    if (learnCardById(card.id)) return true;
    setState({ kind: "withdrawn" });
    return false;
  };
  const leave = (key: string) => {
    setNoteSession(n => n + 1);
    remember(key);
  };
  const today = (key: string) => { leave(key); goToRoute("overview"); };
  const open = () => {
    if (!live()) return;
    leave("act:open");
    requestLearnRead({ cardId: card.id, source: "foryou-atlas" });
  };
  const ask = () => {
    if (!live()) return;
    leave("act:ask");
    // The existing Learn draft uses only the public topic title. Never supply
    // the selected note, the search string or a child's name as a chip or seed.
    askAbout({ kind: "learn", id: card.id }, undefined, "foryou-atlas-read");
  };

  const choose = async () => {
    if (busy.current || viewOnly || !live()) return;
    if (day !== dayKey(new Date())) { setState({ kind: "conflict" }); return; }
    const request = failed && pending ? pending : {
      childId: childProfile.id, cardId: card.id, day, requestId: crypto.randomUUID(),
      expected: current, recommendation: card.tryToday[lang].trim(),
    };
    if (current && !comparing) {
      setState({ kind: "comparing", request });
      return;
    }
    restoreRetryFocus.current = document.activeElement === primary.current;
    busy.current = true;
    setState({ kind: "saving", request });
    try { track("learn_add_today", { source: "foryou-atlas" }); } catch { /* optional telemetry */ }
    try {
      const result = await commitLearnAction(request);
      if (mounted.current && day === dayKey(new Date())) {
        setState(result === "saved" ? { kind: "saved", request } : { kind: "conflict" });
      }
    } catch {
      if (mounted.current && day === dayKey(new Date())) setState({ kind: "failed", request });
    } finally { busy.current = false; }
  };

  if (state.kind === "withdrawn" || !learnCardById(card.id, now)) return <p role="status" className="atl-note">{c.unavailable}</p>;
  const keep = () => { if (!busy.current) setState({ kind: "kept" }); };
  const status = saving ? (pending?.expected ? c.replacing : copy.adding) : added ? copy.added
    : conflict ? c.changed : failed ? (online ? c.failed : c.offline) : state.kind === "kept" ? c.kept : "";
  return (
    <div className={`atl-handoff${compact ? " compact" : ""}`} onKeyDown={e => {
      if (e.key === "Escape" && comparing && !saving) { e.preventDefault(); e.stopPropagation(); keep(); }
    }}>
      <div className="atl-idea">
        <span className="atl-eyebrow">{added ? c.current : c.preview} · <bdi>{name}</bdi></span>
        <blockquote className="atl-try" dir="auto">{slash(card.tryToday[lang])}</blockquote>
      </div>
      {(comparing || conflict) && current && (
        <div className="atl-existing" data-testid="atlas-current-step">
          <h3 className="atl-hd" id="atl-current-label"><i />{c.current}</h3>
          <p className="atl-p" id="atl-current-step" dir="auto">{current.recommendation}</p>
        </div>
      )}
      <p id={statusId} role="status" aria-atomic="true" data-testid="atlas-save-status" data-state={added ? "ack" : undefined}
        className={failed || conflict ? "atl-note" : saving ? "atl-sr" : added ? "arbor-status" : "atl-handoff-status"}>{status}</p>
      <div className="atl-actions atl-step-actions" aria-busy={saving} data-testid={compact ? "atlas-actions-aside" : "atlas-actions"}>
        {comparing && (
          <button type="button" className="atl-btn pri" ref={keepButton} onClick={keep} disabled={saving}
            aria-describedby="atl-current-label atl-current-step" data-testid="atlas-keep-current">
            {c.keep}
          </button>
        )}
        {(!viewOnly || saving) && (
          <button type="button" ref={primary} className={`atl-btn${!compact && !comparing ? " pri" : ""}`}
            aria-describedby={failed || conflict ? statusId : undefined}
            onClick={() => void choose()} disabled={saving} data-testid={comparing ? "atlas-replace-today" : "atlas-add-today"}>
            <Icon name={failed ? "refresh" : current ? "swap_horiz" : "add_task"} size={16} />
            {saving ? status : failed ? c.retry : comparing ? c.replace : current ? c.compare : copy.add}
          </button>
        )}
        {(viewOnly || current || failed || conflict) && !saving && (
          <button type="button" className={added && !compact ? "atl-btn pri" : "atl-btn"} ref={viewButton} onClick={() => today("act:today")} data-atlas-key="act:today" data-testid="atlas-view-today">
            {c.view}{added && <Icon name="arrow_forward" size={16} className="rtl:-scale-x-100" />}
          </button>
        )}
      </div>
      {!compact && area && <AtlasNote key={noteSession} area={area} lang={lang} />}
      {!compact && hasPracticeLink(card.id) && (
        <AtlasPractice cardId={card.id} disabled={saving} lang={lang} now={now} slash={slash} onOpen={() => today("act:practice")} />
      )}
      <div className="atl-actions">
        <button type="button" className="atl-btn wide" onClick={open} data-atlas-key="act:open" data-testid="atlas-open-read">
          <Icon name="menu_book" size={16} />{copy.open}
        </button>
        <button type="button" className="atl-btn wide" onClick={ask} data-atlas-key="act:ask" data-testid="atlas-ask-read" aria-describedby="atl-ask-hint">
          <Icon name="auto_awesome" size={16} />{copy.ask}
        </button>
      </div>
      <p className="atl-small" id="atl-ask-hint">{copy.askNote} {c.ask}</p>
    </div>
  );
}
