import type { Point } from "./round";

// Coordinates on the playing surface stay unchanged when the camera moves.
// Positive z is height above the roof. The inverse intersects the touch ray
// with z=0, using the *last displayed* camera even when the frame rate varies.
export type Lens = { x: number; y: number; yaw: number; tilt: number; scale: number };
export function roofLens(hero: Point, fixed: boolean): Lens {
  const follow = fixed ? 0 : 1;
  return {
    x: 480 + (hero.x - 480) * 0.095 * follow,
    y: 277 + (hero.y - 277) * 0.085 * follow,
    yaw: (hero.x - 480) * 0.000125 * follow,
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
