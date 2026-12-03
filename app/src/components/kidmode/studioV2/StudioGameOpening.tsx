import { HudCoach, PlayStage } from "./games/makers/play";
import { ArborMascot } from "../../ui/ArborMascot";
import { StudioPlayHero } from "./StudioPlayHero";
import type { StudioGameVoice } from "./studioGameVoice";

/** Kids Studio 3.0 (Stream E1): every game opens the way a maker does, on the
 *  shared Game Cut kit. One full-bleed shot of the game's own picture, the
 *  host's line in the kit's HUD coach, the place and the title on the picture,
 *  and the whole picture is the start button: a child who cannot read taps
 *  anywhere (or the big "Tap to begin" pill) and is playing. Unlike a maker's
 *  timed opening shot it waits for that tap, so a game never starts while the
 *  host is still being read out. Sprout guides only the games Sprout is in;
 *  Bebe and GobGob are never a host. */
/** The hero stands in the shot at a size that suits the screen (the figure is laid out in px). */
const heroSize = () => (typeof window !== "undefined" && Math.min(window.innerWidth, window.innerHeight) < 600 ? 170 : 240);
const TAP = { en: "Tap to begin", he: "נוגעים ומתחילים" } as const;

export interface StudioGameOpeningProps {
  activityId: string;
  lang: "en" | "he";
  title: string;
  /** Where the game stands: the 3.0 room it was opened from, or its world. */
  place: string;
  voice: StudioGameVoice;
  /** The game's own picture (its cover); null keeps the kit's pearl stage. */
  picture: { src: string; srcSet?: string; objectPosition?: string } | null;
  onStart: () => void;
  /** The Kid Mode bar floats over this game (Sneak & Freeze): keep the HUD clear of it. */
  clearBar?: boolean;
}

export function StudioGameOpening({ activityId, lang, title, place, voice, picture, onStart, clearBar = false }: StudioGameOpeningProps) {
  return <PlayStage id={`opening-${activityId}`} className={`studio-opening${clearBar ? " studio-opening--under-bar" : ""}`} world={<>
    {picture ? <img className="studio-opening__picture" src={picture.src} srcSet={picture.srcSet} sizes="100vw" alt="" draggable={false} decoding="async" fetchPriority="high" style={{ objectPosition: picture.objectPosition }} />
      : <span className="studio-opening__picture studio-opening__picture--plain" aria-hidden="true" />}
    <span className="studio-opening__hero" aria-hidden="true"><StudioPlayHero size={heroSize()} /></span>
  </>}>
    {voice.guide === "sprout"
      ? <div className="play-coach" data-play-coach="sprout" data-mood="idle" data-side="start">
        <span className="play-coach__portrait studio-opening__sprout" aria-hidden="true"><ArborMascot size={64} mood="wave" animate={false} /></span>
        <p className="play-coach__bubble" aria-live="polite" data-beat="a"><span className="play-coach__line">{voice.intro}</span></p>
      </div>
      : <HudCoach who={voice.guide} mood="curious" line={voice.intro} />}
    <div className="play-opening studio-opening__shot" data-play-opening="">
      <button type="button" className="play-opening__skip" data-studio-start="" onClick={onStart} aria-label={`${TAP[lang]}: ${title}`} />
      <div className="play-opening__lockup">
        <p className="play-opening__place">{place}</p>
        <h1 className="play-opening__title">{title}</h1>
        <p className="play-opening__hint" aria-hidden="true"><span>{TAP[lang]}</span><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></p>
      </div>
    </div>
  </PlayStage>;
}
