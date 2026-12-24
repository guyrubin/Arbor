/**
 * P0 age / locale eligibility matrix (Kids Studio, 6 Dec 2026; spec §2 "Critical 9–10 age
 * eligibility gap", §3 P0). Synthetic children at 60 / 72 / 96 / 107 / 108 / 120 months and one
 * with no age, in English and Hebrew, walked through the REAL gates: kidSession openRooms /
 * roomsForAge (which places a sitting opens), studio3Spots (the room picture, through
 * studioCatalog studioActivityFits → playGate offersForChild) and studio3SheetSections (All games).
 * Nothing is reimplemented: the counts below are what those functions return today.
 *
 * The Horizon games use a pace for each eligible age band. No other game or
 * mission is retagged. Unknown ages keep just the garage and story doors.
 * Under 6 (60 months) stays Toybox / Story / Cozy, the existing KS-01 policy (not widened).
 * Counts only; synthetic profiles; no child data.
 */
import { describe, expect, it } from "vitest";
import { STUDIO3_ROOM_ORDER, studio3SheetSections, studio3Spots } from "../../studio3/studio3Rooms";
import { valleyGamesFor } from "../../games/valley/valleyGames";
import { openRooms, roomsForAge } from "../../../kidSession";
import { studioActivity } from "../../studioCatalog";
import { studio3Copy } from "../../studio3/studio3Copy";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";

const NOW = new Date(Date.UTC(2026, 11, 6));
const AS_OF = "2026-12-06";
const MONTHS = [60, 72, 96, 107, 108, 120, null] as const;
const child = (m: number | null) => (m === null ? { id: "synthetic-unknown" } : { id: `synthetic-${m}`, ageMonths: m, ageMonthsAsOf: AS_OF }) as never;

/** doors = Chaos Garage, the bookshelf and the prop stage (KIDS-07; its Watch door is age-gated). */
type Cell = "hidden" | { activities: number; doors: number; toys: number };
function row(m: number | null, lang: "en" | "he", sneakEnabled = true) {
  const c = child(m);
  const open = openRooms(c, null, lang, NOW);
  const rooms = Object.fromEntries(STUDIO3_ROOM_ORDER.map((room): [Studio3RoomId, Cell] => {
    if (!open.includes(room)) return [room, "hidden"];
    const spots = studio3Spots(room, c, lang, { sneakEnabled }, NOW);
    return [room, {
      activities: spots.filter((s) => s.target.kind === "activity").length,
      doors: spots.filter((s) => s.target.kind !== "activity" && s.target.kind !== "toy").length,
      toys: spots.filter((s) => s.target.kind === "toy").length,
    }];
  })) as Record<Studio3RoomId, Cell>;
  const sheet = studio3SheetSections(c, lang, { sneakEnabled }, NOW).filter((s) => open.includes(s.room));
  return { open, rooms, sheet };
}

/** A2-11 (Guy, 7 Dec 2026): Bottle Lab moved from the Cozy table to the Toybox's glass shelf, and two
 *  of Cozy World's coloured cushions became toys (its makers open from the room's objects).
 *  A2-12: the bottles the Cozy plate draws on its table are a toy again (a sixth Cozy toy, no door). */
const FULL = { toybox: { activities: 5, doors: 1, toys: 1 }, story: { activities: 2, doors: 2, toys: 3 }, sound: { activities: 2, doors: 0, toys: 7 }, trail: { activities: 8, doors: 0, toys: 2 }, cozy: { activities: 4, doors: 0, toys: 6 } } as const;
const UNDER_SIX = { ...FULL, toybox: { ...FULL.toybox, activities: 7, toys: 1 }, sound: "hidden", trail: "hidden" } as const;
const NO_ACTIVITY = { toybox: { activities: 0, doors: 1, toys: 1 }, story: { activities: 0, doors: 2, toys: 3 }, sound: "hidden", trail: "hidden", cozy: "hidden" } as const;
/** Exactly what each child is offered, per room (after the P0 fix). */
const OLDER = { ...NO_ACTIVITY, toybox: { ...NO_ACTIVITY.toybox, activities: 1 }, story: { ...NO_ACTIVITY.story, activities: 1 }, trail: { ...FULL.trail, activities: 1, toys: 3 } };
const EXPECTED: Record<string, unknown> = { 60: UNDER_SIX, 72: FULL, 96: FULL, 107: FULL, 108: OLDER, 120: OLDER, unknown: NO_ACTIVITY };
/** All games sheet: room → tile count (activities + Chaos Garage). */
const EXPECTED_SHEET: Record<string, Record<string, number>> = {
  60: { toybox: 10, story: 4, cozy: 4 },
  72: { toybox: 7, story: 4, sound: 2, trail: 9, cozy: 4 }, 96: { toybox: 7, story: 4, sound: 2, trail: 9, cozy: 4 }, 107: { toybox: 7, story: 4, sound: 2, trail: 9, cozy: 4 },
  108: { toybox: 2, story: 1, trail: 1 }, 120: { toybox: 2, story: 1, trail: 1 }, unknown: { toybox: 1 },
};

