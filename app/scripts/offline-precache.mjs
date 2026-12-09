// H31 (Arbor 2.0 R3, CAP-Device "Tonight still works"): the files a phone
// keeps so the app opens with no signal.
//
// At build time this Vite plugin writes dist/offline-precache.json:
//   shell  — every entry chunk, its static imports and CSS, the Safety page
//            and its helplines, the icon font and the Latin/Hebrew text fonts:
//            the app itself (precached on install, whatever the setting).
//   places — the route chunks of the places an adult reads offline (Now, the
//            week, Family week, For you › Your playbook, the Care visit sheet,
//            the portrait, routines) and the kid
//            studio's home, worlds and book reader, each with its static
//            imports and CSS (warmed while Settings › On your phone › offline
//            is on).
// scripts/stamp-sw.mjs inlines both lists into dist/sw.js, so the worker
// changes with every list and needs no extra request on install.
import { readdirSync } from "node:fs";
import path from "node:path";

/** Source modules (relative to app/) whose chunks are the offline places. */
export const OFFLINE_PLACE_MODULES = Object.freeze([
  "src/components/companion/NowView.tsx", // Now › Today
  "src/components/tabs/WeeklyTab.tsx", // Now › Week
  "src/components/familyPlan/FamilyPlanView.tsx", // Family week
  "src/components/sections/Masterclasses.tsx", // For you › Your playbook (kept answers)
  "src/components/care/r2/CareHome.tsx", // Care › the visit sheet
  "src/components/companion/ChildPortrait.tsx", // the portrait
  "src/components/companion/TogetherView.tsx", // Together › Routines
  "src/components/tabs/RoutinesTab.tsx", // routines
  "src/components/kidmode/studioV2/StudioHome.tsx", // Kids T15: the studio home
  "src/components/kidmode/studioV2/StudioWorld.tsx", // a world
  "src/components/kidmode/studioV2/studio3/Studio3Home.tsx", // Kids Studio 3.0: the valley (the default kid home)
  "src/components/kidmode/studioV2/studio3/Studio3Room.tsx", // a 3.0 room
  "src/components/kidmode/studioV2/studio3/ChaosGarage.tsx", // Chaos Garage (lazy from KidModeOverlay)
  "src/components/kidmode/KidBookReaderView.tsx", // a book
]);

/** Route chunks kept with the shell whatever the setting: the Safety page and
 *  its helplines are always on this phone (CAP-Device build spec "Safety"). */
export const OFFLINE_SHELL_MODULES = Object.freeze([
  "src/components/tabs/SafetyTab.tsx",
]);

/** Public files the shell needs offline (fonts are referenced by absolute URL). */
export function shellPublicFiles(publicDir) {
  const files = ["/fonts/material-symbols-rounded-subset.woff2", "/manifest.webmanifest"];
  try {
    for (const name of readdirSync(path.join(publicDir, "fonts", "text")).sort()) {
      // Latin and Hebrew only: the scripts the app is written in.
      if (/-(latin|hebrew)\.woff2$/.test(name)) files.push(`/fonts/text/${name}`);
    }
  } catch {
    /* no text fonts in this checkout */
  }
  return files;
}

const norm = (p) => p.split(path.sep).join("/");

/**
 * The precache lists from a Rollup output bundle. Pure: `bundle` is the
 * generateBundle map (fileName → chunk/asset), `root` the app directory.
 */
export function collectOfflinePrecache(bundle, { root, placeModules = OFFLINE_PLACE_MODULES, shellModules = OFFLINE_SHELL_MODULES, publicFiles = [] }) {
  const chunks = Object.values(bundle).filter((c) => c && c.type === "chunk");
  const byFile = new Map(chunks.map((c) => [c.fileName, c]));
  const url = (fileName) => `/${fileName}`;

  /** A chunk's static closure: the chunk, its static imports, and their CSS. */
  const closure = (start, into) => {
    const stack = [start];
    while (stack.length) {
      const chunk = stack.pop();
      if (!chunk || into.has(url(chunk.fileName))) continue;
      into.add(url(chunk.fileName));
      for (const css of chunk.viteMetadata?.importedCss ?? []) into.add(url(css));
      for (const dep of chunk.imports ?? []) stack.push(byFile.get(dep));
    }
  };

  const abs = (list) => new Set(list.map((m) => norm(path.resolve(root, m))));
  const wantShell = abs(shellModules);
  const wantPlaces = abs(placeModules);
  const found = new Set();
  const shell = new Set();
  const places = new Set();
  // A module lives in exactly one chunk: its own (a lazy route's facade) or,
  // when something else imports it statically, the chunk it was merged into.
  const idsOf = (c) => [c.facadeModuleId, ...(c.moduleIds ?? [])].filter(Boolean).map(norm);
  const holds = (c, want) => idsOf(c).filter((id) => want.has(id));
  for (const c of chunks) {
    const inShell = holds(c, wantShell);
    if (c.isEntry || inShell.length) closure(c, shell);
    for (const id of [...inShell, ...holds(c, wantPlaces)]) found.add(id);
  }
  for (const f of publicFiles) shell.add(f);
  for (const c of chunks) if (holds(c, wantPlaces).length) closure(c, places);
  for (const f of shell) places.delete(f);
  const missing = [...wantShell, ...wantPlaces].filter((m) => !found.has(m)).map((m) => norm(path.relative(root, m)));
  return { shell: [...shell].sort(), places: [...places].sort(), missing };
}

/** Replace the worker's two list tokens with the build's lists (pure). */
export function inlineOfflineLists(src, lists) {
  // H05 (ADR 0008): the on-device note reader's files are never precached.
  const keep = (u) => typeof u === "string" && u.startsWith("/") && !u.startsWith("/assets/ocr/") && !/tesseract/i.test(u);
  const shell = Array.isArray(lists?.shell) ? lists.shell.filter(keep) : [];
  const places = Array.isArray(lists?.places) ? lists.places.filter(keep) : [];
  return src
    .replace("/*__OFFLINE_SHELL__*/[]", JSON.stringify(shell))
    .replace("/*__OFFLINE_PLACES__*/[]", JSON.stringify(places));
}

/** The Vite plugin: emits offline-precache.json beside the build.
 * @returns {import("vite").Plugin} */
export function offlinePrecache({ root = process.cwd() } = {}) {
  return {
    name: "arbor-offline-precache",
    apply: "build",
    enforce: "post",
    generateBundle: {
      // After Vite's CSS plugin has removed pure-CSS chunks (their .js names
      // are never written) and moved their CSS onto the importers.
      order: "post",
      handler(_options, bundle) {
        const lists = collectOfflinePrecache(bundle, { root, publicFiles: shellPublicFiles(path.join(root, "public")) });
        if (lists.missing.length) {
          // A place renamed, moved or deleted would silently drop out of
          // offline, so the build stops and says exactly what to change.
          this.error(
            `[offline-precache] H31: no build chunk contains ${lists.missing.join(", ")}. ` +
              `A listed offline place was renamed, moved or deleted. Fix: edit OFFLINE_PLACE_MODULES / OFFLINE_SHELL_MODULES ` +
              `in app/scripts/offline-precache.mjs to the module's new path (or remove the entry), then rebuild. ` +
              `scripts/offlinePrecache.test.ts checks the same list against the source tree.`,
          );
        }
        this.emitFile({ type: "asset", fileName: "offline-precache.json", source: JSON.stringify({ shell: lists.shell, places: lists.places }) });
      },
    },
  };
}
