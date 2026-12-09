/**
 * H05 S6 (ADR 0008): offline evaluation of the on-device note reader.
 *
 *   npm run eval:ocr                # every synthetic item, production CSP and no CSP
 *   npm run eval:ocr -- --quick     # 9 items (3 EN, 3 HE, 3 mixed in an EN interface), the CI-sized run
 *   npm run eval:ocr -- --json out.json
 *
 * What it does, entirely on this machine (no outbound request; any request
 * to a host other than 127.0.0.1 fails the run):
 *   1. copies the self-hosted OCR files (scripts/copy-ocr-assets.mjs) and
 *      serves them from a local Express app at /assets/ocr/<version>/, with
 *      helmet sending Arbor's production CSP (src/server/createApp.ts
 *      cspDirectives) in one mode and no CSP in the other;
 *   2. in headless Chromium, DRAWS each synthetic school note on a canvas
 *      (EN and HE; light and dark-mode screenshots, chat bubbles with message
 *      timestamps, a printed note, a slightly skewed photo-like page). No image
 *      file exists anywhere: fixtures are generated in the page;
 *   3. reads it with tesseract.js in a dedicated worker, with the app's own
 *      worker options (src/lib/noteOcr/readNoteImage.ts workerOptions), then
 *      the app's normaliser;
 *   4. reports, per item and in total, the share of planted date/time/keyword
 *      tokens kept (event times counted apart from chat timestamps) and the
 *      character error rate, and fails when a chat stamp reaches the text
 *      date-shaped ("19.02" for 19:02). Recognised text is never printed or saved.
 *
 * Synthetic content only: invented schools, names and numbers.
 */
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { chromium } from "playwright";
import { cspDirectives } from "../src/server/createApp.ts";
import { copyOcrAssets } from "./copy-ocr-assets.mjs";
import { normaliseNoteText } from "../src/lib/noteOcr/normalise.ts";
import { workerOptions } from "../src/lib/noteOcr/readNoteImage.ts";
import { ocrLangsFor } from "../src/lib/noteOcr/language.ts";
import { OCR_NOTE_FIXTURES, type OcrFixture } from "./ocr-fixtures.mjs";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const quick = args.includes("--quick");
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const modes = args.includes("--csp-only") ? ["csp"] : args.includes("--no-csp-only") ? ["none"] : ["csp", "none"];

/** Levenshtein distance over code points. */
export function editDistance(a: string, b: string): number {
  const x = [...a], y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[y.length];
}
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
/** Token kept: present in the read text, ignoring spacing. */
const kept = (text: string, token: string) => text.replace(/\s+/g, "").includes(token.replace(/\s+/g, ""));

function score(fixture: OcrFixture, text: string) {
  const expected = squash(fixture.lines.join(" "));
  const got = squash(text);
  const cer = expected.length ? Math.min(1, editDistance(got, expected) / expected.length) : 0;
  // The planted (synthetic) tokens a read lost; never the read text itself.
  const count = (tokens: readonly string[], within = text) => ({ planted: tokens.length, kept: tokens.filter((t) => kept(within, t)).length, lost: tokens.filter((t) => !kept(within, t)) });
  // An event time relabelled as a chat stamp ("[sent 13:10]") is lost: the extract step reads it as message metadata.
  const outsideStamps = text.replace(/\[(?:sent|נשלח) [^\]]*\]/g, " ");
  // A chat stamp that reaches the message box date-shaped ("19.02" for 19:02)
  // would be drafted as a date: fail the run (normalise marks stamps "[sent 19:02]").
  const stampsAsDates = (fixture.stampTokens ?? []).filter((t) => {
    const [h, m] = t.split(":");
    return new RegExp(`(?<![\\d./-])${h}[./-]${m}(?![\\d])`).test(text);
  }).length;
  return { cer, event: count(fixture.eventTokens, outsideStamps), stamps: count(fixture.stampTokens ?? []), keywords: count(fixture.keywords), stampsAsDates };
}

