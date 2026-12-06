/** The Missing Sign's picture prompt (six-year-olds, mysteryReplay.ts): a round crop of the trail
 *  plate itself around the next clue spot, so the child sees WHERE to look without reading. Only
 *  the room's shipped plate; the picture never mirrors with the language. */
import { STUDIO3_ROOM_PLATES } from "../../../../../lib/studio3Art";
import type { StudioLanguage } from "../../studioCatalog";
import { mysteryClueCrop, mysteryReplayCopy } from "./mysteryReplay";
import type { MysteryClue } from "./mysteryMission";

export function MysteryCluePicture({ clue, lang }: { clue: MysteryClue | null; lang: StudioLanguage }) {
  if (!clue) return null;
  const plate = STUDIO3_ROOM_PLATES.trail;
  const crop = mysteryClueCrop(clue, plate.aspect);
  if (!crop) return null;
  const copy = mysteryReplayCopy(lang);
  return <span className="mys-picture" role="img" aria-label={`${copy.findThis} ${copy.pictureOf[clue]}`} data-mystery-picture={clue} dir="ltr">
    <img src={plate.src800} alt="" draggable={false} decoding="async"
      style={{ width: `${(100 / crop.w) * 100}%`, left: `${(-crop.x0 / crop.w) * 100}%`, top: `${(-crop.y0 / crop.h) * 100}%` }} />
  </span>;
}
