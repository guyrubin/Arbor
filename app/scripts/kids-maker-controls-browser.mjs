/** Real Kids Studio overlay, disposable synthetic child. From app/ after
 * vite build --config scripts/studio-v2-preview/vite.config.ts:
 * node scripts/kids-maker-controls-browser.mjs
 * The original Studio part 21 still owns menu and back navigation checks.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";

const output = "output/maker-controls";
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
  page.setDefaultTimeout(28000);
  page.on("pageerror", e => problems.push(e.message));
  const press = async locator => touch ? locator.tap() : locator.click();
  const shot = name => page.screenshot({ path: path.join(output, cell.id + "-" + name + ".jpg"), quality: 89 });
  const open = async id => {
    await page.goto(base + "/?studio3Overlay&months=74&lang=" + cell.lang);
    await press(page.locator('[data-studio3-all][aria-controls="s3-all-games"]'));
    await press(page.locator('#s3-all-games [data-studio3-sheet-tile="' + id + '"]'));
    const intro = page.locator("[data-studio-start]");
    const world = page.locator(({ "tiny-builders":"[data-tiny-touch]", "maker-desk":".md-room", "season-dial":"[data-sd-scene]" })[id]);
    await intro.or(world).first().waitFor({ state: "attached" });
    if (await intro.isVisible()) await press(intro);
    await world.waitFor({ state: "attached" });
    const skip = page.locator("[data-play-skip]");
    if (await skip.isVisible()) await press(skip);
    const ready = ({ "tiny-builders":"[data-tiny-piece]", "maker-desk":"[data-tool=proofLens]", "season-dial":"[data-sd-dial]" })[id];
    await page.locator(ready).first().waitFor();
    await page.evaluate(()=>document.fonts.ready);
    // Wait for the physical pieces to settle after the opening drop.
    await page.waitForTimeout(id === "tiny-builders" && !reduced ? 2700 : 550);
  };
  const inspect = locator => locator.evaluateAll(nodes => nodes.map(el => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return { id: el.dataset.tinyPiece || el.className, x:rect.x, y:rect.y, w:rect.width, h:rect.height,
      receives: el.contains(hit), tab:el.tabIndex, label:el.getAttribute("aria-label") };
  }));
  function reachable(b) {
    assert.ok(b.receives && b.x >= 0 && b.y >= 0 && b.w >= 44 && b.h >= 44
      && b.x + b.w <= cell.w + .5 && b.y + b.h <= cell.h + .5, cell.id + " " + JSON.stringify(b));
  }
  try {
    await open("tiny-builders");
    const parts = page.locator("[data-tiny-piece]");
    const boxes = await inspect(parts);
    assert.equal(boxes.length, 7);
    for (const a of boxes) {
      reachable(a);
      for (const b of boxes) if (a !== b) {
        assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
          cell.id + " " + a.id + " overlaps " + b.id);
      }
    }
    await shot("tiny");
    for (const b of boxes) {
      const part = page.locator('[data-tiny-piece="' + b.id + '"]');
      await press(part);
      assert.equal(await part.getAttribute("aria-pressed"), "true", cell.id + " picked " + b.id);
      await press(part);
      await part.waitFor({state:"detached"});
    }
    await page.locator('[data-tiny-touch][data-phase="spin"]').waitFor();
    console.log(cell.id,"seven distinct parts placed");

    await open("season-dial");
    const lab = page.locator("[data-sd-lab]");
    const [labBox] = await inspect(lab);
    reachable(labBox);
    await press(lab);
    const dial = page.locator("[data-sd-dial]");
    const was = await dial.getAttribute("aria-valuenow");
    await dial.press("PageUp");
    await page.waitForFunction(v => document.querySelector("[data-sd-dial]").getAttribute("aria-valuenow") !== v, was);
    await shot("season");
    console.log(cell.id, "lab",labBox.w,labBox.h,"slider moved");

    await open("maker-desk");
    // On compact phones the idle hint is longer than the opening line.
    if (cell.w <= 470) await page.waitForTimeout(2100);
    const glass = page.locator(".md-windows:visible");
    const panes = await inspect(glass);
    assert.equal(panes.length,1);
    reachable(panes[0]);
    const state = await glass.getAttribute("aria-pressed");
    await press(glass);
    assert.notEqual(await glass.getAttribute("aria-pressed"), state);
    await glass.press("Enter");
    assert.equal(await glass.getAttribute("aria-pressed"), state);
    await shot("desk");
    const pads = page.locator(".md-tile:visible");
    await page.keyboard.press("Tab");
    if (await pads.count()) {
      const targets = await inspect(pads);
      assert.equal(targets.length,3);
      targets.forEach(reachable);
      assert.deepEqual(targets.map(p => p.tab), [0,-1,-1]);
      assert.equal(new Set(targets.map(p => p.label)).size,3);
      const focus = () => page.evaluate(()=>document.activeElement?.getAttribute("data-at"));
      assert.equal(await focus(),"0");
      for (const [key, index] of [["ArrowRight","1"],["End","2"],["Home","0"],["ArrowLeft","2"]]) {
        await page.keyboard.press(key);
        assert.equal(await focus(),index);
        await page.keyboard.press("Space");
        await page.locator('.md-tile[data-at="'+index+'"] img[data-press="true"]').waitFor();
      }
      await page.keyboard.press("Tab");
    }
    assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute("data-tool")),"proofLens");
    for (const name of ["proofLens","leafLab","clearPatch"]) await press(page.locator('[data-tool="'+name+'"]'));
    await page.locator('[data-spot="pc"][data-awake=true]').waitFor();
    await press(page.locator('[data-spot="pc"]'));
    await page.locator('[data-program="bounce"].md-icon').waitFor();
    console.log(cell.id,"window toggle, pad navigation, computer opened");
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
} finally { await browser.close(); server.close(); }
