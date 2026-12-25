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

/** Choose by physical position, including mirrored houses and staggered toys.
 * Tab still leaves the board normally. */
export function moveAmongPlaces(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented) return;
  const direction = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(event.key);
  if (direction < 0) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  const origin = buttons.find(button => button === event.target)?.getBoundingClientRect();
  if (!origin) return;
  let next: HTMLButtonElement | undefined;
  let best = Infinity;
  for (const button of buttons) {
    const box = button.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const dx = box.left + box.width / 2 - origin.left - origin.width / 2;
    const dy = box.top + box.height / 2 - origin.top - origin.height / 2;
    const forward = (direction < 2 ? dx : dy) * (direction % 2 ? 1 : -1);
    const across = Math.abs(direction < 2 ? dy : dx);
    if (forward < 1 || across > forward * 2) continue;
    const distance = forward + across * 2;
    if (distance < best) { best = distance; next = button; }
  }
  if (next) { event.preventDefault(); next.focus(); }
}
