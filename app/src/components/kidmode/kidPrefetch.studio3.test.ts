/** KS3-I C3 (DUP-12): each home warms the shells it opens — the 3.0 valley its rooms, the game
 *  shell and Chaos Garage; the 2.0 home (?studio3=0) its world page and the game shell. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ s3: true, queued: [] as unknown[] }));
vi.mock("./studioV2/studio3/studio3Flag", () => ({ studio3FlagOn: () => h.s3 }));
vi.mock("../../lib/modulePreload", async (original) => ({
  ...await original<typeof import("../../lib/modulePreload")>(),
  scheduleModulePreload: (chunks: unknown) => { h.queued.push(chunks); return () => {}; },
}));
import { KID_STUDIO3_SURFACE_CHUNKS, KID_SURFACE_CHUNKS, prefetchKidSurfaces } from "./kidPrefetch";

const source = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "kidPrefetch.ts"), "utf8");
const block = (name: string) => source.slice(source.indexOf(`export const ${name}`), source.indexOf("];", source.indexOf(`export const ${name}`)));
afterEach(() => { h.s3 = true; h.queued = []; });

describe("kidPrefetch warms the shells of the home being shown", () => {
  it("3.0 on: rooms, the game shell and the garage, never the 2.0 world page", () => {
    prefetchKidSurfaces();
    expect(h.queued).toEqual([KID_STUDIO3_SURFACE_CHUNKS]);
    const list = block("KID_STUDIO3_SURFACE_CHUNKS");
    for (const shell of ["./studioV2/studio3/Studio3Room", "./studioV2/StudioGame", "./studioV2/studio3/ChaosGarage"]) expect(list).toContain(`import('${shell}')`);
    expect(list).not.toContain("StudioWorld");
    expect(KID_STUDIO3_SURFACE_CHUNKS).toHaveLength(3);
  });
  it("?studio3=0: the 2.0 world page and the game shell", () => {
    h.s3 = false;
    prefetchKidSurfaces();
    expect(h.queued).toEqual([KID_SURFACE_CHUNKS]);
    const list = block("KID_SURFACE_CHUNKS");
    for (const shell of ["./studioV2/StudioWorld", "./studioV2/StudioGame"]) expect(list).toContain(`import('${shell}')`);
    expect(list).not.toMatch(/Studio3Room|ChaosGarage/);
  });
  it("no loader reads a retired switch", () => {
    expect(source).not.toMatch(/heroBand/);
  });
});
