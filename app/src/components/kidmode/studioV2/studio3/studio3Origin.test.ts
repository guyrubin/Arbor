/** Kids Studio 3.0, Stream C (one place model): one origin record drives the Back target, the
 *  Back label and the finish card's wording, for every activity a room holds, from each of the
 *  three ways in (its room, its All games world, a replay from My keepsakes). Data-driven from
 *  STUDIO3_ROOMS, so an activity moved between rooms is covered without editing this test. */
import { describe, expect, it } from "vitest";
import { studioActivity, type StudioActivityId } from "../studioCatalog";
import { studioCopy } from "../studioCopy";
import { studio3Copy } from "./studio3Copy";
import { STUDIO3_ROOM_ORDER, STUDIO3_ROOMS, studio3RoomForActivity, studio3SpotActivities } from "./studio3Rooms";
import {
  ALL_GAMES_SHEET, backToLabel, boatMomentReturn, bookMomentOrigin, decodeOrigin, defaultGameOrigin, encodeOrigin, originFrom, originTarget, originWords, studio3BackOrigin, type StudioOrigin,
} from "./studio3Origin";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ACTIVITIES: StudioActivityId[] = STUDIO3_ROOM_ORDER.flatMap((room) =>
  STUDIO3_ROOMS[room].flatMap(studio3SpotActivities));
const LANGS = ["en", "he"] as const;

describe("studio3Origin: every room activity × {room, All games world, collection replay}", () => {
  it("covers every activity a room holds, once", () => {
    expect(ACTIVITIES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ACTIVITIES).size).toBe(ACTIVITIES.length);
  });

  for (const id of ACTIVITIES) {
    const room = studio3RoomForActivity(id)!;
    const world = studioActivity(id)!.worldId;
    const ways: { way: string; from: StudioOrigin; view: string; target: string | null; name: (lang: "en" | "he") => string; plate: string | null }[] = [
      { way: "room", from: originFrom("studio-room", room), view: "studio-room", target: room, name: (l) => studio3Copy(l).rooms[room].title, plate: room },
      { way: "All games world", from: originFrom("studio-world", world), view: "studio-world", target: world, name: (l) => studioCopy(l).worlds[world].title, plate: null },
      { way: "collection replay", from: originFrom("studio-collection", null), view: "studio-collection", target: null, name: (l) => studioCopy(l).collection, plate: null },
    ];
    for (const w of ways) {
      it(`${id} opened from its ${w.way} goes back there and says so`, () => {
        const back = studio3BackOrigin("studio-game", id, w.from);
        expect(originTarget(back)).toEqual({ view: w.view, id: w.target });
        for (const lang of LANGS) {
          const words = originWords(back, lang);
          // The pill's visible text and the finish kicker are the destination's own name.
          expect(words.name).toBe(w.name(lang));
          // The pill's accessible name and the finish button say "Back to <that name>".
          expect(words.back).toBe(backToLabel(w.name(lang), lang));
          expect(words.room).toBe(w.plate);
        }
        // It survives a reload (device-local state).
        expect(decodeOrigin(encodeOrigin(back))).toEqual(back);
      });
    }
  }

  it("a game with no recorded origin (a grown-up's door, an older saved state) returns to its room", () => {
    for (const id of ACTIVITIES) expect(originTarget(studio3BackOrigin("studio-game", id, null))).toEqual({ view: "studio-room", id: studio3RoomForActivity(id) });
    // An activity no room holds belongs to its All games world.
    expect(defaultGameOrigin("reading")).toEqual({ kind: "world", world: studioActivity("reading")!.worldId });
  });
});

