import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { IDLE_HINT, idleHintDue } from './idleHintTimings';

/** Game-feel helpers shared by the twelve makers. Everything here is
 * decoration: play never waits on it, and every helper collapses to nothing
 * when the child's device asks for reduced motion. */

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
/** Reads the setting now (for handlers and timers; components use the hook). */
export function prefersReducedMotion(): boolean {
  try { return typeof window !== 'undefined' && !!window.matchMedia?.(REDUCED_QUERY).matches; } catch { return false; }
}
/** Live `prefers-reduced-motion`: re-renders when the setting changes. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    let media: MediaQueryList | undefined;
    try { media = window.matchMedia?.(REDUCED_QUERY); } catch { media = undefined; }
    if (!media) return;
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);
  return reduced;
}

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;
/** A tiny seeded generator (mulberry32) for replay variety: the same seed
 * always lays a round out the same way, so tests can pin a layout. */
export function seededRandom(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A fresh seed for one round (the only non-deterministic call in the kit). */
export function roundSeed(): number { return Math.floor(Math.random() * 0x7fffffff) + 1; }
/** A seeded pick, and a seeded shuffle that does not touch its input. */
export function pick<T>(random: () => number, list: readonly T[]): T { return list[Math.min(list.length - 1, Math.floor(random() * list.length))]; }
export function shuffled<T>(random: () => number, list: readonly T[]): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export interface PlayCamera { x: number; y: number; zoom: number }
export const CAMERA_HOME: PlayCamera = { x: 0.5, y: 0.5, zoom: 1 };
/** The world-layer transform for a camera: the focus point (stage fractions)
 * is brought toward the centre, clamped so the world never shows an edge. */
export function cameraTransform(camera: PlayCamera | undefined): { x: number; y: number; scale: number } {
  const zoom = clamp(camera?.zoom ?? 1, 1, 3);
  const room = (zoom - 1) / 2; // how far the scaled world may slide, as a fraction of the stage
  const x = clamp((0.5 - clamp(camera?.x ?? 0.5, 0, 1)) * zoom, -room, room);
  const y = clamp((0.5 - clamp(camera?.y ?? 0.5, 0, 1)) * zoom, -room, room);
  return { x: x * 100 + 0, y: y * 100 + 0, scale: zoom };
}

/** `const [shake, bump] = useShake()`: pass `shake` to `<PlayStage shake>`,
 * call `bump()` on a big moment. The stage plays one short shake per change. */
export function useShake(): [number, () => void] {
  const [shake, setShake] = useState(0);
  const bump = useCallback(() => setShake(n => n + 1), []);
  return [shake, bump];
}

export interface ParallaxOptions { enabled?: boolean; /** Listen to device tilt as well as the pointer. */ tilt?: boolean }
/** Writes `--play-px` and `--play-py` (each -1..1, eased) on the element from
 * the pointer position over it and, where the device offers it without a
 * permission prompt, from tilt. No re-renders; one rAF while it is moving.
 * CSS decides what moves: `translate: calc(var(--play-px) * 6px) …`. */
export function usePointerParallax<T extends HTMLElement>(options: ParallaxOptions | boolean = true): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const settings = typeof options === 'boolean' ? { enabled: options } : options;
  const enabled = settings.enabled !== false, tilt = settings.tilt !== false;
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || prefersReducedMotion()) { el?.style.removeProperty('--play-px'); el?.style.removeProperty('--play-py'); return; }
    let targetX = 0, targetY = 0, x = 0, y = 0, frame = 0, alive = true;
    const step = () => {
      frame = 0; if (!alive) return;
      x += (targetX - x) * 0.12; y += (targetY - y) * 0.12;
      el.style.setProperty('--play-px', x.toFixed(3)); el.style.setProperty('--play-py', y.toFixed(3));
      if (Math.abs(targetX - x) > 0.002 || Math.abs(targetY - y) > 0.002) frame = requestAnimationFrame(step);
    };
    const aim = (nx: number, ny: number) => { targetX = clamp(nx, -1, 1); targetY = clamp(ny, -1, 1); if (!frame && alive) frame = requestAnimationFrame(step); };
    const onPointer = (event: PointerEvent) => {
      const box = el.getBoundingClientRect(); if (!box.width || !box.height) return;
      aim(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
    };
    const onLeave = () => aim(0, 0);
    const onTilt = (event: DeviceOrientationEvent) => { if (event.gamma == null || event.beta == null) return; aim(event.gamma / 24, (event.beta - 45) / 28); };
    el.addEventListener('pointermove', onPointer, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    // Tilt only where the browser hands it over freely: never a permission prompt in a child's game.
    const Orientation = (globalThis as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
    const tiltFree = tilt && !!Orientation && typeof Orientation.requestPermission !== 'function';
    if (tiltFree) window.addEventListener('deviceorientation', onTilt, { passive: true });
    return () => {
      alive = false; if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', onPointer); el.removeEventListener('pointerleave', onLeave);
      if (tiltFree) window.removeEventListener('deviceorientation', onTilt);
      el.style.removeProperty('--play-px'); el.style.removeProperty('--play-py');
    };
  }, [enabled, tilt]);
  return ref;
}

