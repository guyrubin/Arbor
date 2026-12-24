import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "../../hero/HeroFigure";

/** A press that moves this far is a drag of the room, not a tap on an object (px). */
export const ROOM_DRAG_SLOP = 6;
/** What is left of the glide's speed after one 60 Hz frame. */
const GLIDE = 0.94;

/** A mouse drags the room as a finger does (touch keeps the browser's own scrolling and glide): it
 *  follows the hand and glides on when let go. A drag never counts as a tap on what lies under it. */
export function useRoomDrag(scroller: RefObject<HTMLElement | null>, room: string) {
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof window === "undefined" || !el.addEventListener) return;
    let press: { x: number; left: number } | null = null, dragged = false, last = { x: 0, t: 0 }, speed = 0, glide = 0;
    const down = (e: PointerEvent) => {
      window.cancelAnimationFrame(glide);
      dragged = false;
      if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth - el.clientWidth < 8) return;
      press = { x: e.clientX, left: el.scrollLeft };
      last = { x: e.clientX, t: e.timeStamp };
      speed = 0;
    };
    const move = (e: PointerEvent) => {
      if (!press) return;
      if (!(e.buttons & 1)) { up(); return; }
      const dx = e.clientX - press.x;
      if (!dragged && Math.abs(dx) < ROOM_DRAG_SLOP) return;
      if (!dragged) { dragged = true; el.setAttribute("data-dragging", ""); }
      el.scrollLeft = press.left - dx;
      const dt = Math.max(1, e.timeStamp - last.t);
      speed = 0.6 * speed + 0.4 * ((last.x - e.clientX) / dt);
      last = { x: e.clientX, t: e.timeStamp };
    };
    const up = () => {
      if (!press) return;
      press = null;
      el.removeAttribute("data-dragging");
      if (!dragged || prefersReducedMotion()) return;
      let then = performance.now();
      const roll = (now: number) => {
        const dt = Math.min(48, now - then);
        then = now;
        el.scrollLeft += speed * dt;
        speed *= GLIDE ** (dt / 16.7);
        if (Math.abs(speed) > 0.03) glide = window.requestAnimationFrame(roll);
      };
      glide = window.requestAnimationFrame(roll);
    };
    // The click that ends a drag belongs to the drag.
    const click = (e: MouseEvent) => { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener("pointerdown", down);
    el.addEventListener("click", click, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.cancelAnimationFrame(glide);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [scroller, room]);
}
