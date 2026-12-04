import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* H17 · H37 (Arbor 2.0, board CAP-Areas) — My child › an area renders the
   six lanes in order for every area, EN and HE, with Do today in full (why,
   you need, change it, source, tried it), the moment offered from the
   parent's own words, one filled button, and no verdict. Synthetic data. */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  area: "talking",
  dob: "2023-08-01",
  logs: [] as unknown[],
  comp: "desk" as "desk" | "phone",
}));
vi.mock("../../design/useComposition", () => ({ useComposition: () => state.comp }));

vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v), uiLang: state.lang }) };
});
vi.mock("../../context/ArborContext", async () => {
  const { ALL_MILESTONES } = await vi.importActual<typeof import("../../lib/milestoneData")>("../../lib/milestoneData");
  const milestones = ALL_MILESTONES.map((m) => ({ ...m, checked: false }));
  return {
    useArbor: () => ({
      childProfile: { id: "child-1", name: "Sam Example", gender: null, birthDate: state.dob },
      milestones, behaviorLogs: state.logs, actionLoop: [],
      openCaptureSheet: () => undefined, fileMomentOnShelf: async () => undefined, restoreLog: async () => undefined,
      recordPracticeDose: () => undefined, removeTodayAction: async () => undefined,
    }),
  };
});
vi.mock("../../hooks/useChildCollection", () => ({
  useChildCollection: () => ({ items: [], loaded: true, error: false, remote: false, upsert: async () => undefined, remove: async () => undefined, replaceAll: async () => undefined }),
}));
vi.mock("../../hooks/useObservations", () => ({ useObservations: () => [] }));
vi.mock("../../hooks/useNoticeActions", () => ({
  useNoticeActions: () => ({ forMilestone: () => ({ onAnswer: async () => undefined }), scopeKey: "s", confirmed: true }),
}));
vi.mock("../../hooks/useHashQuery", () => ({
  useHashQuery: () => new URLSearchParams(`view=area&area=${state.area}`),
  goToRoute: () => undefined,
}));

import AreaPage from "./AreaPage";
import { DOMAIN_IDS } from "../../lib/domains/registry";
import { verdictTextTokens } from "../../../scripts/capture/verdict-tokens.mjs";

