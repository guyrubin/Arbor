import type { HorizonId } from "./catalogue";
import type { Point } from "./round";

// Coordinates on the playing surface stay unchanged when the camera moves.
// Positive z is height above the roof. The inverse intersects the touch ray
// with z=0, using the *last displayed* camera even when the frame rate varies.
export type Lens = { x: number; y: number; yaw: number; tilt: number; scale: number };
/** `upright`: a tall screen turns the roof a quarter, so its long side runs up the phone. */
export function roofLens(hero: Point, fixed: boolean, upright = false): Lens {
  const follow = fixed ? 0 : 1;
  return {
    x: 480 + (hero.x - 480) * 0.095 * follow,
    y: 277 + (hero.y - 277) * 0.085 * follow,
    yaw: (upright ? Math.PI / 2 : 0) + (hero.x - 480) * 0.000125 * follow,
    tilt: 0.54,
    scale: 0.888,
  };
}
const focal = 1170;
export function project(l: Lens, x: number, y: number, z = 0) {
  const dx = x - l.x,
    dy = y - l.y;
  const u = dx * Math.cos(l.yaw) - dy * Math.sin(l.yaw);
  const v = dx * Math.sin(l.yaw) + dy * Math.cos(l.yaw);
  const k = (l.scale * focal) / (focal - v * Math.sin(l.tilt) - z * Math.cos(l.tilt));
  return { x: 480 + u * k, y: 248 + (v * Math.cos(l.tilt) - z * Math.sin(l.tilt)) * k, k };
}
export function unproject(l: Lens, screen: Point): Point {
  const b = screen.y - 248;
  const v = (b * focal) / (l.scale * focal * Math.cos(l.tilt) + b * Math.sin(l.tilt));
  const u = ((screen.x - 480) * (focal - v * Math.sin(l.tilt))) / (l.scale * focal);
  return {
    x: l.x + u * Math.cos(l.yaw) + v * Math.sin(l.yaw),
    y: l.y - u * Math.sin(l.yaw) + v * Math.cos(l.yaw),
  };
}

// An offset chase camera looks down a bending flight path. A gate crosses
// the pilot's plane at z = 0, on the exact step used for scoring.
export function flightLens(distance: number, altitude: number) {
  const track = (d: number) => 105 * Math.sin(d / 430) + 52 * Math.cos(d / 200);
  const rail = track(distance);
  const eye = 270 + (altitude - 270) * 0.54;
  return (z: number, y: number, side = 0) => {
    const k = 510 / Math.max(72, 388 + z);
    return { x: 480 + (track(distance + z) - rail + side - 92) * k, y: 234 + (y - eye + 28) * k, k };
  };
}

/** The part of the world a game is played in. The stage is any shape; the field always fits
 *  between the read-out and the controls, and the scenery fills whatever is left around it. */
export type Field = { x: number; y: number; w: number; h: number };
export type View = Field & { /** canvas pixels per world unit */ s: number; upright: boolean };
export type Insets = { top: number; bottom: number };
const WHOLE: Field = { x: 0, y: 0, w: 960, h: 540 };
/** On an upright screen each game shows the slice that matters: the chase camera's rings, the
 *  side camera's pilot and next gates, the whole counter, or the roof turned a quarter. */
const UPRIGHT: Record<HorizonId, Field> = {
  skyshift: { x: 90, y: 20, w: 580, h: 520 },
  "flip-fever": { x: 6, y: 70, w: 912, h: 420 },
  "echo-heist": { x: 218, y: -84, w: 524, h: 806 },
};
const SIDE_UPRIGHT: Field = { x: 120, y: 20, w: 780, h: 500 };
export function fieldFor(id: HorizonId, upright: boolean, chase: boolean): Field {
  if (!upright) return WHOLE;
  return id === "skyshift" && !chase ? SIDE_UPRIGHT : UPRIGHT[id];
}
export function fitView(id: HorizonId, width: number, height: number, insets: Insets, chase: boolean): View {
  const upright = width < height * 0.95;
  const f = fieldFor(id, upright, chase);
  const room = Math.max(1, height - insets.top - insets.bottom);
  const s = Math.min(width / f.w, room / f.h);
  // Spare height is shared evenly, except that the kitchen counter stands low, by the thumbs.
  const above = (room - f.h * s) * (upright && id === "flip-fever" ? 0.85 : 0.5);
  return {
    s, upright, w: width / s, h: height / s,
    x: f.x + f.w / 2 - width / s / 2,
    y: f.y - (insets.top + above) / s,
  };
}
/** A touch (fractions of the stage) in world units, and back. */
export function toWorld(v: View, u: number, t: number): Point {
  return { x: v.x + u * v.w, y: v.y + t * v.h };
}
export function toStage(v: View, p: Point): Point {
  return { x: (p.x - v.x) / v.w, y: (p.y - v.y) / v.h };
}
/** A screen direction (arrow keys) in the world the lens is showing. */
export function steer(v: View, p: Point): Point {
  return v.upright ? { x: p.y, y: -p.x || 0 } : p;
}
