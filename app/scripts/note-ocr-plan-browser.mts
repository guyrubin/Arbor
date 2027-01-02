/**
 * H05 (ADR 0008): the BUILT app reads a school note's photo on this device.
 *
 *   npm run build && npx tsx scripts/note-ocr-plan-browser.mts
 *
 * Serves app/dist (the production bundle, with Arbor's production CSP from
 * src/server/createApp.ts) from 127.0.0.1, answers every /api call from a
 * stub table in the page's network layer (no server, no model, no stored
 * state), and in headless Chromium, in English and Hebrew:
 *   1. opens Family › "Add a school message" (the ReviewSheet) and taps
 *      "Photo or screenshot" (NotePhotoButton); a synthetic note image, drawn
 *      on a canvas in a separate context (no image file in the repo), is
 *      picked through the real file chooser;
 *   2. the app loads its real lazy chunk (dist/assets/readNoteImage-*.js) and
 *      the self-hosted engine; the read words land in the message box;
 *   3. taps "Find the dates": the one extract POST is JSON with the text only.
 * Then, in a fresh context that goes offline before the first pick (the lazy
 * reader chunk was never loaded), the parent sees the "connection is slow or
 * offline" copy (fp.photo.network), not "try a screenshot" (ADR 0008).
 * Fails on: any request to another origin (aborted and recorded), an /api
 * path outside the stub table, any request carrying image bytes (PNG
 * signature, its base64, a data: or blob: image), an OCR file outside
 * /assets/ocr/<version>/, a localStorage/sessionStorage key or IndexedDB
 * database or Cache Storage entry added by the read, or a Web Worker still
 * alive after it. Service workers are blocked so every request is seen here.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import express from "express";
import helmet from "helmet";
import { chromium, type Page, type Request } from "playwright";
import { cspDirectives } from "../src/server/createApp.ts";
import { OCR_ASSET_VERSION } from "../src/lib/noteOcr/manifest.ts";
import { translate } from "../src/lib/i18n.ts";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(appRoot, "dist");
assert.ok(existsSync(path.join(dist, "index.html")), "Run npm run build first (this check drives the built app).");
assert.ok(existsSync(path.join(dist, "assets", "ocr", OCR_ASSET_VERSION)), `dist/assets/ocr/${OCR_ASSET_VERSION}/ is missing: a web build (no ARBOR_NATIVE_BUILD / VITE_API_BASE) copies it.`);
const chunk = readdirSync(path.join(dist, "assets")).find((f) => /^readNoteImage-.*\.js$/.test(f));
assert.ok(chunk, "the built app has no lazy readNoteImage chunk");

/** Synthetic notes (invented school, no real names). `expect` must all be read. */
const NOTES = {
  en: { lines: ["Sports day on Thursday 14 May", "Arrive at 9:00 with water and a hat", "Pick up at 13:30"], expect: ["Sports", "Thursday", "9:00", "water", "13:30"], font: "40px Heebo, sans-serif" },
  he: { lines: ["יום ספורט ביום חמישי", "להגיע בשעה 9:00 עם מים וכובע", "איסוף בשעה 13:30"], expect: ["ספורט", "להגיע", "9:00", "מים", "13:30"], font: "40px Heebo, sans-serif" },
} as const;
type Lang = keyof typeof NOTES;
const LABELS = {
  en: { addMessage: "Add a school message", photo: "Photo or screenshot", read: "Find the dates" },
  he: { addMessage: "הוספת הודעה מהגן", photo: "תמונה או צילום מסך", read: "מציאת התאריכים" },
} as const;

/** Every /api call the Family plan makes here, answered without a server. */
const API_STUBS: Record<string, unknown> = {
  "GET /api/tts": { configured: false },
  "GET /api/entitlement": { plan: "plus", limits: { coachMessagesPerDay: null, maxChildren: 6, professionalReports: true, advancedPlans: true, coParentSeats: 1 }, source: "beta_unenforced", enforced: false, usage: { coachMessagesToday: 0 }, status: "active", provider: null, currentPeriodEnd: null, willRenew: null, isAdmin: false, cohort: "family", imageAllowance: { perDay: 3, perMonth: 30, heroPer30Days: 4 }, trialEndsAt: null, trialDays: 14, accessEnded: false, currencies: ["EUR"] },
  "GET /api/plans/visibility": { reviewed: {}, composable: {}, admin: false },
  "POST /api/family-plan/extract": { items: [], lineCount: 3 },
};
const stubFor = (method: string, pathname: string) => API_STUBS[`${method} ${pathname}`] ?? (method === "GET" && pathname.startsWith("/api/memory/") ? { items: [] } : undefined);

