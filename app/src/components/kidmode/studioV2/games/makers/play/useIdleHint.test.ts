/** KS3-I D1: the makers' one idle hint. The hook runs on a tiny stand-in for
 * React's hooks (state, refs, effects with deps), driven by fake timers, so
 * the timings are pinned without a DOM: the first show after `first`, one
 * repeat after `again` and never a third, a fresh count on a new step, and
 * nothing at all while the step is not waiting on the child. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Slot = { value?: any; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[] }));
vi.mock('react', async original => {
  const actual = await original<typeof import('react')>();
  return { ...actual,
    useState(initial: any) { const slot = h.slots[h.cursor++] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slot.value, (next: any) => { slot.value = typeof next === 'function' ? next(slot.value) : next; }]; },
    useRef(initial: any) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = h.cursor++, old = h.slots[index];
      if (old?.deps && old.deps.length === deps.length && old.deps.every((v, i) => Object.is(v, deps[i]))) return;
      old?.cleanup?.(); const slot = h.slots[index] = { deps } as Slot; slot.cleanup = effect() || undefined;
    },
  };
});
import { HINT_SHOWS, IDLE_HINT, idleHintDue, useIdleHint, type IdleHintOptions } from './playJuice';

const FIRST = IDLE_HINT.first, AGAIN = IDLE_HINT.again;

const run = (options: IdleHintOptions) => { h.cursor = 0; return useIdleHint(options); };
const unmount = () => { for (const slot of h.slots) slot?.cleanup?.(); h.slots = []; };

beforeEach(() => { h.slots = []; h.cursor = 0; vi.useFakeTimers(); });
afterEach(() => { unmount(); vi.useRealTimers(); });

describe('useIdleHint', () => {
  it('the first show comes after `first` of quiet, and a show without `hold` stays until the game ends it', () => {
    const onHint = vi.fn();
    expect(run({ active: true, step: 'a', onHint }).hinting).toBe(false);
    vi.advanceTimersByTime(FIRST - 1); expect(run({ active: true, step: 'a', onHint }).hinting).toBe(false); expect(onHint).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(run({ active: true, step: 'a', onHint }).hinting).toBe(true); expect(onHint).toHaveBeenCalledWith(1);
    vi.advanceTimersByTime(60_000); expect(run({ active: true, step: 'a', onHint }).hinting).toBe(true); expect(onHint).toHaveBeenCalledTimes(1);
  });
  it('a per-game `first` replaces the shared one', () => {
    run({ active: true, step: 'a', first: 4000 });
    vi.advanceTimersByTime(3999); expect(run({ active: true, step: 'a', first: 4000 }).hinting).toBe(false);
    vi.advanceTimersByTime(1); expect(run({ active: true, step: 'a', first: 4000 }).hinting).toBe(true);
  });
  it('at most one repeat per step: first, again, then never, however long the child waits', () => {
    const onHint = vi.fn(), opts = { active: true, step: 'a', hold: 1000, onHint };
    run(opts);
    vi.advanceTimersByTime(FIRST); expect(run(opts).hinting).toBe(true);
    vi.advanceTimersByTime(1000); expect(run(opts).hinting).toBe(false);
    vi.advanceTimersByTime(AGAIN - 1); expect(run(opts).hinting).toBe(false);
    vi.advanceTimersByTime(1); expect(run(opts).hinting).toBe(true); expect(onHint).toHaveBeenLastCalledWith(2);
    vi.advanceTimersByTime(1000); expect(run(opts).hinting).toBe(false);
    vi.advanceTimersByTime(10 * 60_000); expect(run(opts).hinting).toBe(false);
    expect(onHint).toHaveBeenCalledTimes(HINT_SHOWS);
  });
  it('the child doing something hides the show and restarts the quiet; touches never buy extra shows', () => {
    const onHint = vi.fn(), opts = { active: true, step: 'a', onHint };
    let hint = run(opts);
    vi.advanceTimersByTime(FIRST - 100); hint.touch(); // before the first show: the first wait starts over
    vi.advanceTimersByTime(FIRST - 1); expect(run(opts).hinting).toBe(false);
    vi.advanceTimersByTime(1); hint = run(opts); expect(hint.hinting).toBe(true);
    hint.touch(); expect(run(opts).hinting).toBe(false);
    vi.advanceTimersByTime(AGAIN); hint = run(opts); expect(hint.hinting).toBe(true);
    hint.touch(); vi.advanceTimersByTime(10 * AGAIN); expect(run(opts).hinting).toBe(false);
    expect(onHint).toHaveBeenCalledTimes(2);
  });
  it('a new step starts the count again', () => {
    const onHint = vi.fn();
    run({ active: true, step: 'a', hold: 500, onHint });
    vi.advanceTimersByTime(FIRST + 500 + AGAIN + 500 + AGAIN); expect(onHint).toHaveBeenCalledTimes(2);
    expect(run({ active: true, step: 'b', hold: 500, onHint }).hinting).toBe(false);
    vi.advanceTimersByTime(FIRST); expect(run({ active: true, step: 'b', hold: 500, onHint }).hinting).toBe(true);
    expect(onHint).toHaveBeenLastCalledWith(1); expect(onHint).toHaveBeenCalledTimes(3);
  });
  it('no hint while the step is not waiting on the child, and going quiet hides one that is up', () => {
    const onHint = vi.fn();
    run({ active: false, step: 'a', onHint });
    vi.advanceTimersByTime(10 * AGAIN); expect(run({ active: false, step: 'a', onHint }).hinting).toBe(false); expect(onHint).not.toHaveBeenCalled();
    run({ active: true, step: 'a', onHint }); vi.advanceTimersByTime(FIRST); expect(run({ active: true, step: 'a', onHint }).hinting).toBe(true);
    expect(run({ active: false, step: 'a', onHint }).hinting).toBe(true); // this render's value; the effect hides it
    expect(run({ active: false, step: 'a', onHint }).hinting).toBe(false);
  });
  it('"not now" from the game is not counted and is tried again after `again`', () => {
    let busy = true; const onHint = vi.fn(() => (busy ? false : undefined)), opts = { active: true, step: 'a', onHint };
    run(opts);
    vi.advanceTimersByTime(FIRST); expect(run(opts).hinting).toBe(false);
    busy = false; vi.advanceTimersByTime(AGAIN); expect(run(opts).hinting).toBe(true); expect(onHint).toHaveBeenLastCalledWith(1);
  });
  it('`nudged` holds from the first show until the step changes or stops waiting; touches and the repeat leave it alone', () => {
    const opts = { active: true, step: 'a', hold: 1000 };
    run(opts); expect(run(opts).nudged).toBe(false);
    vi.advanceTimersByTime(FIRST); expect(run(opts).nudged).toBe(true);
    vi.advanceTimersByTime(1000); const hint = run(opts); expect(hint.hinting).toBe(false); expect(hint.nudged).toBe(true);
    hint.touch(); expect(run(opts).nudged).toBe(true);
    vi.advanceTimersByTime(AGAIN); expect(run(opts).hinting).toBe(true); expect(run(opts).nudged).toBe(true);
    run({ ...opts, step: 'b' }); expect(run({ ...opts, step: 'b' }).nudged).toBe(false);
    vi.advanceTimersByTime(FIRST); expect(run({ ...opts, step: 'b' }).nudged).toBe(true);
    run({ ...opts, step: 'b', active: false }); expect(run({ ...opts, step: 'b', active: false }).nudged).toBe(false);
  });
  it('the shared timings live in the React-free module, re-exported unchanged', async () => {
    const timings = await import('./idleHintTimings');
    expect(timings.IDLE_HINT).toBe(IDLE_HINT); expect(timings.idleHintDue).toBe(idleHintDue);
  });
  it('unmounting clears its timers', () => {
    const onHint = vi.fn();
    run({ active: true, step: 'a', onHint }); unmount();
    vi.advanceTimersByTime(10 * AGAIN); expect(onHint).not.toHaveBeenCalled();
  });
});

describe('idleHintDue (frame-loop games)', () => {
  it('uses the same timings and the same cap', () => {
    expect(IDLE_HINT).toEqual({ first: 1500, again: 6000, shows: 2 });
    expect(idleHintDue(FIRST - 1, 0)).toBe(false); expect(idleHintDue(FIRST, 0)).toBe(true);
    expect(idleHintDue(AGAIN - 1, 1)).toBe(false); expect(idleHintDue(AGAIN, 1)).toBe(true);
    expect(idleHintDue(1e9, 2)).toBe(false); expect(idleHintDue(Number.NaN, 0)).toBe(false);
    expect(idleHintDue(2000, 0, 2500)).toBe(false);
  });
});
