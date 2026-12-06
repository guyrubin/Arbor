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
import { askFirst, useSearchResults } from "./useSearchResults";
import { exactRouteFor, getSearchIndex, questionTerms, searchCatalog } from "../../lib/searchIndex";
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

/** KN-01 "question first": a parent types the question, not the keyword. */
describe("KN-01 — a real question finds the approved card (EN + HE)", () => {
  const top = (query: string, context?: HardMomentContext) => idsOf(query, context)[0];
  const SLEEP = new Set(LEARN_CARDS.filter((card) => card.category === "sleep").map((card) => "learn:" + card.id));

  it("EN: tantrums and sleep questions reach the card that answers them", () => {
    for (const context of [undefined, ctx("en", LIVE)]) {
      expect(top("why does my toddler have tantrums?", context)).toBe(CORE_LEARN);
      expect(top("my 2 year old won't sleep at night", context)).toBe("learn:sleep-regressions");
    }
  });

  it("HE: the same questions, in the words of the HE titles", () => {
    for (const context of [undefined, ctx("he", LIVE)]) {
      expect(top("למה יש לילד שלי התקפי זעם?", context)).toBe(CORE_LEARN);
      const sleep = idsOf("הילד שלי בן שנתיים ולא ישן בלילה, מה עושים עם השינה?", context);
      expect(SLEEP.has(sleep[0]), sleep[0]).toBe(true);
      expect(sleep).toContain("learn:sleep-regressions");
    }
  });

  it("the real hook shows the card for the question, before Keep and Ask", () => {
    vi.useFakeTimers(); vi.setSystemTime(LIVE);
    for (const [lang, q] of [["en", "why does my toddler have tantrums?"], ["he", "למה יש לילד שלי התקפי זעם?"]] as const) {
      h.lang = lang;
      const ids = render(q).ordered.map((row) => row.id);
      expect(ids).toContain(CORE_LEARN);
      expect(ids[0]).toBe("ask"); // "?" asks first, as before
    }
  });

  for (const locale of ["en", "he"] as const) {
    const pilotQ = locale === "he" ? "איך בונים אצל הילד שלי סבילות לתסכול?" : "how do I build frustration tolerance in my toddler?";
    const hmQ = locale === "he" ? "מה עושים כשהילד שלי נותן מכות?" : "why does my toddler keep hitting?";

    it.runIf(pilotLoaded)(`${locale}: a question reaches a live pilot card, never an expired one`, () => {
      expect(idsOf(pilotQ, ctx(locale, LIVE))).toContain(PILOT_LEARN);
      for (const now of [EXPIRED, LATER, new Date("not a date")]) expect(idsOf(pilotQ, ctx(locale, now))).not.toContain(PILOT_LEARN);
    });

    it(`${locale}: a question about an expired or withdrawn guide finds nothing of it`, () => {
      const id = "hard-moment:hitting";
      expect(idsOf(hmQ, ctx(locale, LIVE))).toContain(id);
      expect(idsOf(hmQ, ctx(locale, EXPIRED))).not.toContain(id);
      expect(idsOf(hmQ, ctx(locale, LIVE, { release: { ...HARD_MOMENT_PILOT, withdrawnIds: ["hitting"] } }))).not.toContain(id);
      expect(idsOf(hmQ)).not.toContain(id); // no child context, no guide
    });
  }

  it("gibberish and a stop-word-only question show no match: Keep and Ask only", () => {
    vi.useFakeTimers(); vi.setSystemTime(LIVE);
    for (const [lang, q] of [["en", "blorft snazzleplex wibbet"], ["he", "גרפלוט זמבורק"], ["en", "why my"], ["en", "why does my toddler?"], ["he", "למה שלי"]] as const) {
      h.lang = lang;
      const result = render(q);
      expect(result.catalog, q).toEqual([]);
      expect(result.ordered.map((row) => row.id), q).toEqual(askFirst(q) ? ["ask", "keep"] : ["keep", "ask"]);
    }
  });

  it("ranking is stable: same order every time, ties in catalogue order, short phrases unchanged", () => {
    const q = "why does my toddler have tantrums?";
    const first = idsOf(q, ctx("en", LIVE));
    for (let i = 0; i < 3; i++) expect(idsOf(q, ctx("en", LIVE))).toEqual(first);
    // Equal scores keep catalogue order: the Learn card precedes the later-indexed guide.
    expect(first.indexOf(CORE_LEARN)).toBeLessThan(first.indexOf("hard-moment:tantrum"));
    // Short phrases rank exactly as before: word overlap applies only when no phrase matches.
    expect(idsOf("tantrums")[0]).toBe(CORE_LEARN);
    expect(questionTerms("why does my 2 year old toddler have tantrums?")).toEqual([["tantrums", "tantrum"]]);
    expect(questionTerms("למה לילד שלי יש התקפי זעם בלילה?")).toEqual([["התקפי", "תקפי"], ["זעמ"], ["בלילה", "לילה"]]);
    expect(questionTerms("why my")).toEqual([]);
  });
});
