/** The one-chapter visit (WindupRound `mission`, used by the Valley Lantern Run) through the
 * racer's real handlers, real rules and real frame loop: it opens on the asked chapter with the
 * pinned seed, reports a stop at a named place and goes on from rest, and hands the chapter's own
 * flower to onGoal once instead of travelling on. Same harness as windupRaceFlow.test.tsx. */
import { isValidElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
type Slot = { value?: any; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => {
  const voice = () => vi.fn((..._args: unknown[]): boolean => true);
  const racer: Record<string, ReturnType<typeof voice>> = {};
  return { cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: 'en', frame: null as null | ((time: number) => void), keys: {} as Record<string, (event: any) => void>,
    play: { tap: voice(), pick: voice(), place: voice(), back: voice(), chapter: voice(), setPiece: voice(), ambience: voice(), note: voice(), breath: voice(), stop: vi.fn(), dispose: vi.fn() },
    racer: new Proxy(racer, { get: (target, name: string) => (target[name] ??= voice()) }) };
});
vi.mock('react', async original => {
  const actual = await original<typeof import('react')>();
  const same = (old: Slot | undefined, deps: readonly unknown[]) => !!old?.deps && old.deps.length === deps.length && old.deps.every((v, i) => Object.is(v, deps[i]));
  const memo = (make: () => any, deps: readonly unknown[]) => { const index = h.cursor++, old = h.slots[index]; if (same(old, deps)) return old!.value; const value = make(); h.slots[index] = { value, deps }; return value; };
  return { ...actual,
    useState(initial: any) { const slot = h.slots[h.cursor++] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slot.value, (next: any) => { slot.value = typeof next === 'function' ? next(slot.value) : next; }]; },
    useRef(initial: any) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useMemo: memo, useCallback(fn: unknown, deps: readonly unknown[]) { return memo(() => fn, deps); },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = h.cursor++, old = h.slots[index];
      if (same(old, deps)) return;
      const slot = h.slots[index] = { deps, cleanup: old?.cleanup }; h.effects.push(() => { slot.cleanup?.(); slot.cleanup = effect() || undefined; });
    },
    // Wave 8: the racer's step focus runs as a layout effect (same commit); this harness runs it with the others.
    useLayoutEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = h.cursor++, old = h.slots[index];
      if (same(old, deps)) return;
      const slot = h.slots[index] = { deps, cleanup: old?.cleanup }; h.effects.push(() => { slot.cleanup?.(); slot.cleanup = effect() || undefined; });
    },
  };
});
vi.mock('../../../../../../context/LanguageContext', () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock('../../../../../../lib/native', () => ({ selectionHaptic: async () => {} }));
vi.mock('../../../../game/GameShell', () => ({ GameShell: () => null, GameFinish: () => null }));
vi.mock('../../../../audio/kidAudio', () => ({ kidSfx: vi.fn(), kidAudioAllowed: () => false, kidAudioContext: () => null, onKidHush: () => () => {} }));
vi.mock('./windupRaceAudio', () => ({ createRacerSound: () => h.racer }));
vi.mock('../play/playSound', async original => ({ ...(await original<typeof import('../play/playSound')>()), createPlaySound: () => h.play }));
import { WindupRound } from './WindupRace';
import { HudButton, HudCoach, HudQuest, PlayOpening, PlaySetPiece } from '../play';
import { GameFinish } from '../../../../game/GameShell';
import { WINDUP_RACE_COPY } from './windupRaceCopy';
import { CHAPTERS, MAX_CLICKS, type ChapterId, type PlaceId } from './windupRaceRules';

type Props = { children?: unknown; onClick?: () => void; [key: string]: any };
type Node = ReactElement<Props>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<Props>(node)) return []; return [node, ...nodes(node.props.world), ...nodes(node.props.children)]; }
const again = vi.fn(), onGoal = vi.fn(), onStop = vi.fn((_place: PlaceId) => {});
let visit: { chapter: ChapterId; seed: number } | null = null;
/** One render. The canvas the game draws on is a stand-in with no context: the loop runs, nothing is painted. */
function render() {
  h.cursor = 0; h.effects = [];
  const tree = nodes(WindupRound({ onAgain: again, mission: visit ? { ...visit, onGoal, onStop } : undefined }));
  const canvas = tree.find(n => n.type === 'canvas');
  if (canvas && !canvas.props.ref.current) canvas.props.ref.current = { offsetWidth: 390, offsetHeight: 700, width: 0, height: 0, parentElement: null, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 700 }), setPointerCapture() {}, releasePointerCapture() {} };
  h.effects.forEach(fn => fn());
  return tree;
}
function unmount() { for (const slot of h.slots) { const cleanup = slot?.cleanup; if (slot) slot.cleanup = undefined; cleanup?.(); } }
let clock = 0, framed = false;
/** Run the game's own frame loop for a while. */
function frames(count: number) { for (let i = 0; i < count; i++) { clock += 1000 / 30; vi.advanceTimersByTime(1000 / 30); h.frame?.(clock); } }
const section = (tree: Node[]) => tree.find(n => n.props['data-adventure'] === 'windup-race')!;
const at = (tree: Node[], key: string) => section(tree).props[key] as string | number | undefined;
const button = (tree: Node[], key: string) => tree.find(n => n.type === HudButton && n.props.data?.[key] !== undefined);
const coach = (tree: Node[]) => tree.find(n => n.type === HudCoach)!.props as { line: string; mood: string; who: string };
const done = (tree: Node[]) => (tree.find(n => n.type === HudQuest)!.props.steps as { done: boolean }[]).filter(step => step.done).length;
const press = (node: Node | undefined) => { expect(node, 'control is on the screen').toBeTruthy(); node!.props.onClick!(); };
const finger = { pointerId: 1, currentTarget: { setPointerCapture() {}, releasePointerCapture() {} }, preventDefault() {} };

