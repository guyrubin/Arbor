/** Local Kids Studio exercise at 120 months. Build scripts/studio-v2-preview
 * first, then run node scripts/kids-older-play-browser.mjs from app.
 * Supply a viewport id to repeat one case. No network beyond loopback.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";

const output = "output/kids-older-play";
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
  page.setDefaultTimeout(28000);
  page.on("pageerror", e => problems.push(e.message));

  const press = async locator => touch ? locator.tap() : locator.click();
  const shot = name => page.screenshot({ path: path.join(output, cell.id + "-" + name + ".jpg"), quality: 89,
    mask: [page.locator(".s3-crew")] });
  const start = async id => {
    await page.goto(base + "/?studio3Overlay&months=120&lang=" + cell.lang);
    await press(page.locator('[data-studio3-all][aria-controls="s3-all-games"]'));
    const tiles = page.locator('#s3-all-games [data-horizon-game],#s3-all-games [data-studio3-sheet-tile],#s3-all-games [data-valley-game]');
    await tiles.first().waitFor();
    assert.equal(await tiles.count(),4);
    const key = id === "echo-heist" ? "data-horizon-game" : "data-studio3-sheet-tile";
    await press(page.locator('#s3-all-games [' + key + '="' + id + '"]'));
    assert.equal(await page.locator("html").getAttribute("dir"), reduced ? "rtl" : "ltr");
  };
  try {
    await start("chaos-garage");
    const challenge = page.locator("[data-garage-trial]");
    await challenge.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await challenge.inputValue(), "flag");
    const drive = async (key, outcome, won, compare = false) => {
      await press(page.locator("[data-studio3-test]"));
      await page.locator('[data-studio3-run="ready"]').waitFor();
      await press(page.locator("[data-studio3-go]"));
      if (!reduced && won) {
        await page.waitForTimeout(outcome === "loop" ? 1630 : 1020);
        await shot(key + "-flight");
        // Wheel centres should remain on the body sockets as they turn.
        const pinned = await page.locator("[data-trial-car] .s3-car__wheel").evaluateAll(els =>
          els.every(el => getComputedStyle(el).translate === "-50% -50%" && getComputedStyle(el).transform === "none"));
        assert.ok(pinned);
      }
      const result = page.locator('[data-studio3-run="done"]');
      await result.waitFor({timeout:20000});
      assert.equal(await result.locator("[data-studio3-outcome]").getAttribute("data-studio3-outcome"),outcome);
      assert.equal(await result.locator("[data-trial-result]").getAttribute("data-done"),String(won));
      if (!won) {
        assert.equal(await result.locator("[data-studio3-crew-cheer]").count(),0);
        if (key === "wheels") {
          const text = await result.locator("[data-trial-result]").innerText();
          assert.match(text,/flag|דגל/); assert.match(text,/once|פעם אחת/);
          assert.doesNotMatch(text,/wheels|גלגלים/);
        }
      }
      const lines = await result.locator(".s3-trace polyline").evaluateAll(els=>els.map(el=>el.getAttribute("points")));
      assert.equal(lines.length,compare ? 2 : 1);
      if (compare) assert.notEqual(lines[0],lines[1]);
      await shot(key);
      const again = page.locator("[data-studio3-again]");
      assert.ok((await again.boundingBox()).height >= 43.9);
      await press(again); await challenge.waitFor();
    };
    await drive("short","short",false);
    await press(page.locator('[data-studio3-wheels="big"]'));
    await drive("wheels","jump",false,true);
    await press(page.locator('[data-studio3-addon="flag"]'));
    await press(page.locator("[data-studio3-wind]"));
    await drive("flag","jump",true,true);
    await challenge.selectOption("bounce");
    await press(page.locator('[data-studio3-addon="bumper"]'));
    await drive("bounce","boing",true,true);
    await challenge.selectOption("loop");
    await press(page.locator('[data-studio3-wheels="bouncy"]'));
    await press(page.locator('[data-studio3-addon="wing"]'));
    await press(page.locator("[data-studio3-wind]"));
    await drive("loop","loop",true,true);
    assert.equal(await page.locator("[data-studio3-rover]").getAttribute("data-studio3-rover"), "bouncy:3:wing");
    await challenge.selectOption("free");
    assert.equal(await challenge.inputValue(),"free");
    console.log(cell.id,"garage passed");

    await start("echo-heist");
    const game = page.locator('[data-horizon="echo-heist"]');
    await game.waitFor();
    assert.equal(await game.getAttribute("data-pace"), "expert");
    const action = game.locator("[data-echo-collect]");
    const points = game.locator("[data-horizon-points]");
    const timer = game.locator(".hzn__hud span").first();
    const bank = game.getByRole("button", { name: /^(Bank|לשמור) 100$/ });
    await page.evaluate(()=>document.fonts.ready);
    await shot("opening");
    const key = await action.boundingBox();
    const x = key.x + key.width / 2, y = key.y + key.height / 2;
    for(let tap = 0; tap < 21; tap++) {
      if(touch) await page.touchscreen.tap(x,y); else await page.mouse.click(x,y);
      await page.waitForTimeout(110);
      assert.equal(await points.innerText(),"0");
      assert.ok(await action.evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[x,y]));
    }
    await shot("collect-only");
    await start("echo-heist");
    await action.waitFor();
    const before = await action.boundingBox();
    await press(action); await bank.waitFor();
    const vault = await bank.boundingBox();
    await page.waitForTimeout(1650);
    assert.ok(await bank.isVisible());
    if (cell.id.startsWith("landscape-")) {
      const buttons = await game.locator(".hzn__row > button").evaluateAll(nodes => nodes.map(el => ({
        text: el.textContent, width: el.clientWidth, content: el.scrollWidth,
        target: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height,
      })));
      assert.equal(buttons.length,4);
      for (const b of buttons) {
        assert.ok(b.target >= 44 && b.height >= 44, `${cell.id}: undersized Echo control ${b.text}`);
        assert.ok(b.content <= b.width + 1, `${cell.id}: clipped Echo label ${b.text}`);
      }
    }
    assert.ok(before.x + before.width <= vault.x || vault.x + vault.width <= before.x);
    assert.equal(await points.innerText(),"0");
    await press(bank);
    await shot("bag");
    await page.waitForFunction(()=>document.querySelector('[data-horizon-points]')?.textContent === "100");
    await shot("saved");
    await press(game.locator('button[aria-label]').last());
    await page.locator('[data-phase=paused]').waitFor();
    const frozen = await timer.innerText();
    await page.waitForTimeout(350);
    assert.equal(await timer.innerText(),frozen);
    await press(game.locator(".hzn__primary").first());
    await page.locator('[data-phase=play]').waitFor();
    await press(game.locator("[data-horizon-dash]"));
    await bank.waitFor();
    await shot("carrying");
    await game.getByText(/shadow took|הצל לקח/).waitFor({timeout:15000});
    await shot("recovery");
    assert.equal(await points.innerText(),"100");
    await press(action); await bank.waitFor();
    await press(bank);
    await page.waitForFunction(()=>document.querySelector('[data-horizon-points]')?.textContent === "200");
    if (cell.id === "mobile-he" || cell.id === "desktop-en") {
      const replay = game.locator("[data-horizon-replay]");
      await replay.waitFor({timeout:165000});
      assert.match(await timer.innerText(),/^0 /);
      await shot("zero");
      await press(replay);
      await page.locator('[data-phase=ready]').waitFor();
      assert.equal(await points.innerText(),"0");
      await shot("new-route"); await press(action); await bank.waitFor();
    }
    console.log(cell.id,"echo passed");
  } finally { await context.close(); }
}

try {
  const selection = process.argv.slice(2);
  const cells = DEVICE_VIEWPORTS.filter(cell=>/^(mobile|landscape|desktop)-/.test(cell.id)
    && (!selection.length || selection.includes(cell.id)));
  assert.ok(cells.length);
  for (const cell of cells) await exercise(cell);
  assert.deepEqual(problems,[]);
} finally {await browser.close();server.close()}
