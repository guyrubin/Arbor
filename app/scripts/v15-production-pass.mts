/**
 * Arbor 3.0 V15 — slices A and B operated in production after a release.
 *
 * Same account discipline as scripts/signed-in-production.mts: the exact
 * released commit is checked on Hosting and the API first; then, per cell, a
 * disposable synthetic account (example.com address, random password) is made
 * through the Identity Toolkit sign-up with the hosting's public web key, the
 * browser signs in through the app's own LoginScreen e-mail form, and the
 * account is erased through /api/account/delete with its receipt asserted. The
 * child, the record and the routine ticks are synthetic. Not physical-device,
 * clinical or family acceptance.
 *
 *  A · My child › Talking: the record section comes before every help lane;
 *      a new child's area says nothing was recorded; a "Seen it" kept through
 *      the existing owner appears as today's dated record; it opens its source
 *      view; Back returns to the area page with focus on that record.
 *  B · Together › bedtime: started through the existing sheet; today's date and
 *      step 1 sit above the list; Mark done is acknowledged by the server
 *      (receipt), survives a reload; Undo reverses exactly that step.
 *
 * Usage: npx tsx scripts/v15-production-pass.mts <deployed-sha> [report.json]
 */
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";
import { translate } from "../src/lib/i18n";

const expected = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(expected || "")) throw new Error("Pass the exact deployed commit SHA.");
const origin = "https://arborparentingapp.com";
const out = process.env.V15_PASS_EVIDENCE_DIR || "sweeps/v15-production-pass";
fs.mkdirSync(out, { recursive: true });
const WAIT = 30_000;
const rows: Array<Record<string, unknown>> = [];
const check = (name: string, ok: boolean, details: Record<string, unknown> = {}) => {
  const row = { at: new Date().toISOString(), name, ok, ...details }; rows.push(row); console.log(JSON.stringify(row)); return ok;
};
const call = async (token: string, route: string, body?: unknown) => {
  const response = await fetch(`${origin}/api/${route}`, { method: body === undefined ? "GET" : "POST", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000) });
  const text = await response.text();
  let data: any = null; try { data = JSON.parse(text); } catch { data = { unparsed: text.slice(0, 200) }; }
  return { status: response.status, data };
};

const created: Array<{ uid: string; erased: boolean; erase: () => Promise<Record<string, unknown>> }> = [];
const health = await call("", "health");
const stamp = await (await fetch(`${origin}/timestamp.txt`, { cache: "no-store" })).text();
if (!check("Hosting and API run the released commit", health.data?.version === expected && stamp.startsWith(`${expected}-`), { apiVersion: health.data?.version, hostingRevision: stamp.trim() })) {
  throw new Error("Release revision mismatch; no account created.");
}
const config = await (await fetch("https://arborprd-westeu.web.app/__/firebase/init.json", { signal: AbortSignal.timeout(20000) })).json();
if (config.projectId !== "arborprd-westeu" || !config.apiKey) throw new Error("Unexpected Firebase project.");

async function newAccount() {
  const email = `arbor-release-pass-${randomUUID()}@example.com`;
  const password = randomBytes(24).toString("base64url");
  const signup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(config.apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }), signal: AbortSignal.timeout(20000) });
  const account = await signup.json();
  if (!signup.ok || !account.idToken || !account.localId) throw new Error(`Synthetic signup HTTP ${signup.status}`);
  const idToken: string = account.idToken; const uid: string = account.localId;
  const record = { uid, erased: false, erase: async () => {
    const r = await call(idToken, "account/delete", { confirm: "DELETE" });
    if (r.status === 200) record.erased = true;
    return { status: r.status, uid: r.data?.uid, complete: r.data?.complete, authDeleted: r.data?.authDeleted };
  } };
  created.push(record);
  return { email, password, uid, erase: record.erase };
}

