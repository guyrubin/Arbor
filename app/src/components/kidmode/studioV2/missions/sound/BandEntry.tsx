import { lazy, Suspense } from "react";
import { Music, Play } from "lucide-react";
import { bandCopy } from "./bandCopy";
import { BAND_SPOT } from "./bandRules";
import type { BandMissionProps } from "./BandMission";
import "./band.css";

/** The Lost Tune's door in the Sound Workshop: the small teal music box already painted on the
 *  room's shelf (no new art). A zone like the room's own spots: the first touch shows itself and
 *  the guide's ask with a Play pill; the second touch (or the pill) opens the mission, whose
 *  invite has its own "Not now". It is an extra object in the picture, never a replacement. */
export function BandEntry({ lang, chosen, react, onTouch, onOpen }: {
  lang: "en" | "he";
  /** The music box is the room's chosen object (its pill is up). */
  chosen: boolean;
  /** A touch counter while the box answers a touch (its ping), else null. */
  react: number | null;
  onTouch: () => void;
  onOpen: () => void;
}) {
  const copy = bandCopy(lang);
  return <>
    <button type="button" className="s3-spot band-entry" data-zone="" data-band-entry="" data-react={react !== null ? "glow" : undefined}
      aria-expanded={chosen} aria-label={copy.entry} onClick={onTouch}
      style={{ left: `${BAND_SPOT.x}%`, top: `${BAND_SPOT.y}%`, height: `${BAND_SPOT.h}%` }}>
      {react !== null && <span className="s3-ping" key={react} aria-hidden="true"><Music size={18} /></span>}
      {!chosen && <span className="s3-pin" aria-hidden="true"><Music size={16} /></span>}
    </button>
    {chosen && <button type="button" className="s3-play" dir={lang === "he" ? "rtl" : "ltr"} data-band-open="" data-at="below"
      style={{ left: `${Math.min(84, BAND_SPOT.x)}%`, top: `${BAND_SPOT.y + 1}%` }} onClick={onOpen}>
      <Play size={20} aria-hidden="true" /><span className="s3-play__text"><span>{copy.title}</span></span>
    </button>}
  </>;
}

const BandMission = lazy(() => import("./BandMission"));
/** The mission itself loads on first open. */
export function BandOverlay(props: BandMissionProps) {
  return <Suspense fallback={null}><BandMission {...props} /></Suspense>;
}
