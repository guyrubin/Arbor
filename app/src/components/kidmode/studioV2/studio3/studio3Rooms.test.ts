import { createHash } from "node:crypto";
import { horizonFor } from "../games/horizon/catalogue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO3_GARAGE, STUDIO3_FELT, STUDIO3_GLASS_SHELF, STUDIO3_HOUSES, STUDIO3_PORTALS, STUDIO3_ROOM_CAST, STUDIO3_ROOM_PLATES, STUDIO3_SPRITES, STUDIO3_TOYS, STUDIO3_VALLEY, studio3Host } from "../../../../lib/studio3Art";
import { STUDIO_GAME_SELECTION, STUDIO_MAKER_IDS, STUDIO_V2_WORLDS, studioActivity, studioActivityFits, studioMenuActivities } from "../studioCatalog";
import { studioCopy } from "../studioCopy";
import { studio3CastCopy } from "./studio3CastCopy";
import { STUDIO3_DESKTOP_PLACES, STUDIO3_TABLET_PLACES, STUDIO3_CAST_CLUES, studio3CastClue, STUDIO3_ROOMS, STUDIO3_ROOM_ORDER, isStudio3Room, studio3RoomForActivity, studio3SheetSections, studio3SpotActivities, studio3Spots } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";
import { studio3SpotSfx } from "./studio3Sfx";
import { kidHebrewGendersChild } from "../../../../lib/kidHebrewGenderFree";
import { STUDIO3_FLAG_KEY, resetStudio3FlagForTests, studio3FlagOn } from "./studio3Flag";
import { restoredKidView, kidViewKey } from "../../KidModeOverlay";
import { STUDIO3_ROOM_FELT } from "../../../../lib/studio3Art";


const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "..", "..", "..", "..", "..", "public");
const onDisk = (p: string) => existsSync(path.join(PUBLIC, p));
const HEBREW = /[֐-׿]/;
const child = (years: number) => ({ id: "c", name: "Synthetic", birthDate: new Date(Date.UTC(2026 - years, 0, 1)).toISOString().slice(0, 10) }) as never;
const NOW = new Date(Date.UTC(2026, 11, 2));

describe("KS3-I A1/A2: the All games sheet, the rooms and the menu offer the same set", () => {
  // Every age band the catalogue knows (36m, 48m, 60m, 6-8y) plus one below and one above it.
  const BANDS = [2, 3, 4, 5, 6, 9];
  it.each(BANDS.flatMap((years) => (["en", "he"] as const).flatMap((lang) => [true, false].map((sneakEnabled) => [years, lang, sneakEnabled] as const))))("age %i, %s, sneak %s: sheet = room spots + featured + garage = menu + garage", (years, lang, sneakEnabled) => {
    const sheet = studio3SheetSections(child(years), lang, { sneakEnabled }, NOW).flatMap((section) => section.tiles.map((t) => t.kind === "activity" ? t.id : "chaos-garage"));
    const spots = STUDIO3_ROOM_ORDER.flatMap((room) => studio3Spots(room, child(years), lang, { sneakEnabled }, NOW).flatMap((s) => s.target.kind === "chaosGarage" ? ["chaos-garage"] : studio3SpotActivities(s).filter((id) => studioActivityFits(id, child(years), lang, NOW, { sneakEnabled }))));
    const menu = STUDIO_V2_WORLDS.flatMap((world) => studioMenuActivities(world, child(years), lang, NOW, { sneakEnabled }).map((a) => a.id as string));
    expect(new Set(sheet).size).toBe(sheet.length);
    const featured = horizonFor(child(years), STUDIO3_ROOM_ORDER, NOW).map(g => g.id);
    expect([...sheet].sort()).toEqual([...new Set([...spots, ...featured])].sort());
    expect([...sheet].sort()).toEqual([...menu, "chaos-garage"].sort());
    if (years >= 3 && years <= 8) expect(sheet).toContain("sound-explorer");
  });
  it("the sheet's sections follow the valley's room order, the garage sits under the Toybox", () => {
    const sections = studio3SheetSections(child(6), "en", {}, NOW);
    expect(sections.map((s) => s.room)).toEqual([...STUDIO3_ROOM_ORDER]);
    expect(sections.find((s) => s.room === "toybox")!.tiles).toContainEqual({ kind: "chaosGarage" });
    for (const s of sections) if (s.room !== "toybox") expect(s.tiles).not.toContainEqual({ kind: "chaosGarage" });
  });
});