/** The app's tap-path first run (as scripts/signed-in-pass-browser.mjs): one topic, a name, a birthday. */
async function firstRun(page: Page, child: string) {
  const about = page.getByTestId("onboarding-about");
  await about.waitFor({ timeout: WAIT });
  const now = new Date();
  await about.locator('[data-topic="words"]').click();
  await about.locator("input").first().fill(child);
  await page.getByTestId("onboarding-birth-month").selectOption(String(now.getMonth() + 1).padStart(2, "0"));
  await page.getByTestId("onboarding-birth-year").fill(String(now.getFullYear() - 3));
  await page.getByTestId("onboarding-consent").check();
  await about.locator(".first-run-primary").click();
  for (const id of ["onboarding-answer", "onboarding-notice"]) {
    await page.getByTestId(id).waitFor({ timeout: WAIT });
    await page.waitForFunction((tid) => !(document.querySelector(`[data-testid="${tid}"] .first-run-primary`) as HTMLButtonElement | null)?.disabled, id, { timeout: WAIT });
    await page.getByTestId(id).locator(".first-run-primary").click();
  }
  await page.locator('[data-testid="account-menu-trigger"]:visible').first().waitFor({ timeout: WAIT });
}

const CELLS = ["mobile-en", "desktop-he"].map((id) => DEVICE_VIEWPORTS.find((v: { id: string }) => v.id === id)!);
const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage", "--disable-gpu"] });
try {
  for (const viewport of CELLS) {
    const lang: "en" | "he" = viewport.lang === "he" ? "he" : "en";
    const t = (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
    const cell = viewport.id;
    const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, locale: lang === "he" ? "he-IL" : "en-US", hasTouch: viewport.w < 1024 });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message.slice(0, 300)));
    await page.addInitScript((ui) => { try { localStorage.setItem("arbor.uiLang", ui); localStorage.setItem("arbor.aiLang", ui); } catch { /* blocked */ } }, lang);
    const shot = (name: string) => page.screenshot({ path: path.join(out, `${cell}-${name}.png`) }).catch(() => {});
    const go = (hash: string) => page.goto(`${origin}/${hash}`, { waitUntil: "domcontentloaded" });
    const step = async (name: string, fn: () => Promise<Record<string, unknown> | void>) => {
      try { const d = (await fn()) || {}; await shot(name); return check(`${cell} · ${name}`, true, d); }
      catch (error) { await page.screenshot({ path: path.join(out, `${cell}-${name}-failed.png`), fullPage: true }).catch(() => {}); check(`${cell} · ${name}`, false, { url: page.url(), error: error instanceof Error ? error.message.slice(0, 500) : String(error), pageErrors }); throw error; }
    };
    let account: Awaited<ReturnType<typeof newAccount>> | null = null;
    try {
      account = await newAccount();
      await step("sign-in and first run", async () => {
        await go("");
        await page.getByRole("button", { name: t("auth.continueEmail"), exact: true }).click({ timeout: WAIT });
        await page.locator('input[name="email"]').fill(account!.email);
        await page.locator('input[name="password"]').fill(account!.password);
        await page.getByTestId("login-email-submit").click();
        await firstRun(page, lang === "he" ? "נועה" : "Noa");
        return { via: "LoginScreen e-mail form", uid: account!.uid };
      });

      // ── A · record first
      await step("A · area record before the help (empty)", async () => {
        await go("#/development?view=area&area=talking");
        const record = page.getByTestId("area-record");
        await record.waitFor({ timeout: WAIT });
        const order = await page.evaluate(() => [...document.querySelectorAll('[data-testid="area-page"] [data-lane]')].map((e) => e.getAttribute("data-lane")));
        if (order[0] !== "record") throw new Error(`record is not first: ${order.join(",")}`);
        const items = await page.getByTestId("area-record-item").count();
        const empty = await page.getByTestId("area-record-empty").count();
        if (items === 0 && empty !== 1) throw new Error("no records and no empty line");
        return { order, items, emptyLine: empty === 1 };
      });
      await step("A · keep one through the existing owner, see it dated today", async () => {
        const before = await page.getByTestId("area-record-item").count();
        const seen = page.locator('[data-lane="notice"] .ar-seen').first();
        await seen.scrollIntoViewIfNeeded();
        await seen.click();
        await page.waitForFunction((n) => document.querySelectorAll('[data-testid="area-record-item"]').length > n, before, { timeout: WAIT });
        const first = page.getByTestId("area-record-item").first();
        const when = await first.locator("time").getAttribute("datetime");
        if (!when || new Date(when).toDateString() !== new Date().toDateString()) throw new Error(`newest record not dated today: ${when}`);
        return { records: await page.getByTestId("area-record-item").count(), newest: when };
      });
      await step("A · open the record, Back returns to it", async () => {
        const first = page.getByTestId("area-record-item").first();
        const leaf = await first.getAttribute("data-leaf");
        await first.click();
        await page.getByTestId("leaf-source").waitFor({ timeout: WAIT });
        if (!page.url().includes("from=area")) throw new Error(`record opened without its return: ${page.url()}`);
        await page.locator('[data-testid="leaf-back"]:visible').first().click();
        await page.getByTestId("area-record").waitFor({ timeout: WAIT });
        await page.waitForFunction((id) => document.activeElement?.getAttribute("data-leaf") === id, leaf, { timeout: WAIT });
        return { leaf, back: page.url() };
      });

      // ── B · current step first
      await step("B · start bedtime through the existing sheet", async () => {
        await go("#/practice?routine=bedtime");
        const sheet = page.getByTestId("together-routine-sheet");
        await sheet.waitFor({ timeout: WAIT });
        const start = page.getByTestId("together-routine-start");
        if (await start.count()) await start.click();
        await page.getByTestId("routine-run-current").waitFor({ timeout: WAIT });
      });
      await step("B · today's date and step 1 above the list", async () => {
        const day = await page.getByTestId("routine-run-current-day").innerText();
        const cur = await page.getByTestId("routine-run-current-done").boundingBox();
        const row = await page.getByTestId("routine-run-step-0").boundingBox();
        if (!cur || !row || !(cur.y < row.y)) throw new Error("current control is not above the list");
        if (cur.height < 44) throw new Error(`current control ${cur.height}px`);
        if (!day.includes(lang === "he" ? "היום" : "Today")) throw new Error(`day line: ${day}`);
        return { day, step: await page.getByTestId("routine-run-current-text").innerText() };
      });
      await step("B · Mark done is acknowledged and survives a reload", async () => {
        const text = await page.getByTestId("routine-run-current-text").innerText();
        await page.getByTestId("routine-run-current-done").click();
        await page.getByTestId("routine-run-saved").waitFor({ timeout: WAIT });
        if ((await page.getByTestId("routine-run-step-0").getAttribute("aria-checked")) !== "true") throw new Error("step 1 not ticked");
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.getByTestId("routine-run-current").waitFor({ timeout: WAIT });
        await page.waitForFunction(() => document.querySelector('[data-testid="routine-run-step-0"]')?.getAttribute("aria-checked") === "true", null, { timeout: WAIT });
        const now = await page.getByTestId("routine-run-current-text").innerText();
        if (now === text) throw new Error("current step did not move on after the stored tick");
        return { ticked: text, nowCurrent: now };
      });
      await step("B · Undo reverses exactly that step", async () => {
        const text = await page.getByTestId("routine-run-current-text").innerText();
        await page.getByTestId("routine-run-current-done").click();
        await page.getByTestId("routine-run-saved").waitFor({ timeout: WAIT });
        await page.getByTestId("routine-run-undo").click();
        await page.waitForFunction(() => document.querySelector('[data-testid="routine-run-step-1"]')?.getAttribute("aria-checked") === "false", null, { timeout: WAIT });
        await page.getByTestId("routine-run-saved").waitFor({ timeout: WAIT });
        if ((await page.getByTestId("routine-run-step-0").getAttribute("aria-checked")) !== "true") throw new Error("Undo touched another step");
        if ((await page.getByTestId("routine-run-current-text").innerText()) !== text) throw new Error("Undo did not restore the current step");
        return { restored: text };
      });
      check(`${cell} · no page errors`, pageErrors.length === 0, { pageErrors });
    } catch { /* recorded by step() */ } finally {
      if (account) {
        const receipt = await account.erase().catch((e) => ({ error: String(e) }));
        check(`${cell} · synthetic account erased`, (receipt as any).status === 200 && (receipt as any).complete === true && (receipt as any).authDeleted === true, { syntheticUid: account.uid, ...receipt });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  for (const a of created.filter((x) => !x.erased)) await a.erase().catch(() => undefined);
  check("Every synthetic account erased", created.every((a) => a.erased), { accounts: created.length });
  const report = process.argv[3];
  if (report) { fs.mkdirSync(path.dirname(report), { recursive: true }); fs.writeFileSync(report, JSON.stringify({ ts: new Date().toISOString(), origin, expectedCommit: expected, syntheticDataOnly: true, rows }, null, 2)); }
}
if (rows.some((r) => !r.ok)) process.exitCode = 1;
setTimeout(() => process.exit(process.exitCode ?? 0), 3000).unref();
