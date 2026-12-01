import type { CapacitorConfig } from "@capacitor/cli";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Native (iOS + Google Play) shell config for Arbor.
 *
 * The native apps bundle the built web frontend (`dist/`) and call the
 * remote Arbor API. Because the webview origin is `capacitor://localhost`
 * (iOS) / `https://localhost` (Android), the relative `/api/*` calls in the
 * web app are rewritten to an absolute base at build time — see
 * `src/lib/runtime.ts` (`VITE_API_BASE`). The prod backend must allow the
 * native origins in `CORS_ORIGINS` (see `cloudbuild.prod.yaml`).
 *
 * `appId` is the ratified bundle id (2026-08-27), tied to the owned domain. It
 * is NOT yet registered on either store, so it can still be changed here (then
 * `npx cap sync` + the `IOS_BUNDLE_ID` repo variable). Once a listing exists it
 * is permanent — register whatever this line says, never a value copied from
 * prose elsewhere.
 */
/**
 * B-GA-19 — native Apple/Google sign-in ships only where its Firebase config does.
 *
 * The FirebaseAuthentication plugin needs the platform's Firebase app file
 * (ios/App/App/GoogleService-Info.plist, android/app/google-services.json). Without it
 * the Android plugin cannot start and the iOS one has no Firebase app, so a binary that
 * bundled the plugin without its file would break sign-in. Both files stay out of git
 * (this repo is public); CI writes them from repo secrets before `cap sync`. When a
 * platform's file is absent, that platform's plugin list leaves the auth plugin out,
 * `nativeSignInAvailable()` reads false and the app keeps its existing web path.
 */
export const NATIVE_AUTH_PLUGIN_PACKAGE = "@capacitor-firebase/authentication";

const appRoot = process.cwd();

/** Every installed Capacitor plugin (a dependency whose package.json has a `capacitor` block). */
export function installedCapacitorPlugins(root: string = appRoot): string[] {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
  return Object.keys(pkg.dependencies ?? {}).filter((name) => {
    const manifest = path.join(root, "node_modules", name, "package.json");
    if (!existsSync(manifest)) return false;
    return Boolean((JSON.parse(readFileSync(manifest, "utf8")) as { capacitor?: unknown }).capacitor);
  });
}

/** The plugins one platform bundles: all of them, minus native auth when its config file is missing. */
export function pluginsFor(plugins: string[], hasFirebaseConfig: boolean): string[] {
  return hasFirebaseConfig ? plugins : plugins.filter((name) => name !== NATIVE_AUTH_PLUGIN_PACKAGE);
}

const plugins = installedCapacitorPlugins();
export const iosHasFirebaseConfig = existsSync(path.join(appRoot, "ios/App/App/GoogleService-Info.plist"));
export const androidHasFirebaseConfig = existsSync(path.join(appRoot, "android/app/google-services.json"));

const config: CapacitorConfig = {
  appId: "com.arborparenting.app",
  appName: "Arbor",
  webDir: "dist",
  backgroundColor: "#eef2efff",
  ios: {
    includePlugins: pluginsFor(plugins, iosHasFirebaseConfig),
    contentInset: "always",
    backgroundColor: "#eef2efff",
  },
  android: {
    includePlugins: pluginsFor(plugins, androidHasFirebaseConfig),
    backgroundColor: "#eef2efff",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: "#eef2efff",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
      splashImmersive: false,
    },
    StatusBar: {
      // Style.Dark = dark icons (light "Soft Daylight" canvas). Must match native.ts StatusBar.setStyle.
      style: "DARK", // dark icons on Arbor's light "Soft Daylight" canvas
      backgroundColor: "#eef2efff",
      overlaysWebView: false,
    },
    // Keyboard resize is configured at runtime in src/lib/native.ts.
    FirebaseAuthentication: {
      // The native sheet returns a credential; the Firebase JS SDK owns the one session
      // (src/lib/nativeSignIn.ts). Only Google and Apple: no other provider SDK is linked.
      skipNativeAuth: true,
      providers: ["google.com", "apple.com"],
    },
  },
  experimental: {
    ios: {
      spm: {
        // Package traits need a 6.1+ manifest; the CI runner's Xcode 26 ships Swift 6.2.
        swiftToolsVersion: "6.1",
        // The iOS plugin links Google Sign-In and the Facebook SDK by default. Arbor offers
        // Google and Apple only, so name the Google trait alone: no Facebook SDK in the
        // binary, and nothing extra to declare in the App Store privacy label.
        packageTraits: { [NATIVE_AUTH_PLUGIN_PACKAGE]: ["Google"] },
      },
    },
  },
};

export default config;
