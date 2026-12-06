import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSoundManifest } from "../../audio/kidSoundBank";
import { STUDIO3_ROOMS, STUDIO3_ROOM_ORDER } from "./studio3Rooms";
import { GARAGE_OUTCOME_SFX, GARAGE_SFX, STUDIO3_PAD_NOTE, STUDIO3_PENTATONIC, STUDIO3_SFX_BASE, STUDIO3_SFX_RATE, STUDIO3_SPOT_SFX, STUDIO3_XYLOPHONE_NOTES, semitoneRate, STUDIO3_BEAT_SOUND, studio3BeatSound, studio3RoomSfx, studio3SpotSfx, studio3SpotSound } from "./studio3Sfx";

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
      expect(STUDIO3_ROOMS[room].some((s) => s.key === key), `${room}/${key}`).toBe(true);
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

  it("the Sound Workshop pads are three different notes of one key, played in tune", () => {
    const pads = ["pad-amber", "pad-blue", "pad-violet"].map((k) => studio3SpotSound("sound", k)!);
    expect(new Set(pads.map((p) => p.rate)).size).toBe(3);
    for (const p of pads) { expect(p.sfx).toBe("drum-tap"); expect(p.pitched).toBe(true); }
    expect(pads[0].rate).toBeLessThan(pads[1].rate);
    expect(pads[1].rate).toBeLessThan(pads[2].rate);
    for (const n of [...Object.values(STUDIO3_PAD_NOTE), ...STUDIO3_XYLOPHONE_NOTES]) expect(STUDIO3_PENTATONIC).toContain(n);
    expect(semitoneRate(12)).toBeCloseTo(2, 10);
    // the generic tap is gone: every pad has a file sound
    for (const k of Object.keys(STUDIO3_PAD_NOTE)) expect(studio3SpotSfx("sound", k)).toBe("drum-tap");
  });

  it("the xylophone climbs one bar per tap and wraps to the bottom", () => {
    const rates = Array.from({ length: STUDIO3_XYLOPHONE_NOTES.length + 1 }, (_, i) => studio3SpotSound("sound", "xylophone", i)!.rate);
    for (let i = 1; i < STUDIO3_XYLOPHONE_NOTES.length; i++) expect(rates[i]).toBeGreaterThan(rates[i - 1]);
    expect(rates[STUDIO3_XYLOPHONE_NOTES.length]).toBe(rates[0]);
    expect(studio3SpotSound("sound", "xylophone", 0)!.pitched).toBe(true);
  });

  it("other objects keep plain foley (with its natural jitter); the bridge knocks low", () => {
    expect(studio3SpotSound("trail", "bridge")).toEqual({ sfx: "drum-tap", rate: 0.82, pitched: false });
    expect(studio3SpotSound("toybox", "ball")).toEqual({ sfx: "boing", rate: 1, pitched: false });
    expect(studio3SpotSound("story", "nope")).toBeNull();
  });

  it("each room fetches only the clips its objects play; the Toybox adds the garage's", () => {
    for (const room of STUDIO3_ROOM_ORDER) {
      const own = new Set(Object.values(STUDIO3_SPOT_SFX[room]));
      const loads = studio3RoomSfx(room);
      for (const s of own) expect(loads, `${room}/${s}`).toContain(s);
      const extra = loads.filter((s) => !own.has(s));
      expect(extra.every((s) => room === "toybox" && GARAGE_SFX.includes(s)), `${room}: ${extra}`).toBe(true);
      expect(loads.length, room).toBeLessThan(11);
    }
    for (const s of GARAGE_SFX) expect(studio3RoomSfx("toybox")).toContain(s);
    expect(GARAGE_SFX).toContain("ratchet");
    for (const s of Object.values(GARAGE_OUTCOME_SFX)) if (s) expect(GARAGE_SFX).toContain(s);
  });

  it("an unknown spot has no sound (the synthesised tap plays)", () => {
    expect(studio3SpotSfx("story", "nope")).toBeNull();
  });

  it("KS-06 beat grid: each crew instrument is a released clip the Sound Workshop already loads, on a pentatonic note", () => {
    const loaded = studio3RoomSfx("sound");
    for (const row of ["star", "chimes", "drum"] as const) {
      const s = studio3BeatSound(row);
      expect(loaded).toContain(s.sfx);
      expect(manifest.foley[s.sfx]).toBeGreaterThan(0);
      expect(STUDIO3_PENTATONIC).toContain(STUDIO3_BEAT_SOUND[row].note);
      expect(s).toEqual({ sfx: STUDIO3_BEAT_SOUND[row].sfx, rate: semitoneRate(STUDIO3_BEAT_SOUND[row].note), pitched: true });
    }
    expect(STUDIO3_BEAT_SOUND.star.note).toBeGreaterThan(STUDIO3_BEAT_SOUND.chimes.note);
  });
});
