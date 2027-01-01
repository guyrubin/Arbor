/**
 * B-RESID-06 — one signed-in pass over the parent journeys a new family meets,
 * in a real Chromium, through the shipped app at the release phone and desktop
 * cells (scripts/capture/release-config.mjs), EN and HE. Per cell:
 *  0. sign-in: the app's own LoginScreen, "Continue with email", the
 *     (unverified, as every fresh e-mail sign-up is until its link is clicked)
 *     disposable account's address and password (production only);
 *  1. empty-account first run: the fresh account lands on onboarding step 1
 *     (no app shell, no child, empty name field), the three steps are
 *     completed, and after a reload the one new child is the app's child;
 *  2. goal save: "What we're working on" on My child, one goal chosen and
 *     confirmed, and the same goal is shown again after a reload;
 *  3. kept capture: a typed moment kept as "by herself" from the Journal's
 *     capture, the save receipt, and the moment in the Kept reader after a reload;
 *  4. private export: Your data → export the child; the downloaded JSON names
 *     that child and holds the kept moment, and no other child id or name;
 *  5. infant profile: a second synthetic child aged 0 years 7 months through
 *     "Add a child"; after a reload My child shows that child, its age in
 *     months, and no verdict token (scripts/capture/verdict-tokens.mjs);
 *  plus the account's own entitlement as the app read it (/api/entitlement):
 *  never a comp (provider "comp" / source "env") and never the admin.
 *
 * Every row is timestamped; every step leaves a screenshot; a failed step
 * leaves `<cell>-failed.png` and `<cell>-diagnostics.json` (the failing step,
 * the app's /api statuses, console errors and page errors).
 *
 * Two modes:
 *  - Production (`runSignedInPass({ base, newAccount })`, from
 *    scripts/signed-in-production.mts): every cell gets its OWN disposable
 *    synthetic account (an empty account per first run), signed in through
 *    the UI, erased when the cell ends; nothing is intercepted.
 *  - Local (`--serve`): the Vite dev server with MODEL_PROVIDER=mock and no
 *    Firebase config, so the app runs as the sandbox parent. There is no
 *    login screen and no empty account there (the sandbox always holds the
 *    demo child), so step 0 is recorded as not applicable and step 1 enters
 *    through the existing DEV onboarding preview (`?onboarding=1`, tree-shaken
 *    out of production builds). Every other selector, action and assertion is
 *    the production one. This rehearses the pass; only production proves it.
 *
 * Run (local): node scripts/signed-in-pass-browser.mjs --serve   (PORT 4881)
 * Evidence: SIGNED_IN_PASS_EVIDENCE_DIR (default sweeps/signed-in-pass, git-ignored).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { normalTrip } from './normal-trip.mjs';
import { RELEASE_VIEWPORTS } from './capture/release-config.mjs';
import { verdictTextTokens } from './capture/verdict-tokens.mjs';

const WAIT_MS = 30_000;
/** Phone and desktop first, one in each language: the minimum pass if time runs out. */
export const PASS_ORDER = Object.freeze(['mobile-en', 'desktop-he', 'mobile-he', 'desktop-en']);
/** A cell needs about this long on production; a cell that cannot finish inside the budget is not started. */
export const CELL_RESERVE_MS = 150_000;

/** Synthetic family only: no real names, dates or words. */
export const PASS_FAMILY = Object.freeze({
  en: { child: 'Noa', infant: 'Lior', language: 'English', moment: 'Noa stacked four cups into a tower by herself and laughed.' },
  he: { child: 'נועה', infant: 'ליאור', language: 'Hebrew', moment: 'נועה בנתה לבד מגדל מארבע כוסות וצחקה.' },
});
export const INFANT_AGE = Object.freeze({ years: 0, months: 7 });

/** Every child id the export carries (any `childId` / `profile.id` field), deduplicated. */
export function exportChildIds(payload) {
  const ids = new Set();
  if (payload?.profile?.id) ids.add(String(payload.profile.id));
  const walk = (node) => {
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'childId' && typeof value === 'string' && value) ids.add(value);
      else walk(value);
    }
  };
  walk(payload);
  return [...ids];
}

/**
 * The private export holds the one child and the kept moment, and nothing of
 * any other child: returns the failed reasons ([] = valid).
 */
