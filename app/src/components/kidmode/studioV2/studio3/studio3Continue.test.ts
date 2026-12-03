/** Stream G (BP H6): "Continue my creation" is offered only for a kind whose maker reopens the
 *  saved creation, so Continue never lands on a blank maker. Static source checks: the activity's
 *  loader (kidPrefetch) loads that maker, and the maker looks the saved kind up. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CREATION_ACTIVITY } from "../studioCreations";

const flags = vi.hoisted(() => ({ band: false, next: false }));
vi.mock("../heroBandFlag", () => ({ heroBandFlagOn: () => flags.band }));
vi.mock("../studioNextFlag", () => ({ studioNextFlagOn: () => flags.next }));
import { isStudio3ContinueKind, studio3ContinueOrder } from "./studio3Continue";

const here = path.dirname(fileURLToPath(import.meta.url));
const studio = path.join(here, "..");
const prefetch = readFileSync(path.join(studio, "..", "kidPrefetch.ts"), "utf8");
/** The maker each offered kind lands on (the rhythm-garden activity: Rhythm Garden, or Hero Band behind its switches). */
const MAKER = { textile: "games/makers/stitchGarden/StitchGarden", bottle: "games/makers/bottleLab/BottleLab", corner: "games/CalmBuilder", melody: "games/adventures/RhythmGarden", dance: "games/adventures/HeroBand" } as const;
const loaderLine = (activity: string) => prefetch.split("\n").find((line) => line.trimStart().startsWith(`'${activity}':`)) ?? "";

afterEach(() => { flags.band = false; flags.next = false; });

describe("Continue my creation: only kinds whose maker reopens the saved creation", () => {
  it("offers textile, bottle, corner, then the rhythm activity's own kind; never a bowl", () => {
    expect(studio3ContinueOrder()).toEqual(["textile", "bottle", "corner", "melody"]);
    flags.band = true;
    expect(studio3ContinueOrder()).toEqual(["textile", "bottle", "corner", "dance"]);
    flags.band = false; flags.next = true;
    expect(studio3ContinueOrder()).toEqual(["textile", "bottle", "corner", "dance"]);
    for (const order of [["textile", "bottle", "corner", "melody"], ["textile", "bottle", "corner", "dance"]] as const) expect(isStudio3ContinueKind("bowl", order)).toBe(false);
  });
  it("each offered kind routes (through its activity's loader) to a maker that looks the saved kind up", () => {
    for (const [band, next] of [[false, false], [true, false], [false, true]] as const) {
      flags.band = band; flags.next = next;
      for (const kind of studio3ContinueOrder()) {
        const line = loaderLine(CREATION_ACTIVITY[kind]);
        expect(line, kind).toContain(`./studioV2/${MAKER[kind]}`);
        if (CREATION_ACTIVITY[kind] === "rhythm-garden") {
          // The loader picks Hero Band behind exactly the switches studio3ContinueOrder reads.
          expect(line).toMatch(/heroBandFlagOn\(\) \|\| studioNextFlagOn\(\) \? await import\('\.\/studioV2\/games\/adventures\/HeroBand'\) : await import\('\.\/studioV2\/games\/adventures\/RhythmGarden'\)/);
        }
        const source = readFileSync(path.join(studio, `${MAKER[kind]}.tsx`), "utf8");
        expect(source, `${MAKER[kind]} reopens ${kind}`).toMatch(new RegExp(`item\\.creation\\.kind === ['"]${kind}['"]`));
        expect(source, `${MAKER[kind]} checks the read is current`).toContain("saved.isCurrent()");
      }
    }
  });
  it("Mend the Bowl keeps a bowl but never reopens one (why a bowl is not offered)", () => {
    const source = readFileSync(path.join(studio, "games/makers/mendBowl/MendBowl.tsx"), "utf8");
    expect(source).not.toMatch(/creation\.kind === ['"]bowl['"]/);
  });
});
