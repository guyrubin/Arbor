import React from "react";
import { createPortal } from "react-dom";
import { Sheet, useCompactSurface } from "../ui/Sheet";

/**
 * S6 (T-Answer-System §2 SOURCES, T-Answer-D) — where an answer's side
 * content lives. Nothing competes inside the card, so what Arbor used and
 * what each button makes sit beside it:
 *  - column: the answer view on a desk (>= 1024) portals both cards into the
 *    side column CoachTab draws beside the thread ("listed on the right"
 *    moves focus there, so the column takes programmatic focus);
 *  - sheet: on a phone "See them" opens What Arbor used alone in a bottom
 *    sheet (the buttons already say what they make);
 *  - in place: anywhere else (a narrow drawer, history) it opens under the
 *    card's "Arbor, about …" line, as before.
 * Closed, the content stays mounted (hidden) so its state survives and every
 * supplied line stays in the document.
 */
export default function AnswerSide({ id, toggleId, open, onClose, slot, title, makes, children }: {
  id: string;
  toggleId: string;
  open: boolean;
  onClose: () => void;
  /** The answer view's side column; null outside it. */
  slot?: HTMLElement | null;
  title: string;
  /** What each button makes: beside the card, never inside the phone sheet. */
  makes?: React.ReactNode;
  children: React.ReactNode;
}) {
  const compact = useCompactSurface();
  if (slot) {
    return createPortal(
      <div className="answer-side is-column" id={id} data-testid="answer-used" role="region" aria-label={title} tabIndex={-1}>{children}{makes}</div>,
      slot,
    );
  }
  if (compact && open) {
    return (
      <Sheet open onClose={onClose} title={title}>
        <div className="answer-side is-sheet" id={id} data-testid="answer-used">{children}</div>
      </Sheet>
    );
  }
  return (
    <div id={id} role="region" aria-labelledby={toggleId} hidden={!open} className="answer-side is-inline answer-used" data-testid="answer-used">
      {children}{makes}
    </div>
  );
}
