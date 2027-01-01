/**
 * Watcher — B-GAME-07b: Savta's cat on its stool, in the foreground.
 * B-GAME-07d: a slow peering sway while it looks; the stool's own contact
 * shadow; the sunglasses sprite (the cat FROM BEHIND in sunglasses) only
 * while it looks in a sunglasses round (sneakArt.watcherSprite).
 *
 * One sprite per state (counting / tell / looking / laughing / sunglasses /
 * waiting), all mounted and decoded once; a state change is a hard cut under
 * a short squash (the spin), never a cross-fade. Code motion only, transform
 * only: a bob on every chant beat, an ear-twitch shake through the tell, a
 * lean-in for the statue inspection. Reduced motion: no bob, shake or lean
 * travel (the cut still happens). Decorative: aria-hidden.
 * B-GAME-07f: idle life — a gentle whole-sprite sway (+/- 1.5 deg about the
 * stool's feet, the tail tip swinging) with a quick ear-twitch skew every few
 * seconds and a 1 % breathing scale; a little hop when it laughs at a tag
 * (`hop` rising); the statue inspection leans in (scale 1.04) and tilts.
 */
import React, { useLayoutEffect, useRef } from "react";
import { watcherSprite, type SneakArt, type WatcherSlot } from "./sneakArt";
import type { WatcherPose } from "./rules";
import { prefersReducedMotion } from "../../hero/HeroFigure";

export interface WatcherProps {
  art: SneakArt;
  pose: WatcherPose;
  sunglasses: boolean;
  /** Chant beat index (-1 outside the count): each change bobs once. */
  beat: number;
  /** Lean in and squint (the statue inspection). */
  lean: boolean;
  /** Rising edge = a little hop (the laugh at a tag). */
  hop?: boolean;
  /** The inspection mirrors the statue. The look starts toward its hiding place. */
  study?: "left" | "right";
  focus?: -1 | 1;
  feet: { x: number; y: number };
  /** Display height of the whole sprite (stool + cat), parent units. */
  height: number;
  zIndex?: number;
}

const SLOTS: readonly WatcherSlot[] = ["counting", "tell", "looking", "laughing", "sunglasses", "waiting"];

