/** The REAL registries a mission pack is validated against, read from shipped source (never a
 *  copied list that could drift): Studio 3 rooms and the activity each room holds, the catalogue,
 *  the Wind-up Racer chapters, the creation kinds, the Studio 3 cast, the reader's modes, the
 *  young-room rule and the cleared Studio 3 art table (lib/studio3Art, provenance in
 *  docs/design/kids-studio-3-art.json). Pure modules only, so the CLI runs offline under tsx. */
import {
  STUDIO3_CAST, STUDIO3_CAST_CARDS, STUDIO3_COZY, STUDIO3_GARAGE, STUDIO3_PORTALS, STUDIO3_ROOM_PLATES,
  STUDIO3_SPRITES, STUDIO3_STAGE, STUDIO3_TOYS, STUDIO3_WORLD_TOYS,
} from "../../../../../lib/studio3Art";
import { READ_MODES } from "../../../../../lib/library/readMode";
import { STUDIO3_ROOM_ORDER, studio3RoomForActivity } from "../../studio3/studio3Rooms";
import { STUDIO_V2_ACTIVITIES } from "../../studioCatalog";
import { CHAPTERS } from "../../games/makers/windupRace/windupRaceRules";
import { YOUNG_ROOMS } from "../../../kidSession";
import type { StudioCreation } from "../../studioCreations";
import type { MissionRegistries } from "./missionPackSchema";

/** The creation kinds (studioCreations StudioCreation['kind']). Written out because that module
 *  pulls in React/auth; the two type checks below fail `npm run lint` if a kind is added or
 *  removed there, and missionRegistries.test.ts compares it with CREATION_ACTIVITY at runtime. */
export const CREATION_KINDS = ["corner", "melody", "dance", "bowl", "textile", "bottle"] as const;
type Kind = StudioCreation["kind"];
type Listed = (typeof CREATION_KINDS)[number];
const _noMissingKind: [Exclude<Kind, Listed>] extends [never] ? true : never = true;
const _noExtraKind: [Exclude<Listed, Kind>] extends [never] ? true : never = true;
void _noMissingKind; void _noExtraKind;

const ASSET_LEAF = ["src", "src800", "srcLarge", "src480", "src360"];

/** Flatten an art table into keys: `prefix:name` (nested groups join with "."). An object with a
 *  `src*` field is one asset; a plain path string is one asset; anything else is a group. */
function flattenArt(prefix: string, table: Record<string, unknown>, out: Map<string, string[]>, at = ""): void {
  for (const [name, value] of Object.entries(table)) {
    const key = at ? `${at}.${name}` : name;
    if (typeof value === "string") {
      if (value.startsWith("/")) out.set(`${prefix}:${key}`, [value]);
    } else if (value && typeof value === "object") {
      const obj = value as Record<string, unknown>;
      const paths = ASSET_LEAF.map((f) => obj[f]).filter((v): v is string => typeof v === "string" && v.startsWith("/"));
      if (paths.length) out.set(`${prefix}:${key}`, paths);
      else flattenArt(prefix, obj, out, key);
    }
  }
}

/** Every cleared Studio 3 art key → its public path(s). */
export function studio3AssetAllowlist(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  // Object keys, not string literals: one-word literals would read as icon ligatures to the
  // icon-font subset scanner (iconFontSubset.test).
  const tables: Record<string, Record<string, unknown>> = {
    cast: STUDIO3_CAST, castCard: STUDIO3_CAST_CARDS, room: STUDIO3_ROOM_PLATES, portal: STUDIO3_PORTALS, toy: STUDIO3_TOYS,
    sprite: STUDIO3_SPRITES, garage: STUDIO3_GARAGE, stage: STUDIO3_STAGE, cozy: STUDIO3_COZY, world: STUDIO3_WORLD_TOYS,
  };
  for (const [prefix, table] of Object.entries(tables)) flattenArt(prefix, table, out);
  return out;
}

let cached: MissionRegistries | null = null;

/** The registries from the shipped source (built once). */
export function shippedMissionRegistries(): MissionRegistries {
  if (cached) return cached;
  cached = {
    rooms: new Set<string>(STUDIO3_ROOM_ORDER),
    youngRooms: new Set<string>(YOUNG_ROOMS),
    activities: new Map(STUDIO_V2_ACTIVITIES.map((a) => [a.id, studio3RoomForActivity(a.id)])),
    chapters: new Set<string>(CHAPTERS),
    creationKinds: new Set<string>(CREATION_KINDS),
    cast: new Set<string>(Object.keys(STUDIO3_CAST)),
    readModes: new Set<string>(READ_MODES),
    assets: studio3AssetAllowlist(),
  };
  return cached;
}
