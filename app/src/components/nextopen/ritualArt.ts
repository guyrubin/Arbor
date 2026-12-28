import { EMPTY_ART, SHELF_ART, TOGETHER_ART, type ParentArt } from "../../lib/parentArt";
import { guideArtFiles } from "../../lib/guideArt";

const [small, large] = guideArtFiles("sharing");

/** The painting beside each family ritual: a still life of the things it uses, never a person or a record. */
const RITUAL_ART: Readonly<Record<string, ParentArt>> = {
  "truth-practice-weekly": SHELF_ART.family,
  "responsibility-ladder": { src: small, srcSet: `${small} 1x, ${large} 2x`, width: 480, height: 270 },
  "family-story-canon": EMPTY_ART.learn,
  "weekly-reflection-sunday-reset": EMPTY_ART.weekly,
};

export const ritualArt = (id: string): ParentArt => RITUAL_ART[id] ?? TOGETHER_ART;