beforeEach(() => {
  h.slots = []; h.lang = 'en'; h.frame = null; h.keys = {}; clock = 0; framed = false; visit = null; again.mockClear(); vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (fn: (time: number) => void) => { h.frame = fn; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { h.frame = null; });
  vi.stubGlobal('document', { visibilityState: 'visible', body: null, addEventListener() {}, removeEventListener() {}, createElement: () => { throw new Error('no page'); } });
  vi.stubGlobal('window', { devicePixelRatio: 1, addEventListener: (name: string, fn: (event: any) => void) => { h.keys[name] = fn; }, removeEventListener: (name: string) => { delete h.keys[name]; }, setTimeout, clearTimeout });
});
afterEach(() => { unmount(); vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Wind to the top with the dock's button and let go; lean into every headwind; return when Rover is at rest. */
function oneGo(lang: 'en' | 'he' = 'en') {
  let tree = render();
  for (let i = 0; i < MAX_CLICKS; i++) { press(button(tree, 'data-wr-wind')); tree = render(); }
  expect(at(tree, 'data-clicks')).toBe(MAX_CLICKS);
  expect(coach(tree).line).toBe(WINDUP_RACE_COPY[lang].full);
  press(button(tree, 'data-wr-go')); tree = render();
  expect(at(tree, 'data-phase')).toBe('crouching');
  let leaning = false, guard = 0;
  for (;;) {
    frames(3); tree = render();
    if (tree.find(n => n.type === PlaySetPiece)?.props.active) framed = true;
    const phase = at(tree, 'data-phase');
    if (phase !== 'crouching' && phase !== 'running') return tree;
    const lean = tree.find(n => n.props['data-wr-lean'] !== undefined), head = at(tree, 'data-gust') === 'head';
    if (lean && head !== leaning) { (head ? lean.props.onPointerDown : lean.props.onPointerUp)(finger); leaning = head; }
    expect(guard++, 'the run comes to rest').toBeLessThan(600);
  }
}

const phase = (tree: Node[]) => at(tree, 'data-phase');
function open(chapter: ChapterId, seed: number) {
  visit = { chapter, seed };
  let tree = render(); tree.find(n => n.type === PlayOpening)!.props.onDone(); return render();
}
function wind(tree: Node[], clicks: number) { for (let i = 0; i < clicks; i++) { press(button(tree, 'data-wr-wind')); tree = render(); } return tree; }

describe('Wind-up Racer: a one-chapter visit (Lantern Run adapter)', () => {
  it.each([['theStraight', 7], ['gustAlley', 42]] as const)('%s (seed %i): opens on that chapter, one step on the strip', (chapter, seed) => {
    const tree = open(chapter, seed);
    expect(phase(tree)).toBe('winding'); expect(at(tree, 'data-chapter')).toBe(chapter);
    const quest = tree.find(n => n.type === HudQuest)!.props as { steps: { key: string; done: boolean }[]; current: number };
    expect(quest.steps.map(s => s.key)).toEqual([chapter]); expect(quest.current).toBe(0); expect(quest.steps[0].done).toBe(false);
  });

  it('a short wind stops at a named place, reports it, and the next wind starts from rest (no reset, no chapter change)', () => {
    let tree = wind(open('theStraight', 7), 2);
    press(button(tree, 'data-wr-go')); tree = render();
    for (let guard = 0; guard < 300 && phase(tree) !== 'resting'; guard++) { frames(3); tree = render(); }
    expect(phase(tree)).toBe('resting');
    expect(onStop).toHaveBeenCalledTimes(1);
    const place = onStop.mock.calls[0][0];
    expect(Object.keys(WINDUP_RACE_COPY.en.places)).toContain(place); expect(place).not.toBe('flower');
    for (let guard = 0; guard < 200 && phase(tree) !== 'winding'; guard++) { frames(3); tree = render(); }
    expect(phase(tree)).toBe('winding'); expect(at(tree, 'data-chapter')).toBe('theStraight'); expect(onGoal).not.toHaveBeenCalled();
  });

  it.each([['theStraight', 7], ['gustAlley', 42]] as const)('%s (seed %i): the real flower is handed to onGoal once; no travel, no finish screen', (chapter, seed) => {
    let tree = open(chapter, seed); let goes = 0;
    for (let guard = 0; guard < 3000 && !onGoal.mock.calls.length; guard++) {
      if (phase(tree) === 'winding') { tree = oneGo(); goes++; expect(goes, 'the chapter can be finished from rest').toBeLessThan(8); }
      else { frames(4); tree = render(); }
      expect(at(tree, 'data-chapter')).toBe(chapter);
      expect(phase(tree)).not.toBe('travelling'); expect(phase(tree)).not.toBe('scoutPan');
    }
    expect(onGoal).toHaveBeenCalledTimes(1); expect(h.racer.bell).toHaveBeenCalled(); expect(h.play.chapter).toHaveBeenCalledTimes(1);
    expect(phase(tree)).toBe('finished'); expect(tree.some(n => n.type === GameFinish)).toBe(false);
    frames(200); tree = render();
    expect(onGoal).toHaveBeenCalledTimes(1); expect(h.racer.fanfare).not.toHaveBeenCalled(); expect(again).not.toHaveBeenCalled();
  });

  it('the pinned seed lays the same course every visit (same stop for the same wind)', () => {
    const stopAt = () => {
      h.slots = []; onStop.mockClear();
      let tree = wind(open('gustAlley', 42), 3);
      press(button(tree, 'data-wr-go')); tree = render();
      for (let guard = 0; guard < 400 && phase(tree) !== 'resting'; guard++) { frames(3); tree = render(); }
      const place = onStop.mock.calls[0]?.[0]; unmount(); return place;
    };
    const first = stopAt();
    expect(first).toBeTruthy(); expect(stopAt()).toBe(first);
  });

  it('leaving mid-run stops the loop, the timers and both sound sets', () => {
    let tree = wind(open('gustAlley', 42), MAX_CLICKS);
    press(button(tree, 'data-wr-go')); frames(10); tree = render();
    expect(['crouching', 'running']).toContain(phase(tree));
    unmount();
    expect(h.frame).toBeNull(); expect(h.keys).toEqual({}); expect(h.racer.dispose).toHaveBeenCalled(); expect(h.play.dispose).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0); expect(onGoal).not.toHaveBeenCalled();
  });

  it('without a visit the round is the four-chapter racer: first chapter, four steps', () => {
    const tree = render();
    expect(at(tree, 'data-chapter')).toBe(CHAPTERS[0]);
    expect((tree.find(n => n.type === HudQuest)!.props.steps as unknown[]).length).toBe(CHAPTERS.length);
  });
});
