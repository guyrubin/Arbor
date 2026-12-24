import express from "express";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { appLinksFromEnv, appleAppSiteAssociation, assetLinks, createAppLinksRouter } from "./appLinks";

// Synthetic values (not Arbor's real Team ID or signing key).
const SHA = Array.from({ length: 32 }, (_, i) => (i % 16).toString(16).toUpperCase().padStart(2, "0")).join(":");

describe("B-RESID-02 app links", () => {
  it("declares the same Keep boundary on Android as the Apple association", () => {
    const root = path.resolve(__dirname, "../../..");
    const manifest = readFileSync(path.join(root, "app/android/app/src/main/AndroidManifest.xml"), "utf8");
    const verified = manifest.match(/<intent-filter\b[^>]*android:autoVerify="true"[^>]*>[\s\S]*?<\/intent-filter>/g) ?? [];
    expect(verified).toHaveLength(1);
    const [filter] = verified;
    expect(filter).toContain('android:host="arborparentingapp.com"');
    const exact = [...filter.matchAll(/android:path="([^"]+)"/g)].map(m => m[1]);
    const prefixes = [...filter.matchAll(/android:pathPrefix="([^"]+)"/g)].map(m => m[1]);
    const apple = appleAppSiteAssociation(appLinksFromEnv({ APPLE_TEAM_ID: "ABCDE12345" })) as {
      applinks: { details: { components: { "/": string }[] }[] };
    };
    const patterns = apple.applinks.details[0].components.map(c => c["/"]);
    for (const route of ["/", "/app", "/keep", "/keep/", "/keep/voice", "/keep/plan", "/keepsakes", "/keep-private", "/guide", "/privacy"]) {
      const matches = exact.includes(route) || prefixes.some(p => route.startsWith(p));
      const expected = patterns.some(p => p.endsWith("*") ? route.startsWith(p.slice(0, -1)) : route === p);
      expect(matches, route).toBe(expected);
    }
  });

  it("parses only valid values and never guesses one", () => {
    expect(appLinksFromEnv({})).toEqual({ appleTeamId: null, iosBundleId: "com.arborparenting.app", androidPackage: "com.arborparenting.app", androidCertSha256: [] });
    const cfg = appLinksFromEnv({ APPLE_TEAM_ID: "abcde12345", ANDROID_APP_CERT_SHA256: `${SHA.toLowerCase()}, nope` });
    expect(cfg.appleTeamId).toBe("ABCDE12345");
    expect(cfg.androidCertSha256).toEqual([SHA]);
    expect(appLinksFromEnv({ APPLE_TEAM_ID: "short" }).appleTeamId).toBeNull();
  });

  it("the association files name the app and only the paths the app handles", () => {
    const cfg = appLinksFromEnv({ APPLE_TEAM_ID: "ABCDE12345", ANDROID_APP_CERT_SHA256: SHA });
    const aasa = appleAppSiteAssociation(cfg) as { applinks: { details: { appIDs: string[]; components: { "/": string }[] }[] } };
    expect(aasa.applinks.details[0].appIDs).toEqual(["ABCDE12345.com.arborparenting.app"]);
    expect(aasa.applinks.details[0].components.map((c) => c["/"])).toEqual(["/", "/app", "/keep", "/keep/*"]);
    expect(assetLinks(cfg)).toEqual([{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.arborparenting.app", sha256_cert_fingerprints: [SHA] } }]);
  });

  it("serves JSON when set and 404 until then", async () => {
    const app = express();
    app.use(createAppLinksRouter(appLinksFromEnv({ APPLE_TEAM_ID: "ABCDE12345" })));
    const server = app.listen(0);
    try {
      const { port } = server.address() as { port: number };
      const aasa = await fetch(`http://127.0.0.1:${port}/.well-known/apple-app-site-association`);
      expect(aasa.status).toBe(200);
      expect(aasa.headers.get("content-type")).toMatch(/application\/json/);
      expect(((await aasa.json()) as { applinks: unknown }).applinks).toBeTruthy();
      expect((await fetch(`http://127.0.0.1:${port}/.well-known/assetlinks.json`)).status).toBe(404);
    } finally {
      server.close();
    }
  });

  it("hosting rewrites both files to the API service, and the Android filter and AASA agree on the paths", () => {
    const root = path.resolve(__dirname, "../../..");
    const hosting = JSON.parse(readFileSync(path.join(root, "firebase.json"), "utf8")) as { hosting: { rewrites: { source: string; run?: { serviceId: string } }[] } };
    for (const file of ["/.well-known/apple-app-site-association", "/.well-known/assetlinks.json"]) {
      const i = hosting.hosting.rewrites.findIndex((r) => r.source === file);
      expect(i, file).toBeGreaterThanOrEqual(0);
      expect(hosting.hosting.rewrites[i].run?.serviceId).toBe("arbor-api");
      // Before the SPA catch-all.
      expect(i).toBeLessThan(hosting.hosting.rewrites.findIndex((r) => r.source === "**"));
    }
    const manifest = readFileSync(path.join(root, "app/android/app/src/main/AndroidManifest.xml"), "utf8");
    expect(manifest).toMatch(/android:autoVerify="true"/);
    expect(manifest).toContain('android:host="arborparentingapp.com"');
    expect(manifest).toContain('android:path="/"');
    expect(manifest).toContain('android:path="/app"');
    expect(manifest).toContain('android:path="/keep"');
    expect(manifest).toContain('android:pathPrefix="/keep/"');
    expect(manifest).not.toContain('android:pathPrefix="/keep"');
    const entitlements = readFileSync(path.join(root, "app/ios/App/App/App.entitlements"), "utf8");
    expect(entitlements).toContain("applinks:arborparentingapp.com");
  });
});