describe("studio3Origin: the garage, My books and the rooms", () => {
  it("the garage returns to the Toybox when opened there, to the valley from the dock", () => {
    expect(originTarget(studio3BackOrigin("studio-garage", null, originFrom("studio-room", "toybox")))).toEqual({ view: "studio-room", id: "toybox" });
    expect(originTarget(studio3BackOrigin("studio-garage", "secret", originFrom("studio-room", "toybox")))).toEqual({ view: "studio-room", id: "toybox" });
    expect(originTarget(studio3BackOrigin("studio-garage", null, originFrom("home", null)))).toEqual({ view: "home", id: null });
    // A reload with no record keeps the old landing (the Toybox).
    expect(originTarget(studio3BackOrigin("studio-garage", null, null))).toEqual({ view: "studio-room", id: "toybox" });
    expect(originWords(originFrom("studio-room", "toybox"), "en").back).toBe("Back to Toybox Mayhem");
    expect(originWords(originFrom("home", null), "en").back).toBe("Back to Home");
  });

  it("My books returns to Story Stage when opened there, to the valley from the dock", () => {
    expect(originTarget(studio3BackOrigin("journeys", null, originFrom("studio-room", "story")))).toEqual({ view: "studio-room", id: "story" });
    expect(originTarget(studio3BackOrigin("journeys", null, originFrom("home", null)))).toEqual({ view: "home", id: null });
    expect(originTarget(studio3BackOrigin("journeys", null, originFrom("studio-collection", null)))).toEqual({ view: "studio-collection", id: null });
    expect(originWords(originFrom("studio-room", "story"), "he").back).toBe("חזרה לבמת הסיפור");
  });

  it("a room and My creations go back to the valley", () => {
    for (const view of ["studio-room", "studio-collection"]) {
      expect(originTarget(studio3BackOrigin(view, null, { kind: "inRoom", room: "story" }))).toEqual({ view: "home", id: null });
    }
  });

  it("KS3-I A3: the quest and a world honour a recorded origin, else go to the valley", () => {
    for (const view of ["studio-world", "studio-quest"]) {
      expect(originTarget(studio3BackOrigin(view, null, { kind: "collection" }))).toEqual({ view: "studio-collection", id: null });
      expect(originTarget(studio3BackOrigin(view, null, null))).toEqual({ view: "home", id: null });
    }
  });

  it("Hebrew drops the definite ה after ל", () => {
    expect(backToLabel(studio3Copy("he").rooms.cozy.title, "he")).toBe("חזרה לעולם הנעים");
    expect(backToLabel(studioCopy("he").worlds.studio.title, "he")).toBe("חזרה לסטודיו");
    expect(backToLabel(studio3Copy("he").nav.home, "he")).toBe("חזרה לבית");
    expect(backToLabel("Story Stage", "en")).toBe("Back to Story Stage");
  });

  it("KS3-I A3: a tile opened from the All games sheet goes back to the valley with the sheet open", () => {
    const from = originFrom("home", ALL_GAMES_SHEET);
    expect(from).toEqual({ kind: "allGames" });
    expect(originFrom("home", null)).toEqual({ kind: "valley" });
    for (const view of ["studio-game", "studio-garage", "arcade", "journeys"]) {
      expect(originTarget(studio3BackOrigin(view, "memory", from))).toEqual({ view: "home", id: ALL_GAMES_SHEET });
    }
    expect(decodeOrigin(encodeOrigin(from))).toEqual(from);
    expect(originWords(from, "en")).toEqual({ name: "All games", back: "Back to All games", room: null });
    expect(originWords(from, "he")).toEqual({ name: "כל המשחקים", back: "חזרה לכל המשחקים", room: null });
  });

  it("KS3-I A9: on the 2.0 home a game goes back to its world, the world to the valley", () => {
    // game → world: opened from the world, or with no record (rooms off).
    const viaWorld = studio3BackOrigin("studio-game", "memory", originFrom("studio-world", "playbank"), { rooms: false });
    expect(originTarget(viaWorld)).toEqual({ view: "studio-world", id: "playbank" });
    for (const id of ACTIVITIES) {
      expect(originTarget(studio3BackOrigin("studio-game", id, null, { rooms: false }))).toEqual({ view: "studio-world", id: studioActivity(id)!.worldId });
    }
    expect(originWords(viaWorld, "en").name).toBe(studioCopy("en").worlds.playbank.title);
    // world → home: the world was opened from the 2.0 home with no record.
    expect(originTarget(studio3BackOrigin("studio-world", "playbank", null, { rooms: false }))).toEqual({ view: "home", id: null });
    expect(originWords(studio3BackOrigin("studio-world", "playbank", null, { rooms: false }), "he").back).toBe("חזרה לבית");
  });

  it("decodes only known places", () => {
    for (const raw of ["room:attic", "world:moon", "garage", "", "room", 7, null]) expect(decodeOrigin(raw)).toBeNull();
  });
});

describe("A2-09 follow-ups: Read → Play → Make → Play keeps where the child started", () => {
  const book = { id: "five-smooth-stones" };
  const starts: StudioOrigin[] = [{ kind: "valley" }, { kind: "collection" }, { kind: "world", world: "playbank" }, { kind: "inRoom", room: "story" }];
  it("a book read to its END opens the stage over the place it was read in", () => {
    for (const here of starts) expect(bookMomentOrigin("home", here, { kind: "inRoom", room: "story" })).toEqual(here);
  });
  it("the second loop (stage → Back to the book → END → Play this moment) keeps the first loop's origin, never the stage itself", () => {
    for (const start of starts) {
      // first loop: the stage is opened from where the book was read
      const first = bookMomentOrigin("studio-world", start, { kind: "valley" });
      const stageBack = studio3BackOrigin("studio-stage", null, first);
      expect(stageBack).toEqual(start);
      // second loop: the book lies over the stage; here() would be the stage
      const second = bookMomentOrigin("studio-stage", originFrom("studio-stage", null), stageBack);
      expect(second.kind).not.toBe("stage");
      expect(studio3BackOrigin("studio-stage", null, second)).toEqual(start);
      expect(originTarget(studio3BackOrigin("studio-stage", null, second))).toEqual(originTarget(start));
    }
  });
  it("the Paper Boat's Play this moment, opened from a stage a book opened, keeps the book and the stage's own origin", () => {
    for (const start of starts) {
      const gameBack = studio3BackOrigin("studio-game", "paper-boat", originFrom("studio-stage", null));
      expect(gameBack).toEqual({ kind: "stage" });
      expect(boatMomentReturn(gameBack, { from: start, book })).toEqual({ from: start, book });
    }
    // a stage record is never the stage's own origin
    expect(boatMomentReturn({ kind: "stage" }, { from: { kind: "stage" }, book })).toEqual({ from: null, book });
  });
  it("the Paper Boat opened anywhere else brings no book; the stage goes back where the maker would", () => {
    for (const start of starts) expect(boatMomentReturn(start, { from: { kind: "valley" }, book })).toEqual({ from: start, book: null });
  });
  it("the overlay routes both moments through these rules", () => {
    const src = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "KidModeOverlay.tsx"), "utf8");
    expect(src).toContain("bookMomentOrigin(view, here(), backOrigin)");
    expect(src).toMatch(/boatMomentReturn\(backOrigin, \{ from: stageFrom\.current, book: stageBook \}\)/);
    // the reopened book's moment is a fresh arrival on the stage (it reads the moment again)
    expect(src).toMatch(/<StoryStage key=\{stageArrival\}/);
  });
});