describe("P0 age/locale eligibility matrix (synthetic 60–120 months + unknown, EN/HE)", () => {
  for (const m of MONTHS) for (const lang of ["en", "he"] as const) {
    const key = m === null ? "unknown" : String(m);
    it(`${key} months, ${lang}: rooms, spots and All games match the honest counts`, () => {
      const { open, rooms, sheet } = row(m, lang);
      const short = valleyGamesFor(child(m), open, NOW);
      const choices = [...short.map(g => g.id), ...sheet.flatMap(s => s.tiles.map(t => t.kind === "activity" ? t.id : "chaos-garage"))];
      expect(new Set(choices).size).toBe(choices.length);
      expect(choices).toHaveLength(m === null ? 1 : m === 60 ? 21 : m >= 108 ? 4 : 29);
      expect(choices.includes("find-pep-chock")).toBe(m !== null && m < 108);
      expect(rooms).toEqual(EXPECTED[key]);
      expect(Object.fromEntries(sheet.map((s) => [s.room, s.tiles.length]))).toEqual(EXPECTED_SHEET[key]);
    });
    it(`${key} months, ${lang}: no open room is a dead end; the sheet only lists open rooms`, () => {
      const { open, rooms, sheet } = row(m, lang);
      expect(open.length).toBeGreaterThan(0);
      for (const room of open) {
        const cell = rooms[room];
        expect(cell !== "hidden" && cell.activities + cell.doors > 0, `${key} ${lang} ${room}`).toBe(true);
      }
      for (const s of sheet) expect(open).toContain(s.room);
      // Every activity offered is shown in one open room and nowhere locked.
      for (const s of sheet) for (const t of s.tiles) if (t.kind === "activity") expect(studioActivity(t.id)).toBeDefined();
    });
  }
  it("Hebrew offers exactly what English offers at every age (every room activity is bilingual)", () => {
    for (const m of MONTHS) expect(row(m, "he")).toEqual(row(m, "en"));
  });
  it("the Sneak switch disables both age-specific entrances without changing other activities", () => {
    expect(row(60, "en", false).rooms.toybox).toEqual({ ...FULL.toybox, activities: 6 });
    for (const m of [72, 96, 107]) expect((row(m, "en", false).rooms.trail as { activities: number }).activities).toBe(7);
    for (const m of [108, 120, null]) expect(row(m, "en", false)).toEqual(row(m, "en"));
  });
  it("under six stays Toybox, Story and Cozy (KS-01); roomsForAge itself is unchanged (unknown age not guessed young)", () => {
    expect(openRooms(child(60), null, "en", NOW)).toEqual(["toybox", "story", "cozy"]);
    expect(roomsForAge(child(60))).toEqual(["toybox", "story", "cozy"]);
    expect(roomsForAge(child(108))).toEqual([...STUDIO3_ROOM_ORDER]);
    expect(roomsForAge(child(null))).toEqual([...STUDIO3_ROOM_ORDER]);
  });
  it("the age boundary is exact: 107 months is offered the 6–8 y set, 108 months only the three older games", () => {
    const count = (m: number) => STUDIO3_ROOM_ORDER.reduce((n, room) => n + studio3Spots(room, child(m), "en", {}, NOW).filter((s) => s.target.kind === "activity").length, 0);
    expect(count(107)).toBe(21);
    expect(count(108)).toBe(3);
  });
  it("the cozy-corner quest follows Cozy World: offered 60–107 months, not from 108 months or with no age (Studio3Home gates its rail on it)", () => {
    const offered = Object.fromEntries(MONTHS.map((m) => [m === null ? "unknown" : String(m), openRooms(child(m), null, "en", NOW).includes("cozy")]));
    expect(offered).toEqual({ 60: true, 72: true, 96: true, 107: true, 108: false, 120: false, unknown: false });
  });
  it("a restricted session never silently widens when none of the chosen rooms are available", () => {
    expect(openRooms(child(120), ["trail", "cozy"], "en", NOW)).toEqual(["trail"]);
    expect(openRooms(child(120), ["sound", "cozy"], "en", NOW)).toEqual([]);
    expect(openRooms(child(120), ["story"], "he", NOW)).toEqual(["story"]);
  });
  it("a room with only a door arrives pointing at it, in kid words, EN and HE", () => {
    for (const lang of ["en", "he"] as const) {
      const { garage, books } = studio3Copy(lang).emptyRoom;
      expect(garage).toContain(studio3Copy(lang).garage.title);
      expect(books.length).toBeGreaterThan(10);
      if (lang === "he") { expect(garage).toMatch(/[\u0590-\u05FF]/); expect(books).toMatch(/[\u0590-\u05FF]/); }
    }
  });
});
