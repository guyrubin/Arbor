/**
 * B-RESID-02 (absorbed into H26) — product-domain links open the app.
 *
 * iOS universal links read `/.well-known/apple-app-site-association`; Android
 * App Links verify `/.well-known/assetlinks.json`. Firebase Hosting does not
 * deploy dot-directories (`"ignore": ["**\/.*"]`), so firebase.json rewrites
 * both paths to this service, which builds them from config:
 *
 *   APPLE_TEAM_ID             the Apple developer Team ID (10 characters)
 *   ANDROID_APP_CERT_SHA256   the Play app-signing certificate's SHA-256
 *                             fingerprint(s), comma-separated (AA:BB:…)
 *   IOS_BUNDLE_ID / ANDROID_PACKAGE_NAME   default com.arborparenting.app
 *
 * Until a value is set its file answers 404 (an association file with a made-up
 * id would be wrong, not safe). The paths that open the app are the ones the
 * app handles: the root (`/`, hash routes and query links), `/app`, and the
 * keep route `/keep*` (H26 share, H30 voice). Public pages (/privacy, /guides,
 * /support, /api …) stay in the browser.
 */
import { Router, type Request, type Response } from "express";

export interface AppLinksConfig {
  appleTeamId: string | null;
  iosBundleId: string;
  androidPackage: string;
  androidCertSha256: string[];
}

export const APP_LINK_PATHS = ["/", "/app", "/keep", "/keep/*"] as const;
const DEFAULT_APP_ID = "com.arborparenting.app";

const TEAM_ID = /^[A-Z0-9]{10}$/;
const BUNDLE_ID = /^[A-Za-z0-9][A-Za-z0-9.-]{0,154}$/;
const SHA256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** Parse the app-link values (invalid values are dropped, never guessed). */
export function appLinksFromEnv(env: Record<string, string | undefined> = process.env): AppLinksConfig {
  const team = (env.APPLE_TEAM_ID || "").trim().toUpperCase();
  const bundle = (env.IOS_BUNDLE_ID || "").trim();
  const pkg = (env.ANDROID_PACKAGE_NAME || "").trim();
  const certs = (env.ANDROID_APP_CERT_SHA256 || "")
    .split(",")
    .map((v) => v.trim().toUpperCase())
    .filter((v) => SHA256.test(v));
  return {
    appleTeamId: TEAM_ID.test(team) ? team : null,
    iosBundleId: BUNDLE_ID.test(bundle) ? bundle : DEFAULT_APP_ID,
    androidPackage: BUNDLE_ID.test(pkg) ? pkg : DEFAULT_APP_ID,
    androidCertSha256: Array.from(new Set(certs)),
  };
}

/** The apple-app-site-association document, or null until the Team ID is set. */
export function appleAppSiteAssociation(cfg: AppLinksConfig): object | null {
  if (!cfg.appleTeamId) return null;
  const appID = `${cfg.appleTeamId}.${cfg.iosBundleId}`;
  return {
    applinks: {
      details: [
        {
          appIDs: [appID],
          components: [
            { "/": "/", comment: "the app's root: hash routes and query links" },
            { "/": "/app", comment: "the old app address" },
            { "/": "/keep", comment: "H26 share / H30 voice keep" },
            { "/": "/keep/*", comment: "H26 share / H30 voice keep" },
          ],
        },
      ],
    },
  };
}

/** The Digital Asset Links statement list, or null until a fingerprint is set. */
export function assetLinks(cfg: AppLinksConfig): object[] | null {
  if (!cfg.androidCertSha256.length) return null;
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: cfg.androidPackage, sha256_cert_fingerprints: cfg.androidCertSha256 },
    },
  ];
}

export function createAppLinksRouter(cfg: AppLinksConfig = appLinksFromEnv()): Router {
  const router = Router();
  const send = (body: object | null) => (_req: Request, res: Response) => {
    if (!body) { res.status(404).type("text/plain").send("Not configured"); return; }
    // Served as JSON without a redirect (Apple fetches it through its CDN; both
    // platforms refuse redirects). A short cache so a new value lands quickly.
    res.set("Cache-Control", "public, max-age=3600").type("application/json").send(JSON.stringify(body));
  };
  router.get("/.well-known/apple-app-site-association", send(appleAppSiteAssociation(cfg)));
  router.get("/.well-known/assetlinks.json", send(assetLinks(cfg)));
  return router;
}
