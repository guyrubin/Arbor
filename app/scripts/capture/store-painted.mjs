/**
 * Painted Home store proofs. In a clean release checkout, run the local app with
 * MODEL_PROVIDER=mock, local sandbox storage and no Firebase client configuration.
 * From app/: npx tsx scripts/capture/store-painted.mjs [port]
 * Writes review drafts under sweeps/ only. Never uploads or replaces store media.
 */
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildDemoFamily } from "../../src/demo/demoFamily.ts";
import { PAGE_TZ, SWEEP_CLOCK, sweepClock } from "./sweep-clock.mjs";

const port = Number(process.argv[2] ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Expected a local port");
const base = "http://127.0.0.1:" + port;
const revision = process.env.ARBOR_CAPTURE_SHA;
import { installOfflineFonts, captureFontContextOptions } from "./font-runtime.mjs";
const cell = process.env.ARBOR_CAPTURE_VIEWPORT;
const targets = [
  ["iPhone 6.7", 430, 932, 3], ["iPad Pro 13", 1032, 1376, 2],
  ["phoneScreenshots", 360, 720, 3], ["sevenInchScreenshots", 600, 960, 2],
  ["tenInchScreenshots", 800, 1280, 2],
];
const routes = ["overview", "milestones", "practice", "learn", "coach"];
const now = Date.now();
await mkdir("sweeps", { recursive: true });
const root = await mkdtemp("sweeps/store-painted-");
const shots = [];
const browser = await chromium.launch();
try {
  for (const lang of [cell.split("-")[1]]) {
    const family = buildDemoFamily({ lang, now });
    const clock = sweepClock(SWEEP_CLOCK, family.seededAt);
    for (const [device, width, height, scale] of targets) {
      if ((width < 600) !== cell.startsWith("mobile")) continue;
      const ios = device.startsWith("i");
      const folder = ios ? "ios/App/fastlane/screenshots/" + (lang === "he" ? "he" : "en-US")
        : "android/fastlane/metadata/android/" + (lang === "he" ? "iw-IL" : "en-US") + "/images/" + device;
      await mkdir(join(root, folder), { recursive: true });
      const context = await browser.newContext({
        ...captureFontContextOptions(), viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: "reduce",
        locale: lang === "he" ? "he-IL" : "en-US", timezoneId: PAGE_TZ, serviceWorkers: "block",
      });
      try {
        await context.route("**/*", route => {
          const url = new URL(route.request().url());
          if (url.origin !== base) return route.abort();
          if (url.pathname === "/sandbox/demo-family.json") return route.fulfill({ json: family });
          return route.continue();
        });
        await installOfflineFonts(context);
        await context.addInitScript(language => {
          Object.defineProperty(navigator,"onLine",{get:()=>true});
          localStorage.setItem("arbor.uiLang", language);
          localStorage.setItem("arbor.aiLang", language);
          localStorage.setItem("arbor.kidmode.active", '{"open":false}');
        }, lang);
        for (const [index, route] of routes.entries()) {
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", error => errors.push(error.name));
          await page.goto(base + "/?now=" + encodeURIComponent(clock) + "#/" + route, { waitUntil: "domcontentloaded" });
          await page.waitForFunction(({ marker, lang }) =>
            localStorage.getItem("arbor.demoFamily.seeded") === marker &&
            document.documentElement.lang === lang && document.documentElement.dir === (lang === "he" ? "rtl" : "ltr"),
            { marker: family.version + "@" + family.seededAt, lang });
          const selector = route === "coach" ? ".companion-welcome" : ".place-scene-art img";
          await page.locator(selector).first().waitFor({ state: "visible" });
          await page.evaluate(async selector => {
            const node = document.querySelector(selector);
            if (node instanceof HTMLImageElement) await node.decode();
            else {
              const background = getComputedStyle(node, "::before").backgroundImage;
              const url = background.match(/^url\("([^"]+)"\)$/)?.[1];
              if (url) { const image = new Image(); image.src = url; await image.decode(); }
            }
            await document.fonts.ready;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            if (document.documentElement.scrollWidth > innerWidth + 1) throw Error("Horizontal overflow");
          }, selector);
          if (errors.length) throw Error("Render failed on " + route);
          const file = join(folder, (index + 1) + "_" + (ios ? device + "_" : "") + route + ".png");
          const png = await page.screenshot({ path: "/capture-output/shots/store-"+lang+"-"+device.replaceAll(" ","_")+"-"+route+".png", animations: "disabled", scale: "device" });
          if (png.readUInt32BE(16) !== width * scale || png.readUInt32BE(20) !== height * scale) throw Error("Wrong output size");
          shots.push({ file, lang, route, width: width * scale, height: height * scale });
          await page.close();
        }
      } finally { await context.close(); }
    }
  }
  await writeFile(join(root, "review.json"), JSON.stringify({ revision, now, shots }, null, 2));
  console.log("Ready for visual review:", root, shots.length, "screenshots");
} finally { await browser.close(); }