describe("Kids Studio 3.0 rooms reuse the catalogue (no new game but the garage)", () => {
  it("every room object opens an existing Studio activity, the garage, the books, Story Stage, or is a toy", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) {
      if (s.target.kind === "activity") expect(studioActivity(s.target.id), `${room}/${s.key}`).toBeTruthy();
      else expect(["chaosGarage", "books", "storyStage", "toy"]).toContain(s.target.kind);
    }
    // KIDS-07: Story Stage is a mechanic of the Story room only, opened by its one theatre, whose
    // shipped game (Story Theater) is the stage's Watch a story door.
    const stages = STUDIO3_ROOM_ORDER.flatMap((room) => STUDIO3_ROOMS[room].filter((s) => s.target.kind === "storyStage").map((s) => `${room}/${s.key}`));
    expect(stages).toEqual(["story/stage"]);
    const theatre = STUDIO3_ROOMS.story.find((s) => s.key === "stage")!;
    expect(theatre.target).toEqual({ kind: "storyStage", watch: "feelings-forest" });
    expect(studioActivity((theatre.target as { watch: string }).watch)).toBeTruthy();
  });
  it("all ten curated games and all twelve makers have a place on the valley", () => {
    const placed = new Set(STUDIO3_ROOM_ORDER.flatMap((r) => STUDIO3_ROOMS[r].flatMap(studio3SpotActivities)));
    for (const id of [...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS]) expect(placed.has(id), id).toBe(true);
  });
  it("exactly 22 activities are placed: the menu, Sound Explorer (Sound Workshop, Guy, 2 Dec 2026) included, and nothing else", () => {
    const placed = STUDIO3_ROOM_ORDER.flatMap((r) => STUDIO3_ROOMS[r].flatMap(studio3SpotActivities));
    expect(placed).toHaveLength(22);
    expect(new Set(placed).size).toBe(22);
    expect([...placed].sort()).toEqual(([...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS] as string[]).sort());
    expect(studio3RoomForActivity("find-pep-chock")).toBe("trail");
    expect(STUDIO3_ROOMS.trail.find(s => s.key === "magnifier")?.target).toEqual({ kind: "activity", id: "find-pep-chock" });
    expect(studio3RoomForActivity("sound-explorer")).toBe("sound");
    // the arcade/parent-only games stay out of the rooms (decision 4: only Sound Explorer moves)
    for (const id of ["beat", "pose", "adventures", "reading", "speech", "feelings", "mimic"]) expect(studio3RoomForActivity(id), id).toBeNull();
  });
  it("every toy has its own line in both languages (no line borrowed from another room)", () => {
    const en = studio3Copy("en"), he = studio3Copy("he");
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) if (s.target.kind === "toy") {
      expect(en.toySays[s.key], `${room}/${s.key}`).toBeTruthy();
      expect(he.toySays[s.key], `${room}/${s.key}`).toMatch(HEBREW);
    }
    const pads = ["pad-amber", "pad-blue", "pad-violet"].map((k) => en.toySays[k]);
    expect(new Set(pads).size).toBe(3);
    for (const l of pads) expect(en.toyLines).not.toContain(l);
  });
  it("each activity lives in one room, so Back from a game is unambiguous", () => {
    const seen = new Map<string, string>();
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) for (const id of studio3SpotActivities(s)) {
      expect(seen.get(id), id).toBeUndefined();
      seen.set(id, room);
      expect(studio3RoomForActivity(id)).toBe(room);
    }
    expect(studio3RoomForActivity("not-a-game")).toBeNull();
  });
  it("objects stay inside their plate and are big enough to touch", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) {
      expect(s.x, `${room}/${s.key}`).toBeGreaterThanOrEqual(0); expect(s.x).toBeLessThanOrEqual(100);
      expect(s.y).toBeGreaterThan(0); expect(s.y).toBeLessThanOrEqual(100);
      expect(s.h).toBeGreaterThanOrEqual(8);
      if (!s.toy && !s.sprite) expect(s.w ?? 0).toBeGreaterThanOrEqual(5);
      expect(s.toy && s.sprite, `${room}/${s.key} is a still toy or a looping one, not both`).toBeFalsy();
    }
  });
  it("an activity the catalogue would not offer is left out of the picture (not shown locked)", () => {
    const withSneak = studio3Spots("trail", child(6), "en", { sneakEnabled: true }, NOW).map((s) => s.key);
    const without = studio3Spots("trail", child(6), "en", { sneakEnabled: false }, NOW).map((s) => s.key);
    expect(withSneak).toContain("bridge");
    expect(without).not.toContain("bridge");
    // toys and the garage are never filtered
    expect(studio3Spots("toybox", child(6), "he", {}, NOW).map((s) => s.key)).toEqual(expect.arrayContaining(["ball", "chaosGarage"]));
  });
  it("A2-11 (Guy, 7 Dec 2026): Cozy World's own objects open the makers; Bottle Lab stands on the Toybox's glass shelf", () => {
    const opens = (room: (typeof STUDIO3_ROOM_ORDER)[number]) => Object.fromEntries(STUDIO3_ROOMS[room].filter((s) => s.target.kind === "activity").map((s) => [s.key, (s.target as { id: string }).id]));
    expect(opens("cozy")).toEqual({ window: "season-dial", throw: "stitch-garden", shelf: "mend-bowl", calm: "calm-builder" });
    // the coloured cushions are no longer doors (the teal one is Calm Builder's, the plate draws no stones)
    for (const s of STUDIO3_ROOMS.cozy) if (s.key.startsWith("cushion-")) expect(s.target, s.key).toEqual({ kind: "toy" });
    expect(STUDIO3_ROOMS.cozy.some((s) => s.key === "table")).toBe(false);
    expect(opens("toybox").glassShelf).toBe("bottle-lab");
    expect(STUDIO3_ROOMS.toybox.find((s) => s.key === "glassShelf")!.decor).toBe("glassDiscs");
    expect(studio3RoomForActivity("bottle-lab")).toBe("toybox");
    expect(studio3RoomForActivity("season-dial")).toBe("cozy");
    // each door has a name of its own in both languages (it joins the maker's title in the label)
    const en = studio3Copy("en"), he = studio3Copy("he");
    for (const key of ["window", "throw", "shelf", "calm", "glassShelf"]) {
      expect(en.spotNames[key], key).toBeTruthy();
      expect(he.spotNames[key], key).toMatch(HEBREW);
      expect(en.spotLines[key]?.length, key).toBeGreaterThan(0);
    }
  });
  it("A2-12: the bottles the Cozy plate draws on the table are a toy with a name, lines and a clink, never a door", () => {
    const bottles = STUDIO3_ROOMS.cozy.find((s) => s.key === "bottles")!;
    expect(bottles.target).toEqual({ kind: "toy" });
    expect(STUDIO3_ROOMS.cozy.some((s) => s.key === "table" || (s.target.kind === "activity" && s.target.id === "bottle-lab"))).toBe(false);
    expect(studio3SpotSfx("cozy", "bottles")).toBe("bottle");
    const en = studio3Copy("en"), he = studio3Copy("he");
    expect(en.spotNames.bottles).toBe("Little bottles");
    expect(he.spotNames.bottles).toMatch(HEBREW);
    expect(he.spotLines.bottles).toHaveLength(en.spotLines.bottles.length);
    for (const l of he.spotLines.bottles) { expect(l).toMatch(HEBREW); expect(kidHebrewGendersChild(l), l).toBe(false); }
    // one line says gently where bottles are made, and names the Toybox's glass shelf
    expect(en.spotLines.bottles.some((l) => /Toybox/.test(l))).toBe(true);
    expect(he.spotLines.bottles.some((l) => l.includes("ארגז הצעצועים"))).toBe(true);
    // the zone traces the drawn bottles (x 45-55.4 %, y 59-72 % of the plate) and touches no maker door
    const box = (s: typeof bottles) => ({ x0: s.x - (s.w ?? 0) / 2, x1: s.x + (s.w ?? 0) / 2, y0: s.y - s.h, y1: s.y });
    const b = box(bottles);
    expect(b.x0).toBeLessThanOrEqual(45); expect(b.x1).toBeGreaterThanOrEqual(55); expect(b.y0).toBeLessThanOrEqual(60); expect(b.y1).toBeGreaterThanOrEqual(71);
    for (const door of STUDIO3_ROOMS.cozy.filter((s) => s.target.kind === "activity")) {
      const d = box(door);
      const ox = Math.min(b.x1, d.x1) - Math.max(b.x0, d.x0), oy = Math.min(b.y1, d.y1) - Math.max(b.y0, d.y0);
      expect(ox > 0 && oy > 0, `bottles overlap ${door.key}`).toBe(false);
    }
    // clear of the guide's bottom corner bands (below 85 %, outer 30 %)
    expect(b.y1 > 85 && (b.x0 < 30 || b.x1 > 70)).toBe(false);
  });
  it("A2-12: the Cozy room line names all four maker doors, EN and HE", () => {
    const en = studio3Copy("en").roomLines.cozy.join(" "), he = studio3Copy("he").roomLines.cozy.join(" ");
    for (const w of ["window", "shelf", "blanket", "teal cushion"]) expect(en).toContain(w);
    for (const w of ["בחלון", "במדף", "בשמיכה", "בכרית הטורקיז"]) expect(he).toContain(w);
    for (const l of studio3Copy("he").roomLines.cozy) expect(kidHebrewGendersChild(l), l).toBe(false);
  });
  it("A2-11: the makers' doors keep today's gate: an object appears exactly when its maker is offered", () => {
    for (const years of [2, 3, 4, 5, 6, 9]) for (const lang of ["en", "he"] as const) {
      for (const [room, key, id] of [["cozy", "window", "season-dial"], ["cozy", "throw", "stitch-garden"], ["cozy", "shelf", "mend-bowl"], ["cozy", "calm", "calm-builder"], ["toybox", "glassShelf", "bottle-lab"]] as const) {
        const shown = studio3Spots(room, child(years), lang, {}, NOW).some((s) => s.key === key);
        expect(shown, `${years}y ${lang} ${room}/${key}`).toBe(studioActivityFits(id, child(years), lang, NOW, {}));
      }
    }
  });
  it("room ids are validated", () => {
    expect(isStudio3Room("toybox")).toBe(true);
    expect(isStudio3Room("playbank")).toBe(false);
    expect(isStudio3Room(null)).toBe(false);
  });
});

