/** Local Kids Studio exercise at 74 months. Build scripts/studio-v2-preview
 * first, then run node scripts/kids-trail-toys-browser.mjs from app.
 * Supply a viewport id to repeat one case. No network beyond loopback.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";

const output = "output/kids-trail-toys";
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
  page.setDefaultTimeout(36000);
  page.on("pageerror", e => problems.push(e.message));

  const press = async locator => touch ? locator.tap() : locator.click();
  const shot = name => page.screenshot({ path: path.join(output, cell.id + "-" + name + ".jpg"), quality: 89,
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
    const find = query => page.locator(query);
    const assertFits = async query => {
      await find(query).first().waitFor();
      const boxes = await find(query).evaluateAll(els => els.filter(el => el.offsetWidth).map(el => {
        const b = el.getBoundingClientRect();
        return [b.left, b.top, b.right, b.bottom, b.width, b.height].map(Math.round);
      }));
      assert.ok(boxes.length);
      for (const [x,y,r,b,w,h] of boxes) {
        assert.ok(x >= -1 && y >= 0 && r <= cell.w+1 && b <= cell.h+1 && w >= 44 && h >= 44, cell.id+" "+query+" "+JSON.stringify(boxes));
      }
    };
    const hit = async query => {
      await assertFits(query);
      const item = find(query);
      assert.ok(await item.isEnabled());
      if (touch) await item.tap();
      else await item.press("Enter");
    };
    const phase = async name => find("[data-phase="+name+"]").waitFor();
    const chosen = process.env.TRIAL;
    const includes = id => !chosen || chosen.split(",").includes(id);
    const replay = async () => {
      await press(page.getByRole("button", { name: reduced ? "לשחק שוב" : "Play again", exact:true }));
      const start = find("[data-studio-start]");
      await start.or(find("[data-game-shell]")).first().waitFor();
      if (await start.isVisible()) await press(start);
    };
    if (includes("puzzle")) {
      await start("puzzle");
      const blocked = cell.id === "desktop-he";
      if (blocked) {
        // Repeat with Canvas unavailable. The Studio illustration is the fallback.
        await context.addInitScript(() => {
          const getContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (...args) {
            return this.matches(".oops-enamel") ? null : getContext.apply(this,args);
          };
        });
        await start("puzzle");
      }
      await find("[data-order='2']").waitFor();
      assert.equal(await find(".oops-enamel[data-ready=true]").count(),blocked ? 0 : 5);
      if (blocked) assert.ok(await find(".oops-petal__art").first().isVisible());
      await shot("flower-watch");
      await phase("copy"); await assertFits(".oops-petal");
      const clue = async () => {
        await hit("[data-oops-clue]");
        return await find(".oops-petal[data-hint=true]").getAttribute("data-petal");
      };
      const first = await clue(); assert.ok(first);
      await shot("flower-hint");
      await hit('[data-petal="'+first+'"]');
      const second = await clue();
      const miss = [0,1,2,3,4].find(i => ![first,second].includes(String(i)));
      await hit('[data-petal="'+miss+'"]');
      const repair = async () => {
        await phase("jam"); await hit("[data-control=oops-pause]"); await phase("undo");
        while (await find("[data-phase=undo]").count()) {
          await hit(".oops-petal[aria-disabled=false]");
        }
        await phase("reset"); await hit("[data-control=oops-restart]"); await phase("copy");
      };
      await phase("jam"); await shot("flower-stuck");
      await repair();
      assert.equal(await clue(),first);
      await hit(".oops-petal[data-hint=true]");
      assert.equal(await clue(),second);
      await hit(".oops-petal[data-hint=true]");
      await clue(); await hit(".oops-petal[data-hint=true]");
      await phase("bloom");
      await page.waitForTimeout(370); await shot("flower-bloom");
      if (/^(mobile-he|desktop-en)$/.test(cell.id)) {
        for (const size of [4,5]) {
          await phase("copy");
          if (size === 4) {
            await clue(); await hit(".oops-petal[data-hint=true]");
            await repair();
          }
          for(let n=0; n<size; n++){ await clue(); await hit(".oops-petal[data-hint=true]"); }
          await phase("bloom");
        }
        await replay();
        await phase("copy"); assert.notEqual(await clue(),first);
        await shot("flower-replay");
      }
      console.log(cell.id, "flower passed",blocked ? "with fallback" : "with hinges");
    }
    if (includes("pattern")) {
      await start("pattern"); await phase("spin");
      await assertFits(".sun-spinner"); await assertFits("[data-plan]"); await assertFits(".sun-pad");
      await shot("path-choice");
      await hit("[data-plan='2']"); await phase("count");
      assert.equal(await find(".sun-spinner").getAttribute("data-face"),"2");
      assert.equal(await find(".sun-spinner__hub").evaluate(e=>getComputedStyle(e).animationName),"none");
      assert.equal(await find(".sun-spinner__pips i").count(),2);
      await hit("[data-pad='1']"); await hit("[data-pad='3']");
      await find("[data-pad='2'][data-hint=true]").waitFor();
      await shot("path-recount"); await hit("[data-pad='2']");
      await phase("spin"); await find(".sun-flower[data-lit='1']").waitFor(); await shot("path-arrive");
      if (/^(mobile-he|desktop-en)$/.test(cell.id)) {
        for(const [stride, to] of [[3,5],[3,8],[2,10]]) {
          await hit('[data-plan="'+stride+'"]'); await hit('[data-pad="'+to+'"]');
          if(to === 8) { await phase("make-room"); await hit(".sun-far__pad"); await phase("spin"); assert.equal(await find("[data-plan]").count(),2); }
        }
        await replay();
        await hit("[data-plan='1']"); await hit("[data-pad='1']"); await phase("spin");
        await find(".sun-flower[data-lit='0']").waitFor(); await shot("path-replay");
      }
      await hit(".sun-spinner"); await phase("count");
      console.log(cell.id,"sun passed");
    }
    if (includes("fox")) {
      await start("fox-trail"); await find("[data-ft-practice]").waitFor();
      await page.waitForTimeout(1350);
      await assertFits("[data-ft-go]"); await shot("pep-choose");
      await hit("[data-ft-practice]");
      await find(".ft-world[data-act=running][data-pace=practice]").waitFor();
      await hit("[data-ft-key=jump]"); await page.waitForTimeout(250); await shot("pep-air");
      await hit("[data-ft-key=roll]");
      await start("fox-trail"); await hit("[data-ft-go]");
      await find(".ft-world[data-act=running][data-pace=run]").waitFor();
      console.log(cell.id,"pep passed");
    }
    if (includes("boat")) {
      const courses = [];
      for(const bank of ["far","near"]) {
        await start("paper-boat");
        await assertFits("[data-pb-launch]");
        assert.equal(await find("[data-pb-wheel]:visible").count(),0);
        if(bank === "far") await shot("boat-choose");
        await hit("[data-pb-launch="+bank+"]");
        const water = find(".pb-root[data-pb-launched=true]"); await water.waitFor();
        const wheel = find("[data-pb-wheel]"); await wheel.waitFor();
        courses.push([await water.getAttribute("data-pb-course"),await water.getAttribute("data-pb-stream"),await wheel.getAttribute("aria-valuenow")]);
        assert.equal(await find(".pb-root .play-stage").evaluate(el=>el.scrollTop),0);
        await shot("boat-"+bank);
        await hit("[data-pb-steer=left]");
      }
      assert.ok(courses[0].every((v,i)=> v !== null && v !== courses[1][i]));
      console.log(cell.id,"boat passed",JSON.stringify(courses));
    }
    if (includes("wind")) {
      await start("windup-race");
      await hit("[data-wr-wind]");
      const forecast = find("[data-wr-reach]");
      const distance = Number(await forecast.getAttribute("data-wr-reach"));
      assert.ok(distance > 0 && distance < 1);
      await shot("wind-first");
      await hit("[data-wr-wind]"); await hit("[data-wr-wind]");
      assert.ok(Number(await forecast.getAttribute("data-wr-reach")) > distance);
      const visible = await forecast.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const dock = document.querySelector(".wr .play-dock").getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight + 1
          && (rect.right <= dock.left || rect.left >= dock.right || rect.bottom <= dock.top)
          && el.closest(".play-stage").scrollTop === 0;
      });
      assert.ok(visible, cell.id + " forecast, controls and coach must stay in view");
      await shot("wind-third"); await hit("[data-wr-go]");
      await find('[data-adventure=windup-race][data-phase=running]').waitFor();
      await shot("wind-run");
      console.log(cell.id,"wind passed");
    }
    if (includes("crank")) {
      await start("crank-works");
      const wheel = find("[data-crank-wheel]");
      const read = async () => Number(await wheel.getAttribute("aria-valuenow"));
      await find("[data-crank-reverse]").waitFor();
      await page.waitForTimeout(380);
      const initial = await read();
      await shot("crank-choice"); await hit("[data-crank-reverse]");
      const changed = async (from,direction) => {
        await page.waitForFunction(([from,direction,quiet])=>{
          const current = Number(document.querySelector("[data-crank-wheel]")?.getAttribute("aria-valuenow"));
          const delta = (direction * (current-from) + 360) % 360;
          return quiet ? delta === 90 : delta > 0;
        }, [from,direction,reduced]);
      };
      await changed(initial,-1);
      const reverse = await read(); await shot("crank-reverse");
      if (reduced) assert.equal((initial-reverse+360)%360,90);
      await hit("[data-crank-turn]");
      await changed(reverse,1);
      if (reduced) assert.equal(await read(),initial);
      await shot("crank-forward");
      console.log(cell.id,"crank passed",initial,reverse,await read());
    }
    if (includes("mammoth")) {
      await start("ice-age-friend"); const wipe = "[data-iaf-assist=frost]";
      await hit(wipe); await find(".iaf-world[data-eye=seen]").waitFor(); await shot("mammoth-wipe");
      for(let i=0;i<10 && await find(wipe).isVisible();i++) {
        await page.waitForTimeout(380);
        if (await find(wipe).isVisible()) {
          // Keep this press bound to its current action. Locator retries can wait
          // through the entire next step if the last frost melts during the tap.
          const button = await page.$(wipe);
          if (!button) break;
          try {
            if (touch) await button.tap(); else await button.press("Enter");
          } catch (e) {
            if (await find(wipe).count()) throw e;
            await find("[data-iaf-assist=hello]").waitFor();
          } finally {
            await button.dispose();
          }
        }
      }
      await find("[data-iaf-assist=hello]").waitFor(); await shot("mammoth-hello");
      const greeting = await find("[data-iaf-assist=hello]").boundingBox();
      assert.ok(greeting.height >= 48 && greeting.width >= 48, "Keep the greeting large enough during press feedback");
      // Each greeting adds half a step. The existing idle helper can finish
      // the second half while a tap is waiting for its target to settle.
      const hello = "[data-iaf-assist=hello]", trace = "[data-iaf-assist=trace]";
      await hit(hello);
      await page.waitForTimeout(420);
      if (await find(hello).isVisible()) {
        try {
          if (touch) await find(hello).tap({timeout:8000});
          else await find(hello).press("Enter",{timeout:8000});
        } catch(e) {
          if (!(await find(trace).isVisible())) throw e;
        }
      }
      await find(trace).waitFor(); await hit(trace);
      console.log(cell.id,"mammoth passed");
    }
  } finally { await context.close(); }
}

try {
  const selection = process.argv.slice(2);
  const cells = DEVICE_VIEWPORTS.filter(cell=>/^(mobile|landscape|desktop|se)-/.test(cell.id)
    && (!selection.length || selection.includes(cell.id)));
  assert.ok(cells.length);
  for (const cell of cells) await exercise(cell);
  assert.deepEqual(problems,[]);
} finally {await browser.close();server.close()}
