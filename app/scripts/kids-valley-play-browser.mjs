/** Real Kids Studio overlay, disposable synthetic child. From app/ after
 * vite build --config scripts/studio-v2-preview/vite.config.ts:
 * node scripts/kids-valley-play-browser.mjs
 * The original Studio part 21 still owns menu and back navigation checks.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";

const output = "output/kids-valley-play";
await mkdir(output, { recursive: true });
const mime = { ".js":"text/javascript", ".css":"text/css", ".html":"text/html", ".webp":"image/webp",
  ".woff2":"font/woff2", ".mp3":"audio/mpeg", ".png":"image/png", ".svg":"image/svg+xml" };
const problems = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost").pathname;
  if (url === "/_proof/hero/sheet.json") {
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

async function exercise(cell) {
  const touch = !cell.id.startsWith("desktop");
  const reduced = cell.lang === "he";
  const context = await browser.newContext({ viewport: { width: cell.w, height: cell.h }, hasTouch: touch, isMobile: touch,
    reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block" });
  await context.route("**/*", route => {
    if (new URL(route.request().url()).origin === base) return route.continue();
    problems.push("external request"); return route.abort();
  });
  await context.addInitScript(() => {
    localStorage.setItem("arbor.kid.readAloud.muted.studio-v2-synthetic-review", "1");
    localStorage.removeItem("arbor.kidmode.active");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", e => problems.push(e.message));
  const pointer = touch && await context.newCDPSession(page);
  const drag = async (type, point) => {
    assert.ok(pointer);
    await pointer.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ x: point[0], y: point[1] }] : [] });
  };
  const press = async locator => touch ? locator.tap() : locator.click();
  const shot = name => page.screenshot({ path: path.join(output, cell.id + "-" + name + ".jpg"), quality: 89 });
  const open = async (id, short = true) => {
    await page.goto(base + "/?studio3Overlay&months=74&lang=" + cell.lang);
    await press(page.locator('[data-studio3-all][aria-controls="s3-all-games"]'));
    const key = short ? "data-valley-game" : "data-studio3-sheet-tile";
    await press(page.locator('#s3-all-games [' + key + '="' + id + '"]'));
    if (!short) await press(page.locator("[data-studio-start]"));
    await page.locator(short ? "[data-valley-play]" : id === "feelings-forest" ? ".forest-choices" : ".studio-sound-choices").waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator("html").getAttribute("dir"), cell.lang === "he" ? "rtl" : "ltr");
  };
  const complete = () => page.locator('[data-valley-play][data-complete=true]').waitFor();
  const center = async locator => {
    const box = await locator.boundingBox();
    assert.ok(box && box.width >= 43.9 && box.height >= 43.9);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const playValley = async () => {
    await open("hoop-hop");
    const pad = page.locator("[data-vg-pad]").first();
    assert.equal(await page.locator(".vg-read").count(), 0);
    await page.locator('.vg-hoop[data-rendered=true]').first().waitFor();
    await shot("first");
    await press(page.locator("[data-vg-bounce]"));
    await page.locator('[data-vg-pad][data-cue=true]').waitFor();
    assert.equal(await page.locator("[data-vg-next]").count(), 0);
    await shot("miss");
    if (touch) {
      const [x,y] = await center(pad);
      const hoop = await page.locator(".vg-hoop").boundingBox();
      await drag("touchStart", [x,y]);
      for (let step = 1; step <= 8; step++) {
        await drag("touchMove", [x,y + (hoop.y - y) * step / 8]);
      }
      // Stop on the chosen setting, then lift. Otherwise Chromium can
      // interpret a fast synthetic swipe and the next tap as a fling.
      await page.waitForTimeout(240);
      await drag("touchEnd");
    } else {
      await pad.press("ArrowUp");
    }
    await page.locator('.vg-hoop[data-aligned=true]').waitFor();
    await shot("aim");
    // Dispatch the next touch on the same input session as the drag.
    const launch = page.locator("[data-vg-bounce]");
    if (touch) {
      await drag("touchStart", await center(launch));
      await drag("touchEnd");
    } else await press(launch);
    await complete();
    await shot("caught");
    await press(page.locator("[data-vg-next]"));
    await page.locator('[data-vg-pad="1"]').waitFor();
    await page.locator('.vg-hoop[data-rendered=true]').first().waitFor();
    await shot("course");
    // Finish the teaching course using the same tap controls. Replay
    // begins with two independently aimed pads instead of one.
    const pads = page.locator("[data-vg-pad]");
    const next = page.locator("[data-vg-next]");
    const solve = async count => {
      assert.equal(await pads.count(), count);
      for (let i=0; i<count; i++) {
        await press(pads.nth(i));
        if (i % 2) await press(pads.nth(i));
      }
      assert.equal(await page.locator('.vg-hoop[data-aligned=true]').count(), count);
      await press(page.locator("[data-vg-bounce]")); await complete();
    };
    for (const count of [2,3,3]) { await solve(count); await press(next); }
    await page.locator('[data-vg-pad="1"]').waitFor();
    assert.equal(await pads.count(), 2);
    assert.equal(await page.locator('.vg-steps i[data-lit=true]').count(), 0);
    await shot("replay");
    await solve(2);
    await shot("replay-caught");

    await open("bloom-brook");
    const turn = cell => press(page.locator('[data-vg-turn="' + cell + '"]'));
    await turn(1);
    assert.equal(await page.locator('[data-wet=true]').count(), 0);
    await press(page.locator(".vg-tools .vg-tool").nth(1));
    assert.equal(await page.locator('[data-wet=true]').count(), 1);
    await turn(4); await complete();
    await press(page.locator("[data-vg-next]"));
    await page.locator('[data-vg-turn="3"]').waitFor();
    assert.equal(await page.locator(".vg-tile svg").first().evaluate(el => getComputedStyle(el).animationName), "none");
    await shot("canals");
    for (let garden=1; garden<4; garden++) {
      for (let moves=0; !await next.isVisible() && moves<48; moves++) {
        await press(page.locator("[data-vg-hint]"));
        await press(page.locator('[data-vg-turn][data-cue=true]'));
      }
      await complete();
      await press(next);
    }
    assert.equal(await page.locator("[data-vg-turn]").count(), 4);
    assert.equal(await page.locator('[data-vg-turn="0"][data-wet=true]').count(), 1);
    await shot("garden-replay");

    await open("star-stitch");
    const star = i => page.locator('[data-vg-star="' + i + '"]');
    if (touch) {
      const [x,y] = await center(star(0));
      await drag("touchStart", [x,y]);
      for (const i of [1,2,3,4,1]) {
        await drag("touchMove", await center(star(i)));
        await page.locator('[data-vg-star="' + i + '"][data-current=true]').waitFor();
      }
      await drag("touchEnd");
    } else {
      for (const i of [1,4,3,2,1]) await star(i).press("Enter");
    }
    await complete();
    assert.equal(await page.locator(".vg-facets polygon").count(), 2);
    if (reduced) assert.equal(await page.locator(".vg").evaluate(el => el.getAnimations({subtree:true}).length), 0);
    else await page.locator(".vg-facets").evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    await shot("kite");
  };
  try {
    if (cell.w > 320) await playValley();
    for (const id of cell.w === 320 ? ["feelings-forest"] : ["feelings-forest", "sound-explorer"]) {
      await open(id, false);
      const buttons = page.locator(id === "feelings-forest" ? "[data-feeling]" : ".studio-sound-choice");
      assert.equal(await buttons.count(), id === "feelings-forest" ? 4 : 3);
      await shot(id);
      for (const button of await buttons.all()) {
        const [x,y] = await center(button);
        const box = await button.boundingBox();
        assert.ok(box.y + box.height <= cell.h + 1 && box.y >= 0 && box.x >= -1 && box.x + box.width <= cell.w + 1,
          cell.id + " " + id + " choice off screen " + JSON.stringify(box));
        assert.ok(await button.evaluate((el,[x,y]) => el.contains(document.elementFromPoint(x,y)), [x,y]));
      }
      if (id === "feelings-forest") {
        const scenes = new Set();
        for (let play=0; play<2; play++) {
          for (let scene=0;scene<3;scene++) {
            const line = await page.locator(".forest-story p").innerText();
            assert.ok(!scenes.has(line), cell.id + " repeated a story on replay");
            scenes.add(line);
            if (cell.w === 320) {
              const boxes = await buttons.evaluateAll(els => els.map(el => {
                const rect = el.getBoundingClientRect();
                const hit = document.elementFromPoint(rect.left+rect.width/2, rect.top+rect.height/2);
                const label = el.querySelector("span:last-child");
                const text = document.createRange();
                text.selectNodeContents(label);
                const lines = new Set([...text.getClientRects()].map(r => Math.round(r.top))).size;
                return { left: rect.left, right: rect.right, top:rect.top, bottom:rect.bottom,
                  height:rect.height, hit:el.contains(hit), lines, fits:el.scrollWidth <= el.clientWidth + 1 };
              }));
              assert.ok(boxes.length >= 3 && boxes.every(b=>b.top>=0 && b.height>=44 && b.bottom<=cell.h-4 && b.hit
                && b.left >= 0 && b.right <= cell.w && b.lines === 1 && b.fits),
                cell.id + " scene " + scenes.size + JSON.stringify(boxes));
              await shot("scene-"+scenes.size);
              console.log(cell.id, scenes.size, boxes.length, Math.max(...boxes.map(b=>b.bottom)));
            }
            const support = page.locator(".forest-choices--support button");
            for (const option of await buttons.all()) {
              if (await support.first().isVisible()) break;
              await press(option);
            }
            await press(support.nth(scene));
            await press(page.locator(".adventure-go"));
          }
          const replay = page.getByRole("button", { name: cell.lang === "he" ? "לשחק שוב" : "Play again", exact:true });
          await replay.waitFor();
          if (!play) {
            await press(replay);
            const start = page.locator("[data-studio-start]");
            await start.or(buttons.first()).first().waitFor();
            if (await start.isVisible()) await press(start);
          }
        }
        assert.equal(scenes.size, 6);
      }
      if (id === "sound-explorer") {
        const labels = await buttons.allInnerTexts();
        // Play again belongs to Studio, which remounts the game. Verify
        // the clue and the accepted answer on three actual sittings.
        const clues = [];
        for (let play = 0; play < 3; play++) {
          for (let round = 0; round < 3; round++) {
            const clue = await page.locator(".studio-sound-clue").innerText();
            const index = (play + round) % 3;
            if (play === 0) clues.push(clue);
            else assert.equal(clue, clues[index]);
            assert.deepEqual(await buttons.allInnerTexts(), labels);
            if (round === 0 && play === 1) await shot("sound-replay");
            const target = buttons.nth(index);
            await press(target);
            assert.equal(await target.getAttribute("aria-pressed"), "true");
            await press(page.locator(".studio-game-actions .studio-game-button--go:enabled").last());
          }
          const again = page.getByRole("button", { name: cell.lang === "he" ? "לשחק שוב" : "Play again", exact:true });
          await again.waitFor();
          if (play < 2) {
            await press(again);
            const start = page.locator("[data-studio-start]");
            await start.or(buttons.first()).first().waitFor();
            if (await start.isVisible()) await press(start);
          }
        }
        assert.equal(new Set(clues).size, 3);
      }
    }
    console.log(cell.id, "passed");
  } finally { await context.close(); }
}

try {
  const cells = [...DEVICE_VIEWPORTS.filter(cell => /^(mobile|landscape|desktop)-/.test(cell.id)),
    ...["en","he"].map(lang=>({id:"small-"+lang,lang,w:320,h:568}))];
  const selection = process.argv.slice(2);
  const chosen = cells.filter(cell=>!selection.length || selection.includes(cell.id));
  assert.ok(chosen.length);
  for (const cell of chosen) await exercise(cell);
  assert.deepEqual(problems, []);
} finally {
  await browser.close(); server.close();
}