let hitPauseTimer: ReturnType<typeof setTimeout> | undefined;
/** A hit-pause: every CSS animation under a play stage holds still for `ms`
 * (40 to 160 is the useful range), then carries on. Resolves when it ends;
 * resolves at once under reduced motion. Never gate play on it. */
export function hitPause(ms = 90): Promise<void> {
  if (typeof document === 'undefined' || prefersReducedMotion() || !(ms > 0)) return Promise.resolve();
  const root = document.documentElement;
  root.setAttribute('data-play-hitpause', '');
  if (hitPauseTimer) clearTimeout(hitPauseTimer);
  return new Promise(resolve => {
    hitPauseTimer = setTimeout(() => { hitPauseTimer = undefined; root.removeAttribute('data-play-hitpause'); resolve(); }, clamp(ms, 16, 400));
  });
}
/** Ends a hit-pause early (the stage calls it on unmount). */
export function releaseHitPause(): void {
  if (hitPauseTimer) { clearTimeout(hitPauseTimer); hitPauseTimer = undefined; }
  if (typeof document !== 'undefined') document.documentElement.removeAttribute('data-play-hitpause');
}

/** Spring presets for `motion` (`transition={spring.pop}`). One family, so
 * twelve activities move like one game. */
export const spring = {
  /** A thing arriving: quick, with a clear overshoot. */
  pop: { type: 'spring', stiffness: 520, damping: 22, mass: 0.8 },
  /** A thing landing on a surface: a little squash, settles fast. */
  land: { type: 'spring', stiffness: 380, damping: 18, mass: 1 },
  /** A soft return after a miss: no bounce to speak of. */
  settle: { type: 'spring', stiffness: 260, damping: 30, mass: 1 },
  /** Following a finger. */
  snap: { type: 'spring', stiffness: 900, damping: 46, mass: 0.6 },
  /** The camera and large layers. */
  camera: { type: 'spring', stiffness: 70, damping: 20, mass: 1.1 },
  /** Slow idle drifts. */
  drift: { type: 'spring', stiffness: 30, damping: 14, mass: 1.4 },
  /** Reduced motion: a short fade, no travel. */
  cut: { type: 'tween', duration: 0.12, ease: 'linear' },
} as const;
export type SpringName = keyof typeof spring;
/** The preset to use now: the named spring, or the cut under reduced motion. */
export function springFor(name: SpringName, reduced: boolean) { return reduced ? spring.cut : spring[name]; }

/* ── the idle hint (KS3-I D1) ─────────────────────────────────────────────
 * One nudge for a child who has stalled, the same in every maker: after a
 * quiet `first` the game shows its own hint (a hand, a cue ring) and its host
 * says the step's line; after a further quiet `again` it shows once more, and
 * then never again on that step. A hint never loops. The timings live in
 * play/idleHintTimings (React-free) and are re-exported here; no game defines
 * its own. A game whose pacing needs it may pass its own `first`. */

/** Quiet time before the first hint on a step. */
export const HINT_FIRST_MS = IDLE_HINT.first;
/** Quiet time before the one repeat. */
export const HINT_AGAIN_MS = IDLE_HINT.again;
/** Shows per step: the first, and one repeat. */
export const HINT_SHOWS = IDLE_HINT.shows;
/** The same timings (and the due-check) for frame-loop games that keep their
 * own clock; they live in the React-free idleHintTimings so pure rules can use them. */
export { IDLE_HINT, idleHintDue };