const app = express();
app.use(helmet({ contentSecurityPolicy: { directives: cspDirectives() } }));
app.use(express.static(dist, { index: "index.html" }));
// The drawing page only (a separate context): the self-hosted Heebo faces.
app.get("/__draw", (_req, res) => res.type("text/html").send(`<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Heebo;src:url(/fonts/text/heebo-normal-hebrew.woff2) format("woff2");unicode-range:U+0590-05FF}
@font-face{font-family:Heebo;src:url(/fonts/text/heebo-normal-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+2000-206F}
</style><body>`));
const server = await new Promise<import("node:http").Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const carriesImage = (req: Request): string | null => {
  const body = req.postDataBuffer();
  if (!body || body.length === 0) return null;
  if (body.includes(PNG_SIGNATURE)) return "PNG bytes";
  const text = body.toString("latin1");
  if (text.includes("iVBORw0KGgo")) return "base64 PNG";
  if (/data:image\/|blob:/i.test(text)) return "data:/blob: image URL";
  if (/^\s*--/.test(text) || /multipart\/form-data/i.test(req.headers()["content-type"] ?? "")) return "multipart body";
  return null;
};

/** localStorage/sessionStorage keys+values, IndexedDB names, Cache Storage URLs. */
// A string, so tsx's keep-names helper (__name) is not compiled into page code.
const SNAPSHOT_JS = `(async () => {
  const dump = (s) => Object.fromEntries(Array.from({ length: s.length }, (_, i) => s.key(i)).map((k) => [k, s.getItem(k)]));
  const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name || "") : [];
  const cached = [];
  for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) cached.push(name + " " + req.url);
  return { local: dump(localStorage), session: dump(sessionStorage), dbs, cached };
})()`;
type Snapshot = { local: Record<string, string | null>; session: Record<string, string | null>; dbs: string[]; cached: string[] };
const storageSnapshot = (page: Page) => page.evaluate(SNAPSHOT_JS) as Promise<Snapshot>;

