/** Content ↔ code drift guard, driven by the pack's own entries. Each mission in
 *  valley-missions.research.json that has shipped as typed TS is BOUND below to its runtime module;
 *  for every bound mission the runtime must keep the pack's id, title (EN/HE), stage set and every
 *  `next` edge (a runtime-only edge must be declared in `extraEdges`), rooms, activities and age
 *  profiles, and the real gate (the mission's entry fit AND its room's age gate) must offer it at
 *  exactly the pack's candidate ages within 5–10 (never 9–10). A pack mission with no binding is design staging and is allowed; a runtime valley
 *  mission that is not in the pack is tolerated (it is reported, not failed), so a mission another
 *  builder adds before its pack entry does not break this guard. Synthetic children only. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANTERN_ACTIVITY, LANTERN_MISSION_ID, LANTERN_NEXT, LANTERN_ROUTES, lanternRoutesFor } from "../lantern/lanternRules";
import { lanternCopy } from "../lantern/lanternCopy";
import { FESTIVAL_MISSION_ID, FESTIVAL_NEXT } from "../festival/festivalRules";
import { festivalCopy } from "../festival/festivalCopy";
import { MYSTERY_COPY, MYSTERY_MISSION_ID, MYSTERY_PROFILES, MYSTERY_ROOM, MYSTERY_ROUTE_ACTIVITY, MYSTERY_STAGES, mysteryProfileFor } from "../mystery/mysteryMission";
import { BAND_ACTIVITY, BAND_MISSION_ID, BAND_NEXT } from "../sound/bandRules";
import { bandCopy } from "../sound/bandCopy";
import { BOTTLE_POST_ID, BOTTLE_POST_MAKER, BOTTLE_POST_NEXT, bottlePostProfile } from "../bottlepost/bottlePostRules";
import { bottlePostCopy } from "../bottlepost/bottlePostCopy";
import { VALLEY_MISSIONS, VALLEY_MISSION_ROOM, valleyMissionFits, type ValleyMissionId } from "../discover/valleyMissions";
import { YOUNG_ROOMS } from "../../../kidSession";
import { resetMissionsFlagForTests } from "../missionsFlag";
import { studio3RoomForActivity } from "../../studio3/studio3Rooms";
import type { Mission, MissionPack } from "./missionPackSchema";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACK = JSON.parse(readFileSync(path.join(HERE, "..", "valley-missions.research.json"), "utf8")) as MissionPack;
const NOW = new Date(Date.UTC(2026, 11, 7));
const child = (years: number) => ({ id: `synthetic-${years}y`, ageMonths: years * 12 + 3, ageMonthsAsOf: "2026-12-07" }) as never;

interface Binding {
  /** The runtime module's own mission id constant (must equal the pack id). */
  runtimeId: string;
  valleyId: ValleyMissionId;
  title: { en: string; he: string };
  graph: Readonly<Record<string, readonly string[]>>;
  /** Edges the release added on purpose (replay), as "from>to". Anything else extra is drift. */
  extraEdges: readonly string[];
  /** Pack stages the runtime reaches only as an edge TARGET that leaves the mission (a hand-off to
   *  an existing activity), so they are not keys of `graph`. Added for the Bottle Post, whose
   *  `make` opens the Bottle Lab maker and ends the mission (BOTTLE_POST_NEXT): the pack models it
   *  as a stage so the validator can check its activity and room. The runtime must still have every
   *  pack edge INTO it; its own pack edges must go only to a terminal (it leaves). */
  handoffs?: readonly string[];
  /** Pack stage id → the runtime copy line that stage shows (EN/HE), where one stage maps cleanly
   *  to one line. The pack's stage copy must equal it, so a copy edit updates the pack too. */
  stageCopy?: Readonly<Record<string, { en: string; he: string }>>;
  /** Catalogue activities the runtime launches, or whose catalogue fit gates the mission. */
  activities: readonly string[];
  /** Active pack profile ids the runtime resolves for this age (empty when the runtime has no
   *  profile switch). It must include the age's own candidate profile and never an older one. */
  profilesAt(years: number): string[];
}

const both = (line: (lang: "en" | "he") => string) => ({ en: line("en"), he: line("he") });

