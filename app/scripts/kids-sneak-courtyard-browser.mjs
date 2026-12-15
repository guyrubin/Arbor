/** Local Kids Studio exercise at 74 months. Build scripts/studio-v2-preview
 * first, then run node scripts/kids-sneak-courtyard-browser.mjs from app.
 * Supply a viewport id to repeat one case. No network beyond loopback.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";

const output = "output/kids-sneak-courtyard";
await mkdir(output, { recursive: true });
const mime = { ".js":"text/javascript", ".css":"text/css", ".html":"text/html", ".webp":"image/webp",
  ".woff2":"font/woff2", ".mp3":"audio/mpeg", ".png":"image/png", ".svg":"image/svg+xml" };
const problems = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost").pathname;
  if (url === "/_proof/hero/sheet.json" || url === "/_proof/scene/art.json") {
    res.writeHead(200, { "Content-Type": "application/json" }); res.end("null"); return;
  }
  const art = /^\/(fonts|visuals\/studio-v2|audio\/kid)\//.test(url);
  try {
    if (url !== "/" && !art && !url.startsWith("/assets/")) throw new Error("Unexpected path");
    const body = await readFile(path.join(art ? "public" : "dist-studio-preview", url === "/" ? "index.html" : url));
    res.writeHead(200, { "Content-Type": mime[path.extname(url)] || "text/html" }); res.end(body);
  } catch {
    problems.push(url); res.writeHead(404); res.end();
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });


async function exercise(cell, measure = false) {
  const touch = !cell.id.startsWith("desktop");
  const reduced = cell.lang === "he";
  const context = await browser.newContext({ viewport: { width: cell.w, height: cell.h }, hasTouch: touch, isMobile: touch,
    reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block" });
  await context.route("**/*", route => {
    const req = new URL(route.request().url());
    if (req.origin === base && cell.id === "se-he" && /-dusk-.*\.webp$/.test(req.pathname)) return route.abort();
    if (req.origin === base) return route.continue();
    problems.push("external request"); return route.abort();
  });
  await context.addInitScript(() => {
    localStorage.setItem("arbor.kid.readAloud.muted.studio-v2-synthetic-review", "1");
    localStorage.removeItem("arbor.kidmode.active");
  });
  const page = await context.newPage();
  if (!measure) await page.clock.install();
  page.setDefaultTimeout(45000);
  page.on("pageerror", e => problems.push(e.message));

  const press = async locator => touch ? locator.tap() : locator.click();
  const shot = name => page.screenshot({ path: path.join(output, cell.id + "-" + name + ".jpg"), quality: 89, animations: name === "end" ? "disabled" : "allow",
    mask: [page.locator(".s3-crew")] });
  const start = async id => {
    await page.goto(base + "/?studio3Overlay&months=74&lang=" + cell.lang);
    await press(page.locator('[data-studio3-all][aria-controls="s3-all-games"]'));
    await press(page.locator('#s3-all-games [data-studio3-sheet-tile="' + id + '"]'));
    const entry = page.locator("[data-studio-start],[data-play-skip],[data-game-shell]").first();
    await entry.waitFor();
    if (await page.locator("[data-studio-start]").isVisible()) await press(page.locator("[data-studio-start]"));
    await page.locator("[data-game-shell]").waitFor();
    if (await page.locator("[data-play-skip]").isVisible()) await press(page.locator("[data-play-skip]"));
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator("html").getAttribute("dir"), reduced ? "rtl" : "ltr");
  };
  try {
    await start("sneak");
    const stage = page.locator("[data-sneak-stage]");
    await stage.waitFor();
    const cdp = touch ? await context.newCDPSession(page) : null;
    if (!touch) await stage.focus();
    const pad = await page.locator("[data-sneak-pad]").boundingBox();
    assert.ok(pad && pad.width >= 44 && pad.height >= 44);
    const point = { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 };
    const change = held => touch
      ? cdp.send("Input.dispatchTouchEvent", { type: held ? "touchStart" : "touchEnd", touchPoints: held ? [point] : [] })
      : held ? page.keyboard.down("Space") : page.keyboard.up("Space");
    if (measure) {
      // Native clock. Measure receipt of the input to the changed DOM in
      // the same document, independently of transport or automation latency.
      await page.evaluate(() => {
        const field = document.querySelector("[data-sneak-stage]");
        const times = [];
        const frame = t => {
          times.push(t);
          if (times.length < 61) requestAnimationFrame(frame);
        };
        window.sample = { times };
        requestAnimationFrame(frame);
        const onInput = () => {
          const t0 = performance.now();
          const observer = new MutationObserver(() => {
            if (field.getAttribute("aria-pressed") === "true" && field.dataset.sneakPhase === "counting") {
              window.sample.response = performance.now() - t0;
              observer.disconnect();
            }
          });
          observer.observe(field, { attributes: true });
        };
        field.addEventListener("pointerdown", onInput, { once: true, capture: true });
        window.addEventListener("keydown", onInput, { once: true, capture: true });
      });
      await change(true);
      await page.waitForFunction(() => window.sample.response !== undefined);
      await page.waitForFunction(() => window.sample.times.length === 61);
      await change(false);
      const sample = await page.evaluate(() => {
        const { times, response } = window.sample;
        const intervals = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
        const round = n => Math.round(n * 10) / 10;
        return { inputDOMms: round(response), fps: round(60000 / (times[60] - times[0])),
          p50ms: round(intervals[29]), p95ms: round(intervals[56]), frames: intervals.length };
      });
      console.log("native", cell.id, JSON.stringify(sample));
      return;
    }

    // A controlled browser clock makes a complete three-tag play, one
    // deliberate miss and replay reproducible without any game test hooks.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 300));
    const observe = () => page.evaluate(() => {
      const q = s => document.querySelector(s);
      const el = q("[data-sneak-stage]");
      if (!el) return { phase: q("[data-sneak-ending]") ? "end" : "unknown" };
      const d = el.dataset;
      const bounds = el.getBoundingClientRect();
      const controls = ["[data-sneak-beacon]", "[data-sneak-pad]"].map(q).filter(Boolean);
      const within = controls.every(n => {
        const r = n.getBoundingClientRect();
        return r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom;
      });
      return { phase: d.sneakPhase, prize: d.sneakDestination, pose: d.sneakOutcome,
        signal: q("[data-sneak-signal]")?.dataset.sneakSignal, beacon: q("[data-sneak-beacon]")?.dataset.sneakBeacon,
        held: el.getAttribute("aria-pressed"), watcher: q("[data-watcher]")?.dataset.watcher,
        p: Number(q("[data-hero-at]")?.dataset.heroAt), within,
        goal: q("[data-sneak-goal]")?.dataset.sneakGoal, source: q("[data-sneak-plate]")?.dataset.sneakPlate,
        // Shared reduced-motion CSS uses 0.01 ms, one iteration. Reject
        // anything longer, including infinite or delayed movement.
        animations: controls.flatMap(c => c.getAnimations({ subtree: true }))
          .filter(a => a.effect.getComputedTiming().endTime > .011).length };
    });
    const check = s => {
      assert.equal(s.signal, s.beacon);
      assert.equal(s.goal, s.signal === "go" ? s.prize : undefined);
      assert.ok(s.within, JSON.stringify(s));
      if (reduced) assert.equal(s.animations, 0);
    };
    const initial = await observe();
    check(initial);
    assert.equal(initial.source, "courtyard");
    assert.equal(initial.signal, "go");
    assert.equal(await stage.getAttribute("aria-keyshortcuts"), "Space Enter");
    assert.ok((await stage.getAttribute("aria-label"))?.length);
    const loaded = async () => page.locator("[data-sneak-plate]").evaluate(async el => {
      for (let i = 0; i < 3; ++i) {
        try { await el.decode(); return el.naturalWidth; } catch { /* failed resource is replaced in place */ }
      }
      return 0;
    });
    assert.ok(await loaded());
    await change(true);
    await page.clock.runFor(120);
    const first = await observe();
    check(first);
    assert.equal(first.held, "true");
    assert.equal(first.phase, "counting");
    assert.ok(first.p > 0);
    await shot("go");
    let held = true, missed = false, recovered = false, stopped = false, shades = false;
    let tags = 0, last = "", verdicts = 0, lastShot = false;
    for (let i = 0; i < 1000; ++i) {
      const s = await observe();
      if (s.phase === "end") break;
      check(s);
      if (!stopped && s.signal === "stop") { stopped = true; await shot("stop"); }
      if (s.pose === "oops" && !missed) { missed = true; await shot("caught"); }
      if (missed && !recovered && s.phase === "verdict" && s.pose.startsWith("freeze-")) {
        recovered = true; await shot("safe");
      }
      if (s.watcher === "sunglasses" && !shades) {
        assert.equal(s.signal, "go"); shades = true; await shot("shades");
      }
      if (s.phase !== last) {
        if (s.phase === "tagged") tags++;
        if (s.phase === "verdict") verdicts++;
        last = s.phase;
      }
      if (s.phase === "tagged" && s.pose === "hold-up" && tags === 1 && !lastShot) {
        await shot("tag"); lastShot = true;
      }
      const want = !missed || s.signal === "go";
      if (held !== want) { await change(want); held = want; }
      // Both frame gaps stay within the real controller’s 100 ms dt cap.
      await page.clock.fastForward(100);
      await page.clock.fastForward(100);
    }
    assert.ok(missed && recovered && stopped && shades);
    assert.equal(tags, 3);
    assert.equal((await observe()).phase, "end");
    await page.clock.runFor(2200);
    const replay = page.locator("[data-kid-finish-again]");
    await replay.waitFor();
    await page.locator('[data-sneak-ending-toys="ready"]').waitFor();
    await shot("end");
    if (touch) {
      const r = await replay.boundingBox();
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    } else {
      await replay.focus();
      await page.keyboard.press("Enter");
    }
    await page.clock.runFor(80);
    await stage.waitFor();
    const next = await observe();
    check(next);
    assert.equal(next.phase, "ready");
    assert.notEqual(next.prize, initial.prize);
    assert.equal(next.source, "lanterns");
    // A zero-detail click models a switch or assistive activation.
    await stage.evaluate(el => el.click());
    await page.clock.runFor(80);
    const moved = await observe();
    assert.ok(moved.p > 0 && moved.held === "false" && moved.phase === "counting");
    assert.ok(await loaded());
    if (cell.id === "se-he") {
      const src = await page.locator("[data-sneak-plate]").getAttribute("src");
      assert.match(src, /-morning-/);
    }
    await shot("again");
    console.log("game", cell.id, JSON.stringify({ tags, verdicts, missed, recovered, shades,
      first: initial.prize, second: next.prize, art: cell.id === "se-he" ? "fallback" : next.source }));
  } finally { await context.close(); }
}

try {
  const selection = process.argv.slice(2);
  const cells = DEVICE_VIEWPORTS.filter(cell => /^(mobile|landscape|desktop|se)-/.test(cell.id)
    && (!selection.length || selection.includes(cell.id)));
  assert.ok(cells.length);
  for (const cell of cells) {
    if (!process.env.PLAY_ONLY) await exercise(cell, true);
    if (!process.env.MEASURE_ONLY) await exercise(cell);
  }
  assert.deepEqual(problems, []);
} finally { await browser.close(); server.close(); }
