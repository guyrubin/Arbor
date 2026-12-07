import { useId } from "react";
import { useConfirmedStudioCreations } from "../studioCreations";
import { TextileScene } from "../games/makers/stitchGarden/StitchArt";
import { MendedBowl } from "../games/makers/mendBowl/BowlArt";
import { BOWL_CENTRE, BOWL_R } from "../games/makers/mendBowl/mendBowlPatterns";
import { cozyKept, cozyRoomCopy } from "./cozyRoomModel";

/** The bowl's box in its drawing's units: the bowl and a little of its shadow. */
const BOWL_BOX = BOWL_R + 14;

/** KS-08 Cozy World: the child's kept creations, drawn where they belong in the room (KS-05-Worlds,
 *  KS-09), on the object that opens their maker (A2-11): the stitched cloth lies as the rug at the
 *  foot of the cushion with the stitched throw (Stitch Garden's door), the gold-mended bowl sits
 *  on the wall shelf (Mend the Bowl's door; the shelf itself is CozyRoomPlate's).
 *  Read-only: a creation counts once it is read back (useConfirmedStudioCreations), else the room
 *  is the plain plate. The same drawings the makers keep (StitchArt, BowlArt), no new art. A lazy
 *  chunk, so a room without a kept creation fetches none of it. Pictures only: they take no
 *  pointer, so every object in the room stays reachable. */
export default function CozyKept({ childId, lang }: { childId: string; lang: "en" | "he" }) {
  const { items } = useConfirmedStudioCreations(childId);
  const kept = cozyKept(items.map((item) => item.creation));
  const copy = cozyRoomCopy(lang);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return <>
    {kept.rug && <span className="s3-cozy__rug" role="img" aria-label={copy.rug} data-cozy-rug={kept.rug.cloth}>
      <span className="s3-cozy__rug-cloth">
        <TextileScene cloth={kept.rug.cloth} motifs={kept.rug.motifs.map((motif) => ({ motif }))} view="keptHoop" held={2} lang={lang} />
      </span>
    </span>}
    {kept.bowl && <span className="s3-cozy__shelf-bowl" data-cozy-shelf-bowl="">
      <svg className="s3-cozy__bowl" viewBox={`${BOWL_CENTRE.x - BOWL_BOX} ${BOWL_CENTRE.y - BOWL_BOX} ${BOWL_BOX * 2} ${BOWL_BOX * 2}`} role="img" aria-label={copy.bowl} data-cozy-bowl={kept.bowl.glaze}>
        <MendedBowl glaze={kept.bowl.glaze} pattern={kept.bowl.pattern} uid={`${uid}cb`} />
      </svg>
    </span>}
  </>;
}
export { CozyKept };