/** Pack mission id → its shipped runtime. Add a row when a pack mission ships as TS. */
const BINDINGS: Readonly<Record<string, Binding>> = {
  "lantern-relay": {
    runtimeId: LANTERN_MISSION_ID,
    valleyId: "lantern-run",
    title: { en: lanternCopy("en").title, he: lanternCopy("he").title },
    graph: LANTERN_NEXT,
    extraEdges: [],
    activities: [LANTERN_ACTIVITY],
    profilesAt: (y) => lanternRoutesFor(child(y), NOW).map((r) => r.id),
  },
  "festival-banner": {
    runtimeId: FESTIVAL_MISSION_ID,
    valleyId: "valley-festival",
    title: { en: festivalCopy("en").title, he: festivalCopy("he").title },
    graph: FESTIVAL_NEXT,
    extraEdges: ["finish>stage"],
    activities: ["stitch-garden"],
    // The festival has no runtime profile switch: its offer is the maker's own fit.
    profilesAt: () => [],
  },
  "trail-mystery": {
    runtimeId: MYSTERY_MISSION_ID,
    valleyId: "missing-sign",
    title: { en: MYSTERY_COPY.en.title, he: MYSTERY_COPY.he.title },
    graph: MYSTERY_STAGES,
    extraEdges: [],
    activities: Object.values(MYSTERY_ROUTE_ACTIVITY),
    profilesAt: (y) => { const p = mysteryProfileFor(child(y), NOW); return p ? [p.id] : []; },
  },
  "valley-band": {
    runtimeId: BAND_MISSION_ID,
    valleyId: "valley-band",
    title: { en: bandCopy("en").title, he: bandCopy("he").title },
    graph: BAND_NEXT,
    extraEdges: [],
    stageCopy: {
      invite: both((l) => bandCopy(l).invite), build: both((l) => bandCopy(l).build.start),
      perform: both((l) => bandCopy(l).show), finish: both((l) => bandCopy(l).finish),
    },
    // The band launches no activity; the Sound Workshop's composing activity's fit gates it.
    activities: [BAND_ACTIVITY],
    // No runtime profile switch: one profile, the offer is bandFits plus the room's own gate.
    profilesAt: () => [],
  },
  "bottle-post": {
    runtimeId: BOTTLE_POST_ID,
    valleyId: "bottle-post",
    title: { en: bottlePostCopy("en").title, he: bottlePostCopy("he").title },
    graph: BOTTLE_POST_NEXT,
    extraEdges: [],
    handoffs: ["make"],
    // The invite as first seen (no kept bottle yet) and the ready-made bottle's float and finish.
    stageCopy: {
      invite: both((l) => bottlePostCopy(l).invite.noBottle), preview: both((l) => bottlePostCopy(l).preview),
      ready: both((l) => bottlePostCopy(l).ready), pick: both((l) => bottlePostCopy(l).pick),
      float: both((l) => bottlePostCopy(l).float.ready), finish: both((l) => bottlePostCopy(l).finish.ready),
    },
    activities: [BOTTLE_POST_MAKER],
    profilesAt: (y) => { const p = bottlePostProfile(child(y), NOW); return p ? [p] : []; },
  },
};

/** The room's own age gate (kidSession KS-01: under six, only the young rooms open). The valley
 *  offers a mission only when its room is open AND its entry fits (valleyMissionsFor), so the
 *  pack's candidate ages are checked against both. Synthetic children are whole years + 3 months. */
const roomOpenAt = (id: ValleyMissionId, years: number) => years >= 6 || YOUNG_ROOMS.includes(VALLEY_MISSION_ROOM[id]);

const store = new Map<string, string>();
beforeEach(() => {
  store.clear(); resetMissionsFlagForTests();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); });

const candidateAges = (m: Mission) => new Set(m.profiles.filter((p) => p.review === "candidate").flatMap((p) => p.ages));

