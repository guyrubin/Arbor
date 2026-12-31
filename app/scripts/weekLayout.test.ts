import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { expect, it } from "vitest";
import { DEVICE_VIEWPORTS } from "./capture/release-config.mjs";

// Arbor CI installs Chromium before Vitest. The signed-in pass exercises the full route.
it.skipIf(!existsSync(chromium.executablePath()))("Week contains its painting without moving the seven days", async () => {
  const css = ["scene/placeScene", "week/week"].map(file =>
    readFileSync(`src/components/${file}.css`, "utf8")).join("\n");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const { id, w, h, lang } of DEVICE_VIEWPORTS) {
      const dir = lang === "he" ? "rtl" : "ltr";
      const rail = w >= 1024 ? 104 : w >= 768 ? 72 : 0;
      const gutter = w >= 1280 ? 32 : w >= 768 ? 24 : 16;
      await page.setViewportSize({ width: w, height: h });
      await page.setContent(`<!doctype html><html dir="${dir}"><style>
        * { box-sizing: border-box } body { margin: 0 }
        main { margin-inline-start: ${rail}px; padding-inline: ${gutter}px; --main-w: ${w - rail}px }
        ${css}
      </style><main><div class="ds wk10"><section class="wk14-lead"><div class="wk14">
        <header class="place-scene is-full wk14-head"><h1>Week שבוע</h1></header>
        <div class="wk14-seven"></div>
      </div></section></div></main></html>`);
      const result = await page.locator(".wk14").evaluate(el => {
        const box = el.getBoundingClientRect();
        const wall = el.querySelector(".wk14-head")!.getBoundingClientRect();
        const days = el.querySelector(".wk14-seven")!.getBoundingClientRect();
        return [getComputedStyle(el).direction, box.left >= -1 && box.right <= innerWidth + 1,
          el.scrollWidth <= el.clientWidth + 1, wall.width, days.left - wall.left, wall.right - days.right];
      });
      expect(result, id).toEqual([dir, true, true, w - rail, gutter, gutter]);
    }
  } finally {
    await browser.close();
  }
}, 30000);
