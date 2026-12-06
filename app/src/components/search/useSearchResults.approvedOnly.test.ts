/** V15 KN-01 — a parent's question reaches APPROVED knowledge only.
 *
 * Search is the question-first surface. These tests drive the real hook and
 * the real index (offline; React is a seam, as in the matching test) and prove:
 *  - a question in EN or HE finds governed knowledge while it is live;
 *  - an editorial-pilot Learn card or hard-moment guide never appears once the
 *    pilot has expired, on an unreadable clock, when withdrawn or retired —
 *    even though the static index was memoised while it was live;
 *  - every knowledge row opens an app-owned route (no href from content);
 *  - a question that matches nothing falls back to the existing safe rows only
 *    (Keep and Ask, Ask first on "?"), never an invented result.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchIndexModule } from "./useSearchResults";

const h = vi.hoisted(() => ({
  lang: "en" as "en" | "he",
  index: null as SearchIndexModule | null, cursor: 0,
  memos: [] as { deps: unknown[]; value: unknown }[],
  actions: { setActiveTab: vi.fn(), openConversation: vi.fn(), setSelectedLens: vi.fn(), requestJournalFocus: vi.fn(), seedCoach: vi.fn(), openCaptureSheet: vi.fn(), requestLearnRead: vi.fn() },
  talk: vi.fn(),
}));
vi.mock("react", () => ({
  useState: () => { h.cursor++; return [h.index, vi.fn()]; },
  useEffect: () => { h.cursor++; },
  // No memo reuse: each render recomputes, so the clock under test is the one read.
  useMemo: (compute: () => unknown) => { h.cursor++; return compute(); },
}));
vi.mock("../../context/ArborContext", () => ({
  useArbor: () => ({ behaviorLogs: [], conversations: [], milestones: [], actionPlans: [], childProfile: { id: "child-a", age: 3 }, ...h.actions }),
}));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ t: (key: string, vars?: Record<string, string | number>) => translate(h.lang, key, vars), uiLang: h.lang }) }));
vi.mock("../../lib/companionConversation", () => ({ requestCompanionConversation: h.talk }));
import { useSearchResults } from "./useSearchResults";
import { exactRouteFor, getSearchIndex, searchCatalog } from "../../lib/searchIndex";
import { translate } from "../../lib/i18n";
import { ROUTE_IDS } from "../../lib/routes";
import { LEARN_CARDS } from "../../learn/learnCards";
import { PILOT_BETA_UNTIL } from "../../content/pilotWindow";
import { HARD_MOMENT_PILOT, type HardMomentContext } from "../../content/pilotRelease";
import { hardMomentCards } from "../../content/hardMomentCards";

const LIVE = new Date("2026-12-06T10:00:00.000Z");
const EXPIRED = new Date(PILOT_BETA_UNTIL);
const LATER = new Date("2027-06-01T10:00:00.000Z");
const PILOT_LEARN = "learn:frustration-tolerance";
const CORE_LEARN = "learn:tantrums-development";
/** The pilot catalogue is assembled at module load; past expiry it is already dark. */
const pilotLoaded = LEARN_CARDS.some((card) => card.id === "frustration-tolerance");
const QUESTIONS = { en: "frustration tolerance", he: "סבילות לתסכול" } as const;
const HM_QUESTIONS = { en: "hitting", he: "מכות" } as const;
const ctx = (locale: "en" | "he", now: Date, extra: Partial<HardMomentContext> = {}): HardMomentContext => ({ locale, ageMonths: 36, now, ...extra });
const idsOf = (query: string, context?: HardMomentContext) => searchCatalog(query, 100, context).map((entry) => entry.id);
const render = (query: string) => { h.cursor = 0; return useSearchResults(query, { enabled: true }); };

beforeEach(() => {
  vi.clearAllMocks();
  h.lang = "en"; h.cursor = 0; h.memos = [];
  h.index = { getSearchIndex, searchCatalog, exactRouteFor };
});
afterEach(() => { vi.useRealTimers(); });

