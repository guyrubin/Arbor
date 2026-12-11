/** Wave 6 (gap 3): keyboard focus no longer drops to <body> between the Wind-up Racer's phases.
 * Each phase hands focus (missions/useStepFocus) to its own control — tap to begin, Wind, Lean in
 * a gusty run — or, in a phase without one, to the scene (the named canvas, script-focusable), so
 * the keys keep working and focus stays in the game. Driven through the real handlers and frame
 * loop (the flow test's harness); the browser walk is the rendered check. */
import { isValidElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
type Slot = { value?: any; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => {
  const voice = () => vi.fn((..._args: unknown[]): boolean => true);
  const racer: Record<string, ReturnType<typeof voice>> = {};
  return { sync: [] as boolean[], focus: [] as [string, string | null | undefined, boolean][], root: null as null | { current: unknown }, cursor: 0, slots: [] as Slot[], effects: [] as (() => void)[], lang: 'en', frame: null as null | ((time: number) => void), keys: {} as Record<string, (event: any) => void>,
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
  };
});
vi.mock('../../../../../../context/LanguageContext', () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock('../../../../../../lib/native', () => ({ selectionHaptic: async () => {} }));
vi.mock('../../../../game/GameShell', () => ({ GameShell: () => null, GameFinish: () => null }));
vi.mock('../../../../audio/kidAudio', () => ({ kidSfx: vi.fn(), kidAudioAllowed: () => false, kidAudioContext: () => null, onKidHush: () => () => {} }));
vi.mock('../../../missions/useStepFocus', () => ({ useStepFocus: (root: { current: unknown }, step: string, selector?: string | null, onMount?: boolean, sync?: boolean) => { h.root = root; h.sync.push(!!sync); const last = h.focus.at(-1); if (!last || last[0] !== step) h.focus.push([step, selector, !!onMount]); } }));
vi.mock('./windupRaceAudio', () => ({ createRacerSound: () => h.racer }));
vi.mock('../play/playSound', async original => ({ ...(await original<typeof import('../play/playSound')>()), createPlaySound: () => h.play }));
import { WindupRound, type WindupVisit } from './WindupRace';
import { HudButton, PlayOpening } from '../play';
import { MAX_CLICKS } from './windupRaceRules';
import { WINDUP_SCENE, windupFocusStep, windupFocusTarget } from './windupFocus';

type Props = { children?: unknown; onClick?: () => void; [key: string]: any };
type Node = ReactElement<Props>;
function nodes(node: unknown): Node[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<Props>(node)) return []; return [node, ...nodes(node.props.world), ...nodes(node.props.children)]; }
const again = vi.fn();
/** One render. The canvas the game draws on is a stand-in with no context: the loop runs, nothing is painted. */
function render(mission?: WindupVisit) {
  h.cursor = 0; h.effects = [];
  const tree = nodes(WindupRound({ onAgain: again, mission }));
  const canvas = tree.find(n => n.type === 'canvas');
  if (canvas && !canvas.props.ref.current) canvas.props.ref.current = { offsetWidth: 390, offsetHeight: 700, width: 0, height: 0, parentElement: null, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 700 }), setPointerCapture() {}, releasePointerCapture() {} };
  h.effects.forEach(fn => fn());
  return tree;
}
function unmount() { for (const slot of h.slots) { const cleanup = slot?.cleanup; if (slot) slot.cleanup = undefined; cleanup?.(); } }
let clock = 0;
/** Run the game's own frame loop for a while. */
function frames(count: number) { for (let i = 0; i < count; i++) { clock += 1000 / 30; vi.advanceTimersByTime(1000 / 30); h.frame?.(clock); } }
const section = (tree: Node[]) => tree.find(n => n.props['data-adventure'] === 'windup-race')!;
const at = (tree: Node[], key: string) => section(tree).props[key] as string | number | undefined;
const button = (tree: Node[], key: string) => tree.find(n => n.type === HudButton && n.props.data?.[key] !== undefined);
const press = (node: Node | undefined) => { expect(node, 'control is on the screen').toBeTruthy(); node!.props.onClick!(); };

beforeEach(() => {
  h.slots = []; h.focus = []; h.sync = []; h.lang = 'en'; h.frame = null; h.keys = {}; clock = 0; again.mockClear(); vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (fn: (time: number) => void) => { h.frame = fn; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { h.frame = null; });
  vi.stubGlobal('document', { visibilityState: 'visible', body: null, addEventListener() {}, removeEventListener() {}, createElement: () => { throw new Error('no page'); } });
  vi.stubGlobal('window', { devicePixelRatio: 1, addEventListener: (name: string, fn: (event: any) => void) => { h.keys[name] = fn; }, removeEventListener: (name: string) => { delete h.keys[name]; }, setTimeout, clearTimeout });
});
afterEach(() => { unmount(); vi.useRealTimers(); vi.unstubAllGlobals(); });


