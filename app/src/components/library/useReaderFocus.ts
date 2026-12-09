/** Keyboard and screen-reader basics for the book reader (Kids Studio wave 5 play pass, the same
 *  rule as missions/useStepFocus): opening a book puts focus inside the reader (it was left on the
 *  shelf tile behind it), and each page turn — a new page, the decision's cards, the END screen —
 *  puts it on the new page's main control, or on the page's words when that control is still
 *  waiting (an art state holding Next). A turn moves focus only when it was lost (the page body,
 *  nothing, or a node of the old page) or sat on the page itself; a control in the reader's bar
 *  (Close, Sound) keeps it. */
import { useEffect, useRef, type RefObject } from "react";

/** The page's main control, in preference order; the page's words last. */
export const READER_FOCUS_ORDER: readonly string[] = [
  "[data-book-open]",
  "[data-book-choose]",
  "[data-choice-card]",
  "[data-book-next]",
  "[data-book-read-again]",
  "section[data-book-text]",
  "[data-book-back]",
  "[data-book-close]",
];

type Focusable = { focus(): void; disabled?: boolean };
export function readerFocusTarget(root: { querySelector(sel: string): unknown } | null): Focusable | null {
  if (!root) return null;
  for (const sel of READER_FOCUS_ORDER) {
    const el = root.querySelector(sel) as Focusable | null;
    if (el && !el.disabled) return el;
  }
  return null;
}

/** Should focus move? Opening: unless it is already inside the reader. A turn: only when lost or
 *  on the page (the stage), never away from the reader's bar or anything outside. */
export function readerFocusShouldMove(opening: boolean, active: Element | null, reader: Node, stage: Node | null, doc: Document): boolean {
  if (opening) return !(active && reader.contains(active));
  if (!active || active === doc.body || active === doc.documentElement || !active.isConnected) return true;
  return !!stage && stage.contains(active);
}

export function useReaderFocus(reader: RefObject<HTMLElement | null>, stage: RefObject<HTMLElement | null>, step: string): void {
  const first = useRef(true);
  useEffect(() => {
    const opening = first.current;
    first.current = false;
    if (typeof document === "undefined") return;
    const root = reader.current;
    if (!root || !readerFocusShouldMove(opening, document.activeElement, root, stage.current, document)) return;
    const target = readerFocusTarget(root);
    if (target && target !== (document.activeElement as unknown)) target.focus();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opening and per turn
}
