/**
 * Compile check only. Check the same Vite production-mode environment as the
 * bundle, including local env files. Nothing here contacts a backend.
 */
import { loadEnv } from "vite";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const config = loadEnv("production", process.cwd(), "VITE_");
assert.ok(config.VITE_API_BASE === "https://arbor-offline.invalid", "Use the offline compile origin");
assert.ok(!Object.entries(config).some(([k, v]) => /^VITE_(FIREBASE_|RC_API_KEY_)/.test(k) && v),
  "The unsigned check requires Firebase and billing disabled");
assert.ok(!existsSync("ios/App/App/GoogleService-Info.plist"), "Unexpected native Firebase configuration");
console.log("Compile environment checked. API uses the reserved .invalid domain. No Firebase or billing configuration.");
