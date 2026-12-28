import React from "react";
import { DOMAIN_ART, SHELF_ART, type ParentArt } from "../../../lib/parentArt";
import { guideArtFiles, type GuideTopic } from "../../../lib/guideArt";

/**
 * A Challenge plan's face: a painted cover (Painted home, 28 Dec 2026). The things on it are the
 * plan's subject as a still life, never a person and never evidence about a child; the title is
 * the book's own. `sm` is the thumbnail (picture only), `lg` the stage cover with the name line.
 */
const guide = (topic: GuideTopic): ParentArt => {
  const [small, large] = guideArtFiles(topic);
  return { src: small, srcSet: `${small} 1x, ${large} 2x`, width: 480, height: 270 };
};
const COVER: Readonly<Record<string, ParentArt>> = {
  "plan-sleep-alone": SHELF_ART.sleep,
  "plan-stay-in-bed": guide("bedtime"),
  "plan-new-food": SHELF_ART.food,
  "plan-toilet-start": DOMAIN_ART.body,
  "plan-poo-sit": SHELF_ART.hands,
  "plan-big-feelings": guide("big-feelings"),
  "plan-dropoff": guide("drop-off"),
  "plan-screen-end": guide("screens"),
};

export function ChallengeBook({ pattern, title, nameLine, size, width, label }: { pattern: string; title: string; nameLine?: string; size?: "sm" | "lg"; width?: number | string; label: string }) {
  const art = COVER[pattern] ?? SHELF_ART.family;
  return (
    <span className={size ? `cp-book ${size}` : "cp-book"} style={width == null ? undefined : { width }} role="img" aria-label={label} data-cover={pattern}>
      <span className="bi" aria-hidden="true" data-art><img src={art.src} srcSet={art.srcSet} width={art.width} height={art.height} alt="" loading="lazy" decoding="async" /></span>
      <b dir="auto">{title}</b>
      {nameLine && <small dir="auto">{nameLine}</small>}
    </span>
  );
}
