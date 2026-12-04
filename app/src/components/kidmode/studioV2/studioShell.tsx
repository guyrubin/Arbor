/** Kids Studio shared shell (KS3-I C1, DUP-04): the pieces every Studio page draws, so a 3.0
 *  surface, the world page, the quest and the collection no longer load the 2.0 home (StudioHome)
 *  and its door and rail rules. The shared rules live in studioBase.css; the 2.0 home's own rules
 *  stay in studioV2.css and studioSky.css, imported only by StudioHome. */
import React from "react";
import { useKidTheme } from "../../../hooks/useKidTheme";
import { kidArt, kidArtSrcSet, STUDIO_VALLEY } from "../../../lib/kidThemeManifest";
import type { StudioWorldId } from "./studioCatalog";
import "./studioBase.css";

/** B-KID-162 (round 2): the doors in reading order — the upper pair (Hero
 *  Stories, Studio) before the lower (Playbank, Feelings), start to end — so
 *  Tab meets them as the eye does. Their places come from CSS, not this order. */
export const STUDIO_DOOR_ORDER: readonly StudioWorldId[] = ["stories", "studio", "playbank", "feelings"];

/** The profile alone supplies the child; portal artwork never redraws them. */
export function StudioPortalArt({ worldId }: { worldId: StudioWorldId }) {
  const theme = useKidTheme();
  const art = kidArt(theme, `studio.portal.${worldId}`);
  return <span className="studio-v2__portal-art" aria-hidden="true">{art && !art.hasHero && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="(max-width: 640px) 36vw, 600px" style={{ objectPosition: art.objectPosition }} alt="" draggable={false} decoding="async" fetchPriority="high" />}</span>;
}

/** Horizon Valley (v30): one authored picture is the home atmosphere, a tall
 *  crop for portrait screens. Empty of people; the profile stands on its terrace. */
export function StudioSky() {
  const theme = useKidTheme();
  const art = kidArt(theme, "studio.sky");
  const tall = STUDIO_VALLEY.tall;
  return <div className="studio-v2__sky" aria-hidden="true">{art && <picture>
    <source media="(max-width: 950px) and (orientation: portrait)" srcSet={`${tall.src480} 480w, ${tall.src} ${tall.width}w`} sizes="100vw" />
    <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="100vw" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} />
  </picture>}</div>;
}
