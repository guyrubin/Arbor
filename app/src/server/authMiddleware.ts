import type { RequestHandler } from "express";
import { getApps, initializeApp, applicationDefault, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { ArborConfig } from "../config/env.js";

/**
 * Whether API routes must carry a verified Firebase ID token. Defaults to off so
 * local/sandbox development keeps working without credentials; set REQUIRE_AUTH=true
 * (and provide Firebase Admin credentials) to enforce it in dev/stage/prod.
 */
const authRequired = () =>
  ["1", "true", "yes", "on"].includes((process.env.REQUIRE_AUTH || "").toLowerCase());

let adminReady = false;

const ensureAdminApp = (config: ArborConfig) => {
  if (adminReady || getApps().length > 0) {
    adminReady = true;
    return;
  }
  // Prefer explicit service-account creds; otherwise fall back to ADC (Cloud Run, etc.).
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const projectId = config.firebaseProjectId;

  if (clientEmail && privateKey && projectId) {
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  } else {
    initializeApp({ credential: applicationDefault() });
  }
  adminReady = true;
};

/**
 * Express middleware factory. When auth is required it verifies the bearer token and
 * attaches the decoded identity to `req.user`; otherwise it decodes opportunistically
 * (if a token is present) and always calls next().
 */
/**
 * Public API paths that must work for logged-OUT visitors even when REQUIRE_AUTH
 * is on (e.g. the pre-account waitlist capture on the marketing pages). These are
 * still protected by the /api IP rate-limit + per-route validation. Paths are
 * relative to the "/api" mount point.
 */
const PUBLIC_API_PATHS = new Set(["/waitlist"]);

/**
 * B-INF-02: server-to-server job paths. Their caller is Cloud Scheduler with a
 * Google-signed OIDC token (not a Firebase ID token), so this middleware must
 * not try — and fail — to verify it as one. The route itself verifies the
 * token's audience and service account (server/digestJob.createOidcJobVerifier)
 * and answers 401 on anything else, so the path is never open.
 */
export const JOB_API_PATHS = new Set(["/jobs/weekly-digest", "/jobs/phone-alerts"]);

export const createAuthMiddleware = (config: ArborConfig): RequestHandler => {
  // B-RESID-05: production never answers a private route anonymously, even if
  // a deploy drops REQUIRE_AUTH (a --set-env-vars release replaces the list).
  // Local, dev and stage keep the opt-in so the sandbox runs without tokens.
  const required = authRequired() || config.arborEnv === "prod";

  return async (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const isPublic = PUBLIC_API_PATHS.has(req.path);
    if (JOB_API_PATHS.has(req.path) && req.method === "POST") {
      next();
      return;
    }

    if (!token) {
      if (required && !isPublic) {
        res.status(401).json({ error: "Unauthorized", details: "Missing Authorization bearer token." });
        return;
      }
      next();
      return;
    }

    try {
      ensureAdminApp(config);
      const decoded = await getAuth().verifyIdToken(token);
      // B-CAREPRO-11 (N1-07-C1): carry the verified-address claim. Recipient
      // share routes authorize on the email, and an Email/Password token can
      // be minted for any address without proving it — only a verified
      // address may match a grant. Also lets digestOptIn skip its Admin lookup.
      // E-Invite: the signed-in name the token already carries (Google display name), shown to an invitee as "{name} invited you".
      (req as any).user = { uid: decoded.uid, email: decoded.email ?? null, emailVerified: decoded.email_verified === true, ...(typeof decoded.name === "string" && decoded.name.trim() ? { name: decoded.name } : {}) };
      next();
    } catch (err: any) {
      if (required) {
        res.status(401).json({ error: "Unauthorized", details: "Invalid or expired Firebase ID token." });
        return;
      }
      // Non-enforced mode: ignore bad tokens and continue as anonymous.
      next();
    }
  };
};
