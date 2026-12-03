/** KS3-H-3: true inside a world-page tile that draws the child's own hero over its picture
 *  (StudioActivityArt `hero`), so a maker cover leaves out its stock children and the hero
 *  stands in for them. */
import { createContext } from "react";

export const StudioTileHeroContext = createContext<boolean>(false);
