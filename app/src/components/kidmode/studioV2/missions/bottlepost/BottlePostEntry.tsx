import { lazy, Suspense, useEffect, useRef } from "react";
import { bottlePostCopy } from "./bottlePostCopy";
import { BOTTLE_POST_READY, bottlePostWasMaking, takeBottlePostReturn } from "./bottlePostRules";
import type { BottlePostMissionProps } from "./BottlePostMission";
import "./bottlePost.css";

/** The Bottle Post's door in the Mystery Trail room: the ready-made bottle standing on the canal's
 *  stone bank, drawn with Bottle Lab's own shipped layers. Plate percentages like a room spot (x
 *  centre, y foot): clear of the path, the crate, the barrel, the bridge and the guide's corner
 *  bands. It is an extra object in the picture, never a replacement for the canal's own game. */
export const BOTTLE_POST_SPOT = { x: 53, y: 84, h: 13 } as const;

/** The drawing loads with the mission's chunk (Bottle Lab's art), never in the room's own. */
const BottleFloat = lazy(() => import("./BottleFloat"));

export function BottlePostDoor({ lang, childId, onOpen }: { lang: "en" | "he"; childId: string; onOpen: () => void }) {
  const copy = bottlePostCopy(lang);
  const waiting = bottlePostWasMaking(childId);
  // Back from Bottle Lab (the mission sent the child there): the canal's job opens again by itself,
  // once, on its invite (which keeps its own Not now).
  const onOpenRef = useRef(onOpen); onOpenRef.current = onOpen;
  useEffect(() => { if (takeBottlePostReturn(childId)) onOpenRef.current(); }, [childId]);
  return <button type="button" className="bp-door" data-bottle-post-door="" data-waiting={waiting ? "" : undefined} aria-label={waiting ? copy.entryWaiting : copy.entry} onClick={onOpen}
    style={{ left: `${BOTTLE_POST_SPOT.x}%`, top: `${BOTTLE_POST_SPOT.y}%`, height: `${BOTTLE_POST_SPOT.h}%` }}>
    <span className="bp-door__art" aria-hidden="true"><Suspense fallback={null}><BottleFloat bottle={BOTTLE_POST_READY} capped /></Suspense></span>
  </button>;
}

const BottlePostMission = lazy(() => import("./BottlePostMission"));
/** The mission itself loads on first open (it carries Bottle Lab's drawing). */
export function BottlePostOverlay(props: BottlePostMissionProps) {
  return <Suspense fallback={null}><BottlePostMission {...props} /></Suspense>;
}
