import type { CSSProperties } from "react";
import { HudCoach, OpeningHem, PlayStage } from "./games/makers/play";
import { tapToBeginLabel } from "./games/makers/play/PlayActs";
import { ArborMascot } from "../../ui/ArborMascot";
import { useArborOptional } from "../../../context/ArborContext";
import { useGameVoice } from "../game/useGameVoice";
import { HuntPortrait } from "./games/HuntPortrait";
import { StudioPlayHero } from "./StudioPlayHero";
import type { StudioGameVoice } from "./studioGameVoice";

/** Kids Studio 3.0 (Stream E1): every game opens the way a maker does, on the shared Game
 *  Cut kit and its one felt opening (OpeningHem). The game's own picture stands bare at full
 *  colour above the hem, the host's line is in the kit's HUD coach, and the whole picture is
 *  the start button: a child who cannot read taps anywhere (or the big felt play button) and
 *  is playing. It waits for that tap, so a game never starts while the host is still being
 *  read out. Sprout guides only the games Sprout is in; Bebe and GobGob are never a host.
 *  KS3-I B2: a pre-reader hears what to do. The host's one instruction line and the three
 *  beats are read aloud once (the child arrived here by a tap), and each beat is a felt
 *  picture with its words under it, never numbered. */
/** The hero stands in the shot at a size that suits the screen (the figure is laid out in px). */
const heroSize = () => {
  if (typeof window === "undefined") return 240;
  const short = Math.min(window.innerWidth, window.innerHeight);
  return short < 600 ? (window.innerWidth > window.innerHeight ? 150 : 210) : 280;
};
/** Where each cover's cast stands, [upright screen, wide screen], so a crop never cuts a face. */
const PICTURE_FOCUS: Readonly<Record<string, readonly [string, string]>> = {
  memory: ["88% 70%", "50% 74%"], pattern: ["62% 100%", "50% 92%"], puzzle: ["50% 40%", "50% 34%"],
  "river-rescue": ["28% 60%", "50% 72%"], "rhythm-garden": ["28% 70%", "50% 72%"], sneak: ["50% 55%", "50% 62%"],
};

export interface StudioGameOpeningProps {
  activityId: string;
  lang: "en" | "he";
  title: string;
  /** The real 3.0 room the game was opened from; null (All games) draws no kicker. */
  room: string | null;
  voice: StudioGameVoice;
  /** The game's own picture (its cover); null keeps the kit's pearl stage. */
  picture: { src: string; srcSet?: string; objectPosition?: string } | null;
  onStart: () => void;
  /** The Kid Mode bar floats over this game (Sneak & Freeze): keep the HUD clear of it. */
  clearBar?: boolean;
  /** KS3-I B9: the picture is the game's own populated cover, with its host in it:
   *  the child's hero does not stand in front of that cast a second time. */
  hostInPicture?: boolean;
}

/** The opening's words, read once: the instruction line, then the beats. */
export function studioOpeningLines(voice: Pick<StudioGameVoice, "intro" | "beats">): string[] {
  return [voice.intro, ...voice.beats].filter(Boolean);
}

export function StudioGameOpening({ activityId, lang, title, room, voice, picture, onStart, clearBar = false, hostInPicture = false }: StudioGameOpeningProps) {
  const childId = useArborOptional()?.childProfile?.id ?? "";
  useGameVoice({ childId, lang, text: studioOpeningLines(voice), cueKey: `opening:${activityId}` });
  const focus = PICTURE_FOCUS[activityId];
  return <PlayStage id={`opening-${activityId}`} className={`studio-opening${clearBar ? " studio-opening--under-bar" : ""}`} world={<>
    {picture ? <img className="studio-opening__picture" src={picture.src} srcSet={picture.srcSet} sizes="100vw" alt="" draggable={false} decoding="async" fetchPriority="high" style={{ "--focus": focus?.[0] ?? picture.objectPosition, "--focus-wide": focus?.[1] ?? picture.objectPosition } as CSSProperties} />
      : <span className="studio-opening__picture studio-opening__picture--plain" aria-hidden="true" />}
    {activityId === "find-pep-chock" && <span className="studio-opening__hunt" aria-hidden="true"><HuntPortrait /></span>}
    {!hostInPicture && <span className="studio-opening__hero" aria-hidden="true"><StudioPlayHero size={heroSize()} /></span>}
  </>}>
    {voice.guide === "sprout"
      ? <div className="play-coach" data-play-coach="sprout" data-mood="idle" data-side="start">
        <span className="play-coach__portrait studio-opening__sprout" aria-hidden="true"><ArborMascot size={64} mood="wave" animate={false} /></span>
        <p className="play-coach__bubble" aria-live="polite" data-beat="a"><span className="play-coach__line">{voice.intro}</span></p>
      </div>
      : <HudCoach who={voice.guide} mood="curious" line={voice.intro} speak={false} />}
    <OpeningHem title={title} heading="h1" room={room} host={activityId === "river-rescue" ? "pep" : undefined} stepsLabel={voice.beatsLabel}
      steps={voice.beats.map((label, index) => ({ label, picture: voice.pictures[index] ?? "star" }))}
      onClick={onStart} aria-label={tapToBeginLabel(lang, title)} data-studio-start="" />
  </PlayStage>;
}
