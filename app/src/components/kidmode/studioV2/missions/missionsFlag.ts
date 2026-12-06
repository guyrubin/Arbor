import { deviceFlag } from "../../../../lib/deviceFlag";

/** Kids Studio Valley Missions switch (ROS proposal 2026-12-06 kids play depth:
 *  valley-missions pack — Lantern Run, Valley Festival, Missing Sign).
 *  ON by default. A device opts out with localStorage["arbor.flags.missions"] = "0", or by
 *  opening the app once with ?missions=0 (and back in with ?missions=1). Off, every room
 *  keeps exactly its pre-missions toys and routes. Without browser storage (the node test
 *  runner) it stays off, so existing Studio tests keep their own path (lib/deviceFlag). */
export const MISSIONS_FLAG_KEY = "arbor.flags.missions";
const flag = deviceFlag(MISSIONS_FLAG_KEY, "missions", true);
export function missionsFlagOn(): boolean { return flag.on(); }
export function resetMissionsFlagForTests(): void { flag.resetForTests(); }
