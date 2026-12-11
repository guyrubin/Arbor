/** Keyboard and screen-reader basics for a mission's steps (Kids Studio wave 5, play pass): when a
 *  mission moves to a new step, the control that carried the child there is usually gone (its
 *  button belonged to the old step), and the browser drops focus to the page body. This moves it to
 *  the new step's own first control instead, so a keyboard, a switch or a screen reader carries on
 *  from where the child is. It never steals focus from something still on screen (the bar's Sound
 *  or Home, a picture the child is still choosing from): it acts only when focus was lost (body,
 *  nothing, or a node no longer in the page) or sits inside the mission itself. */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/** Where focus may move: the first match of `selector` in the mission, else its first button. */
export function stepFocusTarget(root: ParentNode | null, selector?: string | null): HTMLElement | null {
  if (!root) return null;
  const preferred = selector ? root.querySelector<HTMLElement>(selector) : null;
  return preferred ?? root.querySelector<HTMLElement>("button:not([disabled])");
}

/** Focus was lost (or is ours to move): body, nothing, a detached node, or inside the mission. */
export function stepFocusLost(active: Element | null, root: Node | null, doc: Document): boolean {
  if (!active || active === doc.body || active === doc.documentElement) return true;
  if (!active.isConnected) return true;
  return !!root && root.contains(active);
}

/**
 * Move focus to the new step's first control whenever `step` changes. `onMount` also does it on the
 * first render (a mission that replaces the screen it was opened from). `selector` picks the step's
 * main control when its first button is not the right one.
 * `sync` (Kids Studio wave 8, Wind-up Racer): move it in the same commit that swapped the step (a
 * layout effect, before the browser paints or runs another task), so the page body never holds
 * focus between two steps; fixed per call site. Default: after paint, as before.
 */
export function useStepFocus(root: RefObject<HTMLElement | null>, step: string, selector?: string | null, onMount = false, sync = false): void {
  const first = useRef(true);
  const useStepEffect = sync ? useLayoutEffect : useEffect;
  useStepEffect(() => {
    const skip = first.current && !onMount;
    first.current = false;
    if (skip || typeof document === "undefined") return;
    const el = root.current;
    if (!el || !stepFocusLost(document.activeElement, el, document)) return;
    const target = stepFocusTarget(el, selector);
    if (target && target !== document.activeElement) target.focus();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps -- once per new step
}

/** When a mission closes, focus goes back to the door that opened it (`selector`, in the room
 *  behind), instead of the page body — once the room has re-rendered without the mission. Only
 *  when focus was lost; a door that is not on screen (the child went on to a maker) does nothing. */
export function returnFocusTo(selector: string, doc: Document | undefined = typeof document === "undefined" ? undefined : document): void {
  if (!doc) return;
  const active = doc.activeElement;
  if (active && active !== doc.body && active !== doc.documentElement && active.isConnected) return;
  doc.querySelector<HTMLElement>(selector)?.focus();
}
export function useReturnFocus(selector: string): void {
  useEffect(() => () => { setTimeout(() => returnFocusTo(selector), 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- unmount only
}

/** Escape closes the mission (focus inside it). Kid Mode blocks Escape for the whole page with a
 *  document capture listener that stops propagation (KidModeOverlay: Escape never leaves Kid
 *  Mode), so a mission's own onKeyDown never hears it there. This listens at the same document
 *  capture stage (stopPropagation does not stop a second listener on the same node) and acts only
 *  for a key pressed inside the mission; it marks the event handled (defaultPrevented), so the
 *  mission's own onKeyDown, for a host without that lock, does not close twice. */
export function missionEscape(e: Pick<KeyboardEvent, "key" | "target" | "preventDefault">, root: Node | null, onClose: () => void): boolean {
  const target = e.target as Node | null;
  if (e.key !== "Escape" || !root || !target || !root.contains(target)) return false;
  e.preventDefault();
  onClose();
  return true;
}
export function useMissionEscape(root: RefObject<HTMLElement | null>, onClose: () => void): void {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => { missionEscape(e, root.current, () => close.current()); };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once while mounted
}
