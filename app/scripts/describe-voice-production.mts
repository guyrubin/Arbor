/**
 * B-SHELL-40 — the describe conversation's spoken question, in a real
 * Chromium against PRODUCTION, after a release (arbor-deploy.yml promote,
 * a non-blocking step after "Verify production voice and AI").
 *
 * Like scripts/ai-production-smoke.mts it signs up a disposable synthetic
 * account (example.com address, random password), onboards one synthetic
 * child, and erases the account through /api/account/delete in `finally`. In
 * between it runs scripts/describe-voice-browser.mjs with that account's token
 * and nothing intercepted but the fixture page: the voice probe, every
 * /api/describe-child call and the Google voice's MP3 are production, at the
 * phone and desktop release cells, EN and HE. The released commit's door
 * components are bundled from this checkout (the step first proves the API
 * runs this exact commit); the recognizer is synthetic (headless Chromium has
 * no speech service).
 *
 * Usage: npx tsx scripts/describe-voice-production.mts <deployed-sha> [report.json]
 * (needs `npm run build` for dist/assets CSS and Playwright Chromium).
 */
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { runDescribeVoiceCheck } from "./describe-voice-browser.mjs";

const expected = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(expected || "")) throw new Error("Pass the exact deployed commit SHA.");
const origin = "https://arborparentingapp.com";
const BROWSER_BUDGET_MS = 7 * 60_000;
const rows: Array<Record<string, unknown>> = [];
let idToken = "";
let syntheticUid = "";
const childId = `release-smoke-${randomUUID()}`;
const childProfile = { id: childId, name: "Noa", age: 4, strengths: ["building blocks"], challenges: ["leaving the playground"] };
const check = (name: string, ok: boolean, details: Record<string, unknown> = {}) => {
  const row = { name, ok, ...details }; rows.push(row); console.log(JSON.stringify(row));
};
const call = async (route: string, body?: unknown) => {
  const response = await fetch(`${origin}/api/${route}`, { method: body === undefined ? "GET" : "POST", headers: { ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}), "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000) });
  return { status: response.status, data: JSON.parse(await response.text()) };
};
try {
  const health = await call("health");
  check("API runs the released commit", health.data.version === expected, { apiVersion: health.data.version });
  if (!rows.at(-1)?.ok) throw new Error("Release revision mismatch; no account created.");
  const config = await (await fetch("https://arborprd-westeu.web.app/__/firebase/init.json", { signal: AbortSignal.timeout(20000) })).json();
  if (config.projectId !== "arborprd-westeu" || !config.apiKey) throw new Error("Unexpected Firebase project.");
  const signup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(config.apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `arbor-release-smoke-${randomUUID()}@example.com`, password: randomBytes(24).toString("base64url"), returnSecureToken: true }), signal: AbortSignal.timeout(20000) });
  const account = await signup.json();
  if (!signup.ok || !account.idToken || !account.localId) throw new Error(`Synthetic signup HTTP ${signup.status}`);
  idToken = account.idToken; syntheticUid = account.localId;
  const onboard = await call("onboarding/family-child", { childId, childProfile });
  check("Synthetic family onboarding", onboard.status === 200 && onboard.data.userId === syntheticUid, { status: onboard.status });
  if (!rows.at(-1)?.ok) throw new Error("Synthetic onboarding failed.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const report = await Promise.race([
    runDescribeVoiceCheck({ base: origin, token: idToken, liveTts: true, child: childProfile }),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Browser check timed out")), BROWSER_BUDGET_MS); }),
  ]).finally(() => clearTimeout(timer));
  for (const cell of report.cells) check(`Spoken describe question ${cell.viewport}`, cell.result === "passed", cell);
} catch (error) {
  check("Describe voice browser check", false, { error: error instanceof Error ? error.message.slice(0, 400) : "Unknown error" });
} finally {
  if (idToken && syntheticUid) {
    // This token belongs only to the account created by this execution; never accept external identities.
    try {
      const cleanup = await call("account/delete", { confirm: "DELETE" });
      check("Synthetic account and data erased", cleanup.status === 200 && cleanup.data.uid === syntheticUid && cleanup.data.complete === true && cleanup.data.authDeleted === true, { status: cleanup.status, complete: cleanup.data.complete, authDeleted: cleanup.data.authDeleted });
    } catch { check("Synthetic account and data erased", false, { error: "Cleanup failed; inspect the release test identity before retrying." }); }
  }
  const out = process.argv[3];
  if (out) fs.mkdirSync(path.dirname(out), { recursive: true });
  if (out) fs.writeFileSync(out, JSON.stringify({ ts: new Date().toISOString(), origin, expectedCommit: expected, syntheticDataOnly: true, syntheticUid, rows }, null, 2));
}
if (rows.some((row) => !row.ok)) process.exitCode = 1;
// A timed-out browser can hold the event loop; the account is already erased.
setTimeout(() => process.exit(process.exitCode ?? 0), 5000).unref();
