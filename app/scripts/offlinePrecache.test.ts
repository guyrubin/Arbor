/**
 * H31 — the build's offline precache lists (scripts/offline-precache.mjs).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { collectOfflinePrecache, OFFLINE_PLACE_MODULES, OFFLINE_SHELL_MODULES, shellPublicFiles } from "./offline-precache.mjs";

const ROOT = "/app";
const chunk = (fileName: string, o: { entry?: boolean; facade?: string; imports?: string[]; css?: string[] } = {}) => ({
  type: "chunk", fileName, isEntry: !!o.entry, facadeModuleId: o.facade ? path.join(ROOT, o.facade) : null,
  imports: o.imports ?? [], viteMetadata: { importedCss: new Set(o.css ?? []) },
});

describe("collectOfflinePrecache", () => {
  const bundle = {
    "assets/index-1.js": chunk("assets/index-1.js", { entry: true, imports: ["assets/vendor-firebase-2.js"], css: ["assets/index-1.css"] }),
    "assets/vendor-firebase-2.js": chunk("assets/vendor-firebase-2.js"),
    "assets/NowView-3.js": chunk("assets/NowView-3.js", { facade: "src/components/companion/NowView.tsx", imports: ["assets/shared-4.js", "assets/vendor-firebase-2.js"], css: ["assets/NowView-3.css"] }),
    "assets/shared-4.js": chunk("assets/shared-4.js"),
    "assets/CoachTab-5.js": chunk("assets/CoachTab-5.js", { facade: "src/components/tabs/CoachTab.tsx" }),
    "assets/index-1.css": { type: "asset", fileName: "assets/index-1.css" },
  };
  it("shell = entries + static imports + CSS + public files; places = the listed chunks' closures minus the shell", () => {
    const out = collectOfflinePrecache(bundle, { root: ROOT, placeModules: ["src/components/companion/NowView.tsx"], shellModules: [], publicFiles: ["/fonts/x.woff2"] });
    expect(out.shell).toEqual(["/assets/index-1.css", "/assets/index-1.js", "/assets/vendor-firebase-2.js", "/fonts/x.woff2"]);
    expect(out.places).toEqual(["/assets/NowView-3.css", "/assets/NowView-3.js", "/assets/shared-4.js"]);
    expect(out.places).not.toContain("/assets/CoachTab-5.js"); // answers need a connection
    expect(out.missing).toEqual([]);
  });
  it("finds a place merged into another chunk (imported statically elsewhere)", () => {
    const merged = { ...bundle, "assets/Hub-7.js": { ...chunk("assets/Hub-7.js", { facade: "src/components/x/Hub.tsx", imports: ["assets/shared-4.js"] }), moduleIds: [path.join(ROOT, "src/components/x/Hub.tsx"), path.join(ROOT, "src/components/sections/Masterclasses.tsx")] } };
    const out = collectOfflinePrecache(merged, { root: ROOT, placeModules: ["src/components/sections/Masterclasses.tsx"], shellModules: [] });
    expect(out.missing).toEqual([]);
    expect(out.places).toEqual(["/assets/Hub-7.js", "/assets/shared-4.js"]);
  });
  it("names a place whose chunk is gone (the build fails instead of dropping it)", () => {
    const out = collectOfflinePrecache(bundle, { root: ROOT, placeModules: ["src/components/care/r2/CareHome.tsx"], shellModules: [] });
    expect(out.missing).toEqual(["src/components/care/r2/CareHome.tsx"]);
  });
  it("Safety and its helplines are part of the shell (kept whatever the setting)", () => {
    const withSafety = { ...bundle, "assets/SafetyTab-6.js": chunk("assets/SafetyTab-6.js", { facade: "src/components/tabs/SafetyTab.tsx", imports: ["assets/shared-4.js"] }) };
    const out = collectOfflinePrecache(withSafety, { root: ROOT, placeModules: ["src/components/companion/NowView.tsx"] });
    expect(out.shell).toContain("/assets/SafetyTab-6.js");
    expect(out.shell).toContain("/assets/shared-4.js");
    expect(out.places).not.toContain("/assets/shared-4.js");
    expect(OFFLINE_SHELL_MODULES).toContain("src/components/tabs/SafetyTab.tsx");
  });
  it("lists the places an adult reads offline, and the kid studio and reader", () => {
    for (const m of ["NowView", "WeeklyTab", "FamilyPlanView", "Masterclasses", "CareHome", "StudioHome", "Studio3Home", "Studio3Room", "ChaosGarage", "KidBookReaderView"]) {
      expect(OFFLINE_PLACE_MODULES.some((p: string) => p.includes(`/${m}.tsx`))).toBe(true);
    }
  });
  it("every listed offline module exists in the source tree (a rename fails here, before the build)", () => {
    // H31: a parallel stream that renames a place must update the list; the
    // build would stop with the same message.
    for (const m of [...OFFLINE_PLACE_MODULES, ...OFFLINE_SHELL_MODULES]) {
      expect(existsSync(path.join(__dirname, "..", m)), `${m}: update OFFLINE_PLACE_MODULES in scripts/offline-precache.mjs`).toBe(true);
    }
  });
  it("keeps Latin and Hebrew text fonts and the icon font", () => {
    const files: string[] = shellPublicFiles(path.join(__dirname, "..", "public"));
    expect(files).toContain("/fonts/material-symbols-rounded-subset.woff2");
    expect(files.some((f) => f.endsWith("-hebrew.woff2"))).toBe(true);
    expect(files.some((f) => /cyrillic|vietnamese/.test(f))).toBe(false);
  });
});
