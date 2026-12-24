/** The validator's registries are the shipped ones: creation kinds match studioCreations, every
 *  cleared art key points at a file that is on disk and in the Studio 3 provenance manifest or
 *  an already-shipped pack, the young-room rule is kidSession's, and the CLI runs offline with
 *  the right exit codes. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CREATION_ACTIVITY } from "../../studioCreations";
import { YOUNG_ROOMS } from "../../../kidSession";
import { CREATION_KINDS, shippedMissionRegistries, studio3AssetAllowlist } from "./missionRegistries";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, "../../../../../..");
const reg = shippedMissionRegistries();

describe("mission registries come from shipped source", () => {
  it("creation kinds are studioCreations' kinds", () => {
    expect([...CREATION_KINDS].sort()).toEqual(Object.keys(CREATION_ACTIVITY).sort());
  });
  it("rooms, young rooms, chapters, cast and reader modes are the real ones", () => {
    expect([...reg.rooms]).toEqual(["toybox", "story", "sound", "trail", "cozy"]);
    expect([...reg.youngRooms]).toEqual([...YOUNG_ROOMS]);
    expect(reg.youngRooms.has("trail")).toBe(false);
    expect(reg.chapters.has("gustAlley")).toBe(true);
    expect([...reg.cast].sort()).toEqual(["aya", "bebe", "chock", "gobgob", "pep"]);
    expect([...reg.readModes].sort()).toEqual(["alone", "bedtime", "together"]);
    expect(reg.activities.get("windup-race")).toBe("toybox");
    expect(reg.activities.get("fox-trail")).toBe("trail");
  });
  it("every cleared art key resolves to a file on disk (no invented asset)", () => {
    const allow = studio3AssetAllowlist();
    expect(allow.size).toBeGreaterThan(40);
    for (const key of ["cast:bebe", "room:story", "toy:ball", "sprite:book", "stage:plate", "garage:wheels.big", "cozy:lamp", "valley:day.wide", "valley:dusk.tall"]) expect(allow.has(key), key).toBe(true);
    const missing: string[] = [];
    for (const [key, paths] of allow) for (const p of paths) if (!existsSync(path.join(APP, "public", p))) missing.push(`${key} → ${p}`);
    expect(missing).toEqual([]);
  });
});

describe("npm run missions:validate (offline CLI)", () => {
  const cli = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", "scripts/missions-validate.mts", ...args], { cwd: APP, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });

  it("passes the shipped pack and the template, and prints the hash to sign", () => {
    const r = cli();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/PASS {2}src\/components\/kidmode\/studioV2\/missions\/valley-missions\.research\.json/);
    expect(r.stdout).toMatch(/content hash \(sign this\): [0-9a-f]{16}/);
    expect(r.stdout).toMatch(/2\/2 pack\(s\) valid/);
  }, 30_000);

  it("fails a bad --pack with readable errors and exit code 1", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "missions-"));
    const bad = JSON.parse(readFileSync(path.join(HERE, "mission-draft.template.json"), "utf8"));
    bad.runtimeImport = true;
    bad.missions[0].stages[0].copy.he = "נסה את זה";
    const file = path.join(dir, "bad.json");
    writeFileSync(file, JSON.stringify(bad));
    const r = cli("--pack", file);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/FAIL/);
    expect(r.stdout).toMatch(/\[runtime-exposure\] runtimeImport/);
    expect(r.stdout).toMatch(/\[he-gendered\]/);
    const json = cli("--pack", file, "--json");
    expect(JSON.parse(json.stdout)[0].result.ok).toBe(false);
  }, 30_000);
});
