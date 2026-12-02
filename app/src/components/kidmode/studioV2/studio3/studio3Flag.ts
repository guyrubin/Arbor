/** Kids Studio 3.0 switch (Arbor PR #1 of the Kids Studio platform blueprint, ROS PR #59 §7).
 *  ON by default (Guy, 2 Dec 2026: "Turn 3.0 on for everyone"). A device opts out with
 *  localStorage["arbor.flags.studio3"] = "0", or by opening the app once with ?studio3=0
 *  (and back in with ?studio3=1). On, the kid home is the playable valley (Studio3Home),
 *  its five places open rooms (Studio3Room) whose toys open the EXISTING games and makers,
 *  and the Toybox's garage opens Chaos Garage. Without browser storage (the node test
 *  runner) it stays off, so every existing Studio test keeps its own path. */
export const STUDIO3_FLAG_KEY = "arbor.flags.studio3";
let cached: boolean | null = null;
export function studio3FlagOn(): boolean {
  if (cached !== null) return cached;
  try {
    if (typeof localStorage === "undefined") return cached = false;
    const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("studio3");
    if (asked === "1" || asked === "0") localStorage.setItem(STUDIO3_FLAG_KEY, asked);
    cached = localStorage.getItem(STUDIO3_FLAG_KEY) !== "0";
  } catch {
    cached = false;
  }
  return cached;
}
export function resetStudio3FlagForTests(): void { cached = null; }