describe("Kids Studio 3.0 art: shipped files first, every path exists", () => {
  it("plates, portals, valley, toys, rover and parts are on disk", () => {
    const paths = [
      ...Object.values(STUDIO3_ROOM_PLATES).flatMap((p) => [p.src800, p.srcLarge]),
      ...Object.values(STUDIO3_PORTALS).map((p) => p.src), ...Object.values(STUDIO3_VALLEY).flatMap((light) => Object.values(light)), ...Object.values(STUDIO3_HOUSES).map((h) => h.src),
      STUDIO3_FELT.sign, STUDIO3_FELT.paper, STUDIO3_FELT.cloud, STUDIO3_FELT.flower, ...Object.values(STUDIO3_FELT.dock), ...Object.values(STUDIO3_TOYS), ...Object.values(STUDIO3_SPRITES).map((s) => s.src),
      STUDIO3_GARAGE.plate.src800, STUDIO3_GARAGE.plate.srcLarge, STUDIO3_GARAGE.course.src, STUDIO3_GARAGE.course.src1000, STUDIO3_GARAGE.rover,
      ...Object.values(STUDIO3_GARAGE.wheels), ...Object.values(STUDIO3_GARAGE.addons), ...STUDIO3_GLASS_SHELF.discs.map((d) => d.src),
      ...STUDIO3_ROOM_ORDER.flatMap((r) => { const h = studio3Host(r); return [h.src, h.src480, h.cheer]; }),
    ];
    for (const p of paths) expect(onDisk(p), p).toBe(true);
  });
  it("every toy (still or looping) has a spoken name in both languages", () => {
    const en = studio3Copy("en"), he = studio3Copy("he");
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) if (s.target.kind === "toy" && (s.toy || s.sprite) && s.key !== "ball") {
      expect(en.spotNames[s.key], s.key).toBeTruthy();
      expect(he.spotNames[s.key], s.key).toMatch(HEBREW);
    }
  });
  it("every rooms-v2, room-music and foley file on disk has source, licence and date; each human sign-off is Guy's dated sign-off or pending (Guy)", () => {
    const record = JSON.parse(readFileSync(path.join(PUBLIC, "..", "..", "docs", "design", "kids-studio-3-art.json"), "utf8"));
    const byPath = new Map<string, { source?: { tool?: string }; licence?: string; date?: string; signoff?: Record<string, string> }>(record.files.map((f: { path: string }) => [f.path, f]));
    const walk = (rel: string): string[] => readdirSync(path.join(PUBLIC, rel), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(`${rel}/${e.name}`) : [`${rel}/${e.name}`]);
    const files = ["/visuals/studio-v2/kids3/rooms-v2", "/audio/kid/studio3-music", "/audio/kid/studio3-sfx"].flatMap(walk);
    expect(files.length).toBeGreaterThanOrEqual(37);
    for (const p of files) {
      const f = byPath.get(p);
      expect(f, p).toBeTruthy();
      expect(f!.source?.tool, p).toBeTruthy();
      expect(f!.licence, p).toBeTruthy();
      expect(f!.date, p).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const marks = Object.values(f!.signoff ?? {});
      expect(marks.length, p).toBeGreaterThan(0);
      for (const mark of marks) expect(mark, p).toMatch(/^(pending \(Guy\)|Guy, \d{1,2} [A-Z][a-z]{2} \d{4}: signed off for the pilot)$/);
      // Guy signed off the visual art and its rights on 4 Dec 2026; the audio checks were not part of it.
      if (p.startsWith("/audio/")) expect(marks.every((mark) => mark === "pending (Guy)"), p).toBe(true);
    }
  });
  it("the felt pack: every room file in use is on disk, small, as recorded, and waits for Guy", () => {
    const record = JSON.parse(readFileSync(path.join(PUBLIC, "..", "..", "docs", "design", "kids-studio-felt-art-rooms.json"), "utf8"));
    expect(record.review.status).toBe("pending (Guy)");
    const used = [STUDIO3_ROOM_PLATES.toybox.src800, STUDIO3_ROOM_PLATES.toybox.srcLarge, STUDIO3_GARAGE.plate.src800, STUDIO3_GARAGE.plate.srcLarge,
      STUDIO3_ROOM_FELT.bench, STUDIO3_ROOM_FELT.shelf, STUDIO3_ROOM_FELT.bulb, STUDIO3_ROOM_FELT.cloud, ...Object.values(STUDIO3_ROOM_FELT.pads)];
    expect(record.files.map((f: { path: string }) => f.path).sort()).toEqual([...used].sort());
    for (const f of record.files) {
      const bytes = readFileSync(path.join(PUBLIC, f.path));
      expect(bytes.length, f.path).toBeLessThan(250 * 1024);
      expect(createHash("sha256").update(bytes).digest("hex"), f.path).toBe(f.sha256);
      expect(f.source.job, f.path).toMatch(/^[0-9a-f-]{36}$/);
      expect(f.licence, f.path).toBeTruthy();
      for (const mark of Object.values(f.signoff)) expect(mark, f.path).toBe("pending (Guy)");
    }
  });
  it("one body per friend: the guide of a room is never also standing in it, and nobody stands in the guide's corner", () => {
    for (const room of STUDIO3_ROOM_ORDER) {
      const cast = STUDIO3_ROOM_CAST[room];
      expect(cast.map((c) => c.who), room).not.toContain(studio3Host(room).crew);
      expect(new Set(cast.map((c) => c.who)).size, room).toBe(cast.length);
      // The guide stands bottom-left in English and bottom-right in Hebrew; a wide or tablet screen
      // shows both corners at once (a phone pans past them).
      for (const places of [STUDIO3_DESKTOP_PLACES, STUDIO3_TABLET_PLACES]) for (const c of cast.map((c) => ({ ...c, ...places[room]?.[`cast:${c.who}`] }))) if (c.y > 76) { expect(c.x, `${room}/${c.who}`).toBeGreaterThanOrEqual(20); expect(c.x, `${room}/${c.who}`).toBeLessThanOrEqual(82); }
    }
  });
  it("hosts are the crew (never Bebe or GobGob)", () => {
    for (const r of STUDIO3_ROOM_ORDER) expect(["chock", "pep", "aya"]).toContain(studio3Host(r).crew);
  });
  it("the new pack carries a provenance record", () => {
    const record = JSON.parse(readFileSync(path.join(PUBLIC, "..", "..", "docs", "design", "kids-studio-3-art.json"), "utf8"));
    const felt = JSON.parse(readFileSync(path.join(PUBLIC, "..", "..", "docs", "design", "kids-studio-felt-art-rooms.json"), "utf8"));
    const listed = new Set([...record.files, ...felt.files].map((f: { path: string }) => f.path));
    for (const p of [...Object.values(STUDIO3_TOYS), STUDIO3_GARAGE.rover, STUDIO3_GARAGE.plate.srcLarge, STUDIO3_GARAGE.course.src]) expect(listed.has(p), p).toBe(true);
    // rooms v2: every new plate and looping toy is recorded with its generation job
    const v2 = [...(["story", "sound", "trail", "cozy"] as const).flatMap((r) => [STUDIO3_ROOM_PLATES[r].src800, STUDIO3_ROOM_PLATES[r].srcLarge]), ...Object.values(STUDIO3_SPRITES).map((s) => s.src)];
    for (const p of v2) {
      const f = record.files.find((x: { path: string }) => x.path === p);
      expect(f, p).toBeTruthy();
      expect(f.source?.job, p).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});

describe("Kids Studio 3.0 copy: English and Hebrew, both whole", () => {
  it("every room, dock label and garage result exists in both languages, Hebrew in Hebrew", () => {
    const en = studio3Copy("en"), he = studio3Copy("he");
    for (const r of STUDIO3_ROOM_ORDER) { expect(en.rooms[r].title).toBeTruthy(); expect(he.rooms[r].title).toMatch(HEBREW); expect(he.rooms[r].host).toMatch(HEBREW); }
    for (const k of Object.keys(en.dock) as (keyof typeof en.dock)[]) expect(he.dock[k]).toMatch(HEBREW);
    for (const o of ["short", "boing", "jump", "splash", "loop"] as const) { expect(he.garage.result[o].title).toMatch(HEBREW); expect(he.garage.tip[o]).toMatch(HEBREW); }
    expect(he.toyLines).toHaveLength(en.toyLines.length);
  });
  it("Stream F: every room has its own host lines, every toy its own lines, EN and HE in step", () => {
    const en = studio3Copy("en"), he = studio3Copy("he");
    for (const r of STUDIO3_ROOM_ORDER) {
      expect(en.roomLines[r][0], r).toBe(en.rooms[r].host);
      expect(he.roomLines[r][0], r).toBe(he.rooms[r].host);
      expect(he.roomLines[r]).toHaveLength(en.roomLines[r].length);
      for (const l of he.roomLines[r]) expect(l).toMatch(HEBREW);
    }
    expect(Object.keys(he.spotLines).sort()).toEqual(Object.keys(en.spotLines).sort());
    for (const k of Object.keys(en.spotLines)) {
      expect(he.spotLines[k], k).toHaveLength(en.spotLines[k].length);
      for (const l of he.spotLines[k]) expect(l, k).toMatch(HEBREW);
    }
    // Every toy drawn in any room has lines of its own; a Sound Workshop pad never says a Toybox line.
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) if (s.target.kind === "toy") expect(en.spotLines[s.key]?.length, s.key).toBeGreaterThan(0);
    for (const copy of [en, he]) for (const pad of ["pad-amber", "pad-blue", "pad-violet"]) for (const l of copy.spotLines[pad]) expect(copy.toyLines).not.toContain(l);
    expect(he.emptyRoom.toys).toMatch(HEBREW);
    expect(he.emptyRoom.bare).toMatch(HEBREW);
  });
  it("Stream F: native Hebrew fixes hold (Splash is not 'flash'; the Cozy line agrees)", () => {
    const he = studio3Copy("he");
    expect(he.garage.result.splash.title).not.toContain("פלאש");
    expect(he.garage.tip.splash).not.toContain("פלאש");
    expect(he.rooms.cozy.host).not.toMatch(/בואו.*שלך/);
  });
  it("every activity a room can open already has a kid title in both languages", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) for (const id of studio3SpotActivities(s)) {
      expect(studioCopy("en").activities[id]?.title, id).toBeTruthy();
      expect(studioCopy("he").activities[id]?.title, id).toMatch(HEBREW);
    }
  });
  it("Stream G home copy (Continue card, Sprout's hints) exists in both languages, with no digit", () => {
    const en = studio3Copy("en"), he = studio3Copy("he");
    for (const k of ["continueTitle", "continueGo"] as const) { expect(en.today[k]).toBeTruthy(); expect(he.today[k]).toMatch(HEBREW); }
    for (const kind of Object.keys(en.today.waiting) as (keyof typeof en.today.waiting)[]) { expect(en.today.waiting[kind]).toBeTruthy(); expect(he.today.waiting[kind], kind).toMatch(HEBREW); }
    expect(Object.keys(he.today.waiting).sort()).toEqual(Object.keys(en.today.waiting).sort());
    for (const room of STUDIO3_ROOM_ORDER) { expect(en.sprout.rooms[room], room).toBeTruthy(); expect(he.sprout.rooms[room], room).toMatch(HEBREW); }
    expect(he.sprout.quest).toMatch(HEBREW);
    expect(JSON.stringify([en.today, en.sprout, he.today, he.sprout])).not.toMatch(/\d|saved|נשמר/i);
  });
  it("no score or verdict words on a kid surface", () => {
    const text = JSON.stringify([studio3Copy("en"), studio3Copy("he")]).toLowerCase();
    for (const w of ["score", "points", "level up", "wrong", "fail", "streak"]) expect(text).not.toContain(w);
  });
});

