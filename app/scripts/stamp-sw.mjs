// Stamp each build so the browser discovers an update. Activation waits for
// existing clients to close; active games and drafts must never be reloaded.
// H31: also inline the offline precache lists (scripts/offline-precache.mjs
// writes dist/offline-precache.json during vite build) into the worker.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { inlineOfflineLists } from "./offline-precache.mjs";

const SW = "dist/sw.js";
const LISTS = "dist/offline-precache.json";
if (!existsSync(SW)) {
  console.error(`[stamp-sw] ${SW} not found — did the build run? Skipping.`);
  process.exit(0);
}

const buildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
let src = readFileSync(SW, "utf8");

if (!src.includes("__BUILD_ID__")) {
  console.warn("[stamp-sw] no __BUILD_ID__ token in sw.js — already stamped or template changed.");
  process.exit(0);
}

src = src.replaceAll("__BUILD_ID__", buildId);
if (existsSync(LISTS)) {
  const lists = JSON.parse(readFileSync(LISTS, "utf8"));
  src = inlineOfflineLists(src, lists);
  console.log(`[stamp-sw] offline: ${lists.shell.length} shell files, ${lists.places.length} place files`);
} else {
  console.warn(`[stamp-sw] ${LISTS} not found — the worker keeps only the app page offline.`);
}
writeFileSync(SW, src);
console.log(`[stamp-sw] sw.js cache stamped: arbor-shell-${buildId}`);