export function privateExportProblems(payload, { childId, childName, moment, otherNames = [], otherIds = [], exclusive = false }) {
  const problems = [];
  if (!payload || typeof payload !== 'object') return ['not a JSON object'];
  if (payload.profile?.id !== childId) problems.push(`profile.id ${JSON.stringify(payload.profile?.id)} is not the synthetic child`);
  if (payload.profile?.name !== childName) problems.push('profile.name is not the synthetic child');
  const logs = Array.isArray(payload.collections?.behaviorLogs) ? payload.collections.behaviorLogs : [];
  const kept = logs.filter((row) => row?.trigger === moment);
  if (kept.length !== 1) problems.push(`the kept moment appears ${kept.length} times in behaviorLogs`);
  else if (kept[0].kept !== 'by_herself') problems.push(`the kept moment is kept as ${JSON.stringify(kept[0].kept)}`);
  // A new account holds nothing but what this pass wrote (the local sandbox seeds demo rows per child).
  if (exclusive && logs.length !== 1) problems.push(`behaviorLogs holds ${logs.length} rows, not only the kept moment`);
  if (exclusive && payload.exportReceipt?.serverData !== 'included') problems.push('the server ledger is not in the export');
  const foreign = exportChildIds(payload).filter((id) => id !== childId);
  if (foreign.length) problems.push(`other child ids: ${foreign.join(', ')}`);
  const text = JSON.stringify(payload);
  for (const id of otherIds) if (id && text.includes(id)) problems.push(`another child's id ${id} appears`);
  for (const name of otherNames) if (name && name !== childName && new RegExp(`(^|[^\\p{L}])${name}([^\\p{L}]|$)`, 'u').test(text)) problems.push(`another child's name ${name} appears`);
  if (!payload.exportReceipt || !['complete', 'incomplete'].includes(payload.exportReceipt.status)) problems.push('no export receipt');
  return problems;
}

/** Never a comp and never the admin (src/server/entitlements.ts resolveEntitlement). */
export function entitlementProblems(entitlement, { production }) {
  if (!entitlement || typeof entitlement !== 'object') return ['no entitlement answer'];
  const problems = [];
  if (entitlement.provider === 'comp') problems.push('provider is comp');
  if (entitlement.source === 'env') problems.push('source is env (a comp list)');
  if (entitlement.isAdmin !== false) problems.push('isAdmin is not false');
  // A new production account is in its 14-day trial (BD-53): Plus, source trial, nothing paid.
  if (production && !(entitlement.source === 'trial' && entitlement.status === 'in_trial' && entitlement.enforced === true)) problems.push(`not a new account's trial: ${JSON.stringify({ plan: entitlement.plan, source: entitlement.source, status: entitlement.status, enforced: entitlement.enforced })}`);
  return problems;
}

/** Visible own-text strings of the main region (each element's direct text). */
const ownTexts = () => {
  const root = document.querySelector('#main') || document.body;
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('[aria-hidden="true"], [inert], script, style')) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    if (/material (symbols|icons)/i.test(style.fontFamily)) continue;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
    if (text && el.getClientRects().length) out.push(text);
  }
  return { texts: out, progressBars: root.querySelectorAll('[role="progressbar"], progress').length };
};

/**
 * The milestones the page puts forward (Arbor suggests + What to notice next,
 * components/companion/NoticeNext `data-milestone`) with their catalogue ages.
 * An infant's page is age-appropriate when it puts forward at least one and
 * every one is from the first year.
 */
export function suggestedMilestones(ids, catalogue) {
  const ages = new Map(catalogue.map((m) => [m.id, m.ageMonths]));
  return [...new Set(ids)].map((id) => ({ id, ageMonths: ages.has(id) ? ages.get(id) : null }));
}
export const INFANT_MILESTONE_CEILING_MONTHS = 12;

async function milestoneCatalogue() {
  const { tsImport } = await import('tsx/esm/api');
  const { ALL_MILESTONES } = await tsImport(new URL('../src/lib/milestoneData.ts', import.meta.url).href, import.meta.url);
  return ALL_MILESTONES.map((m) => ({ id: m.id, ageMonths: typeof m.ageMonths === 'number' ? m.ageMonths : null }));
}

async function strings(lang) {
  const { tsImport } = await import('tsx/esm/api');
  const { translate } = await tsImport(new URL('../src/lib/i18n.ts', import.meta.url).href, import.meta.url);
  return (key, vars) => translate(lang, key, vars);
}

/**
 * Runs the cells in PASS_ORDER; returns { result, cells, rows }. Never throws
 * for a cell failure: a failed cell is recorded and the next cell runs.
 * `newAccount()` (production) returns { email, password, uid, entitlement(), erase() };
 * without it the run is the local sandbox rehearsal.
 */
