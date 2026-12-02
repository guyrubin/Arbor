/**
 * H33 fix (Arbor 2.0 R2) — "Undo after" must be reachable where the parent
 * tapped. A journey write's receipt (and its Undo) draws inside the open
 * situation page, directly under the journey panel; a correction's under
 * Arbor's reading; only Remove answers in the list column. Before the fix
 * every receipt sat at the top of the section, screens above the journey on
 * a phone.
 *
 * No DOM here (vitest runs in node): useState is made persistent across two
 * server renders, and the buttons' handlers are captured from the JSX runtime.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InsightRecord } from "../../types";

const h = vi.hoisted(() => ({
  slots: [] as unknown[], i: 0, buttons: [] as Record<string, any>[], lang: "en" as "en" | "he",
  rows: [] as InsightRecord[], update: null as unknown as ReturnType<typeof vi.fn>, unsave: null as unknown as ReturnType<typeof vi.fn>,
}));
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  const useState = (init: unknown) => {
    const k = h.i++;
    if (!(k in h.slots)) h.slots[k] = typeof init === "function" ? (init as () => unknown)() : init;
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (p: unknown) => unknown)(h.slots[k]) : v; }];
  };
  return { ...real, default: { ...real, useState }, useState };
});
const capture = vi.hoisted(() => (type: unknown, props: unknown) => { if (type === "button") h.buttons.push(props as Record<string, any>); });
vi.mock("react/jsx-runtime", async (original) => {
  const real = await original<typeof import("react/jsx-runtime")>();
  return { ...real,
    jsx: (...a: Parameters<typeof real.jsx>) => { capture(a[0], a[1]); return real.jsx(...a); },
    jsxs: (...a: Parameters<typeof real.jsxs>) => { capture(a[0], a[1]); return real.jsxs(...a); } };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const real = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...real, jsxDEV: (...a: Parameters<typeof real.jsxDEV>) => { capture(a[0], a[1]); return real.jsxDEV(...a); } };
});
vi.mock("../../context/LanguageContext", async () => {
  const { translate: tr } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: h.lang, aiLang: h.lang, t: (k: string, v?: Record<string, string | number>) => tr(h.lang, k, v) }) };
});
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ savedAnswers: h.rows, unsaveAnswer: h.unsave, restoreSavedAnswer: vi.fn(), updateSavedAnswerJourney: h.update, seedCoach: vi.fn(), childProfile: { id: "kid", name: "Noa" } }),
}));

import YourPlaybook from "./YourPlaybook";
import { FOR_YOU_WEEK_COPY } from "./forYouWeekCopy";

const row: InsightRecord = {
  id: "saved-answer-1", kind: "saved-answer", dateKey: "2026-12-01", createdAt: "2026-12-01T08:00:00Z", lang: "en", title: "Leaving the house in the morning",
  lines: [{ field: "todayPlan", text: "Give a two-minute heads-up before shoes." }, { field: "parentScript", text: "Two more minutes, then shoes." }],
  answerKind: "try", promptKey: "coach_chat", promptVersion: "1.10.0",
};
const render = () => { h.i = 0; h.buttons = []; return renderToStaticMarkup(<YourPlaybook />); };
const button = (testId: string) => h.buttons.find((b) => b["data-testid"] === testId);
const flush = () => new Promise((r) => setTimeout(r, 0));
/** The open situation page, from its tag to its closing </article>. */
const pageOf = (html: string) => html.slice(html.indexOf('data-testid="playbook-page"'), html.indexOf("</article>", html.indexOf('data-testid="playbook-page"')));

beforeEach(() => {
  h.slots = []; h.lang = "en"; h.rows = [row];
  h.update = vi.fn(async () => undefined); h.unsave = vi.fn(async () => undefined);
});

describe("H33 · the playbook's receipt sits next to the control that wrote", () => {
  for (const lang of ["en", "he"] as const) {
    it(`[${lang}] Not for us: the receipt and its Undo render inside the open page, under the journey panel, not at the top`, async () => {
      h.lang = lang;
      expect(render()).not.toContain('data-testid="playbook-receipt"');
      button("playbook-not-for-us")!.onClick();
      expect(h.update).toHaveBeenCalledOnce();
      await flush();
      const html = render();
      expect(html.match(/data-testid="playbook-receipt"/g)).toHaveLength(1);
      const page = pageOf(html);
      expect(page).toContain('data-testid="playbook-receipt"');
      // Under the journey panel: after the journey section opens, inside it.
      const journey = page.slice(page.indexOf('data-testid="playbook-journey"'));
      expect(journey).toContain('data-testid="playbook-receipt"');
      // The Undo button is inside the page too, with the journey's Undo label.
      const receipt = journey.slice(journey.indexOf('data-testid="playbook-receipt"'));
      expect(receipt).toMatch(new RegExp(`<button[^>]*>[^<]*${FOR_YOU_WEEK_COPY[lang].undo}`));
      expect(receipt).toContain(FOR_YOU_WEEK_COPY[lang].receipt.declined.replace(/'/g, "&#x27;").replace(/"/g, "&quot;"));
      // NEGATIVE CONTROL: nothing above the list column.
      expect(html.indexOf('data-testid="playbook-receipt"')).toBeGreaterThan(html.indexOf('class="fyb-list"'));
    });
  }

  it("Remove still answers in the list column (the page it removed is gone)", async () => {
    render();
    button("playbook-remove")!.onClick();
    await flush();
    const html = render();
    expect(html.match(/data-testid="playbook-receipt"/g)).toHaveLength(1);
    expect(html.indexOf('data-testid="playbook-receipt"')).toBeLessThan(html.indexOf('class="fyb"'));
  });
});
