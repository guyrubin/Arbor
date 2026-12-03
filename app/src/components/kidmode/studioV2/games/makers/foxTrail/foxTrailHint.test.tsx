/** KS3-I D3: Pep's Trail's idle hint, through the real component on a small
 * stand-in for React's hooks and fake timers (no browser). Pep waits at a
 * station until the child taps; a child who stalls sees the ghost hand tap the
 * picture and hears how, once and once more, then never again at that station.
 * The run itself (the frame loop) is the rules tests and the browser's. */
import { isValidElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Slot = { value?: any; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], lang: 'en', mode: 'atStation' }));
vi.mock('react', async original => {
  const actual = await original<typeof import('react')>();
  const same = (old: Slot | undefined, deps: readonly unknown[] | undefined) => !!deps && !!old?.deps && old.deps.length === deps.length && old.deps.every((v, i) => Object.is(v, deps[i]));
  return { ...actual,
    useState(initial: any) { const slot = h.slots[h.cursor++] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slot.value, (next: any) => { slot.value = typeof next === 'function' ? next(slot.value) : next; }]; },
    useRef(initial: any) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    useMemo(make: () => any, deps: readonly unknown[]) { const index = h.cursor++, old = h.slots[index]; if (same(old, deps)) return old!.value; const value = make(); h.slots[index] = { value, deps }; return value; },
    useCallback(fn: any, deps: readonly unknown[]) { const index = h.cursor++, old = h.slots[index]; if (same(old, deps)) return old!.value; h.slots[index] = { value: fn, deps }; return fn; },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = h.cursor++, old = h.slots[index];
      if (same(old, deps)) return;
      old?.cleanup?.(); const slot = h.slots[index] = { deps } as Slot; slot.cleanup = effect() || undefined;
    },
  };
});
vi.mock('../../../../../../context/LanguageContext', () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock('../../../../../../lib/native', () => ({ selectionHaptic: async () => {} }));
vi.mock('../../../../game/GameShell', () => ({ GameShell: () => null, GameFinish: () => null }));
vi.mock('../../../../audio/kidAudio', () => ({ kidSfx: () => {}, kidAudioAllowed: () => false, kidAudioContext: () => null, onKidHush: () => () => {} }));
vi.mock('../play/playSound', async original => ({ ...(await original<typeof import('../play/playSound')>()), createPlaySound: () => new Proxy({}, { get: () => () => undefined }) }));
// Pep is put straight at a station: the loop that would run him there never starts without a DOM.
vi.mock('./foxTrailRules', async original => { const actual = await original<typeof import('./foxTrailRules')>(); return { ...actual, initialRun: (course: Parameters<typeof actual.initialRun>[0]) => ({ ...actual.initialRun(course), mode: h.mode }) }; });
import FoxTrail from './FoxTrail';
import { HudCoach, PlayOpening } from '../play';
import { IDLE_HINT } from '../play/playJuice';

const AGAIN = IDLE_HINT.again;
import { FOX_TRAIL_COPY } from './foxTrailCopy';

type Props = { children?: unknown; world?: unknown; [key: string]: any };
function nodes(node: unknown): ReactElement<Props>[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<Props>(node)) return []; return [node, ...nodes(node.props.world), ...nodes(node.props.children)]; }
/** FoxTrail is the frame; TrailRun (not exported) is rendered from its element, on the same hook slots every time. */
const render = () => {
  h.cursor = 0; const outer = FoxTrail();
  const run = nodes(outer).find(n => typeof n.type === 'function' && (n.type as { name?: string }).name === 'TrailRun')!;
  return (run.type as (props: Props) => unknown)(run.props);
};
const find = (test: (n: ReactElement<Props>) => boolean) => nodes(render()).find(test);
const coachLine = () => find(n => n.type === HudCoach)!.props.line as string;
/** The ghost hand showing a tap (the hint's own picture: the run's lessons use the same hand). */
const ghost = () => !!find(n => typeof n.type === 'function' && (n.type as { name?: string }).name === 'GhostHand' && n.props.move === 'jumpNow');
const STATION_MS = 4000, HOLD_MS = 2600;

beforeEach(() => {
  h.slots = []; h.cursor = 0; h.lang = 'en'; h.mode = 'atStation'; vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => { for (const slot of h.slots) slot?.cleanup?.(); h.slots = []; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Pep’s Trail idle hint', () => {
  it('no hint during the opening, nor while Pep is not waiting on the child', () => {
    render(); vi.advanceTimersByTime(10 * AGAIN); expect(ghost()).toBe(false);
    h.slots = []; h.mode = 'onTheRun';
    find(n => n.type === PlayOpening)!.props.onDone();
    vi.advanceTimersByTime(10 * AGAIN); expect(ghost()).toBe(false);
  });
  for (const lang of ['en', 'he'] as const) it(`${lang}: at a station, a stalled child sees the ghost hand and hears how, once and once more, then quiet`, () => {
    h.lang = lang; const w = FOX_TRAIL_COPY[lang];
    find(n => n.type === PlayOpening)!.props.onDone();
    expect(find(n => n.props['data-ft-go'] === '')).toBeDefined(); expect(ghost()).toBe(false);
    vi.advanceTimersByTime(STATION_MS - 1); expect(ghost()).toBe(false);
    vi.advanceTimersByTime(1); render(); expect(ghost()).toBe(true); expect(coachLine()).toBe(w.lineHint);
    vi.advanceTimersByTime(HOLD_MS); render(); expect(ghost()).toBe(false); expect(coachLine()).not.toBe(w.lineHint);
    vi.advanceTimersByTime(AGAIN); render(); expect(ghost()).toBe(true);
    vi.advanceTimersByTime(HOLD_MS); render(); expect(ghost()).toBe(false);
    vi.advanceTimersByTime(10 * AGAIN); render(); expect(ghost()).toBe(false);
  });
});
