/** Valley Missions, the DISCOVER and RETURN ends of the loop (ROS proposal 2026-12-06 kids play
 *  depth §5: discover → create → play → improve → keep/return). The five missions (Lantern Run,
 *  Valley Festival, Missing Sign, The Lost Tune, The Bottle Post) each stand in a room (the Missing
 *  Sign and the Bottle Post share the Trail); this module finds the ones THIS child may be offered
 *  (the missions' own gates, never widened), picks one for the valley guide's bubble, and picks a
 *  different one for a mission's ending ("next in the valley").
 *
 *  Eligibility is exactly the rooms' own: a mission is offered only when its room is open in this
 *  sitting (openRooms → roomsForChild) AND its entry would show inside that room (Lantern: the
 *  racer's catalogue fit; Festival: Stitch Garden's fit; Mystery: the pack's age profile with a
 *  route that fits; Lost Tune: the Sound Workshop's composing fit, 5–8; Bottle Post: six–eight and
 *  Bottle Lab's fit). All behind missionsFlagOn(). Each is bound to its editorial pack entry by
 *  editorial/missionPackDrift.test.ts.
 *
 *  Memory is session-local and in memory only (this page, this child): which missions reached
 *  their real finish, and a turn that moves the rotation on. No storage, no network, no record,
 *  no count shown. A reload forgets it. */
import type { FestivalMotif } from "../../../../../lib/library/books/festivalOfManyFlowers";
import type { AgedChild } from "../../../../../lib/age/forChild";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";
import type { StudioLanguage } from "../../studioCatalog";
import { missionsFlagOn } from "../missionsFlag";
import { lanternEntryOffered } from "../lantern/lanternRules";
import { festivalFits } from "../festival/festivalRules";
import { mysteryOffer, mysteryStart } from "../mystery/mysteryMission";
import { mysteryRead, mysteryWrite } from "../mystery/mysteryStore";
import { bandFits } from "../sound/bandRules";
import { bottlePostFits } from "../bottlepost/bottlePostRules";

export type ValleyMissionId = "lantern-run" | "valley-festival" | "missing-sign" | "valley-band" | "bottle-post";
/** The valley's order (also the rotation's order). */
export const VALLEY_MISSIONS: readonly ValleyMissionId[] = ["lantern-run", "valley-festival", "missing-sign", "valley-band", "bottle-post"];
/** The room each mission stands in. */
export const VALLEY_MISSION_ROOM: Readonly<Record<ValleyMissionId, Studio3RoomId>> = { "lantern-run": "toybox", "valley-festival": "story", "missing-sign": "trail", "valley-band": "sound", "bottle-post": "trail" };

/** Does this mission's own entry show for this child (switch on, its gate)? The room is not checked. */
export function valleyMissionFits(id: ValleyMissionId, child: AgedChild | null | undefined, lang: StudioLanguage, now?: Date): boolean {
  if (!missionsFlagOn()) return false;
  if (id === "lantern-run") return lanternEntryOffered(child, lang, now);
  if (id === "valley-festival") return festivalFits(child, lang, now);
  // The Lost Tune (missions/sound): the Sound Workshop's composing fit, ages 5–8 by a known age.
  if (id === "valley-band") return bandFits(child, lang, now);
  // The Bottle Post (missions/bottlepost): six–eight and Bottle Lab's own catalogue fit.
  if (id === "bottle-post") return bottlePostFits(child, lang, now);
  return !!mysteryOffer(child, lang, now);
}

/** The missions this child may be offered in this sitting: its room is open and its entry fits. */
export function valleyMissionsFor(child: AgedChild | null | undefined, lang: StudioLanguage, rooms: readonly Studio3RoomId[], now?: Date): ValleyMissionId[] {
  if (!missionsFlagOn()) return [];
  return VALLEY_MISSIONS.filter((id) => rooms.includes(VALLEY_MISSION_ROOM[id]) && valleyMissionFits(id, child, lang, now));
}

/** The guide's invitation: missions not yet finished this session come first; `turn` rotates
 *  through them (deterministic). When every one is finished, it rotates through all of them. */
