import type { KeyboardEvent } from "react";

/** Navigate the rendered rows. Narrow phones split each instrument into two rows,
 * so stepping through the DOM would take the child to a different column. */
export function moveOnBoard(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented) return;
  const direction = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(event.key);
  if (direction < 0) return;
  const pads = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-beat-pad]"));
  const from = pads.find(button => button === event.target);
  if (!from) return;
  const horizontal = direction < 2;
  const sign = direction % 2 ? 1 : -1;
  const origin = from.getBoundingClientRect();
  let distance = Infinity;
  let next: HTMLButtonElement | undefined;
  for (const pad of pads) {
    const box = pad.getBoundingClientRect();
    const x = box.left - origin.left, y = box.top - origin.top;
    const forward = sign * (horizontal ? x : y);
    if (Math.abs(horizontal ? y : x) < 2 && forward > 0 && forward < distance) {
      distance = forward;
      next = pad;
    }
  }
  if (!next) return;
  event.preventDefault();
  next.focus();
}