export interface IdleHintOptions {
  /** The step is waiting on the child (false: no hint, and the clock stops). */
  active: boolean;
  /** The step's identity: a new step starts the count again. */
  step?: string | number | null;
  /** Quiet before the first show. Default HINT_FIRST_MS. */
  first?: number;
  /** Quiet before the repeat. Default HINT_AGAIN_MS. */
  again?: number;
  /** How long one show stays up. Omit when the game ends the show itself (`done`). */
  hold?: number;
  /** A show begins (1 for the first, 2 for the repeat). Return false for
   * "not now" (the child is mid-gesture): it is not counted and is tried again after `again`. */
  onHint?: (show: number) => boolean | void;
  /** Treat any pointer or key anywhere on the page as the child doing something. */
  watchInput?: boolean;
}
export interface IdleHint {
  /** A show is up now. */
  hinting: boolean;
  /** This step has been nudged: true from its first show until the step
   * changes or stops waiting (touches do not clear it). A game swaps its
   * HudCoach line for its nudge line while this holds, so the host says the
   * nudge once per step; the repeat is the visual pulse alone. */
  nudged: boolean;
  /** The child did something: the show steps aside and the quiet starts over. */
  touch: () => void;
  /** The game's own show has finished: the quiet before the repeat starts. */
  done: () => void;
}

type HintTimer = ReturnType<typeof setTimeout>;
interface HintLive { options: IdleHintOptions; step: unknown; shown: number; showing: boolean; nudged: boolean; timer?: HintTimer; holdTimer?: HintTimer }
interface HintControls { touch: () => void; done: () => void; stop: () => void; plan: (ms: number) => void; calm: () => void }

/** `const hint = useIdleHint({ active, step, onHint })`: show the game's hint
 * while `hint.hinting`, call `hint.touch()` on the child's input (or pass
 * `watchInput`), and `hint.done()` when a show without `hold` has played. */
export function useIdleHint(options: IdleHintOptions): IdleHint {
  const { active, step = null, first = HINT_FIRST_MS, watchInput = false } = options;
  const [hinting, setHinting] = useState(false);
  const [nudged, setNudged] = useState(false);
  const live = useRef<HintLive>({ options, step: undefined, shown: 0, showing: false, nudged: false });
  live.current.options = options;
  const controls = useRef<HintControls | null>(null);
  if (!controls.current) {
    const L = live.current;
    const firstMs = () => L.options.first ?? HINT_FIRST_MS, againMs = () => L.options.again ?? HINT_AGAIN_MS;
    const hide = () => { if (L.holdTimer) clearTimeout(L.holdTimer); L.holdTimer = undefined; if (L.showing) { L.showing = false; setHinting(false); } };
    const stop = () => { if (L.timer) clearTimeout(L.timer); L.timer = undefined; hide(); };
    const fire = () => {
      L.timer = undefined;
      if (!L.options.active || L.shown >= HINT_SHOWS) return;
      if (L.options.onHint?.(L.shown + 1) === false) { plan(againMs()); return; }
      L.shown += 1; L.showing = true; setHinting(true);
      if (!L.nudged) { L.nudged = true; setNudged(true); }
      const hold = L.options.hold;
      if (hold != null) L.holdTimer = setTimeout(done, Math.max(0, hold));
    };
    const plan = (ms: number) => {
      if (L.timer) clearTimeout(L.timer); L.timer = undefined;
      if (!L.options.active || L.shown >= HINT_SHOWS) return;
      L.timer = setTimeout(fire, Math.max(0, ms));
    };
    const done = () => { hide(); plan(againMs()); };
    const touch = () => { hide(); plan(L.shown > 0 ? againMs() : firstMs()); };
    const calm = () => { if (L.nudged) { L.nudged = false; setNudged(false); } };
    controls.current = { touch, done, stop, plan, calm };
  }
  const api = controls.current;
  useEffect(() => {
    const L = live.current;
    if (!Object.is(L.step, step)) { L.step = step; L.shown = 0; api.calm(); }
    if (!active) api.calm();
    api.stop();
    if (active) api.plan(L.shown > 0 ? (L.options.again ?? HINT_AGAIN_MS) : first);
    return api.stop;
  }, [active, step, first, api]);
  useEffect(() => {
    if (!active || !watchInput || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const quiet = () => api.touch();
    window.addEventListener('pointerdown', quiet, true); window.addEventListener('keydown', quiet, true);
    return () => { window.removeEventListener('pointerdown', quiet, true); window.removeEventListener('keydown', quiet, true); };
  }, [active, watchInput, api]);
  return { hinting, nudged, touch: api.touch, done: api.done };
}
