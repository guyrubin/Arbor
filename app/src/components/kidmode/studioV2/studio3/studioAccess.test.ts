import { describe, expect, it } from "vitest";
import { STUDIO3_ROOM_ORDER, STUDIO3_ROOMS, studio3SpotActivities } from "./studio3Rooms";
import { roomAllowsActivity, roomAllowsView } from "./studioAccess";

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
