/**
 * B-GA-19 guard — the native auth plugin ships only with its Firebase config, and never
 * with an extra provider SDK.
 *
 * A binary that bundles @capacitor-firebase/authentication without its platform file has no
 * Firebase app and breaks sign-in, so capacitor.config.ts drops the plugin per platform when
 * the file is absent. The files hold project identifiers for a public repo and are written by
 * CI from secrets, so they must stay ignored. The iOS package links the Google trait only
 * (no Facebook SDK to declare in the store privacy labels).
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import config, { NATIVE_AUTH_PLUGIN_PACKAGE, installedCapacitorPlugins, pluginsFor } from "../../capacitor.config";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONFIG_FILES = ["ios/App/App/GoogleService-Info.plist", "android/app/google-services.json"];

describe("B-GA-19 — native auth plugin gating", () => {
  it("is an installed Capacitor plugin", () => {
    expect(installedCapacitorPlugins(appDir)).toContain(NATIVE_AUTH_PLUGIN_PACKAGE);
  });

  it("is dropped without its platform config and kept with it; nothing else changes", () => {
    const all = installedCapacitorPlugins(appDir);
    expect(pluginsFor(all, false)).not.toContain(NATIVE_AUTH_PLUGIN_PACKAGE);
    expect(pluginsFor(all, true)).toEqual(all);
    expect(pluginsFor(all, false)).toEqual(all.filter((p) => p !== NATIVE_AUTH_PLUGIN_PACKAGE));
    expect(all).toContain("@revenuecat/purchases-capacitor");
  });

  it("both platforms carry an explicit plugin list", () => {
    expect(Array.isArray(config.ios?.includePlugins)).toBe(true);
    expect(Array.isArray(config.android?.includePlugins)).toBe(true);
  });

  it("links Google only on iOS, and offers only Google and Apple", () => {
    expect(config.experimental?.ios?.spm?.packageTraits?.[NATIVE_AUTH_PLUGIN_PACKAGE]).toEqual(["Google"]);
    expect(config.plugins?.FirebaseAuthentication).toMatchObject({ skipNativeAuth: true, providers: ["google.com", "apple.com"] });
  });

  it("the Firebase native config files are git-ignored and untracked", () => {
    for (const rel of CONFIG_FILES) {
      expect(execFileSync("git", ["ls-files", rel], { cwd: appDir, encoding: "utf8" }).trim()).toBe("");
      expect(() => execFileSync("git", ["check-ignore", "-q", rel], { cwd: appDir })).not.toThrow();
    }
  });
});
