/**
 * V15 VS-02 — asset integrity guard for the V15 screens (BUILD_SPEC: "approved
 * asset hashes"; E07 "exact approved asset hashes"). Fails when:
 *   1. an asset the V15 screens load is missing on disk;
 *   2. an asset's bytes changed without a manifest update (SHA-256);
 *   3. the derived asset set and the committed manifest drift (a new face/image
 *      appears, or one is dropped) — rewrite with `node scripts/v15-assets.mjs --write`;
 *   4. a V15 screen asks for an icon glyph not in the shipped subset list, or
 *      for a glyph whose name cannot be read statically.
 * Integrity only: art approval is a human decision (manifest `artApproval`).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP, ICON_LIST, V15_SCOPES, deriveAssets, iconRefs, scopeSource, sha256 } from "../scripts/v15-assets.mjs";
import manifest from "./v15Assets.manifest.json";

const entries = Object.entries(manifest.assets as Record<string, { sha256: string; why: string }>);
const shipped = new Set(
  readFileSync(path.join(APP, ICON_LIST), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")),
);

describe("V15 VS-02 asset integrity", () => {
  it("the manifest is not empty and says art approval is human", () => {
    expect(entries.length).toBeGreaterThan(3);
    expect(manifest.artApproval).toMatch(/human/i);
    expect(entries.map(([k]) => k)).toContain("public/fonts/material-symbols-rounded-subset.woff2");
  });

  it("every manifest asset exists and matches its committed SHA-256", () => {
    for (const [rel, { sha256: want }] of entries) {
      expect(existsSync(path.join(APP, rel)), `${rel} is missing`).toBe(true);
      expect(sha256(rel), `${rel} changed — review it, then: node scripts/v15-assets.mjs --write`).toBe(want);
    }
  });

  it("the manifest lists exactly the assets the V15 screens load", () => {
    const derived = [...deriveAssets().assets.keys()].sort();
    expect(entries.map(([k]) => k).sort(), "V15 asset set drifted — node scripts/v15-assets.mjs --write").toEqual(derived);
  });

  it("every icon glyph a V15 screen asks for is in the shipped subset, and none is unreadable", () => {
    let seen = 0;
    for (const scope of V15_SCOPES) {
      const { names, dynamic } = iconRefs(scopeSource(scope));
      const where = `${scope.file}${scope.testid ? ` [${scope.testid}]` : ""}`;
      expect(dynamic, `${where}: icon name not statically readable`).toEqual([]);
      for (const n of names) expect(shipped.has(n), `${where}: glyph "${n}" not in ${ICON_LIST}`).toBe(true);
      seen += names.length;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("the guard itself catches a glyph outside the subset and a dynamic name", () => {
    const r = iconRefs(`<Icon name="not_a_real_glyph_xyz" /><Icon name={pick} />`);
    expect(r.names.some((n) => !shipped.has(n))).toBe(true);
    expect(r.dynamic).toEqual(["pick"]);
  });
});
