/**
 * V15 UX-05 / AI-05 — the two states of an AI wait that is not going well.
 *
 *  AiSlowNotice    "Taking longer than usual": one polite announcement (the
 *                  title and body, role=status), a bounded wait meter — a
 *                  track from 0 to the server's deadline, a tick at the usual
 *                  time, the fill at the time waited — with the same facts as
 *                  one line of text (the meter's list alternative; it does not
 *                  re-announce every second), and the surface's own way out.
 *  AiRecoveryCard  the request ended without an answer: what happened in
 *                  plain words, that the parent's words are still here, ONE
 *                  primary Retry (one request per click, disabled while it
 *                  runs) and the surface's approved non-AI fallback beside it.
 *
 * Tokens only; logical properties; the fill does not animate under
 * prefers-reduced-motion. Copy: aiWaitCopy.ts (EN + HE together).
 */
import React, { useEffect, useRef } from "react";
import Icon from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { aiWaitCopy } from "./aiWaitCopy";
import { AI_WAIT, waitSeconds, type AiWaitFailure, type AiWaitSurface } from "../../lib/aiWaitPolicy";
import "./aiWait.css";

export function AiSlowNotice({ surface, elapsedMs, onStop, testId, children }: {
  surface: AiWaitSurface;
  elapsedMs: number;
  /** Stop waiting: the surface drops the pending reply and keeps the words. */
  onStop?: () => void;
  testId?: string;
  children?: React.ReactNode;
}) {
  const { uiLang } = useLanguage();
  const copy = aiWaitCopy(uiLang);
  const { usualMs, limitMs } = AI_WAIT[surface];
  const ref = useRevealOnMount<HTMLDivElement>();
  const fill = Math.min(1, elapsedMs / limitMs);
  const usualAt = Math.min(1, usualMs / limitMs);
  return <div ref={ref} className="aiwait-card" data-state="slow" data-testid={testId ?? `aiwait-slow-${surface}`}>
    <span className="aiwait-glyph" aria-hidden><Icon name="hourglass_top" size={18} /></span>
    <div className="aiwait-main">
      <div role="status" className="aiwait-head">
        <p className="aiwait-title">{copy.slow.title}</p>
        <p className="aiwait-text">{surface === "describe" ? copy.slow.describeBody : copy.slow.coachBody}</p>
      </div>
      <div className="aiwait-meter" aria-hidden>
        <span className="aiwait-meter-fill" style={{ inlineSize: `${(fill * 100).toFixed(1)}%` }} />
        <span className="aiwait-meter-usual" style={{ insetInlineStart: `${(usualAt * 100).toFixed(1)}%` }} />
      </div>
      <p className="aiwait-meter-line" aria-live="off" aria-label={copy.slow.meterLabel} data-testid="aiwait-meter-line">
        {copy.slow.meter(waitSeconds(elapsedMs), waitSeconds(usualMs), waitSeconds(limitMs))}
      </p>
      {children}
      {onStop && <div className="aiwait-actions">
        <button type="button" className="aiwait-secondary" onClick={onStop} data-testid="aiwait-stop">
          <Icon name="stop_circle" size={18} /><span>{copy.slow.stop}</span>
        </button>
      </div>}
    </div>
  </div>;
}

/** Bring the card into view once, when it appears (it can mount below the
 *  fold under a long form); no smooth scroll under reduced motion. */
function useRevealOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.scrollIntoView !== "function") return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, []);
  return ref;
}

const FAILURE_ICON: Record<AiWaitFailure, string> = { timeout: "schedule", offline: "cloud_off", error: "sync" };

export function AiRecoveryCard({ failure, onRetry, retrying = false, keptLine = true, testId, children }: {
  failure: AiWaitFailure;
  /** Absent → no Retry (the surface knows re-sending cannot help). */
  onRetry?: () => void;
  retrying?: boolean;
  /** "Everything you wrote is still here" — off where nothing was typed. */
  keptLine?: boolean;
  testId?: string;
  /** The approved non-AI fallback(s), rendered after Retry. */
  children?: React.ReactNode;
}) {
  const { uiLang } = useLanguage();
  const copy = aiWaitCopy(uiLang);
  const words = copy.failed[failure];
  const ref = useRevealOnMount<HTMLDivElement>();
  return <div ref={ref} className="aiwait-card" data-state={failure} role="alert" data-testid={testId ?? "aiwait-recovery"} data-failure={failure}>
    <span className="aiwait-glyph" aria-hidden><Icon name={FAILURE_ICON[failure]} size={18} /></span>
    <div className="aiwait-main">
      <p className="aiwait-title">{words.title}</p>
      <p className="aiwait-text">{words.body}</p>
      {keptLine && <p className="aiwait-kept" data-testid="aiwait-kept"><Icon name="check" size={16} /><span>{copy.failed.kept}</span></p>}
      <div className="aiwait-actions">
        {onRetry && <button type="button" className="aiwait-primary" onClick={onRetry} disabled={retrying} data-testid="aiwait-retry">
          <Icon name="sync" size={18} /><span>{retrying ? copy.failed.retrying : copy.failed.retry}</span>
        </button>}
        {children}
      </div>
    </div>
  </div>;
}
