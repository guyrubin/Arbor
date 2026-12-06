/** The Missing Sign's typed transcription stays in step with the missions pack (ids, `next` lists,
 *  titles, stage copy), every stage can leave and reach the ending, the age profiles the pack lets
 *  through (six; seven–eight) are the only ones offered (no age-5 trail entry, 9–10 held), routes
 *  obey the catalogue gate, and the trip holds no score or result. Synthetic children only. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STUDIO3_ROOMS } from "../../studio3/studio3Rooms";
import { studioActivityFits } from "../../studioCatalog";
import {
  MYSTERY_CLUES, MYSTERY_COPY, MYSTERY_MISSION_ID, MYSTERY_PROFILES, MYSTERY_ROUTE_ACTIVITY, MYSTERY_STAGES, mysteryChoices, mysteryCluesDone,
  mysteryGo, mysteryLook, mysteryNextFor, mysteryOffer, mysteryProfileFor, mysteryStart, type MysteryOffer, type MysteryStageId,
} from "./mysteryMission";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const pack = JSON.parse(readFileSync(path.join(HERE, "..", "valley-missions.research.json"), "utf8")) as {
  missions: { id: string; title: Record<string, string>; rooms: string[]; existingActivities: string[]; stages: { id: string; type: string; activityId?: string; copy?: Record<string, string>; next: string[] }[]; profiles: { id: string; ages: number[]; review: string }[] }[];
};
const mission = pack.missions.find((m) => m.id === MYSTERY_MISSION_ID)!;
const kid = (age: number) => ({ id: "kid", age });
const NOW = new Date("2026-12-06T10:00:00Z");

describe("Missing Sign: transcription of the missions pack", () => {
  it("has the pack's stages and next lists, verbatim", () => {
    expect(mission).toBeTruthy();
    expect(Object.keys(MYSTERY_STAGES).sort()).toEqual(mission.stages.map((s) => s.id).sort());
    for (const s of mission.stages) expect(MYSTERY_STAGES[s.id as MysteryStageId], s.id).toEqual(s.next);
  });
  it("names the pack's title and the authored stage copy in EN and HE", () => {
    expect(MYSTERY_COPY.en.title).toBe(mission.title.en);
    expect(MYSTERY_COPY.he.title).toBe(mission.title.he);
    const copyOf = (id: string) => mission.stages.find((s) => s.id === id)!.copy!;
    for (const lang of ["en", "he"] as const) {
      expect(MYSTERY_COPY[lang].invite).toBe(copyOf("invite")[lang]);
      expect(MYSTERY_COPY[lang].choose).toBe(copyOf("choose")[lang]);
      expect(MYSTERY_COPY[lang].finish).toBe(copyOf("finish")[lang]);
    }
  });
  it("launches only the pack's existing activities, in the trail room", () => {
    expect(mission.rooms).toEqual(["trail"]);
    for (const [route, id] of Object.entries(MYSTERY_ROUTE_ACTIVITY)) {
      expect(mission.stages.find((s) => s.id === route)?.activityId).toBe(id);
      expect(mission.existingActivities).toContain(id);
    }
  });
  it("lights only existing trail spots as clues", () => {
    const keys = STUDIO3_ROOMS.trail.map((s) => s.key);
    for (const c of MYSTERY_CLUES) expect(keys).toContain(c);
  });
  it("profiles: the pack's candidates only, the 9–10 profile stays held", () => {
    const held = mission.profiles.filter((p) => p.review !== "candidate").map((p) => p.id);
    expect(held).toEqual(["explorer-mystery"]);
    expect(Object.keys(MYSTERY_PROFILES).sort()).toEqual(mission.profiles.filter((p) => p.review === "candidate").map((p) => p.id).sort());
  });
});

describe("Missing Sign: graph", () => {
  const reach = (from: MysteryStageId, to: MysteryStageId, offer?: MysteryOffer): boolean => {
    const seen = new Set<MysteryStageId>([from]);
    const queue = [from];
    while (queue.length) {
      const s = queue.shift()!;
      if (s === to) return true;
      for (const n of offer ? mysteryNextFor(s, offer) : MYSTERY_STAGES[s]) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    }
    return false;
  };
  it("every nonterminal stage can leave at once and reach the ending, for every profile", () => {
    for (const age of [6, 7, 8]) {
      const offer = mysteryOffer(kid(age), "en", NOW)!;
      for (const s of Object.keys(MYSTERY_STAGES) as MysteryStageId[]) {
        if (s === "leave") continue;
        expect(mysteryNextFor(s, offer), `${age}:${s}`).toContain("leave");
        expect(reach(s, "leave", offer)).toBe(true);
      }
      expect(reach("invite", "finish", offer)).toBe(true);
    }
  });
  it("either route reaches the ending (seven–eight); six takes one route, then the ending", () => {
    const two = mysteryOffer(kid(7), "en", NOW)!;
    expect(mysteryChoices(two)).toEqual(["puzzle", "delivery"]);
    expect(mysteryNextFor("puzzle", two)).toEqual(["delivery", "finish", "leave"]);
    expect(mysteryNextFor("delivery", two)).toEqual(["puzzle", "finish", "leave"]);
    const six = mysteryOffer(kid(6), "he", NOW)!;
    expect(mysteryChoices(six)).toEqual(["puzzle"]);
    expect(mysteryNextFor("choose", six)).toEqual(["puzzle", "leave"]);
    expect(mysteryNextFor("puzzle", six)).toEqual(["finish", "leave"]);
  });
  it("a route the catalogue does not offer is left out (fallback), never forced", () => {
    const offer: MysteryOffer = { profile: MYSTERY_PROFILES["two-route-mystery"], routes: ["delivery"] };
    expect(mysteryChoices(offer)).toEqual(["delivery"]);
    expect(mysteryNextFor("choose", offer)).toEqual(["delivery", "leave"]);
    expect(mysteryNextFor("delivery", offer)).toEqual(["finish", "leave"]);
    const s = { ...mysteryStart("kid", 0), stage: "choose" as const };
    expect(mysteryGo(s, "puzzle", offer, 1)).toBe(s);
  });
});

describe("Missing Sign: who is offered it", () => {
  it("six and seven–eight only: no age-5 trail entry, 9–10 held, unknown age never guessed", () => {
    expect(mysteryProfileFor(kid(5), NOW)).toBeNull();
    expect(mysteryProfileFor(kid(6), NOW)?.id).toBe("six-year-trail");
    expect(mysteryProfileFor(kid(7), NOW)?.id).toBe("two-route-mystery");
    expect(mysteryProfileFor(kid(8), NOW)?.id).toBe("two-route-mystery");
    expect(mysteryProfileFor(kid(9), NOW)).toBeNull();
    expect(mysteryProfileFor(kid(10), NOW)).toBeNull();
    expect(mysteryProfileFor({ id: "kid" } as unknown as Parameters<typeof mysteryProfileFor>[0], NOW)).toBeNull();
    expect(mysteryProfileFor(null, NOW)).toBeNull();
  });
  it("routes follow the catalogue's own gate (EN and HE)", () => {
    for (const lang of ["en", "he"] as const) {
      const offer = mysteryOffer(kid(7), lang, NOW)!;
      expect(offer.routes).toEqual(["puzzle", "delivery"].filter((r) => studioActivityFits(MYSTERY_ROUTE_ACTIVITY[r as "puzzle"], kid(7), lang, NOW)));
      expect(offer.routes.length).toBeGreaterThan(0);
    }
  });
});

describe("Missing Sign: the trip", () => {
  const offer = mysteryOffer(kid(7), "en", NOW)!;
  it("moves only along the graph; leave ends it", () => {
    let s = mysteryStart("kid", 1);
    expect(mysteryGo(s, "finish", offer, 2)).toBe(s);
    s = mysteryGo(s, "look", offer, 2)!;
    expect(s.stage).toBe("look");
    expect(mysteryGo(s, "leave", offer, 3)).toBeNull();
  });
  it("clues: once each, this profile's only, look stage only; Next after all of them", () => {
    let s = mysteryGo(mysteryStart("kid", 1), "look", offer, 2)!;
    expect(mysteryCluesDone(s, offer)).toBe(false);
    s = mysteryLook(s, "crate", offer, 3);
    s = mysteryLook(s, "crate", offer, 4);
    expect(s.clues).toEqual(["crate"]);
    s = mysteryLook(mysteryLook(s, "path", offer, 5), "bush", offer, 6);
    expect(mysteryCluesDone(s, offer)).toBe(true);
    const six = mysteryOffer(kid(6), "en", NOW)!;
    const s6 = mysteryGo(mysteryStart("kid", 1), "look", six, 2)!;
    expect(mysteryLook(s6, "bush", six, 3).clues).toEqual([]);
    expect(mysteryLook(mysteryStart("kid", 1), "crate", offer, 2).clues).toEqual([]);
  });
  it("records routes taken, and nothing like a score, result or time played", () => {
    let s = mysteryGo(mysteryGo(mysteryStart("kid", 1), "look", offer, 2)!, "choose", offer, 3)!;
    s = mysteryGo(s, "puzzle", offer, 4)!;
    s = mysteryGo(s, "delivery", offer, 5)!;
    s = mysteryGo(s, "finish", offer, 6)!;
    s = mysteryGo(s, "choose", offer, 7)!;
    expect(s.taken).toEqual(["puzzle", "delivery"]);
    expect(Object.keys(s).sort()).toEqual(["at", "childId", "clues", "stage", "taken"]);
  });
});

describe("Missing Sign: copy", () => {
  it("EN and HE carry the same keys, no digits and no score words", () => {
    const flat = (o: unknown): string[] => typeof o === "string" ? [o] : typeof o === "function" ? [(o as (t: string) => string)("X")] : Object.values(o as object).flatMap(flat);
    expect(Object.keys(MYSTERY_COPY.he).sort()).toEqual(Object.keys(MYSTERY_COPY.en).sort());
    for (const lang of ["en", "he"] as const) for (const line of flat(MYSTERY_COPY[lang])) {
      expect(line, line).not.toMatch(/\d/);
      expect(line, line).not.toMatch(/\b(score|points?|level|stars?|streak|wrong|fail|hurry|time'?s up)\b/i);
    }
  });
});