const render = () => renderToStaticMarkup(<AreaPage />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");

describe("H17 · My child › an area", () => {
  it("every area opens the same six lanes, in the same order, in both languages", () => {
    for (const lang of ["en", "he"] as const) for (const area of DOMAIN_IDS) {
      state.lang = lang; state.area = area;
      const html = render();
      const lanes = [...html.matchAll(/data-lane="([a-z]+)"/g)].map((m) => m[1]);
      expect(lanes, `${lang} ${area}`).toEqual(["notice", "do", "play", "program", "ai", "others"]);
      expect(html).toContain(`data-area="${area}"`);
      expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
      expect(verdictTextTokens([text(html)]), `${lang} ${area}`).toBe(0);
      expect(text(html)).not.toMatch(/\d\s?%/);
    }
  });

  it("Talking: three catalogue items with their source, Do today in full with the five fields and Tried it", () => {
    state.lang = "en"; state.area = "talking";
    const html = render();
    expect((html.match(/class="ar-notice-item/g) ?? []).length).toBe(3);
    expect(html).toContain("Source: ");
    expect(html).toContain('id="ar-full"');
    // polish 2 Dec (CAP-Areas render): Purpose · Age · Time and things | Change it · Notice · Source.
    for (const k of ["Purpose", "Time and things", "Change it", "Source", "How did it go?", "Did it", "Easier", "Same", "Harder", "Next:"]) expect(html, k).toContain(k);
    expect((html.match(/data-primary-move="notice-in-area"/g) ?? []).length).toBe(1);
    expect(html).toContain("Talk Together");
    // polish 2 Dec: Seen it is each notice card's one filled pill; Not yet and Not sure sit beside it as text.
    expect((html.match(/class="ar-seen"/g) ?? []).length).toBe(3);
    expect((html.match(/class="ar-later"/g) ?? []).length).toBe(6);
    expect(html).toContain("most children by");
  });

  it("an empty lane says so in one line (Family: no game, no program)", () => {
    state.lang = "en"; state.area = "family";
    const html = render();
    expect(html).toContain('data-testid="area-empty-play"');
    expect(html).toContain("No program here");
    expect(html).toContain('data-testid="area-empty-notice"');
  });

  it("offers a moment in the parent's words to its area: Keep here (the one filled button) · Another area · Not this", () => {
    state.lang = "en"; state.area = "moving";
    state.logs = [{ id: "m1", timestamp: new Date(Date.now() - 3_600_000).toISOString(), behaviorType: "Moment", durationMinutes: 0, trigger: "He climbed the slide ladder all by himself today." }];
    const html = render();
    expect(html).toContain('data-testid="area-heard"');
    expect(html).toContain("He climbed the slide ladder all by himself today.");
    for (const k of ["Keep here", "Another area", "Not this"]) expect(html).toContain(k);
    expect((html.match(/ar-btn primary/g) ?? []).length).toBe(1);
    state.area = "talking";
    expect(render()).not.toContain('data-testid="area-heard"');
    state.logs = [];
  });

  it("phone (CAP-Phone): Arbor heard, Notice, then Help in the area as ONE list with the AI inside each row", () => {
    state.comp = "phone";
    for (const lang of ["en", "he"] as const) for (const area of DOMAIN_IDS) {
      state.lang = lang; state.area = area;
      const html = render();
      expect([...html.matchAll(/data-row="([a-z]+)"/g)].map((m) => m[1]), `${lang} ${area}`).toEqual(["do", "program", "play", "others"]);
      expect(html).not.toContain('data-lane="ai"');
      expect(html).not.toContain('data-lane="do"');
      expect(html).not.toContain('id="ar-full"'); // opens from the Do today row
      expect(html).toContain('data-testid="area-help"');
      expect(html).toContain("ar-help-ai");
      expect(verdictTextTokens([text(html)])).toBe(0);
    }
    state.lang = "en"; state.area = "talking";
    const html = render();
    expect(html).toContain("Help in Talking");
    expect(html).toContain("tap for Seen it, Not yet, Not sure");
    expect(html.indexOf('data-lane="notice"')).toBeLessThan(html.indexOf('data-testid="area-help"'));
    expect((html.match(/data-primary-move="notice-in-area"/g) ?? []).length).toBe(1);
    state.comp = "desk";
  });

  it("past the catalogue: things to listen for, programs not written yet", () => {
    state.lang = "he"; state.area = "talking"; state.dob = "2019-01-01";
    const html = render();
    expect(html).toContain("דברים להקשיב להם בגיל");
    expect(html).toContain("עוד לא נכתבו");
    state.dob = "2023-08-01";
  });
  it("ANSWER-12 (CAP-Areas desk): the Portrait's compact wheel sits above the area list with this area open; phone has none", () => {
    for (const lang of ["en", "he"] as const) {
      state.lang = lang; state.area = "feelings"; state.comp = "desk";
      const html = render();
      const wheel = html.indexOf('data-testid="area-wheel"');
      expect(wheel).toBeGreaterThan(-1);
      expect(html.indexOf('data-testid="growth-rings"')).toBeGreaterThan(wheel);
      expect(wheel).toBeLessThan(html.indexOf('class="ar-areas"'));
      expect(html).toMatch(/class="pr-rings compact"/);
      // The open wedge is this area (the label button is pressed), and the wheel never paints a verdict.
      expect(html).toMatch(/data-domain="feelings"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-domain="feelings"/);
      expect(verdictTextTokens([text(html)])).toBe(0);
    }
    state.comp = "phone";
    expect(render()).not.toContain('data-testid="area-wheel"');
    state.comp = "desk"; state.lang = "en"; state.area = "talking";
  });
});
