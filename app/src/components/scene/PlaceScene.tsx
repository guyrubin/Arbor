import React from "react";
import { placeSceneArt, type PlaceSceneId } from "../../lib/placeScenes";
import "./placeScene.css";

/**
 * The head of a place: its painting, edge to edge, with the page's own heading on the open wall.
 * The painting ends in the rounded top of the page's sheet, so whatever follows lies on the sheet.
 *
 * The caller keeps its own h1 (`display-title`), test ids and copy as children; this draws only
 * the picture and the ground. One per screen.
 *   size "full"  the place's landing view (default)
 *   size "strip" a deeper view of the same place: a shorter painting, content sooner
 *   size "stage" the whole first screen: the painting's floor fades to navy and the floor slot lies on it
 *
 * The picture is decoration (`alt=""`): it carries no information, so nothing is lost without it.
 * It mirrors in Hebrew, where the open wall is on the right.
 */
export default function PlaceScene({
  scene,
  size = "full",
  lap = false,
  aside,
  floor,
  className = "",
  children,
  ...rest
}: {
  scene: PlaceSceneId;
  size?: "full" | "strip" | "stage";
  /** The next element tucks closer under the sheet's edge. */
  lap?: boolean;
  /** Optional quiet words or controls at the foot of the heading (tabs, a line of context). */
  aside?: React.ReactNode;
  /** Stage only: what lies on the navy floor (words, the one primary, quiet choices). */
  floor?: React.ReactNode;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "children">) {
  const art = placeSceneArt(scene);
  return (
    <header {...rest} className={`place-scene is-${size}${lap ? " has-lap" : ""} ${className}`.trim()} data-scene={scene}>
      <picture className="place-scene-art" data-art aria-hidden="true">
        <source media={size === "stage" ? "(min-width: 768px) and (orientation: landscape), (min-width: 1280px)" : "(min-width: 768px)"} srcSet={art.wide} width={2000} height={1125} />
        <img src={art.phone} alt="" width={1080} height={1440} decoding="async" fetchPriority="high" draggable={false} />
      </picture>
      <div className="place-scene-words">{children}</div>
      {aside && <div className="place-scene-aside">{aside}</div>}
      {floor && <div className="place-scene-floor on-night">{floor}</div>}
    </header>
  );
}
