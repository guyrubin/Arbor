import { useEffect, useRef } from 'react';
import { studioNextFlagOn } from '../../studioNextFlag';
import { Check, Leaf, Sparkles, Volume2 } from 'lucide-react';
import type { Challenge } from './adventureRules';
import type { AdventureWords } from './adventureCopy';
import './adventures.css';
import { useLanguage } from '../../../../../context/LanguageContext';
import { useKidTheme } from '../../../../../hooks/useKidTheme';
import { kidArt, kidArtSrcSet } from '../../../../../lib/kidThemeManifest';

export function ChallengePicker({ value, onChange, words }: { value: Challenge; onChange: (value: Challenge) => void; words: AdventureWords }) {
  return <div className="adventure-challenge" role="group" aria-label={words.challenge}>
    {(['gentle', 'explore'] as const).map(level => <button type="button" key={level} aria-pressed={value === level} onClick={() => onChange(level)}>
      {level === 'gentle' ? <Leaf size={18} aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}{words[level]}
    </button>)}
  </div>;
}
/** KS3 E: one tap to play. With the Studio's Game Cut (studioNext on) the shared opening
 *  is the start, so a Bop game mounts straight into its first action: `begin` runs once,
 *  as soon as the game is on its ready beat, with the default challenge. `rearm` runs it
 *  again after a Little/Bigger switch (the choice stays on the HUD until the first step
 *  is done). With `?studioNext=0` nothing changes: the ready card and Start remain.
 *  `skip` (KS3-H-2, a game reopened by "Continue my creation") leaves the first beat unarmed,
 *  so the game waits on its ready beat with its reopen control showing. */
export function useQuickStart(phase: string, begin: () => void, skip = false): { quick: boolean; rearm: () => void } {
  const quick = studioNextFlagOn();
  const armed = useRef(quick && !skip);
  const beginRef = useRef(begin); beginRef.current = begin;
  useEffect(() => { if (armed.current && phase === 'ready') { armed.current = false; beginRef.current(); } }, [phase]);
  return { quick, rearm: () => { armed.current = quick; } };
}
export function AdventureSteps({ done, total = 3 }: { done: number; total?: number }) {
  return <div className="adventure-steps" aria-hidden="true">{Array.from({ length: total }, (_, i) => <span key={i} data-done={i < done} data-current={i === done}>{i < done ? <Check size={15} /> : <Leaf size={15} />}</span>)}</div>;
}
/** `hearLabel` names the replay button when the game has no Sprout guide (B-GAME-46). */
export function AdventureHeading({ children, focusKey, onHear, muted = false, hearLabel }: { children: React.ReactNode; focusKey: string | number; onHear?: () => void; muted?: boolean; hearLabel?: string }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  useEffect(() => { if (mounted.current) ref.current?.focus({ preventScroll: true }); mounted.current = true; }, [focusKey]);
  return <div className="adventure-prompt"><h2 className="adventure-heading" tabIndex={-1} ref={ref}>{children}</h2>{onHear && <button type="button" className="adventure-guide-replay" disabled={muted} onClick={onHear} aria-label={hearLabel ?? t('aria.hearSprout')}><Volume2 size={20} aria-hidden="true" /></button>}</div>;
}
/** Neutral authored environment; profile identity is always a separate layer. */
export function AdventureScenery({ world }: { world: 'story-theater' | 'sound-orbit' }) {
  const theme = useKidTheme();
  const art = kidArt(theme, world === 'sound-orbit' ? 'world.rhythm-garden.tile' : 'world.feelings-forest.tile');
  if (art && !art.hasHero) return <img className="adventure-scenery" src={art.src} srcSet={kidArtSrcSet(art)} sizes="(max-width: 700px) 100vw, 1000px" alt="" draggable={false} decoding="async" style={{ objectFit: 'cover', objectPosition: art.objectPosition }} />;
  return <span className="adventure-scenery adventure-scenery--fallback" data-world-scenery={world} aria-hidden="true" />;
}
