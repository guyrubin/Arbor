/**
 * missions-validate — the deterministic gate of the mission editorial pipeline (ROS proposal
 * 2026-12-06 kids play depth §6, level 1 "Editorial Studio"). Validates mission packs against the
 * real registries (rooms, catalogue, racer chapters, creation kinds, cast, reader modes, cleared
 * Studio 3 art) and prints human-readable errors plus the pack's content hash (what a reviewer
 * signs). Offline: no network, no model, no write.
 *
 *   npm run missions:validate                         # the shipped pack + the draft template
 *   npm run missions:validate -- --pack <file.json>   # one or more drafts (repeat --pack)
 *   npm run missions:validate -- --pack <file> --json # machine-readable result
 *
 * Exit code 1 when any pack has an error. Flow and fields:
 * src/components/kidmode/studioV2/missions/editorial/README.md
 */
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { shippedMissionRegistries } from "../src/components/kidmode/studioV2/missions/editorial/missionRegistries";
import { formatValidation, validateMissionPack, type ValidationResult } from "../src/components/kidmode/studioV2/missions/editorial/missionPackValidator";
import { missionPackHash } from "../src/components/kidmode/studioV2/missions/editorial/missionPackHash";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MISSIONS = resolve(APP, "src/components/kidmode/studioV2/missions");
export const DEFAULT_PACKS = [
  resolve(MISSIONS, "valley-missions.research.json"),
  resolve(MISSIONS, "editorial/mission-draft.template.json"),
];

function parseArgs(argv: string[]): { packs: string[]; json: boolean } {
  const packs: string[] = [];
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") json = true;
    else if (a === "--pack") {
      const file = argv[++i];
      if (!file) throw new Error("--pack needs a file path");
      packs.push(resolve(process.cwd(), file));
    } else if (a.startsWith("--pack=")) packs.push(resolve(process.cwd(), a.slice(7)));
    else if (a === "--help" || a === "-h") {
      console.log("Usage: npm run missions:validate [-- --pack <file.json> ...] [--json]");
      process.exit(0);
    } else throw new Error(`Unknown argument "${a}" (use --pack <file> or --json)`);
  }
  return { packs: packs.length ? packs : DEFAULT_PACKS, json };
}

function run(): number {
  const { packs, json } = parseArgs(process.argv.slice(2));
  const reg = shippedMissionRegistries();
  const results: { file: string; hash: string | null; result: ValidationResult }[] = [];
  for (const file of packs) {
    const inside = relative(APP, file);
    const label = inside && !inside.startsWith("..") ? inside : file;
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      const result: ValidationResult = { ok: false, errors: [{ code: "shape", path: "$", message: `Cannot read JSON: ${(e as Error).message}` }], notes: [] };
      results.push({ file: label, hash: null, result });
      continue;
    }
    const hash = missionPackHash(data);
    results.push({ file: label, hash, result: validateMissionPack(data, reg, { contentHash: hash }) });
  }
  if (json) console.log(JSON.stringify(results, null, 2));
  else {
    for (const { file, hash, result } of results) {
      console.log(formatValidation(file, result));
      if (hash) console.log(`  · content hash (sign this): ${hash}`);
    }
    const failed = results.filter((r) => !r.result.ok).length;
    console.log(`\n${results.length - failed}/${results.length} pack(s) valid.`);
  }
  return results.every((r) => r.result.ok) ? 0 : 1;
}

try {
  process.exitCode = run();
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 2;
}