describe("Kids Studio 3.0 switch (on by default since Guy, 2 Dec 2026; a device can opt out)", () => {
  let store: Map<string, string>;
  const open = (search: string) => { vi.stubGlobal("location", { search }); resetStudio3FlagForTests(); };
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    open("");
  });
  afterEach(() => { vi.unstubAllGlobals(); resetStudio3FlagForTests(); });
  it("is on unless a device opts out (Guy, 2 Dec 2026: on for everyone)", () => {
    expect(studio3FlagOn()).toBe(true);
    open("?studio3=0");
    expect(studio3FlagOn()).toBe(false);
    expect(store.get(STUDIO3_FLAG_KEY)).toBe("0");
    open("");
    expect(studio3FlagOn()).toBe(false);
    open("?studio3=1");
    expect(studio3FlagOn()).toBe(true);
  });
  it("a saved room or garage restores only while the switch is on; otherwise home", () => {
    open("?studio3=0");
    expect(restoredKidView("studio-room", "toybox")).toBe("home");
    expect(restoredKidView("studio-garage", null)).toBe("home");
    open("?studio3=1");
    expect(restoredKidView("studio-room", "toybox")).toBe("studio-room");
    expect(restoredKidView("studio-room", "playbank")).toBe("home");
    expect(restoredKidView("studio-garage", null)).toBe("studio-garage");
  });
  it("each room is its own mounted view", () => {
    expect(kidViewKey("studio-room", "toybox")).toBe("studio-room:toybox");
    expect(kidViewKey("studio-room", "trail")).not.toBe(kidViewKey("studio-room", "toybox"));
    expect(kidViewKey("studio-garage", null)).toBe("studio-garage");
  });
});

