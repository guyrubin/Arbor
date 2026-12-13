import { describe, expect, it } from "vitest";
import { openRooms } from "../../kidSession";
import { roomAllowsActivity, roomAllowsView } from "./studioAccess";
import { studio3BackOrigin } from "./studio3Origin";
import { STUDIO3_ROOM_ORDER, studio3CastClue, studio3RoomForActivity, studio3SheetSections, studio3Spots } from "./studio3Rooms";
import { studio3RoomSfx, studio3SpotSound } from "./studio3Sfx";

const NOW = new Date(Date.UTC(2026, 11, 15));
const five = { age: 5 };

describe("Sneak & Freeze in a young sitting", () => {
  for (const lang of ["en", "he"] as const) {
    it.each([
      ["2022-01-01", "trail", "bridge"],  // 59 months
      ["2021-12-01", "toybox", "tiptoe"], // 60
      ["2021-01-01", "toybox", "tiptoe"], // 71
      ["2020-12-01", "trail", "bridge"],  // 72
    ] as const)(`one catalogue placement, door and Back destination agree in ${lang} for birth date %s`, (birthDate, room, key) => {
      // The exact birth date takes precedence over a stale whole-year display age.
      const child = { age: 4, birthDate };
      const placements = STUDIO3_ROOM_ORDER.flatMap((id) =>
        studio3Spots(id, child, lang, {}, NOW).flatMap((spot) =>
          spot.target.kind === "activity" && spot.target.id === "sneak" ? [[id, spot.key]] : []));
      expect(placements).toEqual([[room, key]]);
      const indexed = studio3SheetSections(child, lang, {}, NOW).flatMap((section) =>
        section.tiles.flatMap((tile) => tile.kind === "activity" && tile.id === "sneak" ? [section.room] : []));
      expect(indexed).toEqual([room]);
      expect(studio3RoomForActivity("sneak", child, NOW)).toBe(room);
    });

    it(`exposes one playable doorway without opening Trail or widening a parent selection (${lang})`, () => {
      const open = openRooms(five, undefined, lang);
      expect(open).toEqual(["toybox", "story", "cozy"]);
      expect(roomAllowsView("studio-room", "trail", open, five)).toBe(false);
      expect(roomAllowsView("studio-game", "sneak", open, five)).toBe(true);
      expect(roomAllowsActivity("memory", open, five)).toBe(false);
      expect(roomAllowsActivity("sneak", openRooms(five, ["story", "cozy"], lang), five)).toBe(false);
      expect(roomAllowsActivity("sneak", openRooms({ age: 4 }, undefined, lang), { age: 4 })).toBe(false);
      expect(roomAllowsActivity("sneak", ["toybox"], { age: 6 })).toBe(false);
    });

    it(`respects the device switch and catalogue limits in every room (${lang})`, () => {
      for (const [age, sneakEnabled] of [[5, false], [6, false], [2, true], [9, true]] as const) {
        const spots = STUDIO3_ROOM_ORDER.flatMap((id) => studio3Spots(id, { age }, lang, { sneakEnabled }));
        expect(spots.some((s) => s.key === "tiptoe" || s.key === "bridge")).toBe(false);
        expect(studio3SheetSections({ age }, lang, { sneakEnabled }).flatMap((s) => s.tiles))
          .not.toContainEqual({ kind: "activity", id: "sneak" });
      }
    });
  }

  it("uses the child's room only when Back has no recorded origin", () => {
    const back = (age: number) => studio3BackOrigin("studio-game", "sneak", null, { child: { age } });
    expect(back(5)).toEqual({ kind: "inRoom", room: "toybox" });
    expect(back(6)).toEqual({ kind: "inRoom", room: "trail" });
    for (const kind of ["allGames", "collection", "valley"] as const) {
      expect(studio3BackOrigin("studio-game", "sneak", { kind }, { child: five })).toEqual({ kind });
    }
  });

  it("uses the bridge's wood tap already in the Toybox bank", () => {
    expect(studio3SpotSound("toybox", "tiptoe")).toEqual(studio3SpotSound("trail", "bridge"));
    expect(studio3RoomSfx("toybox")).toContain("wood-1");
  });

  it("does not point an older child towards blocks or a path replaced by arcade games", () => {
    const older = { age: 9 };
    expect(studio3CastClue("toybox", "gobgob", studio3Spots("toybox", older, "en"), 0)?.spot?.key).toBe("chaosGarage");
    expect(studio3CastClue("trail", "pep", studio3Spots("trail", older, "he"), 0)).toBeNull();
  });
});
