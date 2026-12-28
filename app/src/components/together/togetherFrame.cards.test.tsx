import React from "react";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CardView, recentLookBack, type TogetherCard } from "./TogetherFrame";
import { TOGETHER_FRAME_COPY } from "./togetherFrameCopy";

/* S7 Together (AB-Together-D): the routine card ticks on the card (TOGETHER-04),
   the banner reports the look-back and its button is filled (TOGETHER-06/07). */

const t = (k: string) => k;
const card = (over: Partial<TogetherCard> = {}): TogetherCard => ({
  key: "bedtime", areas: [], meta: "19:30", title: "Bedtime", count: "Ticked on 2 days this week",
  steps: [{ label: "Bath", done: true }, { label: "Teeth", done: false }, { label: "Book", done: false }],
  action: { label: "All steps done today", onClick: () => {} },
  ...over,
});

describe("TOGETHER-04: routine steps tick on the card", () => {
  const c = TOGETHER_FRAME_COPY.en.card;
  it("draws aria-pressed step toggles and the step line, no bar; the sheet stays a secondary link", () => {
    const html = renderToStaticMarkup(<ul><CardView card={card({ tick: { onTick: vi.fn(), line: c.stepLine(1, 3), bar: c.stepsBar(1, 3), open: { label: "Open the steps", onClick: () => {} } } })} t={t} areas={TOGETHER_FRAME_COPY.en.areas} dir="ltr" /></ul>);
    expect(html.match(/data-testid="together-card-step"/g)).toHaveLength(3);
    expect(html).toContain('aria-pressed="true"');
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);
    // painted home, 28 Dec 2026: the bar repeated the step line; the numbered steps carry the state.
    expect(html).not.toContain("tgf-bar");
    expect(html).toContain("1 of 3 steps · tap a step as you go");
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("All steps done today");
    // Counts, never a verdict: no percent in words, no grade colour.
    expect(html).not.toMatch(/\d+ ?%(?![;"])/);
  });
  it("without a tick handler the chips stay read-only", () => {
    const html = renderToStaticMarkup(<ul><CardView card={card()} t={t} areas={TOGETHER_FRAME_COPY.en.areas} dir="ltr" /></ul>);
    expect(html).not.toContain("aria-pressed");
    expect(html).not.toContain("tgf-bar");
  });
  it("the count and step line follow the interface language direction", () => {
    const he = TOGETHER_FRAME_COPY.he.card;
    const html = renderToStaticMarkup(<ul><CardView card={card({ tick: { onTick: vi.fn(), line: he.stepLine(1, 3), bar: he.stepsBar(1, 3) } })} t={t} areas={TOGETHER_FRAME_COPY.he.areas} dir="rtl" /></ul>);
    expect(html).toContain('class="tgf-stepline" dir="rtl"');
    expect(html).toContain('class="tgf-count" dir="rtl"');
  });
});

describe("TOGETHER-06/07: the banner", () => {
  const now = new Date(2026, 10, 16, 19, 0);
  const row = (back: number, feel: string, subject = "Bedtime") => ({ id: `lb-${back}`, feel, subject, at: new Date(now.getTime() - back * 86_400_000).toISOString() }) as never;
  it("reports the latest look-back from the last eight days, never an older or malformed one", () => {
    expect(recentLookBack([row(2, "harder"), row(1, "easier", "Morning")], now)).toMatchObject({ subject: "Morning", feel: "easier" });
    expect(recentLookBack([row(10, "harder")], now)).toBeNull();
    expect(recentLookBack([row(1, "bad")], now)).toBeNull();
    expect(recentLookBack([row(1, "same", " ")], now)).toBeNull();
  });
  it("is a quiet text link from togetherFrame.css (the lead card holds the page's one filled button), with no ghost button, and its text dir follows the UI language", () => {
    const src = readFileSync(new URL("./TogetherFrame.tsx", import.meta.url), "utf8");
    const banner = src.slice(src.indexOf('data-testid="together-ai"'), src.indexOf("</div>", src.indexOf('data-testid="together-ai"')));
    expect(banner).toContain('className="tgf-ai-go"');
    expect(banner).not.toContain("ghostb");
    expect(banner).toContain('className="tx" dir={dir}');
    const css = readFileSync(new URL("./togetherFrame.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.ds \.tgf-ai-go\{[^}]*background:none;color:var\(--sapphire-deep\)/); // painted home, 28 Dec 2026
    expect(css).toMatch(/\.ds \.is-lead \.tgf-act\{[^}]*background:var\(--sapphire\)/);
  });
});