export function valleyInvite(eligible: readonly ValleyMissionId[], finished: ReadonlySet<ValleyMissionId>, turn: number): ValleyMissionId | null {
  const fresh = eligible.filter((id) => !finished.has(id));
  const pool = fresh.length ? fresh : eligible;
  if (!pool.length) return null;
  const n = Math.max(0, Math.floor(turn));
  return pool[n % pool.length];
}

/** An ending's "next in the valley": a DIFFERENT eligible mission, never the one just finished,
 *  preferring one not finished this session, in the valley's order after the current one. */
export function valleyNextFor(current: ValleyMissionId, eligible: readonly ValleyMissionId[], finished: ReadonlySet<ValleyMissionId>): ValleyMissionId | null {
  const start = VALLEY_MISSIONS.indexOf(current);
  const after = [...VALLEY_MISSIONS.slice(start + 1), ...VALLEY_MISSIONS.slice(0, start)].filter((id) => id !== current && eligible.includes(id));
  return after.find((id) => !finished.has(id)) ?? after[0] ?? null;
}

// ── Session-local memory (this page only; never stored) ─────────────────────────────────────
const finishedBy = new Map<string, Set<ValleyMissionId>>();
const turnBy = new Map<string, number>();

export function valleyFinished(childId: string): ReadonlySet<ValleyMissionId> { return finishedBy.get(childId) ?? new Set(); }
/** A mission reached its real finish (its ending is on screen). */
export function markValleyFinished(childId: string, id: ValleyMissionId): void {
  const set = finishedBy.get(childId) ?? new Set<ValleyMissionId>();
  set.add(id);
  finishedBy.set(childId, set);
}
export function valleyTurn(childId: string): number { return turnBy.get(childId) ?? 0; }
function advanceTurn(childId: string): void { turnBy.set(childId, valleyTurn(childId) + 1); }

// ── The hand-off into a room (the room opens straight on its mission) ──────────────────────
/** A launch waits this long for its room to mount, then is forgotten (ms). */
export const VALLEY_LAUNCH_MS = 10_000;
interface FestivalBookLaunch { childId: string; motif: FestivalMotif }
let pending: { id: ValleyMissionId; at: number; book?: FestivalBookLaunch } | null = null;

/** Keep the book picture in the same one-shot envelope as the launch. The room may
 * read it only for the same child, before the launch is consumed or expires. */
export function festivalBookLaunchFor(childId: string, now = Date.now()): FestivalBookLaunch | null {
  if (valleyLaunchFor("story", now) !== "valley-festival" || pending?.book?.childId !== childId) return null;
  return pending.book;
}

/** The mission the room should open on arrival, or null. A read with no side effect (render-safe). */
export function valleyLaunchFor(room: Studio3RoomId, now = Date.now()): ValleyMissionId | null {
  if (!pending || now - pending.at > VALLEY_LAUNCH_MS) return null;
  return VALLEY_MISSION_ROOM[pending.id] === room ? pending.id : null;
}
/** The room took (or ignored) the launch: forget it. */
export function clearValleyLaunch(): void { pending = null; }

/** Open a mission: its room, opened straight on the mission's invite (which keeps its own
 *  "Not now"). The Missing Sign's invite is its trip's first stage; a trip already under way is
 *  kept as it is. `from` is the mission whose ending offered this one: a finished trail trip ends. */
export function launchValleyMission(id: ValleyMissionId, childId: string, openRoom: (room: Studio3RoomId) => void, from?: ValleyMissionId, now = Date.now(), motif?: FestivalMotif): void {
  if (from === "missing-sign") mysteryWrite(null);
  pending = id === "missing-sign" ? null : { id, at: now, book: id === "valley-festival" && motif ? { childId, motif } : undefined };
  if (id === "missing-sign" && !mysteryRead(childId, now)) mysteryWrite(mysteryStart(childId, now));
  advanceTurn(childId);
  openRoom(VALLEY_MISSION_ROOM[id]);
}

export function resetValleyForTests(): void { finishedBy.clear(); turnBy.clear(); pending = null; }
