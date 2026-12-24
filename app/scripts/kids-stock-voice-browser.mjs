/** Decode real stock audio from the Studio preview, including network recovery.
 * Run after the studio-v2-preview build. Only loopback static assets allowed. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const out = "output/stock-voice";
await mkdir(out, { recursive: true });
const folder = { ".mp3": "audio/mpeg", ".json": "application/json", ".js": "application/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".html": "text/html", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    const type = folder[path.extname(file)];
    if (!type || file.includes("..")) throw Error("not static");
    const root = /^\/(audio|visuals|fonts)\//.test(file) ? "public" : "dist-studio-preview";
    const data = await readFile(path.join(root, file));
    res.writeHead(200, { "Content-Type": type, "Content-Length": data.length });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
const report = [];
try {
  for (const id of ["festival-of-many-flowers", "cloud-who-held-it-in", "best-thing-ever", "a-tiny-seed", "last-little-sound", "echo-map"]) {
    if (process.argv[2] && !process.argv.slice(2).includes(id)) continue;
    for (const lang of ["en", "he"]) {
      const viewport = lang === "en" ? { width: 320, height: 568 } : { width: 1024, height: 768 };
      const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
      const bad = [];
      const fail = id === "festival-of-many-flowers";
      let recover = !fail;
      page.on("pageerror", e => bad.push(e.message));
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== base || url.pathname.startsWith("/api/")) { bad.push(url.pathname); return route.abort(); }
        if (!recover && /\/p1\.(mp3|wav)$/.test(url.pathname)) return route.abort();
        return route.continue();
      });
      await page.addInitScript(() => {
        window.plays = [];
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function (...args) {
          window.plays.push(this);
          return play.apply(this, args);
        };
      });
      await page.goto(base + "/?storyCatalogue=book&audio=stock&id=" + id + "&lang=" + lang + "&gender=girl");
      await page.locator("[data-book-open]").waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (fail) assert.equal(await page.locator("[data-book-overlay]").count(), 3);
      await page.locator("[data-book-reader] img").evaluateAll(images => Promise.all(images.map(i => i.decode())));
      await page.screenshot({ path: out + "/" + id + "-" + lang + "-cover.png" });
      if (id === "best-thing-ever" || id === "a-tiny-seed") {
        await page.locator("[data-book-credits]").click();
        const dialog = page.locator("[data-book-credits-dialog][open]");
        assert.match(await dialog.innerText(), /creativecommons.org/);
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      }
      await page.locator("[data-book-open]").click();
      if (fail) {
        await page.locator("[data-audio-retry]").waitFor({ timeout: 15000 });
        recover = true;
        await page.locator("[data-book-replay]").click();
      }
      const heard = () => page.waitForFunction(() => window.plays.some(a => /\/p1\.mp3$/.test(a.src) && !a.paused && a.currentTime > .08), undefined, { timeout: 15000 });
      const silent = () => page.waitForFunction(() => window.plays.every(a => a.paused || a.ended));
      await heard();
      const src = await page.evaluate(() => new URL(window.plays.find(a => !a.paused && /\/p1\.mp3$/.test(a.src)).src).pathname);
      assert.ok(src.startsWith("/audio/books/" + id + "/studio-v1/" + (lang === "en" ? "en/" : "he-")));
      await page.screenshot({ path: out + "/" + id + "-" + lang + "-reading.png" });
      const plays = await page.evaluate(() => window.plays.length);
      await page.locator("[data-book-replay]").click();
      await page.waitForFunction(n => window.plays.length > n, plays);
      await heard();
      if (fail) {
        // Festival's second spoken phrase begins near 1.4 seconds in both languages.
        await page.waitForFunction(() => window.plays.some(a => !a.paused && a.currentTime > 2.15));
        const count = await page.evaluate(() => window.plays.length);
        await page.locator("[data-book-replay-phrase]").click();
        await page.waitForFunction(n => window.plays.length > n && window.plays.at(-1).currentTime >= 1.25, count);
        assert.ok(await page.evaluate(() => window.plays.at(-1).currentTime < 2.15), "rewound the current phrase");
      }
      await page.locator("[data-book-sound]").click();
      await silent();
      await page.locator("[data-book-sound]").click();
      await heard();
      await page.locator("[data-book-close]").click();
      await silent();
      await page.locator("[data-catalogue-closed]").waitFor();
      assert.deepEqual(bad, []);
      await page.close();
      report.push({ id, lang, src, recovered: fail, replay: true, stopped: true });
      console.log(id, lang, "passed");
    }
  }
  await writeFile(out + "/results.json", JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  server.close();
}
