import { OpeningPoster, PlayStage } from "./games/makers/play";
import { tapToBeginLabel } from "./games/makers/play/PlayActs";
import { useArborOptional } from "../../../context/ArborContext";
import { useGameVoice } from "../game/useGameVoice";
import type { StudioGameVoice } from "./studioGameVoice";

/** Every game opens the way a maker does, on the shared poster (OpeningPoster): its world's colour,
 *  its name, its one instruction line, its toy and Play. The whole poster is the start button, so a
 *  child who cannot read taps anywhere. It waits for that tap, so a game never starts while the
 *  host is still being read out.
 *  KS3-I B2: a pre-reader hears what to do. The one instruction line and the three beats are read
 *  aloud once (the child arrived here by a tap), and each beat is a picture, never numbered. */
export interface StudioGameOpeningProps {
  activityId: string;
  lang: "en" | "he";
  title: string;
  voice: StudioGameVoice;
  onStart: () => void;
}

/** The opening's words, read once: the instruction line, then the beats. */
export function studioOpeningLines(voice: Pick<StudioGameVoice, "intro" | "beats">): string[] {
  return [voice.intro, ...voice.beats].filter(Boolean);
}

export function StudioGameOpening({ activityId, lang, title, voice, onStart }: StudioGameOpeningProps) {
  const childId = useArborOptional()?.childProfile?.id ?? "";
  useGameVoice({ childId, lang, text: studioOpeningLines(voice), cueKey: `opening:${activityId}` });
  return <PlayStage id={`opening-${activityId}`} className="studio-opening" world={null}>
    <OpeningPoster activityId={activityId} title={title} heading="h1" line={voice.intro} stepsLabel={voice.beatsLabel}
      steps={voice.beats.map((label, index) => ({ label, picture: voice.pictures[index] ?? "star" }))}
      onClick={onStart} aria-label={tapToBeginLabel(lang, title)} data-studio-start="" />
  </PlayStage>;
}
