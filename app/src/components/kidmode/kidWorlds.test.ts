/**
 * B-KID-68 (KA-16) — ONE kid world registry. Every kid world is declared once
 * (kidWorlds.ts) with one name (EN + HE), one art key, one accent, one unit and
 * its routing id; the consumers read it instead of keeping their own map.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KID_WORLDS, KID_WORLD_NAME_KEY, kidWorldByWorldId } from "./kidWorlds";
import { STUDIO_V2_GAME_WORLDS } from "./studioGameWorlds";
import { KID_WORLDS as ARCADE_KID_WORLDS } from "../practice/HeroArcade";
import { PASTEL_OF_ACCENT, STUDIO_WORLDS } from "../practice/studioWorlds";
import { translate } from "../../lib/i18n";
import { KID_HOME_TILE_IDS, KID_THEME_IDS, KID_WORLD_TILE_IDS, kidArt, worldTileKey } from "../../lib/kidThemeManifest";
import { worldArtwork } from "../practice/worldArtwork";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEBREW = /[א-ת]/;

describe("B-KID-68: the registry", () => {
  it("covers exactly the arcade's kid worlds, each once", () => {
    const ids = KID_WORLDS.map((w) => w.worldId);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ARCADE_KID_WORLDS.map((w) => w.id).sort());
    expect(new Set(KID_WORLDS.map((w) => w.id)).size).toBe(KID_WORLDS.length);
  });
  it("one name per world, EN + HE: the kid name equals the parent door's name", () => {
    for (const w of KID_WORLDS) {
      for (const lang of ["en", "he"] as const) {
        const kid = translate(lang, w.nameKey);
        expect(kid, `${w.id} ${lang}`).not.toBe(w.nameKey);
        expect(translate(lang, w.doorNameKey), `${w.id} ${lang}`).toBe(kid);
        expect(translate(lang, w.subKey)).not.toBe(w.subKey);
      }
      expect(translate("he", w.nameKey)).toMatch(HEBREW);
    }
  });
  it("every world has its art in every theme (the art key is the routing id)", () => {
    for (const theme of KID_THEME_IDS) for (const w of KID_WORLDS) expect(kidArt(theme, worldTileKey(w.worldId)), `${theme} ${w.worldId}`).not.toBeNull();
  });
  it("lookups are derived, never a second map", () => {
    expect(Object.entries(KID_WORLD_NAME_KEY)).toEqual(KID_WORLDS.map((w) => [w.worldId, w.nameKey]));
    // KS3-I A8: the overlay and the arcade read the registry's name key, not a retired home's copy.
    for (const file of ["KidModeOverlay.tsx", path.join("..", "practice", "HeroArcade.tsx")]) {
      const src = readFileSync(path.join(__dirname, file), "utf8");
      expect(src, file).toContain("KID_WORLD_NAME_KEY[");
      expect(src, file).not.toContain("KID_GAME_TITLE_KEY");
    }
    expect(kidWorldByWorldId("memory")?.id).toBe("mind-vault");
    expect(kidWorldByWorldId("word-world")).toBeUndefined();
  });
});

describe("B-KID-68: consumers read the registry", () => {
  it("the parent Practice door's kid names and units come from the registry", () => {
    for (const s of STUDIO_WORLDS) {
      const k = kidWorldByWorldId(s.id);
      if (!k) continue; // Word World: parent-only
      expect(s.kidNameKey, s.id).toBe(k.doorNameKey);
      expect(s.unit, s.id).toBe(k.unit);
      // C-02: the parent tile's tone is the registry accent's pastel
      expect(s.tone, s.id).toBe(PASTEL_OF_ACCENT[k.accent]);
    }
    const studio = readFileSync(path.join(__dirname, "..", "practice", "studioWorlds.ts"), "utf8");
    expect(studio).toContain('from "../kidmode/kidWorlds"');
    expect(studio.split("\n").filter((l) => l.includes("...kidSeat(") && /tone: "/.test(l))).toEqual([]);
  });
});


describe("B-KID-68: art ids come from the registry", () => {
  it("the manifest's world tile ids = the registry's worldIds (slot order) + the home-only tiles", () => {
    expect([...KID_WORLD_TILE_IDS]).toEqual([...KID_WORLDS.map((w) => w.worldId), ...KID_HOME_TILE_IDS]);
    const manifest = readFileSync(path.join(__dirname, "..", "..", "lib", "kidThemeManifest.ts"), "utf8");
    // B-GAME-15a re-pin (same meaning): the manifest still takes KID_WORLDS from the registry; SNEAK_FREEZE_WORLD may ride the same import.
    expect(manifest).toMatch(/import \{ KID_WORLDS,(?: SNEAK_FREEZE_WORLD,)? type KidWorldId \} from "\.\.\/components\/kidmode\/kidWorlds";/);
    expect(manifest).not.toMatch(/"speech", "feelings", "memory"/);
  });
  it("worldArtwork resolves old and new worlds in every theme without widening the legacy picker", () => {
    expect(STUDIO_V2_GAME_WORLDS.map(w => w.worldId).sort()).toEqual(["calm-builder", "feelings-forest", "find-pep-chock", "puzzle", "rhythm-garden", "river-rescue", "sound-explorer"]);
    for (const theme of KID_THEME_IDS) {
      for (const w of [...KID_WORLDS, ...STUDIO_V2_GAME_WORLDS]) expect(worldArtwork(w.worldId, theme)?.src, `${theme} ${w.worldId}`).toBeTruthy();
      for (const w of STUDIO_V2_GAME_WORLDS) {
        expect(worldArtwork(w.worldId, theme)?.src).toBe(kidArt(theme, worldTileKey(w.worldId))?.src480);
        expect(worldArtwork(w.worldId, theme)?.hasHero).toBe(false);
        expect(KID_WORLD_TILE_IDS).not.toContain(w.worldId);
        expect(ARCADE_KID_WORLDS.map(w => w.id)).not.toContain(w.worldId);
      }
    }
    expect(worldArtwork("unknown-studio-game", "film3d")).toBeUndefined();
  });
  it("the only runtime dependency is the V2 registry, whose own imports are type-only", () => {
    const source = (file: string) => readFileSync(path.join(__dirname, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    const imports = (text: string) => [...text.matchAll(/^\s*import\s+[\s\S]*?;/gm)].map(m => m[0].trim());
    const reg = source("kidWorlds.ts");
    expect(imports(reg)).toEqual(['import { STUDIO_V2_GAME_WORLDS } from "./studioGameWorlds";']);
    const studio = source("studioGameWorlds.ts");
    expect(imports(studio)).toEqual(['import type { KidWorld } from "./kidWorlds";']);
    for (const text of [reg, studio]) expect(text).not.toMatch(/\b(?:import|require)\s*\(|\bexport\s+[^;]*\bfrom\s+["']/);
    expect(studio).not.toMatch(/\b(?:fetch|localStorage|sessionStorage|window|document)\b|Math\.random|Date\.now/);
  });
});
