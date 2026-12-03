import type { CornerObject } from "./gameRules";
import { studioBopArt, studioMakerArt } from "../../../../lib/kidThemeManifest";
import { STUDIO3_TOYS } from "../../../../lib/studio3Art";

/** KS3 E2: the corner's things as pictures, everywhere a corner is drawn (the
 *  Calm Builder scene, its tray and the recap of the finished corner). Every
 *  object is a shipped kit or toy-box picture, never a glyph or a white chip.
 *  The saved ids do not change: `panda` and `basket` are drawn as the toy box's
 *  felt mouse and felt ball (the kit has no panda or basket), and the Calm
 *  Builder names them that way. */
export const CORNER_PICTURES: Readonly<Record<CornerObject, string>> = {
  cushion: studioBopArt("item-cushion"),
  plant: studioMakerArt("kit-prop-planter-bud"),
  books: studioBopArt("item-journal"),
  lamp: studioBopArt("item-lamp"),
  blanket: studioBopArt("rest-rug"),
  panda: STUDIO3_TOYS.mouse,
  flowers: studioBopArt("flower-open"),
  basket: STUDIO3_TOYS.ball,
};
/** How tall each thing stands beside the others (1 = the tallest). */
export const CORNER_SCALE: Readonly<Record<CornerObject, number>> = {
  cushion: 0.62, plant: 0.9, books: 0.6, lamp: 1, blanket: 0.6, panda: 0.62, flowers: 0.95, basket: 0.66,
};

export function CornerPicture({ object, className = "" }: { object: CornerObject; className?: string }) {
  return <img className={`corner-picture ${className}`} data-corner-picture={object} src={CORNER_PICTURES[object]} alt="" draggable={false} decoding="async" />;
}