describe('windupFocusTarget', () => {
  it('names each phase\'s own control, else the scene', () => {
    expect(windupFocusTarget('openShot', false)).toBe('[data-play-skip]');
    expect(windupFocusTarget('winding', true)).toBe('[data-wr-wind]');
    expect(windupFocusTarget('running', true)).toBe('[data-wr-lean]');
    expect(windupFocusTarget('running', false)).toBe(WINDUP_SCENE);
    for (const phase of ['scoutPan', 'crouching', 'resting', 'flourish', 'travelling', 'finale'] as const) expect(windupFocusTarget(phase, true)).toBe(WINDUP_SCENE);
    expect(windupFocusTarget('finished', false)).toBe('[data-kid-finish-again]');
    expect(windupFocusStep('winding', 2, false)).toBe('winding:2'); expect(windupFocusStep('finale', 3, true)).toBe('finished');
  });
});

describe('Wind-up Racer: focus follows every phase', () => {
  it('the scene is a named, script-focusable canvas and the section hands its node to the focus root', () => {
    const tree = render();
    const canvas = tree.find(n => n.type === 'canvas')!;
    expect(canvas.props).toMatchObject({ tabIndex: -1, 'data-wr-scene': '', role: 'img' });
    expect(typeof canvas.props['aria-label']).toBe('string');
    const host = { name: 'wr', closest: () => null };
    section(tree).props.ref(host);
    expect(h.root!.current).toBe(host);
  });

  it('a host bar (the garage\'s Back and Wind again) shares focus with the racer when it names its scope', () => {
    const track = { name: 'garage-track' };
    const asked: string[] = [];
    const host = { name: 'wr', closest: (sel: string) => { asked.push(sel); return track; } };
    const tree = render({ chapter: 'theStraight', seed: 7, onGoal() {}, focusScope: '[data-garage-drive-stage]' });
    section(tree).props.ref(host);
    expect(asked).toEqual(['[data-garage-drive-stage]']);
    expect(h.root!.current).toBe(track);
    // No such ancestor: the racer's own screen.
    const alone = { name: 'wr', closest: () => null };
    section(tree).props.ref(alone);
    expect(h.root!.current).toBe(alone);
  });

  it('opening → wind → crouch → run → rest → wind → flower, then each chapter: a target for every phase, on mount too', () => {
    let tree = render();
    expect(h.focus[0]).toEqual(['openShot:0', '[data-play-skip]', true]);
    tree.find(n => n.type === PlayOpening)!.props.onDone(); tree = render();
    expect(h.focus.at(-1)).toEqual(['winding:0', '[data-wr-wind]', true]);
    // A short wind: Go goes away at the crouch (the control that carried the child on).
    for (let i = 0; i < 2; i++) { press(button(tree, 'data-wr-wind')); tree = render(); }
    press(button(tree, 'data-wr-go')); tree = render();
    expect(at(tree, 'data-phase')).toBe('crouching');
    expect(button(tree, 'data-wr-go')).toBeUndefined();
    expect(h.focus.at(-1)).toEqual(['crouching:0', WINDUP_SCENE, true]);
    for (let guard = 0; guard < 400 && at(tree, 'data-phase') !== 'winding'; guard++) { frames(3); tree = render(); }
    const steps = h.focus.map(f => f[0]);
    expect(steps).toEqual(['openShot:0', 'winding:0', 'crouching:0', 'running:0', 'resting:0', 'winding:0']);
    expect(h.focus.find(f => f[0] === 'resting:0')![1]).toBe(WINDUP_SCENE);
    // Every phase has a target that is on the screen when it begins.
    for (const [step, selector] of h.focus) expect(selector, step).toBeTruthy();
    // Full winds through every chapter: each new chapter and each phase moves focus once more.
    for (let chapter = 0; chapter < 4 && at(tree, 'data-phase') !== undefined; chapter++) {
      for (let guard = 0; guard < 400 && at(tree, 'data-phase') !== 'winding'; guard++) { frames(3); tree = render(); if (at(tree, 'data-phase') === undefined) break; }
      if (at(tree, 'data-phase') !== 'winding') break;
      for (let i = 0; i < MAX_CLICKS; i++) { press(button(tree, 'data-wr-wind')); tree = render(); }
      press(button(tree, 'data-wr-go')); tree = render();
      for (let guard = 0; guard < 600; guard++) {
        frames(3); tree = render();
        const phase = at(tree, 'data-phase');
        if (phase === 'running') { const lean = tree.find(n => n.props['data-wr-lean'] !== undefined); if (lean) expect(h.focus.at(-1)![1]).toBe('[data-wr-lean]'); }
        if (phase !== 'crouching' && phase !== 'running') break;
      }
    }
    const seen = new Set(h.focus.map(f => f[0].split(':')[0]));
    for (const phase of ['openShot', 'winding', 'crouching', 'running', 'resting', 'flourish']) expect(seen.has(phase), phase).toBe(true);
    expect(new Set(h.focus.map(f => f[0].split(':')[1]).filter(Boolean)).size).toBeGreaterThan(1);
  });

  it('wave 8: every phase hands focus on in the same commit as the swap (sync), never after a paint on <body>', () => {
    let tree = render();
    tree.find(n => n.type === PlayOpening)!.props.onDone(); tree = render();
    press(button(tree, 'data-wr-wind')); tree = render();
    press(button(tree, 'data-wr-go')); tree = render();
    for (let guard = 0; guard < 400 && at(tree, 'data-phase') !== 'winding'; guard++) { frames(3); tree = render(); }
    expect(h.sync.length).toBeGreaterThan(4);
    expect(h.sync.every(Boolean)).toBe(true);
  });
});
