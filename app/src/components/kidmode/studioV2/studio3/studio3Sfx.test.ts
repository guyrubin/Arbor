import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSoundManifest } from "../../audio/kidSoundBank";
import { STUDIO3_ROOMS, STUDIO3_ROOM_ORDER, studio3Spots } from "./studio3Rooms";
import { GARAGE_OUTCOME_SFX, GARAGE_SFX, ROOM_CUES, STUDIO3_PENTATONIC, STUDIO3_SFX_BASE, STUDIO3_SFX_RATE, STUDIO3_SPOT_SFX, STUDIO3_XYLOPHONE_NOTES, semitoneRate, STUDIO3_BEAT_SOUND, studio3BeatSound, studio3RoomSfx, studio3SpotSfx, studio3SpotSound } from "./studio3Sfx";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "..", "..", "..", "..", "..", "public");
const dir = path.join(PUBLIC, STUDIO3_SFX_BASE);
const manifest = parseSoundManifest(JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8")))!;

describe("Studio 3.0 room sounds (B-KID-180)", () => {
  it("ships a valid foley-only manifest whose files exist and stay small", () => {
    expect(manifest).toBeTruthy();
    expect(Object.keys(manifest.en)).toHaveLength(0);
    expect(Object.keys(manifest.he)).toHaveLength(0);
    for (const [id, ms] of Object.entries(manifest.foley)) {
      const file = path.join(dir, "foley", `${id}.${manifest.ext}`);
      expect(existsSync(file), id).toBe(true);
      expect(statSync(file).size, id).toBeLessThan(48 * 1024);
      expect(ms, id).toBeGreaterThan(50);
      expect(ms, id).toBeLessThanOrEqual(2500);
    }
  });

  it("every mapped sound is in the manifest, and every mapped spot exists in its room", () => {
    for (const room of STUDIO3_ROOM_ORDER) for (const [key, sfx] of Object.entries(STUDIO3_SPOT_SFX[room])) {
      expect(manifest.foley[sfx], `${room}/${key} -> ${sfx}`).toBeTypeOf("number");
      const layouts = [...STUDIO3_ROOMS[room], ...studio3Spots(room, { age: 5 }, "en")];
      expect(layouts.some((s) => s.key === key), `${room}/${key}`).toBe(true);
    }
    for (const sfx of Object.values(GARAGE_OUTCOME_SFX)) if (sfx) expect(manifest.foley[sfx], sfx).toBeTypeOf("number");
    expect(manifest.foley.ratchet).toBeTypeOf("number");
  });

  it("each new room gives most of its objects a sound of their own", () => {
    for (const room of ["story", "sound", "trail", "cozy"] as const) {
      const spots = STUDIO3_ROOMS[room];
      const voiced = spots.filter((s) => studio3SpotSfx(room, s.key)).length;
      expect(voiced / spots.length, room).toBeGreaterThanOrEqual(0.6);
    }
  });

  it("plain foley rates stay gentle (no more than ±20 %)", () => {
    for (const r of Object.values(STUDIO3_SFX_RATE)) { expect(r).toBeGreaterThanOrEqual(0.8); expect(r).toBeLessThanOrEqual(1.2); }
  });

  it("every pad matches its own instrument across the three rotating takes", () => {
    const pads = { "pad-amber": "star", "pad-violet": "chimes", "pad-blue": "drum" } as const;
    for (const [spot, row] of Object.entries(pads)) {
      for (let n = 0; n < 4; n++) expect(studio3SpotSound("sound", spot, n)).toEqual(studio3BeatSound(row, n));
    }
    const names = Object.keys(pads).map((spot) => studio3SpotSfx("sound", spot));
    expect(names).toEqual(["harp-e5-1", "glass-a4-1", "drum-1"]);
    for (const n of STUDIO3_XYLOPHONE_NOTES) expect(STUDIO3_PENTATONIC).toContain(n);
    expect(semitoneRate(12)).toBeCloseTo(2, 10);
  });

  it("the xylophone climbs one bar per tap and wraps to the bottom", () => {
    const rates = Array.from({ length: STUDIO3_XYLOPHONE_NOTES.length + 1 }, (_, i) => studio3SpotSound("sound", "xylophone", i)!.rate);
    for (let i = 1; i < STUDIO3_XYLOPHONE_NOTES.length; i++) expect(rates[i]).toBeGreaterThan(rates[i - 1]);
    expect(rates[STUDIO3_XYLOPHONE_NOTES.length]).toBe(rates[0]);
    expect(studio3SpotSound("sound", "xylophone", 0)!.pitched).toBe(true);
  });

  it("other objects keep plain foley (with its natural jitter); the bridge knocks low", () => {
    expect(studio3SpotSound("trail", "bridge")).toEqual({ sfx: "wood-1", rate: 0.82, pitched: false });
    expect(studio3SpotSound("toybox", "ball")).toEqual({ sfx: "boing", rate: 1, pitched: false });
    expect(studio3SpotSound("story", "nope")).toBeNull();
  });

  it("each room fetches only the clips its objects play; the Toybox adds the garage's", () => {
    for (const room of STUDIO3_ROOM_ORDER) {
      const own = new Set(Object.values(STUDIO3_SPOT_SFX[room]));
      const loads = studio3RoomSfx(room);
      for (const s of own) expect(loads, `${room}/${s}`).toContain(s);
      for (const [at, id, gain] of ROOM_CUES[room]) {
        own.add(id);
        expect(loads).toContain(id);
        expect(at + manifest.foley[id] / 1000).toBeLessThan(1.6);
        expect(gain).toBeLessThan(1);
      }
      if (room === "sound") {
        for (const voice of Object.values(STUDIO3_BEAT_SOUND)) for (const id of voice.takes) own.add(id);
      }
      const extra = loads.filter((s) => !own.has(s));
      expect(extra.every((s) => room === "toybox" && GARAGE_SFX.includes(s)), `${room}: ${extra}`).toBe(true);
      expect(loads.length, room).toBeLessThanOrEqual(room === "sound" ? 13 : 10);
      const bytes = loads.reduce((n, id) => n + statSync(path.join(dir, "foley", `${id}.${manifest.ext}`)).size, 0);
      expect(bytes, room).toBeLessThan(100 * 1024);
    }
    for (const s of GARAGE_SFX) expect(studio3RoomSfx("toybox")).toContain(s);
    expect(GARAGE_SFX).toContain("ratchet");
    for (const s of Object.values(GARAGE_OUTCOME_SFX)) if (s) expect(GARAGE_SFX).toContain(s);
  });

  it("an unknown spot has no sound (the synthesised tap plays)", () => {
    expect(studio3SpotSfx("story", "nope")).toBeNull();
  });

  it("loads nine distinct native-pitch performances with short tails and headroom for chords", () => {
    const loaded = studio3RoomSfx("sound");
    const takes = new Set<string>();
    for (const row of ["star", "chimes", "drum"] as const) {
      for (let n = 0; n < 3; n++) {
        const s = studio3BeatSound(row, n);
        expect(loaded).toContain(s.sfx);
        expect(manifest.foley[s.sfx]).toBeGreaterThan(0);
        expect(manifest.foley[s.sfx]).toBeLessThanOrEqual(520);
        expect(s.pitched).toBe(true);
        expect(s.rate).toBe(1);
        expect(s.gain).toBeLessThan(1);
        takes.add(s.sfx);
      }
      expect(studio3BeatSound(row, 3)).toEqual(studio3BeatSound(row, 0));
    }
    expect(takes.size).toBe(9);
  });
});
