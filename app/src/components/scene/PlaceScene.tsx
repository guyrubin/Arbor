import React from "react";
import { placeSceneArt, type PlaceSceneId } from "../../lib/placeScenes";
import "./placeScene.css";

/**
 * The head of a place: its Living Forms scene with the page's own heading on the open sky.
 *
 * The caller keeps its own h1 (`display-title`), test ids and copy as children; this draws only
 * the picture and the ground. One per screen. `lap` lets the page's first card rest over the
 * scene's lower edge (give that card the class `place-scene-lap`).
 *
 * The picture is decoration (`alt=""`): it carries no information, so nothing is lost without it.
 * It mirrors in Hebrew, where the open sky is on the right.
 */
export default function PlaceScene({
  scene,
  lap = false,
  aside,
  className = "",
  children,
  ...rest
}: {
  scene: PlaceSceneId;
  /** The next element laps over the scene's lower edge. */
  lap?: boolean;
  /** Optional quiet words or controls at the foot of the heading (tabs, a line of context). */
  aside?: React.ReactNode;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "children">) {
  const art = placeSceneArt(scene);
  return (
    <header {...rest} className={`place-scene${lap ? " has-lap" : ""} ${className}`.trim()} data-scene={scene}>
      <picture className="place-scene-art" data-art aria-hidden="true">
        <source media="(min-width: 768px)" srcSet={art.wide} width={2400} height={480} />
        <img src={art.phone} alt="" width={1080} height={372} decoding="async" fetchPriority="high" draggable={false} />
      </picture>
      <div className="place-scene-words">{children}</div>
      {aside && <div className="place-scene-aside">{aside}</div>}
    </header>
  );
}
