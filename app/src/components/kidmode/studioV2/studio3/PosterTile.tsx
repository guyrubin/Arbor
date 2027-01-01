import type { CSSProperties } from "react";
import { studio3Poster } from "../../../../lib/studio3Art";

/** The Studio's one Play mark: a rounded triangle, drawn so it turns with the reading direction. */
export function PlayMark() {
  return <svg className="s3-play-mark" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M7 4.6v14.800c0 1.500 1.600 2.400 2.900 1.600l11.300-7.400c1.200-.8 1.200-2.400 0-3.200L9.900 3C8.600 2.200 7 3.100 7 4.600z" fill="currentColor" /></svg>;
}

/** A game as a poster: one sheet of colour, its name set large, its toy. The words a grown-up might
 *  want stay on the control as its description; a child reads the picture. */
export function PosterTile({ id, title, hint, onOpen, ...data }: {
  id: string; title: string; hint: string; onOpen: () => void;
} & Readonly<Record<`data-${string}`, string>>) {
  const { toy, world } = studio3Poster(id);
  // A name of three words or more is set smaller, so it stays on two lines above its toy.
  const lead = id === "chaos-garage" || id === "clay-theatre" || id === "wool-run" || id === "find-pep-chock";
  const long = title.length > 13 && title.split(" ").length > 2;
  return <button type="button" className="s3-tile" data-world={world} data-long={long || undefined} aria-label={title} aria-description={hint} onClick={onOpen} {...data}>
    <span className="s3-tile__title">{title}</span>
    <span className="s3-tile__art" aria-hidden="true" style={{ "--ar": toy.aspect } as CSSProperties}><img src={toy.src} alt="" draggable={false} decoding="async" loading={lead ? "eager" : "lazy"} /></span>
  </button>;
}