export async function runSignedInPass({ base, newAccount = null, out = process.env.SIGNED_IN_PASS_EVIDENCE_DIR || 'sweeps/signed-in-pass', viewports = RELEASE_VIEWPORTS, budgetMs = 9 * 60_000, log = (row) => console.log(JSON.stringify(row)) }) {
  const production = !!newAccount;
  const started = Date.now();
  await fs.mkdir(out, { recursive: true });
  const origin = new URL(base).origin;
  const ordered = PASS_ORDER.map((id) => viewports.find((v) => v.id === id)).filter(Boolean);
  const rows = [];
  const cells = [];
  const record = (row) => { const full = { at: new Date().toISOString(), ...row }; rows.push(full); log(full); return full; };
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}), args: ['--disable-dev-shm-usage', '--disable-gpu'] });
  try {
    for (const viewport of ordered) {
      const lang = viewport.lang;
      const family = PASS_FAMILY[lang];
      const cell = { viewport: viewport.id, w: viewport.w, h: viewport.h, lang, mode: production ? 'production' : 'local-sandbox', steps: {} };
      cells.push(cell);
      if (Date.now() - started + CELL_RESERVE_MS > budgetMs) {
        cell.result = 'not-run';
        record({ cell: viewport.id, step: 'cell', ok: true, notRun: `time budget (${Math.round(budgetMs / 1000)} s) would be exceeded` });
        continue;
      }
      const t = await strings(lang);
      let account = null;
      const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, locale: lang === 'he' ? 'he-IL' : 'en-US', hasTouch: viewport.w < 1024, acceptDownloads: true });
      const page = await context.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      const api = [];
      /** Firestore writes and listens (host, RPC name, status): tells a lost commit from a stale read. */
      const firestore = [];
      let appEntitlement = null;
      page.on('pageerror', (error) => pageErrors.push(error.message.slice(0, 300)));
      page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 300)); });
      page.on('response', async (response) => {
        const url = new URL(response.url());
        if (url.hostname === 'firestore.googleapis.com') { firestore.push({ rpc: url.pathname.split('/').pop(), method: response.request().method(), status: response.status() }); return; }
        if (url.origin !== origin || !url.pathname.startsWith('/api/')) return;
        api.push({ path: url.pathname.replace(/\/[^/]*child[^/]*$/i, '/:childId'), method: response.request().method(), status: response.status() });
        if (url.pathname === '/api/entitlement' && response.ok()) { try { appEntitlement = await response.json(); } catch { /* unreadable */ } }
      });
      page.on('requestfailed', (request) => {
        const url = new URL(request.url());
        if (url.origin === origin && url.pathname.startsWith('/api/')) api.push({ path: url.pathname, method: request.method(), failure: request.failure()?.errorText || 'failed' });
      });
      await page.addInitScript((uiLang) => { try { localStorage.setItem('arbor.uiLang', uiLang); localStorage.setItem('arbor.aiLang', uiLang); } catch { /* storage blocked */ } }, lang);
      const shot = (name) => page.screenshot({ path: path.join(out, `${viewport.id}-${name}.png`) }).catch(() => {});
      const byId = (id) => page.getByTestId(id);
      /** The visible one of a test id (the account chip is in the sidebar AND the phone strip). */
      const visibleId = (id) => page.locator(`[data-testid="${id}"]:visible`).first();
      const step = async (name, fn) => {
        const t0 = Date.now();
        try {
          const details = (await fn()) || {};
          await shot(name);
          cell.steps[name] = 'passed';
          record({ cell: viewport.id, step: name, ok: true, ms: Date.now() - t0, ...details });
        } catch (error) {
          cell.steps[name] = 'failed';
          await page.screenshot({ path: path.join(out, `${viewport.id}-failed.png`), fullPage: true }).catch(() => {});
          // The shell scrolls inside a fixed frame, so a full-page shot shows only the top: also shoot the plan card.
          const plan = page.locator('[data-module="play-daily-plan"]').first();
          if (await plan.count().catch(() => 0)) { await plan.scrollIntoViewIfNeeded().catch(() => {}); await plan.screenshot({ path: path.join(out, `${viewport.id}-failed-plan.png`) }).catch(() => {}); }
          const dom = await page.evaluate(() => {
            const has = (selector) => !!document.querySelector(selector);
            return { dailyPlan: has('[data-module="play-daily-plan"]'), goalLine: has('[data-testid="daily-play-goals-edit"]'), setFocusDoor: has('[data-testid="plan-set-focus-optional"]'),
              goalDialog: has('[role="dialog"] [data-testid^="goal-"]'), statusLines: [...document.querySelectorAll('[role="status"]')].map((el) => (el.textContent || '').trim().slice(0, 120)).filter(Boolean).slice(0, 4), offlineStrip: document.querySelector('[data-offline-strip]')?.getAttribute('data-offline-strip') ?? null, online: navigator.onLine };
          }).catch(() => null);
          const diagnostics = { dom, firestore: firestore.slice(-40), cell: viewport.id, step: name, url: page.url(), error: error instanceof Error ? error.message.slice(0, 600) : String(error), api: api.slice(-30), apiErrors: api.filter((r) => r.failure || r.status >= 400), consoleErrors: consoleErrors.slice(-20), pageErrors };
          await fs.writeFile(path.join(out, `${viewport.id}-diagnostics.json`), JSON.stringify(diagnostics, null, 2)).catch(() => {});
          record({ ok: false, ms: Date.now() - t0, ...diagnostics, api: undefined });
          throw error;
        }
      };
      const go = async (hash) => { await page.goto(`${origin}/${hash}`, { waitUntil: 'domcontentloaded' }); };
      const shellReady = () => visibleId('account-menu-trigger').waitFor({ timeout: WAIT_MS });
      const activeChildId = () => page.evaluate(() => localStorage.getItem('arbor.activeChildId'));
      let childId = null;
      let infantId = null;
      try {
        // 0. Sign in through the app's own e-mail form.
        if (production) {
          account = await newAccount();
          cell.uid = account.uid;
          await step('sign-in', async () => {
            await go('');
            await page.getByRole('button', { name: t('auth.continueEmail'), exact: true }).click({ timeout: WAIT_MS });
            await page.locator('input[name="email"]').fill(account.email);
            await page.locator('input[name="password"]').fill(account.password);
            const submit = byId('login-email-submit');
            if ((await submit.innerText()).trim() !== t('auth.signIn')) throw new Error(`the e-mail form is not in sign-in mode: ${await submit.innerText()}`);
            await submit.click();
            await byId('onboarding-about').waitFor({ timeout: WAIT_MS });
            // A fresh e-mail sign-up is unverified until its link is clicked; it must reach
            // onboarding as it is (the co-parent discovery read refusing it is "no invitation").
            const emailVerified = account.emailVerified ? await account.emailVerified() : null;
            if (emailVerified === true) throw new Error('the disposable account is verified; the pass must prove the unverified path');
            const invitations = api.filter((r) => r.path === '/api/co-parent/invitations').map((r) => r.status ?? r.failure);
            return { via: 'LoginScreen e-mail form', uid: account.uid, emailVerified, coParentDiscovery: invitations };
          });
        } else {
          record({ cell: viewport.id, step: 'sign-in', ok: true, notApplicable: 'local sandbox: no Firebase config, no login screen' });
          cell.steps['sign-in'] = 'not-applicable';
          await go('?onboarding=1#/overview');
        }

        // 1. Empty-account first run → one child, kept across a reload.
        await step('first-run', async () => {
          const about = byId('onboarding-about');
          await about.waitFor({ timeout: WAIT_MS });
          const empty = { shell: await page.locator('[data-testid="account-menu-trigger"]').count(), name: await about.locator('input').first().inputValue(), step: await page.locator('.first-run-progress').getAttribute('aria-valuenow'), dir: await page.locator('main.first-run').getAttribute('dir') };
          if (empty.shell !== 0 || empty.name !== '' || empty.step !== '1') throw new Error(`not an empty first run: ${JSON.stringify(empty)}`);
          if (empty.dir !== (lang === 'he' ? 'rtl' : 'ltr')) throw new Error(`onboarding direction ${empty.dir}`);
          const now = new Date();
          // Arbor 2.0 H11: the tap path — one topic, a first name, a birthday —
          // then the first answer and the three things to notice.
          await about.locator('[data-topic="words"]').click();
          await about.locator('input').first().fill(family.child);
          await byId('onboarding-birth-month').selectOption(String(now.getMonth() + 1).padStart(2, '0'));
          await byId('onboarding-birth-year').fill(String(now.getFullYear() - 3));
          // Languages arrive prefilled from the screen's language; Change opens the chips.
          if (await byId('onboarding-languages-change').count()) await byId('onboarding-languages-change').click();
          // JOURNEY-12: the tap path defers languages to the notice step; the talk path still shows them here.
          const language = about.locator(`[data-language="${family.language}"]`);
          if (await language.count() && await language.getAttribute('aria-pressed') !== 'true') await language.click();
          await byId('onboarding-consent').check();
          await about.locator('.first-run-primary').click();
          const answer = byId('onboarding-answer');
          await answer.waitFor({ timeout: WAIT_MS });
          await page.waitForFunction(() => !document.querySelector('[data-testid="onboarding-answer"] .first-run-primary')?.disabled, null, { timeout: WAIT_MS });
          await answer.locator('.first-run-primary').click();
          const notice = byId('onboarding-notice');
          await notice.waitFor({ timeout: WAIT_MS });
          await page.waitForFunction(() => !document.querySelector('[data-testid="onboarding-notice"] .first-run-primary')?.disabled, null, { timeout: WAIT_MS });
          await notice.locator('.first-run-primary').click();
          if (production) await shellReady();
          else { await page.waitForFunction((name) => JSON.parse(localStorage.getItem('arbor.children') ?? '[]').some((c) => c.name === name && c.onboardingComplete === true), family.child, { timeout: WAIT_MS }); await go('#/overview'); }
          await shellReady();
          await page.reload({ waitUntil: 'domcontentloaded' });
          await shellReady();
          childId = await activeChildId();
          if (!childId) throw new Error('no active child after the first run');
          if (await byId('onboarding-about').count()) throw new Error('onboarding shown again after a reload');
          const chip = (await visibleId('account-menu-trigger').innerText()).replace(/\s+/g, ' ');
          if (!chip.includes(family.child)) throw new Error(`the account chip does not name the new child: ${chip}`);
          return { emptyAccount: empty, childId };
        });

        // The entitlement as the app read it for this account (and, in production, the account's own read).
        await step('not-comped', async () => {
          const own = account ? await account.entitlement() : null;
          const seen = appEntitlement ?? own;
          if (!seen) throw new Error('the app never read /api/entitlement');
          const problems = [...entitlementProblems(seen, { production }), ...(own ? entitlementProblems(own, { production }) : [])];
          if (problems.length) throw new Error(problems.join('; '));
          const pick = (e) => e && { plan: e.plan, source: e.source, status: e.status, provider: e.provider, enforced: e.enforced, isAdmin: e.isAdmin, cohort: e.cohort, trialEndsAt: e.trialEndsAt, accessEnded: e.accessEnded };
          return { app: pick(appEntitlement), account: pick(own) };
        });

        // 2. Goal save → the same goal after a reload.
        let goalText = '';
        await step('goal-save', async () => {
          // Arbor 2.0 H15 (2 Dec): the goal left the portrait; it is set from Daily Play — its focus
          // line once a goal exists or with no plan, else the plan card's "Choose what you're working on".
          // TOGETHER-01: the goal line and the plan card live in today's game sheet, which this address opens.
          await go('#/daily-play?play=today');
          const door = page.locator('[data-testid="daily-play-goals-edit"], [data-testid="plan-set-focus-optional"]').first();
          await door.waitFor({ timeout: WAIT_MS });
          await door.click();
          const choice = byId('goal-choice-separation-settling');
          await choice.waitFor({ timeout: WAIT_MS });
          goalText = (await choice.innerText()).split('\n').map((s) => s.trim()).filter(Boolean).pop();
          await choice.click();
          await byId('goal-confirm').waitFor({ timeout: WAIT_MS });
          await byId('goal-save').click();
          await byId('goal-confirm').waitFor({ state: 'detached', timeout: WAIT_MS });
          await page.locator('[role="dialog"]:has([data-testid="goal-current"], [data-testid^="goal-choice-"])').waitFor({ state: 'detached', timeout: WAIT_MS });
          // The focus line renders the goal only after the server acknowledged the save (saveChildGoal resolves
          // after its transaction): wait for it, so the reload below tests the stored goal, not an in-flight write.
          await page.waitForFunction(() => document.querySelectorAll('[data-testid="daily-play-goals-edit"] bdi').length === 1, null, { timeout: WAIT_MS });
          await page.reload({ waitUntil: 'domcontentloaded' });
          await byId('daily-play-goals-edit').waitFor({ timeout: WAIT_MS });
          await page.waitForFunction(() => document.querySelectorAll('[data-testid="daily-play-goals-edit"] bdi').length === 1, null, { timeout: WAIT_MS });
          const shown = (await byId('daily-play-goals-edit').locator('bdi').innerText()).trim();
          if (!goalText.includes(shown) || !shown) throw new Error(`after a reload the goal reads ${JSON.stringify(shown)}, chosen ${JSON.stringify(goalText)}`);
          return { goal: 'separation-settling', shown };
        });

        // 3. Kept capture → in the Kept reader after a reload.
        await step('kept-capture', async () => {
          await go('#/journal');
          const tile = page.locator('[data-capture-tile="text"]:visible').first();
          await tile.waitFor({ timeout: WAIT_MS });
          await tile.click();
          const form = byId('quicklog-moment-form');
          await form.waitFor({ timeout: WAIT_MS });
          await page.locator('#quick-log-moment').fill(family.moment);
          await byId('quicklog-keep-as').locator('[data-kept-kind="by_herself"]').click();
          if (await byId('quicklog-keep-as').locator('[data-kept-kind="by_herself"]').getAttribute('aria-pressed') !== 'true') throw new Error('"by herself" is not selected');
          await form.locator('button[type="submit"]').click();
          await byId('quicklog-reply').waitFor({ timeout: WAIT_MS });
          const receipt = (await byId('quicklog-reply').innerText()).replace(/\s+/g, ' ');
          await byId('quicklog-reply-done').click();
          await byId('quicklog-reply').waitFor({ state: 'detached', timeout: WAIT_MS });
          await page.reload({ waitUntil: 'domcontentloaded' });
          await go('#/timeline?kind=kept&reader=book');
          await byId('kept-reader').waitFor({ timeout: WAIT_MS });
          const item = byId('kept-reader').locator('[data-testid="kept-item"]').filter({ hasText: family.moment });
          await item.first().waitFor({ timeout: WAIT_MS });
          if (await item.count() !== 1) throw new Error(`the kept moment shows ${await item.count()} times`);
          await item.first().scrollIntoViewIfNeeded();
          return { receipt: receipt.slice(0, 160), keptItems: await byId('kept-reader').locator('[data-testid="kept-item"]').count() };
        });

        // 4. Private export → the one child and the kept moment, nothing else.
        await step('private-export', async () => {
          await go('#/overview');
          await shellReady();
          await visibleId('account-menu-trigger').click();
          await visibleId('account-menu-data').click();
          await byId('your-data-sheet').waitFor({ timeout: WAIT_MS });
          const pending = page.waitForEvent('download', { timeout: 60_000 });
          await byId('your-data-export').click();
          const download = await pending;
          const file = path.join(out, `${viewport.id}-export.json`);
          await download.saveAs(file);
          const payload = JSON.parse(await fs.readFile(file, 'utf8'));
          await byId('your-data-export-receipt').waitFor({ timeout: WAIT_MS });
          const others = production ? [] : JSON.parse(await page.evaluate(() => localStorage.getItem('arbor.children') ?? '[]')).filter((c) => c.id !== childId);
          const problems = privateExportProblems(payload, { childId, childName: family.child, moment: family.moment, otherIds: others.map((c) => c.id), otherNames: [PASS_FAMILY.en.infant, PASS_FAMILY.he.infant], exclusive: production });
          if (problems.length) throw new Error(problems.join('; '));
          await page.getByRole('dialog').filter({ has: byId('your-data-sheet') }).getByRole('button', { name: t('aria.close'), exact: true }).click();
          await byId('your-data-sheet').waitFor({ state: 'detached', timeout: WAIT_MS });
          return { filename: download.suggestedFilename(), status: payload.exportReceipt.status, serverData: payload.exportReceipt.serverData, unavailable: Object.entries(payload.exportReceipt.collections || {}).filter(([, v]) => v !== 'included').map(([k]) => k), childIds: exportChildIds(payload).length, behaviorLogs: payload.collections.behaviorLogs.length };
        });

        // 5. An infant profile → its own page, its age in months, no verdict.
        await step('infant-profile', async () => {
          await go('#/overview');
          await page.reload({ waitUntil: 'domcontentloaded' });
          await shellReady();
          await visibleId('account-menu-trigger').click();
          await visibleId('account-menu-add').click();
          const sheet = byId('add-child-sheet');
          await sheet.waitFor({ timeout: WAIT_MS });
          await sheet.locator('input').first().fill(family.infant);
          await sheet.getByLabel(t('ob.ageMonths.years'), { exact: true }).fill(String(INFANT_AGE.years));
          await sheet.getByLabel(t('ob.ageMonths.months'), { exact: true }).fill(String(INFANT_AGE.months));
          await sheet.locator('input[type="checkbox"]').check();
          await sheet.getByRole('button', { name: t('ob.step.continue'), exact: true }).click();
          await byId('onboarding-domains-footer').waitFor({ timeout: WAIT_MS });
          await byId('onboarding-domains-footer').getByRole('button', { name: t('ob.step.domains.skip'), exact: true }).click();
          await sheet.waitFor({ state: 'detached', timeout: WAIT_MS });
          await page.waitForFunction((first) => localStorage.getItem('arbor.activeChildId') && localStorage.getItem('arbor.activeChildId') !== first, childId, { timeout: WAIT_MS });
          infantId = await activeChildId();
          // A fresh sandbox profile inherits the demo's behaviour logs. Set
          // this disposable infant's local fixture to the same empty record as
          // production. Otherwise its desktop opens on the demo's latest area.
          if (!production) await page.evaluate(id => {
            localStorage.setItem('arbor.behaviorLogs.' + id, '[]');
          }, infantId);
          await page.reload({ waitUntil: 'domcontentloaded' });
          await go('#/development');
          await shellReady();
          await page.waitForFunction((name) => (document.querySelector('#main')?.innerText || '').includes(name), family.infant, { timeout: WAIT_MS });
          if (await activeChildId() !== infantId) throw new Error('the infant is not the active child after a reload');
          const chip = (await visibleId('account-menu-trigger').innerText()).replace(/\s+/g, ' ');
          if (!chip.includes(family.infant)) throw new Error(`the account chip does not name the infant: ${chip}`);
          const ageLine = t('age.months', { n: INFANT_AGE.months });
          await page.locator('#main [data-testid="ms-suggest"], #main [data-testid="ms-next-card"]').first().waitFor({ state: 'attached', timeout: WAIT_MS });
          const ids = await page.locator('#main [data-testid="ms-suggest"], #main [data-testid="ms-next-card"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-milestone')).filter(Boolean));
          const named = suggestedMilestones(ids, await milestoneCatalogue());
          const older = named.filter((m) => m.ageMonths === null || m.ageMonths > INFANT_MILESTONE_CEILING_MONTHS);
          if (!named.length || older.length) throw new Error(`the infant's page does not put forward first-year milestones only: ${JSON.stringify(named)}`);
          await page.evaluate(async () => { await document.fonts.ready; });
          const main = await page.locator('#main').innerText();
          const { texts, progressBars } = await page.evaluate(ownTexts);
          const verdicts = verdictTextTokens(texts);
          const verdictTexts = texts.filter((text) => verdictTextTokens([text]) > 0).slice(0, 5);
          if (texts.length < 20) throw new Error(`the infant's page has only ${texts.length} visible text runs`);
          if (verdicts || progressBars) throw new Error(`verdict tokens on the infant's page: ${verdicts} texts ${JSON.stringify(verdictTexts)}, ${progressBars} progress bars`);
          if (!main.includes(family.infant)) throw new Error('the page does not name the infant');
          // Both children in the switcher, the infant's age in months (lib/childAge ageLabel).
          await visibleId('account-menu-trigger').click();
          const names = (await page.locator('[data-testid="switcher-list"]:visible').first().innerText()).replace(/\s+/g, ' ');
          await fs.writeFile(path.join(out, `${viewport.id}-switcher.txt`), names);
          await page.keyboard.press('Escape');
          if (!names.includes(family.child) || !names.includes(family.infant)) throw new Error(`the switcher does not hold both children: ${names}`);
          if (!names.includes(ageLine)) throw new Error(`the switcher does not state the infant's age ${JSON.stringify(ageLine)}: ${names}`);
          return { infantId, age: INFANT_AGE, ageLine, milestones: named, verdictTokens: 0, progressBars: 0, ownTexts: texts.length };
        });
        // The second profile is new, with an empty plan. Exercise the real
        // Atlas commit, then require a fresh read before accepting its receipt.
        // Never replace an existing plan or record a practice in this probe.
        await step('v16-atlas-now', async () => {
          const wait = id => visibleId(id).waitFor({ timeout: WAIT_MS });
          const identity = async () => {
            if (await activeChildId() !== infantId) throw new Error('V16 profile changed');
          };
          const frame = async id => {
            await wait(id);
            await identity();
            await page.evaluate(async () => { await document.fonts.ready; });
            const layout = await visibleId(id).evaluate((el, he) => {
              const box = el.getBoundingClientRect();
              const direction = getComputedStyle(el).direction;
              const expectedDirection = he ? 'rtl' : 'ltr';
              const round = value => Math.round(value * 10) / 10;
              const fits = direction === expectedDirection &&
                box.left >= -1 && box.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
              if (fits) return { fits: true };
              // Geometry only: no text, child identifiers, URLs or form values.
              // A painted full-bleed header may exceed the content column, so
              // distinguish that from actual viewport overflow without relaxing
              // the existing acceptance assertion.
              const offenders = Array.from(el.querySelectorAll('*')).flatMap(node => {
                const rect = node.getBoundingClientRect();
                if (!rect.width || !rect.height) return [];
                const viewportOverflow = Math.max(0, -rect.left, rect.right - innerWidth);
                const columnOverflow = Math.max(0, box.left - rect.left, rect.right - box.right);
                const internalOverflow = Math.max(0, node.scrollWidth - node.clientWidth);
                if (Math.max(viewportOverflow, columnOverflow, internalOverflow) <= 1) return [];
                return [{ tag: node.tagName.toLowerCase(),
                  scene: node.matches('.place-scene, .place-scene *'),
                  viewportOverflow: round(viewportOverflow), columnOverflow: round(columnOverflow),
                  internalOverflow: round(internalOverflow) }];
              }).sort((a, b) => Math.max(b.viewportOverflow, b.columnOverflow, b.internalOverflow) -
                Math.max(a.viewportOverflow, a.columnOverflow, a.internalOverflow)).slice(0, 8);
              return { fits, direction, expectedDirection, left: round(box.left), right: round(box.right),
                viewportWidth: innerWidth, clientWidth: el.clientWidth, scrollWidth: el.scrollWidth,
                documentWidth: document.documentElement.scrollWidth, offenders };
            }, lang === 'he');
            if (!layout.fits) {
              // The step's existing error receipt may truncate long messages.
              // Emit this bounded, synthetic geometry record independently.
              log({ step: 'v16-layout-diagnostics', cell: viewport.id, frame: id, layout });
              throw new Error('V16 direction or overflow in ' + id);
            }
          };
          await go('#/masterclasses?view=atlas&lens=child');
          await wait('atlas-node-area-talking');
          await frame('knowledge-atlas');
          await shot('v16-child-atlas');
          for (const id of ['atlas-node-area-talking', 'atlas-region-area-talking.language', 'atlas-concept-reading-aloud', 'atlas-try']) {
            await visibleId(id).click({ timeout: WAIT_MS });
          }
          await wait('atlas-add-today');
          await identity();
          await shot('v16-preview');
          await visibleId('atlas-add-today').click({ timeout: WAIT_MS });
          const receipt = byId('atlas-save-status').filter({ hasText: lang === 'he' ? 'נוסף להיום' : 'Added to today' });
          await receipt.waitFor({ timeout: WAIT_MS });
          await page.reload({ waitUntil: 'domcontentloaded' });
          await receipt.waitFor({ timeout: WAIT_MS });
          await identity();
          if (await receipt.count() !== 1 || await byId('atlas-add-today').count()) throw new Error('V16 duplicate save affordance');
          await shot('v16-reloaded');
          await visibleId('atlas-view-today').click({ timeout: WAIT_MS });
          await wait('now-kicker');
          await identity();
          await shot('v16-today');
          await go('#/weekly');
          await frame('week-glance');
          return { sameChild: true, confirmedAfterReload: true, today: true, week: true };
        });
        // B-INF-16. One account per release. Sharing and Care team use the
        // same component, so reload each URL to exercise its initial reads.
        if (viewport.id === ordered[0].id) {
          await step('normal-trip', () => normalTrip({ api, visit: async route => {
            await go('#/' + route);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await shellReady();
            await visibleId(route === 'overview' ? 'now-kicker' : 'share-week-card').waitFor({ timeout: WAIT_MS });
            if (route !== 'overview') await byId('sharing-roster-empty').waitFor({ state: 'attached', timeout: WAIT_MS });
            await page.waitForTimeout(700); // Firestore can keep a channel open.
          } }));
        }
        cell.result = 'passed';
      } catch {
        cell.result = 'failed';
      } finally {
        cell.pageErrors = pageErrors;
        cell.apiErrors = api.filter((r) => r.failure || r.status >= 400).slice(0, 20);
        await context.close().catch(() => {});
        if (account) {
          try {
            const receipt = await account.erase();
            cell.erased = receipt;
            const ok = receipt.status === 200 && receipt.uid === account.uid && receipt.complete === true && receipt.authDeleted === true;
            record({ cell: viewport.id, step: 'erase', ok, ...receipt });
            if (!ok) cell.result = 'failed';
          } catch (error) {
            cell.result = 'failed';
            record({ cell: viewport.id, step: 'erase', ok: false, error: `Cleanup failed (${error instanceof Error ? error.message.slice(0, 200) : 'unknown'}); inspect the release test identity before retrying.` });
          }
        }
        log({ cell: viewport.id, result: cell.result, steps: cell.steps });
      }
    }
  } finally {
    await browser.close();
  }
  const ran = cells.filter((c) => c.result !== 'not-run');
  const result = ran.length && ran.every((c) => c.result === 'passed') ? 'passed' : 'failed';
  const report = { result, scope: production ? 'Production, signed in through the UI, one disposable synthetic account per cell' : 'Local sandbox rehearsal (mock models, no auth backend)', base: origin, cells, rows };
  await fs.writeFile(path.join(out, 'result.json'), JSON.stringify(report, null, 2));
  return report;
}