describe("KN-01 — the index answers a question with live approved knowledge only", () => {
  for (const locale of ["en", "he"] as const) {
    it.runIf(pilotLoaded)(`finds a live pilot Learn card by its ${locale} question`, () => {
      expect(idsOf(QUESTIONS[locale], ctx(locale, LIVE))).toContain(PILOT_LEARN);
    });

    it(`drops an expired pilot Learn card from a memoised index (${locale})`, () => {
      getSearchIndex(); // memo built now, while the pilot may still be live
      for (const now of [EXPIRED, LATER, new Date("not a date")]) {
        expect(idsOf(QUESTIONS[locale], ctx(locale, now))).not.toContain(PILOT_LEARN);
        expect(getSearchIndex(ctx(locale, now)).map((entry) => entry.id)).not.toContain(PILOT_LEARN);
      }
      // Negative control: reviewed core Learn cards are not pilot-bound.
      expect(getSearchIndex(ctx(locale, LATER)).map((entry) => entry.id)).toContain(CORE_LEARN);
    });

    it(`finds a governed hard-moment guide only while live, not withdrawn, not retired (${locale})`, () => {
      const id = "hard-moment:hitting";
      expect(idsOf(HM_QUESTIONS[locale], ctx(locale, LIVE))).toContain(id);
      expect(idsOf(HM_QUESTIONS[locale], ctx(locale, EXPIRED))).not.toContain(id);
      expect(idsOf(HM_QUESTIONS[locale], ctx(locale, LIVE, { release: { ...HARD_MOMENT_PILOT, withdrawnIds: ["hitting"] } }))).not.toContain(id);
      const card = hardMomentCards.find((c) => c.id === "hitting")!;
      const status = card.reviewStatus;
      try {
        (card as { reviewStatus: string }).reviewStatus = "retired";
        expect(idsOf(HM_QUESTIONS[locale], ctx(locale, LIVE))).not.toContain(id);
      } finally { card.reviewStatus = status; }
      // No child context: never an age guess, so no guide at all.
      expect(idsOf(HM_QUESTIONS[locale])).not.toContain(id);
    });
  }

  it("without child context the query path still applies the pilot clock", () => {
    vi.useFakeTimers(); vi.setSystemTime(LATER);
    expect(idsOf(QUESTIONS.en)).not.toContain(PILOT_LEARN);
    expect(idsOf("tantrums")).toContain(CORE_LEARN);
  });
});

describe("KN-01 — the real search hook (question-first surface)", () => {
  for (const lang of ["en", "he"] as const) {
    it.runIf(pilotLoaded)(`a ${lang} question surfaces the live card and opens an app-owned route`, () => {
      vi.useFakeTimers(); vi.setSystemTime(LIVE);
      h.lang = lang;
      const rows = render(QUESTIONS[lang]).catalog;
      expect(rows.map((row) => row.id)).toContain(PILOT_LEARN);
      for (const row of rows) {
        h.actions.setActiveTab.mockClear(); h.actions.requestLearnRead.mockClear();
        row.go();
        // KB-04: a Learn row opens that card through the Library's seam (catalogue id only).
        if (row.id.startsWith("learn:")) expect(h.actions.requestLearnRead).toHaveBeenCalledWith({ cardId: row.id.slice("learn:".length), source: "search" });
        const [tab] = h.actions.setActiveTab.mock.calls[0] ?? [];
        // Every knowledge row navigates to a canonical route id, never content-supplied text.
        if (tab !== undefined) expect(ROUTE_IDS as readonly string[]).toContain(tab);
      }
    });

    it(`after expiry the same ${lang} question shows no pilot card and keeps the safe fallback`, () => {
      vi.useFakeTimers(); vi.setSystemTime(EXPIRED);
      h.lang = lang;
      const result = render(QUESTIONS[lang]);
      expect(result.catalog.map((row) => row.id)).not.toContain(PILOT_LEARN);
      expect(result.ordered.map((row) => row.id).slice(-2)).toEqual(["keep", "ask"]);
    });

    it(`a ${lang} question that matches nothing shows only Keep and Ask (Ask first on "?")`, () => {
      vi.useFakeTimers(); vi.setSystemTime(LIVE);
      h.lang = lang;
      const q = lang === "he" ? "זזזקקקווו" : "zqxjvw nothing";
      const result = render(q);
      expect(result.catalog).toEqual([]);
      expect(result.record).toEqual([]);
      expect(result.ordered.map((row) => row.id)).toEqual(["keep", "ask"]);
      expect(render(q + "?").ordered.map((row) => row.id)).toEqual(["ask", "keep"]);
      // The ask row only prefills the composer: the parent sends, no answer is invented here.
      result.ask!.go();
      expect(h.actions.seedCoach).toHaveBeenCalledWith({ prompt: q, source: "search" });
    });
  }
});
