import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { useLanguage } from '../../../../../../context/LanguageContext';
import { StudioResumeContext, useStudioPlace } from '../../../studioPlace';

/** The opening shot and the set-piece: the two ends of every maker's arc. */

/** KS3-I B7: kept for callers that still pass a hold; the opening no longer ends by itself. */
export const OPENING_MS = 2800;
export const OPENING_REDUCED_MS = 1400;
/** One opening rule: the same words as a game's opening (StudioGameOpening). */
export const PLAY_TAP_TO_BEGIN = { en: 'Tap to begin', he: 'נוגעים ומתחילים' } as const;
/** The skip button's accessible name: "Tap to begin: <title>", in both openings. */
export function tapToBeginLabel(lang: 'en' | 'he', title: string): string {
  return `${PLAY_TAP_TO_BEGIN[lang]}: ${title}`;
}

export interface PlayOpeningProps {
  /** The activity's title, set on the picture. */
  title: string;
  /** The place in Horizon Valley ("Wonderworks · the bowl table"). */
  place: string;
  /** Called once, when the child taps the shot. */
  onDone: () => void;
  /** @deprecated KS3-I B7: ignored. Every opening waits for the child's tap, so
   * play never starts while the host is still being read out. */
  holdMs?: number;
  /** Anything extra on the title card (a host line is better said by `HudCoach`). */
  children?: ReactNode;
}
/** The title lockup over the opening shot. The whole stage is the start
 * button (a real `<button>`); like a game's opening it waits for that tap,
 * with no timer (KS3-I B7, one opening rule). */
export function PlayOpening({ title, place, onDone, children }: PlayOpeningProps) {
  const { uiLang } = useLanguage(); const lang = uiLang === 'he' ? 'he' : 'en';
  // Kids Studio 3.0: opened from a room, the kicker is that room's name (one name per place).
  const room = useStudioPlace();
  const done = useRef(false), onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const finish = () => { if (done.current) return; done.current = true; onDoneRef.current(); };
  // KS3-H-2: opened by "Continue my creation", the child's tap on that card was the start, so the
  // shot steps aside at once (no intro to sit through). The only way past it otherwise is the tap.
  const resume = useContext(StudioResumeContext);
  useEffect(() => { if (resume) finish(); }, [resume]);
  return <div className="play-opening" data-play-opening="">
    <button type="button" className="play-opening__skip" onClick={finish} aria-label={tapToBeginLabel(lang, title)} data-play-skip="" />
    <div className="play-opening__lockup">
      <p className="play-opening__place">{room ?? place}</p>
      <h2 className="play-opening__title">{title}</h2>
      {children}
      <p className="play-opening__hint" aria-hidden="true"><span>{PLAY_TAP_TO_BEGIN[lang]}</span><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></p>
    </div>
  </div>;
}

export interface PlaySetPieceProps {
  /** True for the finale's ten seconds. */
  active: boolean;
  /** HUD-layer content for the finale (a caption, a single quiet action). */
  children?: ReactNode;
  /** A line shown low on the frame, like a film caption. */
  caption?: string;
}
/** The finale's frame. While it is active the stage widens to a film frame
 * (bars slide in), every other HUD piece dims out of the way and stops taking
 * touches, and the camera is the game's to hold. It marks the stage through a
 * data attribute, so it works wherever it sits inside `<PlayStage>`. */
export function PlaySetPiece({ active, children, caption }: PlaySetPieceProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const stage = ref.current?.closest<HTMLElement>('[data-play-stage]');
    if (!stage || !active) return;
    stage.setAttribute('data-set-piece', 'true');
    return () => stage.removeAttribute('data-set-piece');
  }, [active]);
  return <div ref={ref} className="play-setpiece" data-play-setpiece="" data-active={active}>
    {active && caption && <p className="play-setpiece__caption" aria-live="polite">{caption}</p>}
    {active && children}
  </div>;
}