async function serve(mode: string, version: string) {
  const app = express();
  if (mode === "csp") app.use(helmet({ contentSecurityPolicy: { directives: cspDirectives() } }));
  app.use("/assets/ocr", express.static(path.join(appRoot, "public", "assets", "ocr"), { immutable: true, maxAge: "1y" }));
  app.use("/fonts", express.static(path.join(appRoot, "public", "fonts")));
  app.get("/tesseract.min.js", (_req, res) => res.type("text/javascript").send(readFileSync(path.join(appRoot, "node_modules", "tesseract.js", "dist", "tesseract.min.js"))));
  app.get("/fixtures.js", (_req, res) => res.type("text/javascript").send(`export const OCR_NOTE_FIXTURES = ${JSON.stringify(OCR_NOTE_FIXTURES)};`));
  app.get("/", (_req, res) => res.type("text/html").send(`<!doctype html><html><head><meta charset="utf-8">
<style>
@font-face{font-family:Heebo;src:url(/fonts/text/heebo-normal-hebrew.woff2) format("woff2");unicode-range:U+0590-05FF}
@font-face{font-family:Heebo;src:url(/fonts/text/heebo-normal-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+2000-206F}
</style><script src="/tesseract.min.js"></script></head><body data-version="${version}"></body></html>`));
  const server = await new Promise<import("node:http").Server>((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  return { server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function main() {
  const { version } = copyOcrAssets({ appRoot, log: () => {} });
  const fixtures = quick
    ? [...OCR_NOTE_FIXTURES.filter((f) => f.lang === "en" && !f.id.startsWith("mix-")).slice(0, 3), ...OCR_NOTE_FIXTURES.filter((f) => f.lang === "he" && !f.id.startsWith("mix-")).slice(0, 3), ...OCR_NOTE_FIXTURES.filter((f) => f.id.startsWith("mix-"))]
    : OCR_NOTE_FIXTURES;
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  const report: Record<string, unknown>[] = [];
  let failed = false;
  try {
    for (const mode of modes) {
      const { server, origin } = await serve(mode, version);
      const context = await browser.newContext();
      const page = await context.newPage();
      const foreign: string[] = [];
      const ocrRequests = new Set<string>();
      const cspViolations: string[] = [];
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) { foreign.push(url.origin); return route.abort(); }
        if (url.pathname.startsWith("/assets/ocr/")) ocrRequests.add(url.pathname);
        return route.continue();
      });
      page.on("console", (msg) => { if (/Content Security Policy|CSP/i.test(msg.text())) cspViolations.push(msg.type()); });
      await page.goto(origin + "/");
      await page.evaluate(() => document.fonts.load('40px Heebo', "אבג abc"));
      const opts = workerOptions(origin);
      const rows: Record<string, unknown>[] = [];
      for (const fixture of fixtures) {
        const started = Date.now();
        const raw = await page.evaluate(async ({ fixture, opts, langs }) => {
          const W = 1080, lineH = fixture.style === "chat" ? 96 : 64;
          const canvas = document.createElement("canvas");
          canvas.width = W; canvas.height = 140 + fixture.lines.length * lineH;
          const ctx = canvas.getContext("2d")!;
          const dark = fixture.style === "dark";
          ctx.fillStyle = dark ? "#16181d" : fixture.style === "paper" ? "#f4efe2" : "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          if (fixture.style === "paper") { ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate(-0.025); ctx.translate(-canvas.width / 2, -canvas.height / 2); }
          ctx.direction = fixture.lang === "he" ? "rtl" : "ltr";
          ctx.textAlign = fixture.lang === "he" ? "right" : "left";
          const x = fixture.lang === "he" ? W - 60 : 60;
          fixture.lines.forEach((line: string, i: number) => {
            const y = 100 + i * lineH;
            if (fixture.style === "chat") {
              ctx.fillStyle = "#dcf8c6"; ctx.fillRect(40, y - 48, W - 80, lineH - 16);
              ctx.fillStyle = "#555"; ctx.font = "26px Heebo";
              const stamp = fixture.stamps?.[i];
              if (stamp) { ctx.textAlign = fixture.lang === "he" ? "left" : "right"; ctx.fillText(stamp, fixture.lang === "he" ? 70 : W - 70, y + 20); ctx.textAlign = fixture.lang === "he" ? "right" : "left"; }
            }
            ctx.fillStyle = dark ? "#e8e8e8" : "#1b1b1b";
            ctx.font = `${fixture.style === "paper" ? 36 : 38}px Heebo`;
            ctx.fillText(line, x, y);
          });
          // The app's decode step: grey, and invert a dark page.
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = img.data; let sum = 0;
          for (let i = 0; i < d.length; i += 4) { const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); d[i] = d[i + 1] = d[i + 2] = g; sum += g; }
          if (sum / (d.length / 4) < 110) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i];
          ctx.putImageData(img, 0, 0);
          const T = (window as unknown as { Tesseract: { createWorker: (l: string[], oem: number, o: unknown) => Promise<{ reinitialize: (l: string, oem: number) => Promise<unknown>; recognize: (c: HTMLCanvasElement) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> }> } }).Tesseract;
          // A worker that cannot start (e.g. WebAssembly refused by the CSP) never answers: give up after 60 s.
          // (No named function here: the evaluated source must not need esbuild's __name helper.)
          const stop = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 60_000));
          let worker: Awaited<ReturnType<typeof T.createWorker>> | null = null;
          try {
            // As the app does: start with no language, then load it (readNoteImage.ts).
            worker = await Promise.race([T.createWorker([], 1, opts), stop]);
            await Promise.race([worker.reinitialize(langs, 1), stop]);
            return (await Promise.race([worker.recognize(canvas), stop])).data.text;
          } catch { return "\u0000FAILED"; }
          finally { if (worker) await worker.terminate().catch(() => undefined); canvas.width = 0; canvas.height = 0; }
        }, { fixture, opts: { workerPath: opts.workerPath, corePath: opts.corePath, langPath: opts.langPath, workerBlobURL: opts.workerBlobURL, cacheMethod: opts.cacheMethod, gzip: opts.gzip }, langs: ocrLangsFor(fixture.ui ?? fixture.lang) });
        if (raw === "\u0000FAILED") failed = true;
        const { text } = normaliseNoteText(raw === "\u0000FAILED" ? "" : raw, fixture.ui ?? fixture.lang);
        const s = score(fixture, text);
        rows.push({ id: fixture.id, lang: fixture.lang, ui: fixture.ui ?? fixture.lang, style: fixture.style, ms: Date.now() - started, ...s });
      }
      const storage = await page.evaluate(async () => ({ local: localStorage.length, session: sessionStorage.length, idb: (await (indexedDB.databases?.() ?? Promise.resolve([]))).length }));
      await context.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      type Count = { planted: number; kept: number };
      const sum = (k: "event" | "stamps" | "keywords", style?: (s: string) => boolean): Count => rows.filter((r) => !style || style(String(r.style))).reduce<Count>((a, r) => {
        const v = r[k] as Count; return { planted: a.planted + v.planted, kept: a.kept + v.kept };
      }, { planted: 0, kept: 0 });
      const pct = (v: { planted: number; kept: number }) => (v.planted ? Math.round((v.kept / v.planted) * 1000) / 10 : null);
      const screenshots = sum("event", (s) => s !== "paper");
      const summary = {
        mode, version, items: rows.length,
        screenshotEventTokensKeptPct: pct(screenshots),
        paperEventTokensKeptPct: pct(sum("event", (s) => s === "paper")),
        chatTimestampTokensKeptPct: pct(sum("stamps")),
        chatStampsReadAsDates: rows.reduce((a, r) => a + (r.stampsAsDates as number), 0),
        keywordsKeptPct: pct(sum("keywords")),
        // Hebrew and mixed notes read in an English interface: the Hebrew must come
        // out as Hebrew, not Latin junk (an eng-only read measured CER 0.59-0.85 on these).
        mixedMeanCer: ((m) => (m.length ? Math.round((m.reduce((a, r) => a + (r.cer as number), 0) / m.length) * 1000) / 1000 : null))(rows.filter((r) => String(r.id).startsWith("mix-"))),
        mixedKeywordsKeptPct: pct(rows.filter((r) => String(r.id).startsWith("mix-")).reduce<Count>((a, r) => { const v = r.keywords as { planted: number; kept: number }; return { planted: a.planted + v.planted, kept: a.kept + v.kept }; }, { planted: 0, kept: 0 })),
        meanCer: Math.round((rows.reduce((a, r) => a + (r.cer as number), 0) / Math.max(1, rows.length)) * 1000) / 1000,
        foreignRequests: [...new Set(foreign)],
        ocrFilesRequested: [...ocrRequests].map((p) => p.split("/").pop()).sort(),
        cspConsoleErrors: cspViolations.length,
        storageAfter: storage,
      };
      report.push({ summary, rows });
      console.log(`\n[eval:ocr] mode=${mode} version=${version}`);
      for (const r of rows) console.log(`  ${String(r.id).padEnd(20)} ${r.lang}/ui-${r.ui} ${String(r.style).padEnd(6)} event ${(r.event as { kept: number }).kept}/${(r.event as { planted: number }).planted} · keywords ${(r.keywords as { kept: number }).kept}/${(r.keywords as { planted: number }).planted} · CER ${(r.cer as number).toFixed(3)} · ${r.ms} ms${[...(r.event as { lost: string[] }).lost, ...(r.keywords as { lost: string[] }).lost].length ? ` · lost ${[...(r.event as { lost: string[] }).lost, ...(r.keywords as { lost: string[] }).lost].join(", ")}` : ""}`);
      console.log(`  summary ${JSON.stringify(summary)}`);
      if (summary.foreignRequests.length || summary.cspConsoleErrors || storage.idb || storage.local || storage.session) failed = true;
      if (summary.ocrFilesRequested.some((f) => !/^(worker\.min\.js|tesseract-core-(relaxedsimd-|simd-)?lstm\.wasm\.js|(eng|heb)\.traineddata\.gz)$/.test(f ?? ""))) failed = true;
      if ((summary.screenshotEventTokensKeptPct ?? 0) < 95) failed = true;
      if (summary.chatStampsReadAsDates) failed = true;
      if (summary.mixedMeanCer !== null && summary.mixedMeanCer > 0.1) failed = true;
    }
  } finally {
    await browser.close();
  }
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2));
  if (failed) { console.error("\n[eval:ocr] FAILED: a foreign request, a CSP error, stored data, an unexpected file, screenshots under 95% of date/time tokens, a chat stamp read as a date, or mixed-language notes in an English interface over 0.1 mean CER."); process.exit(1); }
  console.log("\n[eval:ocr] passed");
}

await main();
