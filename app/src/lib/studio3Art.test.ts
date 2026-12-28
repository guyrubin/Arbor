/** KS3-I C4 (DUP-08): the three v30 portals read the Studio's own art table
 *  (kidThemeManifest), so a URL has one source. The rendered URLs and crops are unchanged. */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { STUDIO3_COZY, STUDIO3_OPEN, STUDIO3_PORTALS, STUDIO3_POSTERS, STUDIO3_ROOM_PLATES, STUDIO3_ROOM_TOYS, STUDIO3_WORLD_PALS, STUDIO3_WORLD_TOYS, studio3Poster } from "./studio3Art";
import { STUDIO_VALLEY, kidArt } from "./kidThemeManifest";
import { STUDIO_GAME_SELECTION, STUDIO_MAKER_IDS } from "../components/kidmode/studioV2/studioCatalog";
import { VALLEY_GAMES } from "../components/kidmode/studioV2/games/valley/valleyGames";
import { HORIZON } from "../components/kidmode/studioV2/games/horizon/catalogue";

const PUBLIC = path.join(__dirname, "..", "..", "public");

describe("studio3Art: one source for the Studio's pictures", () => {
  it("Colour Studio: every game on the menu, short game and the garage has its own poster toy, and no two share one", () => {
    const ids = [...HORIZON.map(g => g.id), ...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS, ...VALLEY_GAMES.map(g => g.id), "chaos-garage"];
    for (const id of ids) expect(STUDIO3_POSTERS[id], id).toBeTruthy();
    expect(Object.keys(STUDIO3_POSTERS).sort()).toEqual([...new Set(ids)].sort());
    expect(new Set(Object.values(STUDIO3_POSTERS).map(p => p.toy.src)).size).toBe(ids.length);
    expect(studio3Poster("not-a-game").toy).toBe(STUDIO3_WORLD_TOYS.toybox);
  });
  it("Colour Studio: a world never stands a friend of its own colour on itself (Aya is blue)", () => {
    expect(STUDIO3_WORLD_PALS.cozy.src).not.toContain("aya");
    expect(Object.keys(STUDIO3_WORLD_PALS).sort()).toEqual(Object.keys(STUDIO3_WORLD_TOYS).sort());
    for (const p of Object.values(STUDIO3_WORLD_PALS)) for (const src of [p.src, p.src480]) expect(existsSync(path.join(PUBLIC, src)), src).toBe(true);
  });
  it("Colour Studio: the pack on disk is exactly the recorded one, small, unaltered, and waits for Guy", () => {
    const record = JSON.parse(readFileSync(path.join(PUBLIC, "..", "..", "docs", "design", "kids-studio-colour-art.json"), "utf8"));
    expect(record.review.status).toBe("pending (Guy)");
    const onDisk = readdirSync(path.join(PUBLIC, "visuals/studio-v2/colour")).map(f => `/visuals/studio-v2/colour/${f}`);
    expect(record.files.map((f: { path: string }) => f.path).sort()).toEqual(onDisk.sort());
    for (const f of record.files) {
      const bytes = readFileSync(path.join(PUBLIC, f.path));
      expect(bytes.length, f.path).toBeLessThan(120 * 1024);
      expect(createHash("sha256").update(bytes).digest("hex"), f.path).toBe(f.sha256);
      expect(f.source.job, f.path).toMatch(/^[0-9a-f-]{36}$/);
      expect(f.licence, f.path).toBeTruthy();
      expect(f.date, f.path).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    // Everything the art table names from the pack is in it.
    const named = [...Object.values(STUDIO3_POSTERS).map(p => p.toy.src), ...Object.values(STUDIO3_WORLD_TOYS).map(t => t.src),
      ...Object.values(STUDIO3_ROOM_PLATES).flatMap(p => [p.src800, p.srcLarge]), ...Object.values(STUDIO3_OPEN), ...Object.values(STUDIO3_ROOM_TOYS).filter(src => src.includes("/colour/"))];
    for (const src of named) expect(onDisk, src).toContain(src);
  });
  it("the toybox, story and cozy portals keep their URLs and crops", () => {
    expect(STUDIO3_PORTALS.toybox).toEqual({ src: "/visuals/studio-v2/v30/portal-studio-480.webp", position: "50% 55%" });
    expect(STUDIO3_PORTALS.story).toEqual({ src: "/visuals/studio-v2/v30/portal-stories-480.webp", position: "50% 55%" });
    expect(STUDIO3_PORTALS.cozy).toEqual({ src: "/visuals/studio-v2/v30/portal-feelings-480.webp", position: "50% 55%" });
    expect(STUDIO3_PORTALS.sound).toEqual({ src: "/visuals/studio-v2/film/room-music-480.webp", position: "50% 82%" });
    expect(STUDIO3_PORTALS.trail).toEqual({ src: "/visuals/studio-v2/film/room-canal-480.webp", position: "50% 62%" });
  });
  it("the 2.0 home's sky is still the shipped v30 valley", () => {
    const sky = kidArt("film3d", "studio.sky");
    expect(sky?.src).toBe(STUDIO_VALLEY.wide.src);
    expect(sky?.src480).toBe("/visuals/studio-v2/v30/valley-wide-480.webp");
    expect(STUDIO_VALLEY.wide).toMatchObject({ width: 1536, height: 1024 });
  });
  it("A2-09: the cozy room's lamp comes from here (B-KID-70 c), the shipped Bop lamp on disk", () => {
    expect(STUDIO3_COZY.lamp.src).toBe("/visuals/studio-v2/bop/item-lamp.webp");
    expect(existsSync(path.join(__dirname, "..", "..", "public", STUDIO3_COZY.lamp.src))).toBe(true);
  });
});
