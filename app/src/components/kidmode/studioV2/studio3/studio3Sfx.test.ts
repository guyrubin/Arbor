import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSoundManifest } from "../../audio/kidSoundBank";
import { STUDIO3_ROOMS, STUDIO3_ROOM_ORDER } from "./studio3Rooms";
import { GARAGE_OUTCOME_SFX, STUDIO3_SFX_BASE, STUDIO3_SFX_RATE, STUDIO3_SPOT_SFX, studio3SpotSfx } from "./studio3Sfx";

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

  it("pad pitches stay gentle (no more than ±20 %)", () => {
    for (const r of Object.values(STUDIO3_SFX_RATE)) { expect(r).toBeGreaterThanOrEqual(0.8); expect(r).toBeLessThanOrEqual(1.2); }
  });

  it("an unknown spot has no sound (the synthesised tap plays)", () => {
    expect(studio3SpotSfx("story", "nope")).toBeNull();
  });
});
