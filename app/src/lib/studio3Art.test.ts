/** KS3-I C4 (DUP-08): the 3.0 valley and its three v30 portals read the Studio's own art table
 *  (kidThemeManifest), so a URL has one source. The rendered URLs and crops are unchanged. */
import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { STUDIO3_COZY, STUDIO3_FELT, STUDIO3_HOUSES, STUDIO3_PORTALS, STUDIO3_VALLEY } from "./studio3Art";
import { STUDIO_VALLEY, kidArt } from "./kidThemeManifest";

describe("studio3Art: one source for the valley and the v30 portals", () => {
  it("the 3.0 valley is one felt land in two lights: every plate and house is a felt file on disk, and dusk matches day size for size", () => {
    const plates = (tail: string) => ({
      wide: `/visuals/studio-v2/felt/valley-wide${tail}.webp`, wide800: `/visuals/studio-v2/felt/valley-wide${tail}-800.webp`,
      tall: `/visuals/studio-v2/felt/valley-tall${tail}.webp`, tall640: `/visuals/studio-v2/felt/valley-tall${tail}-640.webp`,
    });
    expect(STUDIO3_VALLEY).toEqual({ day: plates(""), dusk: plates("-dusk") });
    expect(Object.keys(STUDIO3_HOUSES).sort()).toEqual(Object.keys(STUDIO3_PORTALS).sort());
    const files = [...Object.values(STUDIO3_VALLEY).flatMap((l) => Object.values(l)), ...Object.values(STUDIO3_HOUSES).map((h) => h.src),
      STUDIO3_FELT.sign, STUDIO3_FELT.paper, STUDIO3_FELT.cloud, STUDIO3_FELT.flower, ...Object.values(STUDIO3_FELT.dock)];
    for (const src of files) expect(existsSync(path.join(__dirname, "..", "..", "public", src)), src).toBe(true);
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
