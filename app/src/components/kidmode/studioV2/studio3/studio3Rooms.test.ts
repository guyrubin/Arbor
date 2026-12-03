import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO3_GARAGE, STUDIO3_PORTALS, STUDIO3_ROOM_PLATES, STUDIO3_SPRITES, STUDIO3_TOYS, STUDIO3_VALLEY, studio3Host } from "../../../../lib/studio3Art";
import { STUDIO_GAME_SELECTION, STUDIO_MAKER_IDS, studioActivity } from "../studioCatalog";
import { studioCopy } from "../studioCopy";
import { STUDIO3_ROOMS, STUDIO3_ROOM_ORDER, isStudio3Room, studio3RoomForActivity, studio3Spots } from "./studio3Rooms";
import { studio3Copy } from "./studio3Copy";
import { STUDIO3_FLAG_KEY, resetStudio3FlagForTests, studio3FlagOn } from "./studio3Flag";
import { restoredKidView, kidViewKey } from "../../KidModeOverlay";

vi.mock("../../KidDashboard", () => ({ default: () => null, KID_GAME_TITLE_KEY: {} }));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "..", "..", "..", "..", "..", "public");
const onDisk = (p: string) => existsSync(path.join(PUBLIC, p));
const HEBREW = /[֐-׿]/;
const child = (years: number) => ({ id: "c", name: "Synthetic", birthDate: new Date(Date.UTC(2026 - years, 0, 1)).toISOString().slice(0, 10) }) as never;
const NOW = new Date(Date.UTC(2026, 11, 2));

describe("Kids Studio 3.0 rooms reuse the catalogue (no new game but the garage)", () => {
  it("every room object opens an existing Studio activity, the garage, the books, or is a toy", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) {
      if (s.target.kind === "activity") expect(studioActivity(s.target.id), `${room}/${s.key}`).toBeTruthy();
      else expect(["chaosGarage", "books", "toy"]).toContain(s.target.kind);
    }
  });
  it("all eight curated games and all twelve makers have a place on the valley", () => {
    const placed = new Set(STUDIO3_ROOM_ORDER.flatMap((r) => STUDIO3_ROOMS[r].flatMap((s) => s.target.kind === "activity" ? [s.target.id] : [])));
    for (const id of [...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS]) expect(placed.has(id), id).toBe(true);
  });
  it("exactly 21 activities are placed: the 20 above plus Sound Explorer in the Sound Workshop (Guy, 2 Dec 2026)", () => {
    const placed = STUDIO3_ROOM_ORDER.flatMap((r) => STUDIO3_ROOMS[r].flatMap((s) => s.target.kind === "activity" ? [s.target.id] : []));
    expect(placed).toHaveLength(21);
    expect(new Set(placed).size).toBe(21);
    const extra = placed.filter((id) => !([...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS] as string[]).includes(id));
    expect(extra).toEqual(["sound-explorer"]);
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
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) if (s.target.kind === "activity") {
      expect(seen.get(s.target.id), s.target.id).toBeUndefined();
      seen.set(s.target.id, room);
      expect(studio3RoomForActivity(s.target.id)).toBe(room);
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
      ...Object.values(STUDIO3_PORTALS).map((p) => p.src), ...Object.values(STUDIO3_VALLEY), ...Object.values(STUDIO3_TOYS), ...Object.values(STUDIO3_SPRITES).map((s) => s.src),
      STUDIO3_GARAGE.plate.src800, STUDIO3_GARAGE.plate.srcLarge, STUDIO3_GARAGE.course.src, STUDIO3_GARAGE.course.src1000, STUDIO3_GARAGE.rover,
      ...Object.values(STUDIO3_GARAGE.wheels), ...Object.values(STUDIO3_GARAGE.addons),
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
  it("every rooms-v2, room-music and foley file on disk has source, licence and date; its human sign-off waits for Guy", () => {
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
      expect(Object.values(f!.signoff ?? {}), p).toContain("pending (Guy)");
    }
  });
  it("hosts are the crew (never Bebe or GobGob)", () => {
    for (const r of STUDIO3_ROOM_ORDER) expect(["chock", "pep", "aya"]).toContain(studio3Host(r).crew);
  });
  it("the new pack carries a provenance record", () => {
    const record = JSON.parse(readFileSync(path.join(PUBLIC, "..", "..", "docs", "design", "kids-studio-3-art.json"), "utf8"));
    const listed = new Set(record.files.map((f: { path: string }) => f.path));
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
  it("every activity a room can open already has a kid title in both languages", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const s of STUDIO3_ROOMS[room]) if (s.target.kind === "activity") {
      expect(studioCopy("en").activities[s.target.id]?.title, s.target.id).toBeTruthy();
      expect(studioCopy("he").activities[s.target.id]?.title, s.target.id).toMatch(HEBREW);
    }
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
