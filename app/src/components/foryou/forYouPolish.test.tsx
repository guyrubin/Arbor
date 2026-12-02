/**
 * polish 2 Dec (AB-ForYou-D / AB-ForYou-Phone) — the drafted script and the playbook's tools.
 *
 *  - the script is Arbor's draft in pencil until the parent keeps it: "Keep these words"
 *    (the phone: "Keep") is the card's one filled button, Send sits beside it unfilled;
 *    once kept, the card says so and Send is the one filled button;
 *  - each tool on a playbook page is a row with its kind, where it stands and its own
 *    action: Send for the words, Listen (read aloud) for the rest. No row is filled.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InsightRecord } from "../../types";

const harness = vi.hoisted(() => ({ lang: "en" as "en" | "he", rows: [] as InsightRecord[], store: {} as Record<string, string> }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate: tr } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: harness.lang, aiLang: harness.lang, t: (k: string, v?: Record<string, string | number>) => tr(harness.lang, k, v) }) };
});
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ savedAnswers: harness.rows, unsaveAnswer: vi.fn(), restoreSavedAnswer: vi.fn(), updateSavedAnswerJourney: vi.fn(), seedCoach: vi.fn(), childProfile: { id: "kid", name: "Noa" } }),
}));
// SpeakButton renders nothing without speech support; give the test a voice.
vi.mock("../../hooks/useArborVoice", () => ({ useArborVoice: () => ({ supported: true, speaking: false, engine: "basic", toggle: vi.fn() }) }));

import { ScriptCard } from "./ForYouWeek";
import YourPlaybook from "./YourPlaybook";
import { FOR_YOU_WEEK_COPY } from "./forYouWeekCopy";

const row: InsightRecord = {
  id: "sa-1", kind: "saved-answer", dateKey: "2026-11-22", createdAt: "2026-11-22T19:00:00Z", lang: "en", title: "Goodbyes at kindergarten",
  lines: [
    { field: "todayPlan", text: "One hug, one wave at the window, then go." },
    { field: "parentScript", text: "I love you. Your teacher has you." },
    { field: "observe", text: "Notice which days he settles faster." },
  ],
};

function withStorage<T>(fn: () => T): T {
  const prev = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => harness.store[k] ?? null,
    setItem: (k: string, v: string) => { harness.store[k] = v; },
    removeItem: (k: string) => { delete harness.store[k]; },
  };
  try { return fn(); } finally { (globalThis as { localStorage?: unknown }).localStorage = prev; }
}
const filled = (html: string) => (html.match(/class="fyw-btn pri"/g) ?? []).length;

afterEach(() => { harness.lang = "en"; harness.rows = []; harness.store = {}; });

describe("polish 2 Dec · the drafted script", () => {
  for (const lang of ["en", "he"] as const) {
    const c = FOR_YOU_WEEK_COPY[lang];
    it(`[${lang}] the draft offers Keep these words (filled) and Send (unfilled); the phone says Keep`, () => {
      harness.lang = lang;
      harness.rows = [row];
      const desk = withStorage(() => renderToStaticMarkup(<ScriptCard c={c} focusRow={row} briefTitle={null} lang={lang} />));
      expect(desk).toContain('data-testid="foryou-script-keep"');
      expect(desk).toContain(c.scriptKeep);
      expect(desk).toContain(c.scriptKicker);
      expect(desk).toContain(`class="fyw-btn">${c.scriptSend}`);
      expect(filled(desk)).toBe(1);
      const phone = withStorage(() => renderToStaticMarkup(<ScriptCard c={c} focusRow={row} briefTitle={null} compact lang={lang} />));
      expect(phone).toContain(`>${c.scriptKeepShort}</button>`);
    });
    it(`[${lang}] kept words read as kept, and Send becomes the one filled button`, () => {
      harness.lang = lang;
      harness.rows = [row];
      harness.store["arbor.forYou.scriptKept"] = JSON.stringify({ text: "I love you. Your teacher has you.", at: "2026-11-23T08:00:00Z" });
      const html = withStorage(() => renderToStaticMarkup(<ScriptCard c={c} focusRow={row} briefTitle={null} lang={lang} />));
      expect(html).toContain('data-kept="true"');
      expect(html).toContain('data-testid="foryou-script-kept"');
      expect(html).toContain(c.scriptKeptKicker);
      expect(html).not.toContain('data-testid="foryou-script-keep"');
      expect(html).toContain(`class="fyw-btn pri">${c.scriptSend}`);
      expect(filled(html)).toBe(1);
    });
  }
  it("words kept for another script do not mark this one kept", () => {
    harness.rows = [row];
    harness.store["arbor.forYou.scriptKept"] = JSON.stringify({ text: "Something else.", at: "2026-11-23T08:00:00Z" });
    const html = withStorage(() => renderToStaticMarkup(<ScriptCard c={FOR_YOU_WEEK_COPY.en} focusRow={row} briefTitle={null} />));
    expect(html).toContain('data-testid="foryou-script-keep"');
  });
});

describe("polish 2 Dec · per-tool actions on a playbook page", () => {
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] each line is a tool row with its kind, where it stands and its own action`, () => {
      harness.lang = lang;
      harness.rows = [row];
      const c = FOR_YOU_WEEK_COPY[lang];
      const html = withStorage(() => renderToStaticMarkup(<YourPlaybook />));
      expect(html).toContain('data-testid="playbook-tools"');
      expect(html.split('data-tool="').length - 1).toBe(3);
      // the words: Send (shares that line only); the rest: Listen.
      expect(html.split('data-testid="playbook-tool-send"').length - 1).toBe(1);
      expect(html.split(`<span>${c.toolListen}</span>`).length - 1).toBe(2);
      expect(html).toContain(c.toolsNote);
      expect(html).not.toMatch(/fyb-tool-go[^"]*pri/);
    });
  }
});
