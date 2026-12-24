import { useContext, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useLanguage } from '../../../../../../context/LanguageContext';
import { STUDIO3_CAST, STUDIO3_OPEN_FELT, STUDIO3_FELT_STEPS, feltCell, type Studio3FeltStep } from '../../../../../../lib/studio3Art';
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

/** One step of "how to play": a felt picture first, its words under it. */
export interface OpeningStep { picture: Studio3FeltStep; label: string }
export function FeltStep({ picture, className = '' }: { picture: Studio3FeltStep; className?: string }) {
  return <span className={`play-felt-step ${className}`} aria-hidden="true" data-felt-step={picture}
    style={{ display: 'block', flex: 'none', aspectRatio: 1, backgroundSize: '400% 300%', backgroundRepeat: 'no-repeat', backgroundImage: `url("${STUDIO3_OPEN_FELT.steps}")`, backgroundPosition: feltCell(STUDIO3_FELT_STEPS.indexOf(picture)) }} />;
}

export type OpeningHost = 'aya' | 'chock' | 'pep';

/** The one opening of every Studio game and maker. The picture stays bare; the title, the
 * steps and one big felt play button sit on a felt hem along the bottom edge. The whole
 * picture is still the start button (a real `<button>`), so a child who cannot read taps
 * anywhere. The hem's own height goes to the stage as `--play-hem`, so the picture and the
 * scene stand above it and are never covered. */
export function OpeningHem({ title, heading: Title, room, host, steps = [], stepsLabel, children, ...skip }: {
  title: string; heading: 'h1' | 'h2';
  /** The real room this was opened from; null draws no kicker. */
  room?: string | null;
  /** A companion who hops up to stand on the hem, when the picture itself has nobody in it. */
  host?: OpeningHost;
  steps?: readonly OpeningStep[]; stepsLabel?: string; children?: ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & Readonly<Record<`data-${string}`, string>>) {
  const hem = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = hem.current, stage = el?.closest<HTMLElement>('[data-play-stage]');
    if (!el || !stage) return;
    const measure = () => stage.style.setProperty('--play-hem', `${el.offsetHeight}px`);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    return () => { observer?.disconnect(); stage.style.removeProperty('--play-hem'); };
  }, []);
  return <div className="play-opening" data-play-opening="" style={{ '--felt-cloth': `url("${STUDIO3_OPEN_FELT.cloth}")` } as CSSProperties}>
    <button type="button" className="play-opening__skip" {...skip} />
    <div ref={hem} className="play-opening__hem" data-steps={steps.length > 0 || undefined}>
      {host && <span className="play-opening__host" aria-hidden="true" data-opening-host={host}><img src={STUDIO3_CAST[host].src360} alt="" draggable={false} decoding="async" /></span>}
      <div className="play-opening__name">
        {room && <p className="play-opening__place">{room}</p>}
        <Title className="play-opening__title">{title}</Title>
        {children}
      </div>
      {steps.length > 0 && <ol className="play-opening__steps" aria-label={stepsLabel} data-studio-beats="">
        {steps.map((step, index) => <li key={step.label} style={{ '--step': index } as CSSProperties}><FeltStep picture={step.picture} /><span>{step.label}</span></li>)}
      </ol>}
      <span className="play-opening__go" aria-hidden="true"><img src={STUDIO3_OPEN_FELT.play} alt="" draggable={false} decoding="async" /></span>
    </div>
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
  /** Stands on the hem; for a maker whose opening scene has no companion in it. */
  host?: OpeningHost;
  /** Anything extra on the title card (a host line is better said by `HudCoach`). */
  children?: ReactNode;
}
/** A maker's opening: the shared hem over the maker's own live scene. Like a game's
 * opening it waits for the tap, with no timer (KS3-I B7, one opening rule). */
export function PlayOpening({ title, onDone, host, children }: PlayOpeningProps) {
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
  return <OpeningHem title={title} heading="h2" room={room} host={host} onClick={finish} aria-label={tapToBeginLabel(lang, title)} data-play-skip="">{children}</OpeningHem>;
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
