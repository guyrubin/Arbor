/** KS3-I D3: Clay Theatre's idle hint, through the real component on a small
 * stand-in for React's hooks and fake timers (no browser). A child who stalls
 * on a step sees what to touch next glow and Aya says how; it comes once,
 * once more after a longer quiet, and then never again on that step. */
import { isValidElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Slot = { value?: any; deps?: readonly unknown[]; cleanup?: () => void };
const h = vi.hoisted(() => ({ cursor: 0, slots: [] as Slot[], lang: 'en' }));
vi.mock('react', async original => {
  const actual = await original<typeof import('react')>();
  const same = (old: Slot | undefined, deps: readonly unknown[] | undefined) => !!deps && !!old?.deps && old.deps.length === deps.length && old.deps.every((v, i) => Object.is(v, deps[i]));
  return { ...actual,
    useState(initial: any) { const slot = h.slots[h.cursor++] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slot.value, (next: any) => { slot.value = typeof next === 'function' ? next(slot.value) : next; }]; },
    useRef(initial: any) { return (h.slots[h.cursor++] ??= { value: { current: initial } }).value; },
    // No provider in this stand-in: a context reads its default (Story Stage's hand-off is empty here).
    useContext(context: { _currentValue?: unknown }) { return context._currentValue; },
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
vi.mock('../../../useStudioHero', () => ({ useStudioHero: () => ({ sheet: null, url: '/synthetic-portrait.png', name: 'Noa' }) }));
vi.mock('../../../../audio/kidAudio', () => ({ kidSfx: () => {}, kidAudioAllowed: () => false, kidAudioContext: () => null, onKidHush: () => () => {} }));
vi.mock('../play/playSound', async original => ({ ...(await original<typeof import('../play/playSound')>()), createPlaySound: () => new Proxy({}, { get: () => () => undefined }) }));
import ClayTheatre from './ClayTheatre';
import { HudCoach, PlayOpening } from '../play';
import { IDLE_HINT } from '../play/playJuice';

const FIRST = IDLE_HINT.first, AGAIN = IDLE_HINT.again;
import { CLAY_THEATRE_COPY } from './clayTheatreCopy';

type Props = { children?: unknown; world?: unknown; [key: string]: any };
function nodes(node: unknown): ReactElement<Props>[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<Props>(node)) return []; return [node, ...nodes(node.props.world), ...nodes(node.props.children)]; }
const render = () => { h.cursor = 0; return ClayTheatre(); };
const find = (test: (n: ReactElement<Props>) => boolean) => nodes(render()).find(test);
const section = () => find(n => n.props['data-adventure'] === 'clay-theatre')!;
const coachLine = () => find(n => n.type === HudCoach)!.props.line as string;
const hinting = () => section().props['data-idle-hint'] === true;

beforeEach(() => {
  h.slots = []; h.cursor = 0; h.lang = 'en'; vi.useFakeTimers();
  // The theatre's one frame loop never runs here: play is walked by its rules tests and in the browser.
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => { for (const slot of h.slots) slot?.cleanup?.(); h.slots = []; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Clay Theatre idle hint', () => {
  it('no hint during the opening shot', () => {
    render(); vi.advanceTimersByTime(10 * AGAIN);
    expect(section().props['data-phase']).toBe('opening'); expect(hinting()).toBe(false);
  });
  for (const lang of ['en', 'he'] as const) it(`${lang}: a stalled child sees the next thing glow and hears how, once and once more, then quiet`, () => {
    h.lang = lang; const w = CLAY_THEATRE_COPY[lang];
    find(n => n.type === PlayOpening)!.props.onDone();
    expect(section().props['data-chapter']).toBe('cans'); expect(coachLine()).toBe(w.coach.cans); expect(hinting()).toBe(false);
    vi.advanceTimersByTime(FIRST); render();
    expect(hinting()).toBe(true); expect(coachLine()).toBe(w.hint.cans);
    vi.advanceTimersByTime(3200); render(); expect(hinting()).toBe(false); expect(coachLine()).toBe(w.coach.cans);
    vi.advanceTimersByTime(AGAIN); render(); expect(hinting()).toBe(true);
    vi.advanceTimersByTime(3200); render(); expect(hinting()).toBe(false);
    vi.advanceTimersByTime(10 * AGAIN); render(); expect(hinting()).toBe(false);
  });
});
