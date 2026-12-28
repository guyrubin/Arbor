import React from "react";
import type { ParentArt } from "../../lib/parentArt";
import "./emptyState.css";

/**
 * EmptyState — the ONE empty-state shape (masterplan 4.3: "EmptyStates that
 * TEACH"). Centered column: optional ghost `preview` of the filled state,
 * optional icon/illustration, headline, body, one primary `cta`, and an
 * optional freeform `action` node (kept for back-compat).
 *
 * TEACH-EMPTY CONVENTIONS (2025 pattern — copy lives in i18n, en+he):
 *  - `preview` shows a ghosted/muted miniature of what the FILLED state will
 *    look like (compose it from <GhostBlock/> rows) so the empty screen
 *    teaches instead of apologizing. It is decorative: rendered aria-hidden,
 *    non-interactive, faded out toward the bottom.
 *  - Copy is encouraging and forward-looking ("the story starts with one
 *    moment"), states what the first item will become, and offers exactly
 *    ONE clear next step (`cta` + `onCta`). Never celebrate the zero itself,
 *    never render counts of nothing, never guilt ("you haven't…").
 *  - Clinical firewall applies to empty copy too: plain activity facts only —
 *    no %, verdicts, or trend language.
 *
 * ILLUSTRATION: an optional painting (`lib/parentArt.ts` EMPTY_ART) that fills
 * its half of the block edge to edge, in place of the icon (painted home, 28 Dec
 * 2026). Decorative (alt=""), lazy, never a child or a family's photo.
 */
export function EmptyState({
  icon,
  headline,
  body,
  action,
  className = "",
  preview,
  cta,
  onCta,
  ctaTestId,
  illustration,
  artTestId = "empty-state-art",
}: {
  icon?: React.ReactNode;
  /** A parent-register picture shown instead of the icon (decorative). */
  illustration?: ParentArt;
  /** The painting's test id, when a surface keeps its own. */
  artTestId?: string;
  headline: string;
  body?: string;
  /** Freeform node under the body (legacy slot — e.g. a code sample). */
  action?: React.ReactNode;
  className?: string;
  /** Ghosted miniature of the filled state (decorative, aria-hidden). */
  preview?: React.ReactNode;
  /** Label for the ONE primary action. Rendered only with `onCta`. */
  cta?: string;
  onCta?: () => void;
  ctaTestId?: string;
}) {
  return (
    <div className={`empty-state${illustration ? " has-art" : ""} ${className}`.trim()}>
      <div className="empty-state-in">
      {preview && (
        <div
          aria-hidden
          className="w-full select-none pointer-events-none mb-1"
          style={{
            opacity: 0.55,
            maskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
          }}
        >
          {preview}
        </div>
      )}
      {illustration ? (
        <figure aria-hidden data-testid={artTestId} className="empty-state-art">
          <img src={illustration.src} srcSet={illustration.srcSet} alt="" loading="lazy" decoding="async" draggable={false} />
        </figure>
      ) : null}
      <div className="empty-state-words">
      {!illustration && icon && <div style={{ color: "var(--arbor-clay)" }}>{icon}</div>}
      <h3 dir="auto">{headline}</h3>
      {body && <p dir="auto">{body}</p>}
      {cta && onCta && (
        <button type="button" onClick={onCta} data-testid={ctaTestId} className="empty-state-cta min-h-[44px]" dir="auto">
          {cta}
        </button>
      )}
      {action && <div className="pt-1">{action}</div>}
      </div>
      </div>
    </div>
  );
}

/**
 * GhostBlock — a static muted placeholder block for composing teach-empty
 * `preview` miniatures. Deliberately NOT the pulsing `arbor-skeleton` class:
 * a ghost preview is not loading, so it must not animate (and stays quiet
 * under prefers-reduced-motion by construction).
 */
export function GhostBlock({
  className = "",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden
      className={`rounded-lg ${className}`}
      style={{ background: "var(--arbor-paper-deep)", ...style }}
    />
  );
}

export default EmptyState;
