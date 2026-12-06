/** A mission's ending, the RETURN end of the valley loop: one "next in the valley" ask pointing at
 *  a DIFFERENT mission this child may be offered, beside the ending's own replay and free exit
 *  (which stay the mission's). Mounting it means the mission reached its real finish: that is
 *  noted for this session only (in memory), so the next ask prefers one not yet finished.
 *  Nothing is counted or shown as progress. With no other eligible mission it renders nothing. */
import { useEffect, useMemo } from "react";
import { ArrowRight } from "lucide-react";
import type { AgedChild } from "../../../../../lib/age/forChild";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";
import { valleyCopy } from "./valleyCopy";
import { launchValleyMission, markValleyFinished, valleyFinished, valleyMissionsFor, valleyNextFor, type ValleyMissionId } from "./valleyMissions";
import "./valleyNext.css";

export interface ValleyNextProps {
  current: ValleyMissionId;
  child: (AgedChild & { id: string }) | null | undefined;
  lang: "en" | "he";
  /** The rooms open in this sitting (the same list the valley shows). */
  rooms: readonly Studio3RoomId[];
  /** Opens a room of the valley (the overlay's own room door). */
  onOpenRoom: (room: Studio3RoomId) => void;
}

export function ValleyNext({ current, child, lang, rooms, onOpenRoom }: ValleyNextProps) {
  const childId = child?.id ?? "";
  // Decided once per ending, before this finish is noted, so the ask does not jump on re-render.
  const next = useMemo(() => valleyNextFor(current, valleyMissionsFor(child, lang, rooms), valleyFinished(childId)),
    [current, childId, lang]); // eslint-disable-line react-hooks/exhaustive-deps -- one ask per ending
  useEffect(() => { if (childId) markValleyFinished(childId, current); }, [childId, current]);
  if (!next || !child) return null;
  const copy = valleyCopy(lang);
  return <div className="valley-next" dir={lang === "he" ? "rtl" : "ltr"} data-valley-next={next} data-valley-from={current}>
    <p className="valley-next__line"><small>{copy.nextKicker}</small><span>{copy.next[next]}</span></p>
    <button type="button" className="valley-next__go" data-valley-next-go={next} onClick={() => launchValleyMission(next, childId, onOpenRoom, current)}>
      <span>{copy.nextGo}</span><ArrowRight size={18} aria-hidden="true" />
    </button>
  </div>;
}
export default ValleyNext;
