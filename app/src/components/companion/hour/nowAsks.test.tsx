import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** NOW-04 (weekday one tap) and JOURNEY-05 (Works best with two): the rendered asks, EN + HE. */
const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars) }) };
});
vi.mock("../../../lib/api", () => ({ api: { createShare: vi.fn(async () => ({})) } }));
import { WeekdayAsk, type WeekdayAskModel } from "./WeekdayAsk";
import { NowCoParentAsk } from "./NowCoParentAsk";
import { LOOK_BACK_COPY } from "./lookBackModel";
import { FIRST_WEEK_COPY } from "../firstWeekCopy";

const model = (over: Partial<WeekdayAskModel> = {}): WeekdayAskModel => ({
  available: true, mornings: true, subject: "Out the door", answer: null,
  last: { id: "2026-11-22", feel: "same", subject: "Out the door", at: "2026-11-22T18:00:00.000Z" },
  keep: vi.fn(async () => true), undo: vi.fn(async () => undefined), ...over,
});
const text = (html: string) => html.replace(/<[^>]+>/g, " ");

describe("WeekdayAsk", () => {
  it.each(["en", "he"] as const)("%s: one question, three answers, the note; no score", (lang) => {
    h.lang = lang;
    const html = renderToStaticMarkup(<WeekdayAsk model={model()} lang={lang} name="Noa" />);
    for (const feel of ["easier", "same", "harder"]) expect(html).toContain(`data-testid="now-weekday-ask-${feel}"`);
    expect(text(html)).toContain(LOOK_BACK_COPY[lang].ask.note);
    expect(text(html)).not.toMatch(/%|\bscore\b/i);
  });
  it("answered: a receipt with Undo replaces the three answers", () => {
    h.lang = "en";
    const html = renderToStaticMarkup(<WeekdayAsk model={model({ answer: { id: "2026-11-29", feel: "harder", subject: "x", at: "t" } })} lang="en" name="Noa" />);
    expect(html).toContain('data-testid="now-weekday-ask-receipt"');
    expect(html).not.toContain('data-testid="now-weekday-ask-easier"');
  });
});

describe("NowCoParentAsk", () => {
  it.each(["en", "he"] as const)("%s: the days kept, the serif question, Send a link + Not now, free on every plan; no claim that anything was sent", (lang) => {
    h.lang = lang;
    const html = renderToStaticMarkup(<NowCoParentAsk childId="c1" childName="Noa" routine="Out the door" days={2} onDone={vi.fn()} onSent={vi.fn()} />);
    const c = FIRST_WEEK_COPY[lang];
    expect(html).toContain('data-testid="now-coparent-send"');
    expect(html).toContain('data-testid="now-coparent-later"');
    expect(text(html)).toContain(c.shareDone("Out the door", 2));
    expect(text(html)).not.toMatch(/\bsent\b|נשלח\b/i);
    expect((html.match(/class="nh-btn pri"/g) ?? []).length).toBe(1);
  });
});