describe("Kids Studio 3.0 rooms keep the guide's corners clear (critic, 3 Dec 2026)", () => {
  /** Width / height of a shipped toy image, read from its WebP (VP8X) header. */
  const toyAspect = (src: string): number => {
    const b = readFileSync(path.join(PUBLIC, src));
    expect(b.toString("ascii", 12, 16), src).toBe("VP8X");
    return (b.readUIntLE(24, 3) + 1) / (b.readUIntLE(27, 3) + 1);
  };
  type Box = { x0: number; x1: number; y0: number; y1: number };
  /** A drawn toy's box in % of the plate (its image is h tall; width follows its aspect). */
  const toyBox = (room: (typeof STUDIO3_ROOM_ORDER)[number], s: (typeof STUDIO3_ROOMS)["toybox"][number]): Box | null => {
    const aspect = s.sprite ? STUDIO3_SPRITES[s.sprite].aspect : s.toy ? toyAspect(STUDIO3_TOYS[s.toy]) : null;
    if (aspect == null) return null;
    const half = (s.h * aspect / STUDIO3_ROOM_PLATES[room].aspect) / 2;
    return { x0: s.x - half, x1: s.x + half, y0: s.y - s.h, y1: s.y };
  };
  /** A picture zone's Play pin (36 px, centred on the zone; about 2.2 % of the plate each way). */
  const pinBox = (s: (typeof STUDIO3_ROOMS)["toybox"][number]): Box => ({ x0: s.x - 1.3, x1: s.x + 1.3, y0: s.y - s.h / 2 - 2.2, y1: s.y - s.h / 2 + 2.2 });
  /** The guide stands bottom-left (EN) or bottom-right (HE): below 85 %, in the outer 30 %. */
  const inCorner = (b: Box) => b.y1 > 85 && (b.x0 < 30 || b.x1 > 70);
  const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

  it("no drawn toy and no Play pin sits in either bottom corner band", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) {
      const zone = !s.toy && !s.sprite;
      const box = zone ? (s.target.kind === "toy" ? null : pinBox(s)) : toyBox(room, s);
      if (!box) continue; // a toy zone traces the picture (the pads, the cushions): checked in the browser
      expect(inCorner(box), `${room}/${s.key} ${JSON.stringify(box)}`).toBe(false);
    }
  });

  it("no drawn toy hides inside a picture zone (each object answers on its own)", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) {
      const box = !s.toy && !s.sprite ? null : toyBox(room, s);
      if (!box) continue;
      const area = (box.x1 - box.x0) * (box.y1 - box.y0);
      for (const z of STUDIO3_ROOMS[room]) {
        if (z === s || z.toy || z.sprite) continue;
        const zb = { x0: z.x - (z.w ?? 0) / 2, x1: z.x + (z.w ?? 0) / 2, y0: z.y - z.h, y1: z.y };
        expect(overlap(box, zb) / area, `${room}/${s.key} in ${z.key}`).toBeLessThanOrEqual(0.15);
      }
    }
  });

  it("the shelf of books is back at the bottom of Story Stage, above the guide's bubble", () => {
    const books = STUDIO3_ROOMS.story.find((s) => s.key === "books")!;
    expect([books.y, books.h]).toEqual([92, 14]);
  });
});

