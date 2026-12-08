/**
 * H05 (ADR 0008): the on-device note reader never leaves a worker behind when
 * a language file fails to load.
 *
 *   node scripts/note-ocr-worker-browser.mjs
 *
 * Bundles the app's real src/lib/noteOcr/readNoteImage.ts with tesseract.js,
 * serves the self-hosted OCR files from 127.0.0.1, and in headless Chromium
 * picks a synthetic note image (drawn on a canvas in the page, no image file)
 * three times in each failure mode, counting live Web Workers after each pick:
 *   - missing: the server answers eng.traineddata.gz with 404 (a missing or
 *     stale file) → 'failed', quickly, with no worker left;
 *   - dropped: the server cuts the connection mid-download → 'network', with
 *     no worker left;
 *   - working: every file served → 'ok', with no worker left;
 *   - slow: heb.traineddata.gz answered after 1.5 s and eng.traineddata.gz
 *     after 3 s, against a 2 s stall limit → 'ok': the engine's progress when
 *     heb arrives restarts the limit (a stall limit, not a wall clock).
 * No outbound request: anything not on 127.0.0.1 is refused and fails the run.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { copyOcrAssets } from './copy-ocr-assets.mjs';

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = copyOcrAssets({ appRoot, log: () => {} });

const entry = `
import { readNoteImage } from './src/lib/noteOcr/readNoteImage';
window.pick = async (loadStallMs) => {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000'; g.font = '36px sans-serif';
  g.fillText('Sports day Thursday 9:00', 20, 80);
  g.fillText('Bring water and a hat', 20, 150);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'synthetic-note.png', { type: 'image/png' });
  const started = performance.now();
  const out = await readNoteImage(file, 'en', { loadStallMs });
  return { outcome: out.outcome, reason: out.reason ?? null, ms: Math.round(performance.now() - started), hasText: out.text.trim().length > 0 };
};
`;
const bundled = await build({
  stdin: { contents: entry, resolveDir: appRoot, loader: 'ts' },
  bundle: true, write: false, platform: 'browser', format: 'esm', splitting: false,
  define: { 'process.env.NODE_ENV': '"production"' },
});
const script = bundled.outputFiles[0].text;

let mode = 'working';
const app = express();
app.get(`/assets/ocr/${version}/heb.traineddata.gz`, (_req, _res, next) => {
  if (mode === 'slow') return setTimeout(next, 1500);
  return next();
});
app.get(`/assets/ocr/${version}/eng.traineddata.gz`, (req, res, next) => {
  if (mode === 'slow') return setTimeout(next, 3000);
  if (mode === 'missing') return res.status(404).end();
  if (mode === 'dropped') {
    res.writeHead(200, { 'content-type': 'application/gzip', 'content-length': '4000000' });
    res.write(Buffer.alloc(64 * 1024));
    return setTimeout(() => res.socket?.destroy(), 50);
  }
  return next();
});
app.use('/assets/ocr', express.static(path.join(appRoot, 'public', 'assets', 'ocr')));
app.get('/reader.js', (_req, res) => res.type('text/javascript').send(script));
app.get('/', (_req, res) => res.type('text/html').send('<!doctype html><meta charset="utf-8"><script type="module" src="/reader.js"></script>'));
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
const foreign = [];
try {
  const context = await browser.newContext();
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { foreign.push(url.origin); return route.abort(); }
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(origin + '/');
  await page.waitForFunction(() => typeof window.pick === 'function');
  /** Live workers, once a terminated one has had time to go. */
  const liveWorkers = async () => {
    for (let i = 0; i < 20 && page.workers().length > 0; i++) await page.waitForTimeout(100);
    return page.workers().length;
  };
  const expected = {
    missing: { outcome: 'failed', reason: 'load-failed' },
    dropped: { outcome: 'network', reason: 'load-network' },
    working: { outcome: 'ok', reason: null },
    slow: { outcome: 'ok', reason: null },
  };
  for (const m of ['missing', 'dropped', 'working', 'slow']) {
    mode = m;
    for (let i = 1; i <= (m === 'working' || m === 'slow' ? 1 : 3); i++) {
      // A 10 s stall limit: a failed load must be told well before it. The slow mode's 2 s limit is outlasted by its 3 s download.
      const out = await page.evaluate((ms) => window.pick(ms), m === 'slow' ? 2_000 : 10_000);
      assert.equal(out.outcome, expected[m].outcome, `${m} pick ${i}: ${JSON.stringify(out)}`);
      assert.equal(out.reason, expected[m].reason, `${m} pick ${i}: ${JSON.stringify(out)}`);
      if (m === 'slow') assert.ok(out.ms >= 3_000, `slow pick ${i} did not wait for the 3 s download (${out.ms} ms)`);
      if (m !== 'working' && m !== 'slow') assert.ok(out.ms < 10_000, `${m} pick ${i} waited for the stall limit (${out.ms} ms)`);
      const workers = await liveWorkers();
      assert.equal(workers, 0, `${m} pick ${i}: ${workers} worker(s) still alive`);
      console.log(`${m} pick ${i}: ${out.outcome}/${out.reason} in ${out.ms} ms, live workers ${workers}`);
    }
  }
  assert.deepEqual(foreign, [], 'no request leaves 127.0.0.1');
  console.log('note-ocr-worker-browser: no worker left after failed, dropped, successful or slow loads; a slow but moving load finishes');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
