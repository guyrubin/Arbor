import { lazy, Suspense } from "react";
import { STUDIO3_GARAGE } from "../../../../../lib/studio3Art";
import { festivalCopy } from "./festivalCopy";
import { festivalWasMaking } from "./festivalRules";
import type { FestivalMissionProps } from "./FestivalMission";
import "./festival.css";

/** The Valley Festival's door in the Story room: the shipped felt flag (the garage's flag add-on)
 *  standing on the puppet stage's roof. Plate percentages like a room spot (x centre, y foot).
 *  It is an extra object in the picture, never a replacement for the stage's own activity. */
export const FESTIVAL_FLAG_SPOT = { x: 50, y: 24.5, h: 14 } as const;

export function FestivalFlag({ lang, childId, onOpen }: { lang: "en" | "he"; childId: string; onOpen: () => void }) {
  const copy = festivalCopy(lang);
  const waiting = festivalWasMaking(childId);
  return <button type="button" className="fest-flag" data-festival-flag="" data-waiting={waiting ? "" : undefined} aria-label={waiting ? copy.entryWaiting : copy.entry} onClick={onOpen}
    style={{ left: `${FESTIVAL_FLAG_SPOT.x}%`, top: `${FESTIVAL_FLAG_SPOT.y}%`, height: `${FESTIVAL_FLAG_SPOT.h}%` }}>
    <img src={STUDIO3_GARAGE.addons.flag} alt="" draggable={false} decoding="async" />
  </button>;
}

const FestivalMission = lazy(() => import("./FestivalMission"));
/** The mission itself loads on first open (it carries Stitch Garden's drawing). */
export function FestivalOverlay(props: FestivalMissionProps) {
  return <Suspense fallback={null}><FestivalMission {...props} /></Suspense>;
}