describe("mission pack ↔ shipped mission code (driven by the pack's entries)", () => {
  it("the five shipped missions are bound and present in the pack", () => {
    for (const id of ["lantern-relay", "festival-banner", "trail-mystery", "valley-band", "bottle-post"]) {
      expect(BINDINGS[id], id).toBeTruthy();
      expect(PACK.missions.some((m) => m.id === id), id).toBe(true);
    }
  });

  it("every binding names a pack mission (no stale binding)", () => {
    for (const id of Object.keys(BINDINGS)) expect(PACK.missions.map((m) => m.id), id).toContain(id);
  });

  for (const mission of PACK.missions) {
    const b = BINDINGS[mission.id];
    if (!b) {
      it.skip(`${mission.id}: design staging only (no runtime binding yet)`, () => undefined);
      continue;
    }
    describe(mission.id, () => {
      it("keeps the pack id and EN/HE title", () => {
        expect(b.runtimeId).toBe(mission.id);
        expect(b.title).toEqual({ en: mission.title.en, he: mission.title.he });
      });

      it("keeps the runtime's stage copy (EN/HE) where a stage maps to one line", () => {
        for (const [sid, line] of Object.entries(b.stageCopy ?? {})) {
          const st = mission.stages.find((s) => s.id === sid);
          expect(st, sid).toBeTruthy();
          expect(st!.copy, `${mission.id}.${sid}`).toEqual(line);
        }
      });

      it("keeps the pack's stages and every pack edge; extra edges are declared", () => {
        const handoffs = new Set(b.handoffs ?? []);
        expect([...Object.keys(b.graph), ...handoffs].sort()).toEqual(mission.stages.map((s) => s.id).sort());
        const terminals = new Set(mission.stages.filter((s) => s.next.length === 0).map((s) => s.id));
        const declared = new Set(b.extraEdges);
        for (const s of mission.stages) {
          if (handoffs.has(s.id)) {
            expect(Object.keys(b.graph), `hand-off ${s.id} is not a runtime state`).not.toContain(s.id);
            for (const n of s.next) expect(terminals.has(n), `hand-off ${s.id} → ${n} must leave`).toBe(true);
            continue;
          }
          const runtime = b.graph[s.id] ?? [];
          for (const n of s.next) expect(runtime, `${s.id} → ${n}`).toContain(n);
          for (const n of runtime) if (!s.next.includes(n)) expect(declared.has(`${s.id}>${n}`), `undeclared runtime edge ${s.id} → ${n}`).toBe(true);
        }
        for (const e of b.extraEdges) { const [from, to] = e.split(">"); expect(b.graph[from], e).toContain(to); }
      });

      it("stands in a pack room and launches only the pack's activities, each in its own room", () => {
        expect(mission.rooms).toContain(VALLEY_MISSION_ROOM[b.valleyId]);
        for (const a of b.activities) {
          expect(mission.existingActivities, a).toContain(a);
          expect(mission.rooms, a).toContain(studio3RoomForActivity(a));
        }
      });

      it("resolves only active pack profiles, and the real gate offers it at exactly the pack's candidate ages (5–10)", () => {
        const active = new Set(mission.profiles.filter((p) => p.review === "candidate").map((p) => p.id));
        const ages = candidateAges(mission);
        for (let years = 5; years <= 10; years++) {
          const resolved = b.profilesAt(years);
          for (const id of resolved) {
            expect(active.has(id), `${years}y resolves ${id}`).toBe(true);
            // A gentler (younger) profile may stay on offer; an older one never comes down.
            expect(Math.min(...mission.profiles.find((p) => p.id === id)!.ages), `${years}y resolves older ${id}`).toBeLessThanOrEqual(years);
          }
          if (resolved.length) {
            const own = mission.profiles.find((p) => p.review === "candidate" && p.ages.includes(years));
            if (own) expect(resolved, `${years}y gets its own profile`).toContain(own.id);
          }
          for (const lang of ["en", "he"] as const) {
            const offered = valleyMissionFits(b.valleyId, child(years), lang, NOW) && roomOpenAt(b.valleyId, years);
            expect(offered, `${years}y ${lang}`).toBe(ages.has(years) && years <= 8);
          }
        }
      });
    });
  }

  it("lantern routes are the pack's profiles field for field (chapter, seed, ages, review)", () => {
    const pack = PACK.missions.find((m) => m.id === "lantern-relay")!;
    expect(LANTERN_ROUTES.map((r) => ({ id: r.id, chapter: r.chapter, seed: r.seed, ages: [...r.ages], review: r.review })))
      .toEqual(pack.profiles.map((p) => ({ id: p.id, chapter: p.chapter, seed: p.seed, ages: p.ages, review: p.review })));
  });

  it("the trail mystery's runtime profiles are the pack's candidates, and its room is the pack's", () => {
    const pack = PACK.missions.find((m) => m.id === "trail-mystery")!;
    expect(Object.keys(MYSTERY_PROFILES).sort()).toEqual(pack.profiles.filter((p) => p.review === "candidate").map((p) => p.id).sort());
    expect(pack.rooms).toEqual([MYSTERY_ROOM]);
  });

  it("valley missions without a pack entry are tolerated, but every bound one is in the valley", () => {
    const bound = new Set(Object.values(BINDINGS).map((b) => b.valleyId));
    for (const id of bound) expect(VALLEY_MISSIONS).toContain(id);
    const unpacked = VALLEY_MISSIONS.filter((id) => !bound.has(id));
    // Reported, not failed: a mission added to the valley before its pack entry (author it in the
    // pack, validate with `npm run missions:validate`, then add its row to BINDINGS).
    if (unpacked.length) console.info(`[missions drift] valley missions not yet in the pack: ${unpacked.join(", ")}`);
    expect(Array.isArray(unpacked)).toBe(true);
  });
});
