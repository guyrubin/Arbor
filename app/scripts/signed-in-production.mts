/**
 * B-RESID-06 — one signed-in production pass after a release
 * (arbor-deploy.yml promote, a NON-blocking step after the describe-voice
 * browser check): empty-account first run, goal save, kept capture, private
 * export and an infant profile, in a real Chromium against
 * https://arborparentingapp.com at the phone and desktop release cells, EN and
 * HE (scripts/signed-in-pass-browser.mjs).
 *
 * Accounts: like scripts/ai-production-smoke.mts, every account is a
 * disposable synthetic one (example.com address, random password) created
 * through the Identity Toolkit REST sign-up with the hosting's public web key,
 * ONE PER CELL so every first run starts from an empty account. It is never
 * comped: the comp lists are named addresses and uids (src/server/entitlements.ts),
 * and the pass asserts /api/entitlement reads the new account's trial
 * (source "trial", status "in_trial", provider never "comp", isAdmin false).
 * The browser then signs in through the app's own LoginScreen e-mail form
 * with that address and password; nothing is injected. Each account is erased
 * through /api/account/delete when its cell ends, and the receipt is asserted.
 * No real family data: the children, words and dates are synthetic.
 *
 * Usage: npx tsx scripts/signed-in-production.mts <deployed-sha> [report.json]
 * (needs Playwright Chromium). Evidence: SIGNED_IN_PASS_EVIDENCE_DIR.
 */
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { runSignedInPass } from "./signed-in-pass-browser.mjs";

const expected = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(expected || "")) throw new Error("Pass the exact deployed commit SHA.");
const origin = "https://arborparentingapp.com";
const BUDGET_MS = 9 * 60_000;
const rows: Array<Record<string, unknown>> = [];
const check = (name: string, ok: boolean, details: Record<string, unknown> = {}) => {
  const row = { at: new Date().toISOString(), name, ok, ...details }; rows.push(row); console.log(JSON.stringify(row));
};
const call = async (token: string, route: string, body?: unknown) => {
  const response = await fetch(`${origin}/api/${route}`, { method: body === undefined ? "GET" : "POST", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000) });
  const text = await response.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { data = { unparsed: text.slice(0, 200) }; }
  return { status: response.status, data };
};
let report: Awaited<ReturnType<typeof runSignedInPass>> | null = null;
/** Every account this run created, so a timed-out run still erases what its cell could not. */
const created: Array<{ uid: string; erased: boolean; erase: () => Promise<Record<string, unknown>> }> = [];
try {
  const health = await call("", "health");
  check("API runs the released commit", health.data?.version === expected, { apiVersion: health.data?.version });
  if (!rows.at(-1)?.ok) throw new Error("Release revision mismatch; no account created.");
  const config = await (await fetch("https://arborprd-westeu.web.app/__/firebase/init.json", { signal: AbortSignal.timeout(20000) })).json();
  if (config.projectId !== "arborprd-westeu" || !config.apiKey) throw new Error("Unexpected Firebase project.");
  const newAccount = async () => {
    const email = `arbor-release-pass-${randomUUID()}@example.com`;
    const password = randomBytes(24).toString("base64url");
    const signup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(config.apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }), signal: AbortSignal.timeout(20000) });
    const account = await signup.json();
    if (!signup.ok || !account.idToken || !account.localId) throw new Error(`Synthetic signup HTTP ${signup.status}`);
    // This token belongs only to the account created here; never accept external identities.
    const idToken: string = account.idToken;
    const uid: string = account.localId;
    const record = { uid, erased: false, erase: async () => {
      const r = await call(idToken, "account/delete", { confirm: "DELETE" });
      if (r.status === 200) record.erased = true;
      return { status: r.status, uid: r.data?.uid, complete: r.data?.complete, authDeleted: r.data?.authDeleted };
    } };
    created.push(record);
    return {
      email, password, uid,
      // Identity Toolkit lookup of this account only: the pass proves the UNVERIFIED sign-up path.
      emailVerified: async () => {
        const lookup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }), signal: AbortSignal.timeout(20000) });
        const data = await lookup.json();
        if (!lookup.ok || !Array.isArray(data.users) || data.users[0]?.localId !== uid) throw new Error(`Synthetic account lookup HTTP ${lookup.status}`);
        return data.users[0].emailVerified === true;
      },
      entitlement: async () => { const r = await call(idToken, "entitlement"); if (r.status !== 200) throw new Error(`/api/entitlement HTTP ${r.status}`); return r.data; },
      erase: record.erase,
    };
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  report = await Promise.race([
    runSignedInPass({ base: origin, newAccount, budgetMs: BUDGET_MS - 30_000 }),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Signed-in pass timed out")), BUDGET_MS); }),
  ]).finally(() => clearTimeout(timer));
  for (const cell of report.cells) check(`Signed-in pass ${cell.viewport}`, cell.result !== "failed", { result: cell.result, steps: cell.steps, erased: cell.erased ?? null });
  check("Phone and desktop, EN and HE ran", ["mobile-en", "desktop-he"].every((id) => report!.cells.some((cell) => cell.viewport === id && cell.result !== "not-run")));
} catch (error) {
  check("Signed-in production pass", false, { error: error instanceof Error ? error.message.slice(0, 400) : "Unknown error" });
} finally {
  for (const account of created.filter((a) => !a.erased)) {
    try {
      const receipt = await account.erase();
      check("Synthetic account erased after the run", receipt.status === 200 && receipt.uid === account.uid && receipt.complete === true && receipt.authDeleted === true, { syntheticUid: account.uid, ...receipt });
    } catch { check("Synthetic account erased after the run", false, { syntheticUid: account.uid, error: "Cleanup failed; inspect the release test identity before retrying." }); }
  }
  check("Every synthetic account erased", created.every((a) => a.erased), { accounts: created.length });
  const out = process.argv[3];
  if (out) fs.mkdirSync(path.dirname(out), { recursive: true });
  if (out) fs.writeFileSync(out, JSON.stringify({ ts: new Date().toISOString(), origin, expectedCommit: expected, syntheticDataOnly: true, rows, pass: report }, null, 2));
}
if (rows.some((row) => !row.ok)) process.exitCode = 1;
// A timed-out browser can hold the event loop; each cell erased its own account.
setTimeout(() => process.exit(process.exitCode ?? 0), 5000).unref();
