import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/* S5C2-02 (AB-MyChild-Phone) — the weeks line adds up to Moments' "All": the
   things filed on an area plus the ones still waiting to be filed. EN and HE.
   Invented record only. */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../../lib/i18n")>("../../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v), uiLang: state.lang }) };
});
vi.mock("../../../context/ArborContext", () => ({
  useArbor: () => ({ childProfile: { id: "c1", name: "Sam", gender: null }, behaviorLogs: [], milestones: [], restoreMilestone: async () => undefined }),
}));
vi.mock("../../../hooks/useNoticeActions", () => ({
  useNoticeActions: () => ({ forMilestone: () => ({ onAnswer: async () => undefined }), scopeKey: "s", confirmed: true }),
}));

import MyChildPhone from "./MyChildPhone";
import { portraitLeaves } from "./portraitRings";
import { portraitRingsCopy } from "./portraitRingsCopy";
import { toObservations } from "../../../lib/observations";

const NOW = new Date("2026-11-20T12:00:00");
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const logs = [
  { id: "a", timestamp: ago(1), behaviorType: "Moment", durationMinutes: 0, trigger: "words a", shelf: "words" },
  { id: "b", timestamp: ago(3), behaviorType: "Moment", durationMinutes: 0, trigger: "words b", shelf: "feelings" },
] as never[];
const leaves = portraitLeaves(toObservations({ behaviorLogs: logs }, { id: "c1" }), [], logs, NOW);
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");

describe("S5C2-02 · phone weeks line", () => {
  it("names the filed things and the ones waiting, so it sums to Moments' All", () => {
    for (const [lang, filed, waiting, one] of [
      ["en", "2 things filed since", "3 more waiting to be filed.", "1 more waiting to be filed."],
      ["he", "2 דברים תויקו מאז", "עוד 3 מחכים לתיוק.", "עוד אחד מחכה לתיוק."],
    ] as const) {
      state.lang = lang;
      const render = (unfiled: number) => text(renderToStaticMarkup(<MyChildPhone leaves={leaves} picks={[]} name="Sam" copy={portraitRingsCopy(lang)} now={NOW} screen="week" stampModule={false} unfiled={Array.from({ length: unfiled }, () => ago(2))} />));
      const line = render;
      expect(line(3)).toContain(filed);
      expect(line(3)).toContain(waiting);
      expect(line(1)).toContain(one);
      expect(line(0)).not.toContain(lang === "en" ? "waiting to be filed" : "לתיוק");
      // The weeks add the waiting ones: this week holds 2 filed + 3 waiting.
      const html = renderToStaticMarkup(<MyChildPhone leaves={leaves} picks={[]} name="Sam" copy={portraitRingsCopy(lang)} now={NOW} screen="week" stampModule={false} unfiled={[ago(2), ago(2), ago(2)]} />);
      const counts = [...html.matchAll(/data-testid="phone-week" data-count="(\d+)"/g)].map((m) => Number(m[1]));
      expect(counts.reduce((a, b) => a + b, 0)).toBe(5);
      // Three hollow dots in the weeks, one in the key.
      expect((html.match(/class="pr-dot-unfiled"/g) ?? []).length).toBe(4);
    }
  });

  it("S5C2-04: with no place pattern the pattern screen titles the door, never an empty reading; the way back has its own row", () => {
    for (const lang of ["en", "he"] as const) {
      state.lang = lang;
      const copy = portraitRingsCopy(lang);
      const html = renderToStaticMarkup(<MyChildPhone leaves={leaves} picks={[]} name="Sam" copy={copy} now={NOW} screen="pattern" stampModule={false} back={<a data-testid="phone-screen-back">back</a>} />);
      expect(html).toContain('data-testid="pattern-none"');
      expect(html).not.toContain('data-testid="pattern-reading"');
      expect(html).not.toMatch(new RegExp(`id="pr-pattern-title">${copy.patternReading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}<`));
      // Painted home, 28 Dec 2026: the title sits on the painted head, so the row holds the way back alone.
      expect(html).toMatch(/class="pr-screen-row"><a data-testid="phone-screen-back">back<\/a><\/div>/);
      expect(html).toMatch(/<h1 class="display-title" id="pr-pattern-title"/);
    }
  });
});