export function Watcher({ art, pose, sunglasses, beat, lean, hop = false, study, focus = -1, feet, height, zIndex }: WatcherProps) {
  const { slot } = watcherSprite(art, pose, sunglasses);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const lastSlot = useRef(slot);
  const lastBeat = useRef(beat);

  useLayoutEffect(() => {
    const el = bodyRef.current;
    const changed = lastSlot.current !== slot;
    const bobbed = lastBeat.current !== beat && beat >= 0;
    lastSlot.current = slot;
    lastBeat.current = beat;
    if (!el || prefersReducedMotion() || typeof el.animate !== "function") return;
    if (changed) {
      // The spin: a hard cut under a narrow squash.
      el.animate([{ transform: "scale(0.82, 1.04)" }, { transform: "scale(0.82, 1.04)", offset: 0.4 }, { transform: "scale(1, 1)" }], { duration: 160, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
    } else if (bobbed) {
      el.animate([{ transform: "translateY(0) scale(1, 1)" }, { transform: `translateY(${-height * 0.025}px) scale(0.98, 1.03)` }, { transform: "translateY(0) scale(1, 1)" }], { duration: 220, easing: "ease-out" });
    }
  }, [slot, beat, height]);

  // B-GAME-07d: while it looks (and has not leaned in), the cat peers round
  // the courtyard — a slow sway, so the look is never a frozen 1.7 s.
  const peerRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = peerRef.current;
    if (pose !== "looking" || lean || !el || prefersReducedMotion() || typeof el.animate !== "function") return;
    if (sunglasses) return;
    const dx = -focus * height * 0.02;
    const a = el.animate(
      [{ transform: "translateX(0) rotate(0deg)" }, { transform: `translateX(${-dx}px) rotate(-1.2deg)` }, { transform: `translateX(${dx}px) rotate(1.2deg)` }, { transform: "translateX(0) rotate(0deg)" }],
      { duration: 1600, iterations: Infinity, easing: "ease-in-out" },
    );
    return () => a.cancel();
  }, [pose, lean, height, sunglasses, focus]);

  // Idle life: sway about the stool's feet, an ear twitch, breathing.
  const idleRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = idleRef.current;
    if (!el || prefersReducedMotion() || typeof el.animate !== "function") return;
    const a = el.animate(
      [
        { transform: "rotate(0deg) scale(1)" },
        { transform: "rotate(-1.5deg) scale(1.01)", offset: 0.3 },
        { transform: "rotate(0.9deg) scale(1)", offset: 0.62 },
        { transform: "rotate(0deg) skewX(0deg) scale(1)", offset: 0.84 },
        { transform: "rotate(0.4deg) skewX(1.5deg) scale(1.005)", offset: 0.87 },
        { transform: "rotate(0deg) skewX(-0.8deg) scale(1)", offset: 0.9 },
        { transform: "rotate(0deg) skewX(0deg) scale(1)" },
      ],
      { duration: 4600, iterations: Infinity, easing: "ease-in-out" },
    );
    return () => a.cancel();
  }, []);

  // The laugh at a tag: a little hop.
  const hopRef = useRef<HTMLDivElement | null>(null);
  const hopped = useRef(hop);
  useLayoutEffect(() => {
    const el = hopRef.current;
    const rising = hop && !hopped.current;
    hopped.current = hop;
    if (!rising || !el || prefersReducedMotion() || typeof el.animate !== "function") return;
    el.animate(
      [{ transform: "translateY(0) scale(1, 1)" }, { transform: `translateY(0) scale(1.08, 0.92)`, offset: 0.15 }, { transform: `translateY(${-height * 0.12}px) scale(0.96, 1.05)`, offset: 0.45 }, { transform: "translateY(0) scale(1.05, 0.95)", offset: 0.8 }, { transform: "translateY(0) scale(1, 1)" }],
      { duration: 460, easing: "ease-out" },
    );
  }, [hop, height]);

  // The tell: ears twitch — a small shake for as long as it lasts.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (pose !== "tell" || !el || prefersReducedMotion() || typeof el.animate !== "function") return;
    const a = el.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(-2.5deg)" }, { transform: "rotate(2.5deg)" }, { transform: "rotate(0deg)" }], { duration: 180, iterations: Infinity });
    return () => a.cancel();
  }, [pose]);

  // A double take and a little nod. Only the tell gets the ear twitch.
  useLayoutEffect(() => {
    const el = peerRef.current;
    if (!lean || !study || sunglasses || !el || prefersReducedMotion() || typeof el.animate !== "function") return;
    const tilt = study === "left" ? -5 : 5;
    const a = el.animate([
      { transform: "rotate(0deg)" },
      { transform: `rotate(${tilt}deg)`, offset: 0.3 },
      { transform: `rotate(${-tilt * 0.6}deg)`, offset: 0.61 },
      { transform: "scale(1.025,0.96)", offset: 0.8 },
      { transform: "scale(1)" },
    ], { duration: 1500, easing: "ease-in-out" });
    return () => a.cancel();
  }, [lean, study, sunglasses]);

  const reduced = prefersReducedMotion();
  return (
    <div aria-hidden="true" data-watcher={slot} style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, zIndex, transform: `translate(${feet.x}px, ${feet.y}px)` }}>
      {/* B-GAME-07d: the stool's contact shadow — its footprint, soft, a little
          to the right (key light upper left; RTL mirrors it with the art). */}
      <span
        data-watcher-shadow=""
        style={{
          position: "absolute",
          left: -height * 0.22 + height * 0.04,
          top: -height * 0.03,
          width: height * 0.44,
          height: height * 0.06,
          borderRadius: "50%",
          background: "radial-gradient(closest-side, color-mix(in srgb, var(--arbor-ink) 32%, transparent), transparent)",
        }}
      />
      <div ref={hopRef} style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0" }}>
      <div ref={idleRef} style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0" }}>
      <div ref={peerRef} style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0" }}>
      <div ref={bodyRef} style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0", transform: lean && !reduced ? "scale(1.04) rotate(-2.5deg)" : "none", transition: reduced ? undefined : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)" }}>
          {SLOTS.map((s) => {
            const sp = art.watcher[s];
            if (!sp) return null;
            const k = height / sp.h;
            return (
              <img
                key={s}
                src={sp.url}
                alt=""
                draggable={false}
                decoding="async"
                data-watcher-slot={s}
                style={{ position: "absolute", left: -sp.anchor.x * k, top: -sp.anchor.y * k, width: sp.w * k, height: sp.h * k, maxWidth: "none", opacity: s === slot ? 1 : 0, pointerEvents: "none" }}
              />
            );
          })}
        </div>
      </div>
      </div>
      </div>
      </div>
    </div>
  );
}

export default Watcher;