describe("Kids Studio 3.0 room guide gives the room back (critic, 3 Dec 2026)", () => {
  const css = readFileSync(path.join(HERE, "studio3.css"), "utf8");
  const room = readFileSync(path.join(HERE, "Studio3Room.tsx"), "utf8");
  it("the bubble steps back a few seconds after each line and a touch brings it back", () => {
    const ms = Number(room.match(/STUDIO3_SAY_MS = (\d+)/)?.[1]);
    expect(ms).toBeGreaterThanOrEqual(4000);
    expect(ms).toBeLessThanOrEqual(8000);
    // (a mission card over the room also quiets it: one voice at a time, Studio3Room.voice.test)
    expect(room).toMatch(/data-quiet=\{quiet \|\| missionUp \|\| lineOnButton \? "" : undefined\}/);
    expect(room).toMatch(/setSaid\(\(n\) => n \+ 1\)/);
    expect(css).toMatch(/\.s3-room \.s3-say\[data-quiet\]\{opacity:0;visibility:hidden;/);
    // the rise animation must not hold opacity at 1 over the fade
    expect(css).toMatch(/\.s3-room \.s3-say\{animation-fill-mode:backwards;/);
  });
  it("reduced motion hides the bubble at once (no fade)", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\{\s*\.s3-home \*,\.s3-room \*[^}]*transition:none!important/);
  });
  it("phones get a compact bubble and short screens a smaller guide, still readable (14 px)", () => {
    expect(css).toMatch(/@media \(max-width:480px\),\(max-height:760px\)\{\s*\.s3-room \.s3-say\{max-inline-size:180px;[^}]*font-size:14px/);
    expect(css).toMatch(/@media \(max-height:760px\)\{\s*\.s3-room \.s3-host img\{block-size:clamp\(72px,13vh,110px\)\}/);
  });
});

describe("Crew lines point only at real objects in this sitting", () => {
  for (const room of STUDIO3_ROOM_ORDER) {
    it(room, () => {
      for (const { who } of STUDIO3_ROOM_CAST[room]) {
        const clues = STUDIO3_CAST_CLUES[room][who]!;
        for (const lang of ["en", "he"] as const) expect(clues.length).toBe(studio3CastCopy(lang).rooms[room][who]?.length);
        clues.forEach((key, index) => {
          const clue = studio3CastClue(room, who, STUDIO3_ROOMS[room], index);
          expect(clue?.index).toBe(index);
          expect(clue?.spot?.key ?? null).toBe(key);
        });
      }
    });
  }
  it("the bridge clue disappears with the Sneak switch, and a door-only room points to a real door", () => {
    const noBridge = STUDIO3_ROOMS.trail.filter(s => s.key !== "bridge");
    expect(studio3CastClue("trail", "chock", noBridge, 0)?.spot?.key).toBe("bush");
    const onlyGarage = STUDIO3_ROOMS.toybox.filter(s => s.target.kind === "chaosGarage");
    expect(studio3CastClue("toybox", "gobgob", onlyGarage, 0)?.spot?.key).toBe("chaosGarage");
  });
});
