import { useContext, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useLanguage } from '../../../../../../context/LanguageContext';
import { STUDIO3_OPEN, STUDIO3_STEPS, STUDIO3_WORLD_PALS, sheetCell, studio3Poster, type Studio3Step } from '../../../../../../lib/studio3Art';
import { PlayMark } from '../../../studio3/PosterTile';
import { StudioActivityContext, StudioResumeContext } from '../../../studioPlace';
import './opening.css';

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

/** One step of "how to play": a picture first. Its words are spoken and read to a screen reader. */
export interface OpeningStep { picture: Studio3Step; label: string }
export function StepPicture({ picture, className = '' }: { picture: Studio3Step; className?: string }) {
  return <span className={`play-step ${className}`} aria-hidden="true" data-step-picture={picture}
    style={{ display: 'block', flex: 'none', aspectRatio: 1, backgroundSize: '400% 300%', backgroundRepeat: 'no-repeat', backgroundImage: `url("${STUDIO3_OPEN.steps}")`, backgroundPosition: sheetCell(STUDIO3_STEPS.indexOf(picture)) }} />;
}

export type OpeningHost = 'aya' | 'chock' | 'pep';
const OPENING_PLAY = { en: 'Play', he: 'לשחק' } as const;

/** The one opening of every Studio game and maker: a poster. One flat world colour, the game's name
 * set as large as the screen allows, one line, its toy, a friend and Play. The whole poster is the
 * start button (a real `<button>`), so a child who cannot read taps anywhere. */
export function OpeningPoster({ activityId, title, heading: Title, line, steps = [], stepsLabel, children, ...skip }: {
  /** The game this opens; by default the one StudioGame named in StudioActivityContext. */
  activityId?: string;
  title: string; heading: 'h1' | 'h2';
  line?: string;
  steps?: readonly OpeningStep[]; stepsLabel?: string; children?: ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & Readonly<Record<`data-${string}`, string>>) {
  const { uiLang } = useLanguage(); const lang = uiLang === 'he' ? 'he' : 'en';
  const named = useContext(StudioActivityContext);
  const { toy, world } = studio3Poster(activityId ?? named?.id ?? '');
  // The longest word decides how large the name can stand, in the condensed poster face.
  // M and W take half as much room again.
  const longest = Math.max(...title.split(/[\s-]+/).map(word => word.length + (word.match(/[mw]/gi)?.length ?? 0) * .5), 4);
  return <div className="play-opening" data-play-opening="" data-world={world} dir={lang === 'he' ? 'rtl' : 'ltr'} style={{ '--long': longest } as CSSProperties}>
    <button type="button" className="play-opening__skip" {...skip} />
    <i className="play-opening__floor" aria-hidden="true" />
    <img className="play-opening__toy" src={toy.src} style={{ '--ar': toy.aspect } as CSSProperties} alt="" draggable={false} decoding="async" fetchPriority="high" />
    <img className="play-opening__pal" src={STUDIO3_WORLD_PALS[world].src480} srcSet={`${STUDIO3_WORLD_PALS[world].src480} 1x, ${STUDIO3_WORLD_PALS[world].src} 2x`} alt="" draggable={false} decoding="async" />
    <div className="play-opening__name">
      <Title className="play-opening__title">{title}</Title>
      {line && <p className="play-opening__line">{line}</p>}
      {children}
      {steps.length > 0 && <ol className="play-opening__steps" aria-label={stepsLabel} data-studio-beats="">
        {steps.map((step, index) => <li key={step.label} style={{ '--step': index } as CSSProperties}><StepPicture picture={step.picture} /><span>{step.label}</span></li>)}
      </ol>}
    </div>
    <span className="play-opening__go" aria-hidden="true"><PlayMark /><b>{OPENING_PLAY[lang]}</b></span>
  </div>;
}

export interface PlayOpeningProps {
  /** The activity's title, set on the picture. */
  title: string;
  /** @deprecated Ignored: a kicker is drawn only for the real room the maker was opened from
   * (StudioPlaceContext). A place the child never saw says nothing to them. */
  place?: string;
  /** Called once, when the child taps the shot. */
  onDone: () => void;
  /** @deprecated KS3-I B7: ignored. Every opening waits for the child's tap, so
   * play never starts while the host is still being read out. */
  holdMs?: number;
  /** @deprecated Ignored: every poster has its world's friend. */
  host?: OpeningHost;
  /** Anything extra on the title card (a host line is better said by `HudCoach`). */
  children?: ReactNode;
}
/** A maker's opening: the same poster over the maker's own live scene, which is ready behind it.
 * It waits for the tap, with no timer (KS3-I B7, one opening rule). */
export function PlayOpening({ title, onDone, children }: PlayOpeningProps) {
  const { uiLang } = useLanguage(); const lang = uiLang === 'he' ? 'he' : 'en';
  const activity = useContext(StudioActivityContext);
  const done = useRef(false), onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const finish = () => { if (done.current) return; done.current = true; onDoneRef.current(); };
  // KS3-H-2: opened by "Continue my creation", the child's tap on that card was the start, so the
  // shot steps aside at once (no intro to sit through). The only way past it otherwise is the tap.
  const resume = useContext(StudioResumeContext);
  useEffect(() => { if (resume) finish(); }, [resume]);
  return <OpeningPoster title={title} heading="h2" line={activity?.line} onClick={finish} aria-label={tapToBeginLabel(lang, title)} data-play-skip="">{children}</OpeningPoster>;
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