async function drawNote(browser: import("playwright").Browser, lang: Lang): Promise<Buffer> {
  const ctx = await browser.newContext();
  await ctx.route("**/*", (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
  const page = await ctx.newPage();
  await page.goto(`${origin}/__draw`);
  const note = NOTES[lang];
  const b64 = await page.evaluate(async ({ lines, font, rtl }) => {
    await document.fonts.load(font, lines.join(" "));
    const c = document.createElement("canvas");
    c.width = 1100; c.height = 120 + lines.length * 80;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fdfdf8"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#1a1a1a"; g.font = font; g.direction = rtl ? "rtl" : "ltr"; g.textAlign = rtl ? "right" : "left";
    lines.forEach((line, i) => g.fillText(line, rtl ? c.width - 50 : 50, 90 + i * 80));
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = ""; for (const x of bytes) s += String.fromCharCode(x);
    return btoa(s);
  }, { lines: [...note.lines], font: note.font, rtl: lang === "he" });
  await ctx.close();
  return Buffer.from(b64, "base64");
}

const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}), args: ["--disable-dev-shm-usage", "--disable-gpu"] });
const watchdog = setTimeout(() => { console.error("note-ocr-plan-browser: timed out"); process.exit(1); }, 4 * 60_000);
try {
  for (const lang of ["en", "he"] as const) {
    const t0 = Date.now();
    const image = await drawNote(browser, lang);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "he" ? "he-IL" : "en-GB", serviceWorkers: "block", reducedMotion: "reduce" });
    await context.addInitScript((l) => { localStorage.setItem("arbor.uiLang", l); localStorage.setItem("arbor.aiLang", l); localStorage.setItem("arbor.kidmode.active", "false"); }, lang);
    const foreign: string[] = [];
    const unknownApi: string[] = [];
    await context.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) { foreign.push(`${req.method()} ${url.origin}${url.pathname}`); return route.abort(); }
      if (url.pathname.startsWith("/api/")) {
        const body = stubFor(req.method(), url.pathname);
        if (body === undefined) { unknownApi.push(`${req.method()} ${url.pathname}`); return route.fulfill({ status: 404, json: { error: "not stubbed" } }); }
        return route.fulfill({ status: 200, json: body });
      }
      return route.continue();
    });
    const page = await context.newPage();
    const requests: Request[] = [];
    page.on("request", (r) => requests.push(r));
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto(`${origin}/#/family-plan`);
    const L = LABELS[lang];
    await page.getByRole("button", { name: L.addMessage }).first().click();
    const box = page.locator("#fp-message");
    await box.waitFor();
    // Exercise the built email parser in both directions. The subject and body
    // are editable, the recipient header stays out, and nothing is submitted.
    const bodyText = lang === "he" ? "ביום שני להביא כובע" : "Bring a hat on Monday";
    const beforeMail = requests.length;
    const mailPicker = page.locator('input[type=file][accept*=".eml"]');
    await mailPicker.setInputFiles({ name: "class.eml", mimeType: "message/rfc822",
      buffer: Buffer.from("To: synthetic@example.org\r\nSubject: Trip\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n" + bodyText) });
    await page.waitForFunction((phrase) => (document.querySelector<HTMLTextAreaElement>("#fp-message")?.value ?? "").includes(phrase), bodyText);
    const draftText = await box.inputValue();
    assert.ok(draftText.includes("Trip") && !draftText.includes("synthetic@example.org"));
    assert.equal(await mailPicker.inputValue(), "");
    assert.ok(!requests.slice(beforeMail).some(r => r.url().includes("/api/family-plan/extract")));
    await box.fill("");
    const photo = page.getByTestId("note-photo").getByRole("button", { name: L.photo });
    await photo.waitFor();
    assert.equal(requests.filter((r) => r.url().includes("/assets/ocr/") || /readNoteImage-/.test(r.url())).length, 0, `${lang}: the reader or engine loaded before a photo was picked`);
    const before = await storageSnapshot(page);
    const workersBefore = page.workers().length;
    let workersDuring = 0;
    page.on("worker", () => { workersDuring++; });

    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), photo.click()]);
    assert.equal(chooser.isMultiple(), false);
    assert.equal(await page.getByTestId("note-photo-input").getAttribute("capture"), null, `${lang}: the input has a capture attribute`);
    await chooser.setFiles({ name: "synthetic-note.png", mimeType: "image/png", buffer: image });
    await page.getByTestId("note-photo-done").waitFor({ timeout: 120_000 });
    const text = await box.inputValue();
    const missing = NOTES[lang].expect.filter((w) => !text.replace(/\s+/g, " ").includes(w));
    assert.deepEqual(missing, [], `${lang}: words not in the message box: ${JSON.stringify(missing)} (read: ${JSON.stringify(text)})`);
    assert.equal(await page.getByTestId("note-photo-input").inputValue(), "", `${lang}: the file input still holds the photo`);

    // The worker ends before the words come back; give a terminated one a moment to go.
    for (let i = 0; i < 30 && page.workers().length > workersBefore; i++) await page.waitForTimeout(100);
    assert.ok(workersDuring >= 1, `${lang}: no OCR worker was started`);
    assert.equal(page.workers().length, workersBefore, `${lang}: ${page.workers().length - workersBefore} worker(s) still alive after the read`);

    const after = await storageSnapshot(page);
    const changed = (a: Record<string, string | null>, b: Record<string, string | null>) => Object.keys(b).filter((k) => a[k] !== b[k]);
    const leaks = [
      ...changed(before.local, after.local).map((k) => `localStorage ${k}`),
      ...changed(before.session, after.session).map((k) => `sessionStorage ${k}`),
      ...after.dbs.filter((d) => !before.dbs.includes(d)).map((d) => `IndexedDB ${d}`),
      ...after.cached.filter((c) => !before.cached.includes(c)).map((c) => `Cache Storage ${c}`),
    ];
    assert.deepEqual(leaks, [], `${lang}: the read left something stored`);

    // Read: the one extract POST carries the checked words as JSON text only.
    const [extract] = await Promise.all([
      page.waitForRequest((r) => new URL(r.url()).pathname === "/api/family-plan/extract", { timeout: 15_000 }),
      page.getByRole("button", { name: L.read, exact: true }).click(),
    ]);
    assert.match(extract.headers()["content-type"] ?? "", /^application\/json/);
    const payload = extract.postDataJSON() as Record<string, unknown>;
    assert.equal(typeof payload.text, "string");
    assert.equal(payload.text, text, `${lang}: the extract text is not the message box`);
    for (const [k, v] of Object.entries(payload)) assert.ok(typeof v === "string", `${lang}: extract field ${k} is not text`);

    await page.waitForTimeout(300);
    const ocrFiles = requests.map((r) => new URL(r.url())).filter((u) => u.pathname.startsWith("/assets/ocr/"));
    assert.ok(ocrFiles.length >= 3, `${lang}: the engine files were not fetched from this origin`);
    const offPath = ocrFiles.filter((u) => !u.pathname.startsWith(`/assets/ocr/${OCR_ASSET_VERSION}/`));
    assert.deepEqual(offPath.map((u) => u.pathname), [], `${lang}: OCR files outside /assets/ocr/${OCR_ASSET_VERSION}/`);
    assert.ok(requests.some((r) => new URL(r.url()).pathname === `/assets/${chunk}`), `${lang}: the built lazy chunk ${chunk} was not loaded`);
    const withImage = requests.map((r) => [r, carriesImage(r)] as const).filter(([, why]) => why).map(([r, why]) => `${r.method()} ${new URL(r.url()).pathname}: ${why}`);
    assert.deepEqual(withImage, [], `${lang}: a request carried the image`);
    const posts = requests.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${new URL(r.url()).pathname}`);
    assert.deepEqual(posts, ["POST /api/family-plan/extract"], `${lang}: unexpected writes`);
    assert.deepEqual(foreign, [], `${lang}: requests left 127.0.0.1`);
    assert.deepEqual(unknownApi, [], `${lang}: /api calls outside the stub table`);
    assert.deepEqual(pageErrors, [], `${lang}: page errors`);
    console.log(`${lang}: ${NOTES[lang].expect.length}/${NOTES[lang].expect.length} words in the message box, ${ocrFiles.length} engine files from ${OCR_ASSET_VERSION}, chunk ${chunk}, 0 workers left, nothing stored, extract JSON text only (${Date.now() - t0} ms)`);
    await context.close();
  }
  // Offline on the first pick: the reader's own chunk cannot load, which is the
  // connection, not the picture.
  for (const lang of ["en", "he"] as const) {
    const image = await drawNote(browser, lang);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "he" ? "he-IL" : "en-GB", serviceWorkers: "block", reducedMotion: "reduce" });
    await context.addInitScript((l) => { localStorage.setItem("arbor.uiLang", l); localStorage.setItem("arbor.aiLang", l); localStorage.setItem("arbor.kidmode.active", "false"); }, lang);
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const body = url.pathname.startsWith("/api/") ? stubFor(route.request().method(), url.pathname) : null;
      return body === null ? route.continue() : route.fulfill({ status: body === undefined ? 404 : 200, json: body ?? { error: "not stubbed" } });
    });
    const page = await context.newPage();
    const chunkLoaded: string[] = [];
    page.on("requestfinished", (r) => { if (/readNoteImage-|\/assets\/ocr\//.test(r.url())) chunkLoaded.push(r.url()); });
    await page.goto(`${origin}/#/family-plan`);
    const L = LABELS[lang];
    await page.getByRole("button", { name: L.addMessage }).first().click();
    const photo = page.getByTestId("note-photo").getByRole("button", { name: L.photo });
    await photo.waitFor();
    await context.setOffline(true);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), photo.click()]);
    await chooser.setFiles({ name: "synthetic-note.png", mimeType: "image/png", buffer: image });
    const problem = page.getByTestId("note-photo-problem");
    await problem.waitFor({ timeout: 30_000 });
    assert.equal((await problem.textContent())?.trim(), translate(lang, "fp.photo.network"), `${lang}: offline first pick did not say the connection is offline`);
    assert.deepEqual(chunkLoaded, [], `${lang}: the reader chunk or engine loaded while offline`);
    assert.equal(await page.locator("#fp-message").inputValue(), "", `${lang}: the message box changed`);
    console.log(`${lang}: offline first pick says the connection is slow or offline`);
    await context.close();
  }
  console.log("note-ocr-plan-browser: the built Family plan reads a note photo on this device, EN and HE");
} finally {
  clearTimeout(watchdog);
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
