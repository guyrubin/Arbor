/**
 * H05 S6 (ADR 0008): the decode memory budget, in real headless Chromium.
 *
 *   npm run eval:ocr-decode
 *
 * In the page it draws synthetic 12 MP and 48 MP "photos" (a few invented
 * lines on a page; no image file exists anywhere), encodes them as JPEG, PNG
 * and WebP with the browser's own encoders, and hands each to the app's
 * decodeNoteImage (src/lib/noteOcr/decode.ts, bundled with esbuild). Every
 * createImageBitmap call is recorded: the run fails if the decoder ever makes
 * a bitmap with a side over 2400 px, if the size read from the header is not
 * the drawn size, or if the canvas it returns is over the budget. The page is
 * about:blank and any network request fails the run; nothing is saved. It
 * checks the bitmap the decoder asks for, not the browser's transient decode
 * buffers.
 */
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

async function main() {
  const bundle = await build({
    stdin: { contents: 'import * as d from "./src/lib/noteOcr/decode.ts"; (globalThis as any).noteDecode = d;', resolveDir: appRoot, loader: "ts" },
    bundle: true, write: false, format: "iife", platform: "browser", target: "es2022",
  });
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  let failed = false;
  try {
    const page = await browser.newPage();
    const foreign: string[] = [];
    page.on("request", (r) => { if (!r.url().startsWith("about:") && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) foreign.push(r.url()); });
    await page.goto("about:blank");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const cases = [
      { mp: 12, width: 4000, height: 3000, type: "image/jpeg" },
      { mp: 48, width: 8000, height: 6000, type: "image/jpeg" },
      { mp: 48, width: 6000, height: 8000, type: "image/webp" },
      { mp: 12, width: 3000, height: 4000, type: "image/png" },
    ];
    for (const c of cases) {
      const row = await page.evaluate(async (c) => {
        const d = (globalThis as unknown as { noteDecode: typeof import("../src/lib/noteOcr/decode.ts") }).noteDecode;
        const off = new OffscreenCanvas(c.width, c.height);
        const g = off.getContext("2d")!;
        g.fillStyle = "#f4efe2"; g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = "#1b1b1b"; g.font = `${Math.round(c.width / 30)}px sans-serif`;
        ["Sports day: Friday 20 March", "Start 09:00 on the field", "Parents welcome from 10:30"].forEach((line, i) => g.fillText(line, c.width / 12, c.height / 4 + i * c.width / 15));
        const blob = await off.convertToBlob({ type: c.type, quality: 0.9 });
        off.width = 0; off.height = 0;
        const file = new File([blob], "synthetic", { type: c.type });
        const header = await d.readImageSize(async (o, n) => new Uint8Array(await file.slice(o, o + n).arrayBuffer()));
        const real = globalThis.createImageBitmap.bind(globalThis);
        const bitmaps: { width: number; height: number; options: unknown }[] = [];
        (globalThis as unknown as { createImageBitmap: unknown }).createImageBitmap = async (src: ImageBitmapSource, options?: ImageBitmapOptions) => {
          const b = options ? await real(src, options) : await real(src);
          bitmaps.push({ width: b.width, height: b.height, options: options ?? null });
          return b;
        };
        const started = performance.now();
        try {
          const canvas = await d.decodeNoteImage(file);
          const out = { width: canvas.width, height: canvas.height };
          d.clearCanvas(canvas);
          return { ...c, bytes: file.size, header, bitmaps, canvas: out, ms: Math.round(performance.now() - started) };
        } finally {
          (globalThis as unknown as { createImageBitmap: unknown }).createImageBitmap = real;
        }
      }, c);
      const biggestSide = Math.max(0, ...row.bitmaps.flatMap((b) => [b.width, b.height]));
      const ok = row.header?.width === c.width && row.header?.height === c.height
        && row.bitmaps.length === 1 && biggestSide <= 2400
        && Math.max(row.canvas.width, row.canvas.height) === 2400;
      if (!ok) failed = true;
      console.log(`  ${ok ? "ok  " : "FAIL"} ${c.mp} MP ${c.type.padEnd(10)} ${c.width}x${c.height} (${(row.bytes / 1e6).toFixed(1)} MB) header ${row.header?.width}x${row.header?.height} · bitmap ${row.bitmaps.map((b) => `${b.width}x${b.height}`).join(",")} (full size would be ${Math.round(c.width * c.height * 4 / 1e6)} MB) · canvas ${row.canvas.width}x${row.canvas.height} · ${row.ms} ms`);
    }
    if (foreign.length) { failed = true; console.log(`  FAIL requests: ${foreign.join(", ")}`); }
  } finally {
    await browser.close();
  }
  if (failed) { console.error("\n[eval:ocr-decode] FAILED: a full-size bitmap, a wrong header size, or a canvas over the budget."); process.exit(1); }
  console.log("\n[eval:ocr-decode] passed");
}

await main();
