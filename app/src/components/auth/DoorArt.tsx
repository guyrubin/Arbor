import React from "react";
import { placeSceneArt, type PlaceSceneId } from "../../lib/placeScenes";
import "./door.css";

/** The painting the way in stands in (sign-in, first run). Decoration: it carries no information. */
export function DoorArt({ scene }: { scene: PlaceSceneId }) {
  const art = placeSceneArt(scene);
  return (
    <picture className="door-art" data-art aria-hidden="true">
      <source media="(min-width: 768px) and (orientation: landscape)" srcSet={art.wide} width={2000} height={1125} />
      <img src={art.phone} alt="" width={1080} height={1440} decoding="async" draggable={false} />
    </picture>
  );
}
