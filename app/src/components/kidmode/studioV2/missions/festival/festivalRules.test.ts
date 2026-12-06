/** The Valley Festival's pure rules: the stage graph matches the missions pack (plus the one replay
 *  edge), every stage can leave, the offer follows Stitch Garden's catalogue fit, the child's cloth
 *  comes only from confirmed rows, and the ready-made banner is a valid, unsaved cloth.
 *  Synthetic children only. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { validTextile } from "../../games/makers/stitchGarden/stitchGardenRules";
import type { SavedStudioCreation } from "../../studioCreations";
import { FESTIVAL_MADE_MS, FESTIVAL_NEXT, FESTIVAL_READY_BANNER, clearFestivalMaking, festivalBanner, festivalCanGo, festivalFits, festivalOwnCloth, festivalWasMaking, markFestivalMaking, type FestivalStageId } from "./festivalRules";
import { festivalCopy } from "./festivalCopy";

const here = path.dirname(fileURLToPath(import.meta.url));
const pack = JSON.parse(readFileSync(path.join(here, "..", "valley-missions.research.json"), "utf8")) as { missions: { id: string; title: { en: string; he: string }; stages: { id: string; next: string[] }[] }[] };
const mission = pack.missions.find((m) => m.id === "festival-banner")!;
const NOW = new Date("2026-12-06T12:00:00Z");
const child = (years: number) => ({ id: "kid", name: "Noa", gender: "girl" as const, age: years, birthDate: `${2026 - years}-06-01`, languages: ["English"] });
const textile = { kind: "textile" as const, cloth: "indigo" as const, motifs: [{ flower: "tulip" as const, cell: 3, thread: 2 }] };
const row = (creation: SavedStudioCreation["creation"]): SavedStudioCreation => ({ id: creation.kind, ownerId: "owner", childId: "kid", creation });

afterEach(() => clearFestivalMaking());

describe("festival stage graph", () => {
  it("has the pack's stages, and every pack edge", () => {
    expect(Object.keys(FESTIVAL_NEXT).sort()).toEqual(mission.stages.map((s) => s.id).sort());
    for (const s of mission.stages) for (const to of s.next) expect(festivalCanGo(s.id as FestivalStageId, to as FestivalStageId), `${s.id} → ${to}`).toBe(true);
  });
  it("adds only the replay edge (finish → stage) to the pack", () => {
    const extra = (Object.entries(FESTIVAL_NEXT) as [string, readonly string[]][]).flatMap(([from, next]) => next.filter((to) => !mission.stages.find((s) => s.id === from)!.next.includes(to)).map((to) => `${from}→${to}`));
    expect(extra).toEqual(["finish→stage"]);
  });
  it("every stage but leave can leave at once; leave ends", () => {
    for (const id of Object.keys(FESTIVAL_NEXT) as FestivalStageId[]) expect(festivalCanGo(id, "leave")).toBe(id !== "leave");
    expect(FESTIVAL_NEXT.leave).toEqual([]);
  });
  it("no edge skips the choice: the stage is reached only from preview, ready-made or replay", () => {
    expect(festivalCanGo("invite", "stage")).toBe(false);
    expect(festivalCanGo("make", "stage")).toBe(false);
  });
});

describe("festival offer", () => {
  it("follows Stitch Garden's catalogue fit: 3–8 yes; under 3 and the held 9–10 no", () => {
    for (const y of [3, 5, 6, 8]) expect(festivalFits(child(y), "en", NOW), `${y}`).toBe(true);
    for (const y of [1, 2, 9, 10]) expect(festivalFits(child(y), "he", NOW), `${y}`).toBe(false);
    expect(festivalFits(null, "en", NOW)).toBe(false);
  });
});

describe("festival banner", () => {
  it("the child's cloth comes only from a confirmed textile row, as a clean copy", () => {
    expect(festivalOwnCloth([])).toBeNull();
    expect(festivalOwnCloth([row({ kind: "melody", notes: [0], tempo: 500 })])).toBeNull();
    const own = festivalOwnCloth([row({ kind: "melody", notes: [0], tempo: 500 }), row(textile)]);
    expect(own).toEqual(textile);
    expect(own).not.toBe(textile);
    expect(festivalOwnCloth([row({ kind: "textile", cloth: "indigo", motifs: [] } as never)])).toBeNull();
  });
  it("the ready-made banner is a valid cloth and is never called the child's", () => {
    expect(validTextile(FESTIVAL_READY_BANNER)).toBe(true);
    expect(festivalBanner("ready", textile)).toEqual({ source: "ready", cloth: FESTIVAL_READY_BANNER });
    expect(festivalBanner("own", null)).toEqual({ source: "ready", cloth: FESTIVAL_READY_BANNER });
    expect(festivalBanner("own", textile)).toEqual({ source: "own", cloth: textile });
  });
});

describe("making note (memory only)", () => {
  it("is scoped to the child and forgets after ten minutes", () => {
    markFestivalMaking("kid", 1000);
    expect(festivalWasMaking("kid", 2000)).toBe(true);
    expect(festivalWasMaking("other", 2000)).toBe(false);
    expect(festivalWasMaking("kid", 1000 + FESTIVAL_MADE_MS)).toBe(false);
    clearFestivalMaking();
    expect(festivalWasMaking("kid", 2000)).toBe(false);
  });
});

describe("festival copy", () => {
  const all = (v: unknown): string[] => typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(all) : [];
  it("EN and HE have the same keys, the pack's title, and no digits or score words", () => {
    const en = festivalCopy("en"), he = festivalCopy("he");
    expect(all(en).length).toBe(all(he).length);
    expect(en.title).toBe(mission.title.en);
    expect(he.title).toBe(mission.title.he);
    for (const s of [...all(en), ...all(he)]) {
      expect(s.trim().length).toBeGreaterThan(0);
      expect(s).not.toMatch(/\d|\b(?:score|points?|stars?|level|win|wins|lose|lost|hurry)\b|ניקוד|נקודות|כוכבים|שלב/i);
    }
    for (const s of all(he)) expect(s).toMatch(/[֐-׿]/);
  });
});