async function waitForServer(base, ms = 120_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) })).ok) return; } catch { /* warming */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No server answered at ${base}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = (name) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : undefined; };
  const serve = process.argv.includes('--serve');
  const port = arg('--port') || '4881';
  const base = arg('--base') || `http://localhost:${port}`;
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('Local runs only; production runs through scripts/signed-in-production.mts (disposable accounts).');
  let server = null;
  const watchdog = setTimeout(() => { console.error('signed-in-pass-browser: timed out'); server?.kill('SIGTERM'); process.exit(1); }, 12 * 60_000);
  try {
    if (serve) {
      const busy = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) }).then(() => true, () => false);
      if (busy) throw new Error(`Port ${port} already answers; stop that server (by its PID) or pass --base without --serve.`);
      // The DEV server (Vite middleware): `?onboarding=1` exists only in a DEV build. No Firebase config, mock models.
      const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_FIREBASE_') && key !== 'GEMINI_API_KEY'));
      server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...clean, PORT: port, MODEL_PROVIDER: 'mock', MEMORY_ADAPTER: 'local', ENABLE_LOCAL_MEMORY_ADAPTER: 'true', REQUIRE_AUTH: 'false', ARBOR_ENV: 'local', NODE_ENV: 'development', TTS_PROVIDER: '', APP_URL: base, CORS_ORIGINS: base } });
      console.log(JSON.stringify({ server: 'dev', pid: server.pid, port }));
    }
    await waitForServer(base);
    const report = await runSignedInPass({ base, budgetMs: Number(arg('--budget-ms')) || 11 * 60_000 });
    console.log(JSON.stringify({ result: report.result, scope: report.scope, cells: report.cells.map((c) => `${c.viewport}:${c.result}`) }));
    if (report.result !== 'passed') process.exitCode = 1;
  } finally {
    clearTimeout(watchdog);
    server?.kill('SIGTERM');
  }
}
