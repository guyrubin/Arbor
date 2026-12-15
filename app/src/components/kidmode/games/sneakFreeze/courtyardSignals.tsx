import React, { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../../hero/HeroFigure";
import { Icon } from "../../../ui/Icon";
import type { FieldFit, FieldPoint } from "../../game/fieldLayout";
import type { SneakView } from "./rules";
import type { SneakArt } from "./sneakArt";
import type { SneakSignal } from "./SneakFreeze";

type Bounds = Pick<FieldFit, "width" | "height">;

export function cueAnchor(fit: Bounds, p: FieldPoint, size: number): FieldPoint {
  // Include the pressed edge and the full breathing excursion in the inset.
  const clamp = (v: number, span: number, inset: number) =>
    Math.max(Math.min(inset, span / 2), Math.min(span - inset, v));
  return { x: clamp(p.x, fit.width, size * .56 + 6), y: clamp(p.y, fit.height, size * .63 + 6) };
}

/** In a sunglasses round the cat cannot see. Don't say “Freeze” over a
 * walking signal or whisper “hold” during a stop. */
export function cueEvents(v: SneakView, signal: SneakSignal | null) {
  return v.events.filter(event => !(event === "tell" && v.watcher.sunglasses)
    && !(event === "hint" && signal !== "go"));
}

const names = {
  lemon: ["lemon", "הלימון"],
  wool: ["ball of yarn", "כדור הצמר"],
  bell: ["bell", "הפעמון"],
};

export function cueLine(v: SneakView, signal: SneakSignal | null, rtl: boolean) {
  if (v.done) return "";
  if (v.phase === "tagged") return rtl ? "הגעת לחתול!" : "You reached the cat!";
  if (v.phase === "verdict" && (v.heroPose === "oops" || v.heroPose === "tiptoe")) {
    return rtl ? "בחזרה למחסה." : "Back to cover.";
  }
  if (signal === "stop") return v.phase === "verdict" ? (rtl ? "כל הכבוד, להישאר במקום." : "Stay still.")
    : (rtl ? "לשחרר!" : "Release!");
  if (v.watcher.sunglasses) return rtl ? "משקפי שמש! אפשר להמשיך ללחוץ." : "Sunglasses! Keep going.";
  if (v.phase === "counting" || v.phase === "fake") return rtl ? "ללחוץ!" : "Hold!";
  const name = names[v.destination];
  return rtl ? `לחיצה רצופה כדי להגיע לחתול ולקבל את ${name[1]}. כשרואים כף יד, לשחרר.`
    : `Hold to reach the cat for the ${name[0]}. Release when the hand appears.`;
}

/** Mirror the thumb cue where attention is already focused. The silhouette
 * changes even when colour, movement and sound are all unavailable. */
export function CatCue({ view, signal, at, fit, art }: {
  view: SneakView; signal: SneakSignal; at: FieldPoint; fit: Bounds; art: SneakArt;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const go = signal === "go";
  const size = Math.min(66, Math.max(40, Math.min(fit.width, fit.height) * .105));
  const p = cueAnchor(fit, { x: at.x, y: at.y - size * .48 }, size);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate || prefersReducedMotion()) return;
    const animation = el.animate(go
      ? [{ transform: "translateY(4px) scale(.86)" }, { transform: "translateY(-3px) scale(1.07)" }, { transform: "none" }]
      : [{ transform: "scale(1.2)" }, { transform: "none" }],
    { duration: go ? 350 : 170, easing: "ease-out" });
    return () => animation.cancel();
  }, [go, view.destination]);
  return (
    <div ref={ref} data-sneak-beacon={signal} aria-hidden="true" style={{
      position: "absolute", left: p.x - size / 2, top: p.y - size / 2, width: size, height: size,
      display: "grid", placeItems: "center", boxSizing: "border-box", pointerEvents: "none",
      background: go ? "var(--arbor-paper-elevated)" : "var(--arbor-pack-courage)",
      border: go ? "3px solid var(--arbor-pack-growth)" : "3px solid var(--arbor-paper-elevated)",
      borderRadius: go ? "50%" : "24%", color: "var(--arbor-on-accent)",
      boxShadow: "0 3px 0 color-mix(in oklab, var(--arbor-ink) 45%, transparent), 0 6px 10px -4px color-mix(in oklab, var(--arbor-ink) 45%, transparent)",
    }}>
      {go
        ? <img alt="" draggable={false} data-sneak-goal={view.destination} src={art.prizes[view.destination].url}
            style={{ width: "90%", height: "90%", objectFit: "contain" }} />
        : <Icon name="front_hand" size={size * .63} />}
    </div>
  );
}
