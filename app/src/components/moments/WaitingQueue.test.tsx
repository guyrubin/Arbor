import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BehaviorLog } from "../../types";

/* S5C1-03 — "Waiting for you · N to file" counts every unfiled moment of the
   last two weeks, the same in English and Hebrew; a moment Arbor's word list
   has no guess for asks the parent to pick the area, and Keep waits for the
   pick. Invented records only. */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he", logs: [] as unknown[] }));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ childProfile: { id: "child-1", name: "Sam Example" }, behaviorLogs: state.logs, fileMomentOnShelf: async () => undefined, restoreLog: async () => undefined }),
}));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v) }) };
});

import WaitingQueue from "./WaitingQueue";

const NOW = new Date(2026, 10, 16, 20);
const log = (id: string, trigger: string, day: number): BehaviorLog => ({ id, trigger, behaviorType: "Moment", durationMinutes: 0, timestamp: new Date(2026, 10, day, 12).toISOString() });

describe("Waiting for you — one count, both languages", () => {
  it("counts guessed and unguessed moments alike, in EN and HE", () => {
    state.logs = [log("a", "He counted the ducks: one, two, three!", 15), log("b", "A quiet afternoon", 14), log("c", "ישבנו יחד אחרי הגן", 13)];
    const counts: string[] = [];
    for (const lang of ["en", "he"] as const) {
      state.lang = lang;
      const html = renderToStaticMarkup(<WaitingQueue variant="rail" limit={3} now={NOW} />);
      counts.push(html.match(/data-testid="waiting-count">([^<]+)</)?.[1] ?? "");
      expect(html.match(/data-testid="waiting-item"/g)).toHaveLength(3);
    }
    expect(counts).toEqual(["3 to file", "3 לתיוק"]);
  });

  it("an unguessed moment asks which area, and its Keep is disabled until the parent picks", () => {
    state.lang = "en";
    state.logs = [log("b", "A quiet afternoon", 14)];
    const html = renderToStaticMarkup(<WaitingQueue variant="portrait" now={NOW} />);
    expect(html).toContain("Which area?");
    expect(html).toContain('data-testid="waiting-pick"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-testid="waiting-keep"/);
    expect(html).not.toContain("Arbor thinks:");
    state.lang = "he";
    expect(renderToStaticMarkup(<WaitingQueue variant="portrait" now={NOW} />)).toContain("לאיזה תחום?");
  });
});
