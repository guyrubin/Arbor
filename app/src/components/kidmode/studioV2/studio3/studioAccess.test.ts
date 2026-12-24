import { describe, expect, it } from "vitest";
import { STUDIO3_ROOM_ORDER, STUDIO3_ROOMS, studio3SheetSections, studio3Spots, studio3SpotActivities } from "./studio3Rooms";
import { roomAllowsActivity, roomAllowsView } from "./studioAccess";
import { VALLEY_GAMES } from "../games/valley/valleyGames";
import { MAKE_SHEET, decodeOrigin, defaultGameOrigin, encodeOrigin, originFrom, originTarget, originWords, studio3BackOrigin } from "./studio3Origin";

describe("Studio room selection applies throughout a sitting", () => {
  for (const room of STUDIO3_ROOM_ORDER) {
    it(`keeps ${room} activity shortcuts scoped on launch and restore`, () => {
      for (const id of STUDIO3_ROOMS[room].flatMap(studio3SpotActivities)) {
        const others = STUDIO3_ROOM_ORDER.filter(r => r !== room);
        expect(roomAllowsActivity(id, [room])).toBe(true);
        expect(roomAllowsActivity(id, others)).toBe(false);
        for (const view of ["studio-game", "arcade"]) expect(roomAllowsView(view, id, others)).toBe(false);
      }
    });
  }
  it("keeps books and the collection reachable in restricted sessions", () => {
    for (const view of ["journeys", "studio-collection", "home"]) expect(roomAllowsView(view, null, ["cozy"])).toBe(true);
    for (const view of ["studio-stage", "studio-garage"]) expect(roomAllowsView(view, null, ["cozy"])).toBe(false);
    expect(roomAllowsView("studio-room", "trail", ["cozy"])).toBe(false);
    expect(roomAllowsView("studio-quest", null, ["story"])).toBe(false);
    expect(roomAllowsView("studio-stage", null, ["story"])).toBe(true);
    expect(roomAllowsView("studio-garage", "secret", ["toybox"])).toBe(true);
  });
});

describe("The two pickers share a destination model with launch, restore and Back", () => {
  it("remembers Make after both kinds of maker and uses its own localized return label", () => {
    const from = originFrom("home", MAKE_SHEET);
    expect(from).toEqual({ kind: "make" });
    for (const [view, id] of [["studio-garage", null], ["studio-game", "calm-builder"]] as const) {
      const back = studio3BackOrigin(view, id, decodeOrigin(encodeOrigin(from)));
      expect(originTarget(back)).toEqual({ view: "home", id: MAKE_SHEET });
      expect(originWords(back, "en").back).toBe("Back to Make");
      expect(originWords(back, "he").back).toBe("חזרה ליצירה");
    }
  });
  for (const [ageMonths, room] of [[60, "toybox"], [71, "toybox"], [72, "trail"]] as const) {
    it(`keeps the Find Pep & Chock magnifier, picker, restore and Back in one room at ${ageMonths} months`, () => {
      const child = { age: Math.floor(ageMonths / 12), ageMonths };
      const other = room === "toybox" ? "trail" : "toybox";
      for (const lang of ["en", "he"] as const) {
        const sections = studio3SheetSections(child, lang, { sneakEnabled: false });
        expect(sections.filter(s => s.tiles.some(t => t.kind === "activity" && t.id === "find-pep-chock")).map(s => s.room)).toEqual([room]);
        expect(studio3Spots(room, child, lang).find(s => s.key === "magnifier")?.target).toEqual({ kind: "activity", id: "find-pep-chock" });
      }
      expect(roomAllowsView("studio-game", "find-pep-chock", [room], child)).toBe(true);
      expect(roomAllowsView("studio-game", "find-pep-chock", [other], child)).toBe(false);
      expect(defaultGameOrigin("find-pep-chock", { child })).toEqual({ kind: "inRoom", room });
    });
    it(`uses the same room for Sneak, its restore guard and Back at ${ageMonths} months`, () => {
      const child = { age: ageMonths === 72 ? 6 : 5, ageMonths };
      expect(roomAllowsView("studio-game", "sneak", [room], child)).toBe(true);
      expect(roomAllowsView("studio-game", "sneak", room === "toybox" ? ["trail"] : ["toybox"], child)).toBe(false);
      expect(defaultGameOrigin("sneak", { child })).toEqual({ kind: "inRoom", room });
      expect(defaultGameOrigin("skyshift", { child })).toEqual({ kind: "inRoom", room });
      expect(roomAllowsView("studio-game", "skyshift", [room], child)).toBe(true);
      expect(roomAllowsView("studio-game", "skyshift", room === "toybox" ? ["trail"] : ["toybox"], child)).toBe(false);
      expect(defaultGameOrigin("wool-run", { child })).toEqual({ kind: "inRoom", room });
      expect(roomAllowsView("studio-game", "wool-run", [room], child)).toBe(true);
      expect(roomAllowsView("studio-game", "wool-run", room === "toybox" ? ["trail"] : ["toybox"], child)).toBe(false);
    });
  }
  for (const { id, room } of VALLEY_GAMES) {
    it(`returns ${id} to its own room and rejects a stale or deselected room`, () => {
      expect(defaultGameOrigin(id)).toEqual({ kind: "inRoom", room });
      expect(roomAllowsView("studio-game", id, [room])).toBe(true);
      expect(roomAllowsView("studio-game", id, STUDIO3_ROOM_ORDER.filter(r => r !== room))).toBe(false);
      expect(roomAllowsView("studio-game", id, [])).toBe(false);
    });
  }
});
