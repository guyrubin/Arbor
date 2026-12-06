/**
 * W2.4 (masterplan 2026-08-11): Static content-catalog search index —
 * "search that works": index ALL content libraries, forgiving HE+EN matching.
 *
 * AC-6 SAFETY CONTRACT — this module imports ONLY approved STATIC catalogs
 * and the import-free search normalizer:
 *   - app/src/lib/searchNormalize.ts      (string normalization only)
 *   - app/src/playbank/content.ts         (activity names + domain)
 *   - app/src/lib/milestoneData.ts        (milestone names + domain)
 *   - app/src/lib/heroJourneys.ts         (journey titles)
 *   - app/src/practice/worlds.ts          (practice-world names)
 *   - app/src/learn/learnCards.ts         (Learn Library card catalog)
 *   - app/src/learn/learnLibrary.ts       (shelf labels only)
 *   - app/src/lib/masterclasses.ts        (masterclass catalog)
 *   - app/src/lib/routines.ts             (ready-made routine catalog)
 *   - app/src/initialData.ts              (scholarsInfo static roster only)
 *   - app/src/content/selectCards.ts (contextual reviewed/editorial-pilot gate;
 *     only explicitly released cards index)
 *   - app/src/lib/navigation.ts + i18n.ts (route/tab entries + their labels)
 *   - app/src/lib/companionPlaces.ts      (catalogue-free current place labels)
 *   - app/src/lib/routes.ts               (ROUTE_IDS — the canonical route-id
 *     list the router itself uses; ids only, no child record anywhere near it.
 *     Added for IA-20: deriving coverage from the router is what stops a route
 *     becoming unfindable because nobody remembered a hand-kept list.)
 *
 * It NEVER imports: memory/, families/, behaviors data, childData,
 * ChildMemory, observation logs, ProfileContext, or any child-record field.
 * The index is STATIC CONTENT METADATA only. Results are deep-links, not
 * data reads. No AI inference on the query — normalized string match only.
 *
 * arbor-sec WILL grep this file's imports. Do NOT add imports here.
 *
 * LAZY CONTRACT (perf budget, masterplan 4.6): the static index is built ONCE, on
 * first use (module memo in getSearchIndex()) — and this MODULE itself must
 * only ever be loaded via dynamic import() from the search surfaces
 * (SearchModal / TopbarSearch on open), so the catalogs above never join the
 * initial Today parse. Do NOT static-import this module from eager code;
 * `import type` is fine (erased at build).
 */

import { normalizeSearchText } from "./searchNormalize";
// Keep existing search consumers compatible; eager filters import the helper directly.
export { normalizeSearchText } from "./searchNormalize";

import { ROUTE_IDS, RETIRED_ROUTES } from "./routes";
import { PLAY_ACTIVITIES } from "../playbank/content";
import { ALL_MILESTONES } from "./milestoneData";
import { HERO_STORIES } from "./heroJourneys";
import { WORLDS } from "../practice/worlds";
import { LEARN_CARDS, learnCardById } from "../learn/learnCards";
import { LEARN_CATEGORIES } from "../learn/learnLibrary";
import { MASTERCLASSES, FRAME_LABELS } from "./masterclasses";
import { ROUTINES } from "./routines";
import { scholarsInfo } from "../initialData";
import { availableHardMomentCards } from "../content/selectCards";
import type { HardMomentContext } from "../content/pilotRelease";
import { HOME_PILLS, SECTIONS } from "./navigation";
import { placeForTab } from "./companionPlaces";
import { translate } from "./i18n";
import type { ActiveTab } from "../context/ArborContext";

/** Result-entry kind — drives the badge label (elev.searchnav.kind.*) + color. */
export type SearchKind =
  | "route"
  | "learn"
  | "masterclass"
  | "routine"
  | "scholar"
  | "hard-moment"
  | "activity"
  | "milestone"
  | "journey"
  | "world"
  // B-ASKJB-36: a MODE of a route (`#/<tab>?view=<view>`) a parent looks for
  // by name — the kept reader on My child. Never a route row (the route list
  // and the zero-query command list stay exactly the routes).
  | "page";

/** Bilingual display pair. `he` falls back to `en` for EN-only catalogs. */
export interface LocalizedPair {
  en: string;
  he: string;
}

/** A single search entry — content metadata + deep-link target only. */
export interface SearchEntry {
  /** Unique, kind-prefixed id (React key + coverage-test pin). */
  id: string;
  kind: SearchKind;
  title: LocalizedPair;
  /** Display sub-label: current place for routes; domain/shelf/pack for content. */
  sub: LocalizedPair;
  /** Extra matchable terms per language (hooks, theories, shelf names). */
  keywords: { en: string[]; he: string[] };
  /** Deep-link: the existing tab to navigate to on selection (tab-only —
   *  the app has no focus-param convention; see lib/routes.ts). */
  tab: ActiveTab;
  /** B-ASKJB-12: a scholar entry opens Ask with this lens id preselected
   *  (written to `selectedLens`, the ToneSheet's store) before navigating. */
  lens?: string;
  /** B-ASKJB-36: a `page` entry opens this `?view=` mode of `tab`. */
  view?: string;
  /** Precomputed normalized haystacks (both languages, always searched). */
  normTitles: string[];
  normKeywords: string[];
}

/* ── Index construction (lazy, memoized) ─────────────────────────────────── */

function pair(en: string, he?: string): LocalizedPair {
  return { en, he: he && he.trim() ? he : en };
}

function entry(
  id: string,
  kind: SearchKind,
  title: LocalizedPair,
  sub: LocalizedPair,
  keywords: { en: string[]; he: string[] },
  tab: ActiveTab,
  aliases: readonly LocalizedPair[] = [],
): SearchEntry {
  const normTitles = [...new Set([title, ...aliases].flatMap((t) => [normalizeSearchText(t.en), normalizeSearchText(t.he)]))].filter(Boolean);
  const normKeywords = [...new Set([...keywords.en, ...keywords.he, sub.en, sub.he].map(normalizeSearchText))].filter(Boolean);
  // B-SHELL-37: display the destination's current place, while retaining the
  // existing search terms above so a subtitle change cannot alter matching or
  // ranking. Content entries keep their real shelf/domain/pack labels.
  const place = kind === "route" ? placeForTab(tab) : undefined;
  return { id, kind, title, sub: place ? pair(place.en, place.he) : sub, keywords, tab, normTitles, normKeywords };
}

/** Consolidated views reachable only via search (labels: sm.extra.*).
 *  v3 FEAT-09: handoff left this list. It is the Care summary pill now (a
 *  care section item), so the section loop above names it "Care summary". */
// v10: How Arbor works (#/science) is a page a parent looks for by name; About
// and Settings link to it, and search finds it too.
const EXTRA_ROUTE_TABS: readonly ActiveTab[] = ["weekly", "science"];

/** IA-20: routes deliberately NOT offered in search, each with the reason it
 *  would be wrong to surface. Absence is a product decision recorded here, not
 *  an oversight — searchRouteCoverage.test.ts requires every other route in
 *  ROUTE_IDS to be findable by name. */
export const UNSEARCHABLE_ROUTES: Partial<Record<ActiveTab, string>> = {
  attribution: "Legal/credits surface reached from Settings; not somewhere a parent navigates to by name.",
};
// B-SHELL-20 (f): a RETIRED_ROUTES id is never a search row — one rule for
// every retirement (strengths, find-pro, scholar, journey, and the ones to
// come), instead of a per-route UNSEARCHABLE entry. Its row would land on a
// different hub under the retired name.
const isRetired = (tab: string): boolean => tab in RETIRED_ROUTES;

/** v10 one name per thing: a route that is a pill is shown by the name the
 * pill row gives it (Visits, Milestones, Moments…; the home pill by its place's
 * name, Now). Its older route name (nav.tab.*) stays a title alias, so typing
 * "consult" or "growth" still finds it exactly as before and ranking is
 * unchanged. Routes that are not pills keep their nav.tab.* name. */
function routeNaming(tab: ActiveTab, legacy?: LocalizedPair): { title: LocalizedPair; aliases: LocalizedPair[] } {
  const routeName = legacy ?? pair(translate("en", "nav.tab." + tab), translate("he", "nav.tab." + tab));
  for (const pills of Object.values(HOME_PILLS)) {
    const pill = pills.find((p) => p.tab === tab);
    if (!pill) continue;
    const place = placeForTab(tab);
    const title = pill.labelKey ? pair(translate("en", pill.labelKey), translate("he", pill.labelKey)) : pair(place.en, place.he);
    return { title, aliases: title.en === routeName.en && title.he === routeName.he ? [] : [routeName] };
  }
  return { title: routeName, aliases: [] };
}

function buildIndex(): readonly SearchEntry[] {
  const entries: SearchEntry[] = [];

  // 1. Route/tab entries — every surfaced leaf across the ten hubs,
  //    labeled in both languages via the existing nav.tab.* dictionary.
  const seenTabs = new Set<ActiveTab>();
  for (const sec of SECTIONS) {
    for (const it of sec.items) {
      if (seenTabs.has(it.tab) || isRetired(it.tab)) continue;
      seenTabs.add(it.tab);
      const naming = routeNaming(it.tab);
      entries.push(entry(
        `route:${it.tab}`,
        "route",
        naming.title,
        // Retain the existing hub search terms; entry() displays its current place.
        pair(translate("en", "nav.cat." + sec.id), translate("he", "nav.cat." + sec.id)),
        { en: [], he: [] },
        it.tab,
        naming.aliases,
      ));
    }
  }
  for (const tab of EXTRA_ROUTE_TABS) {
    if (seenTabs.has(tab) || isRetired(tab)) continue;
    seenTabs.add(tab);
    const naming = routeNaming(tab, pair(translate("en", "sm.extra." + tab), translate("he", "sm.extra." + tab)));
    entries.push(entry(
      `route:${tab}`,
      "route",
      naming.title,
      pair(translate("en", "sm.extra." + tab + "Sub"), translate("he", "sm.extra." + tab + "Sub")),
      { en: [], he: [] },
      tab,
      naming.aliases,
    ));
  }

  // IA-20, properly. The two loops above cover routes that are section items,
  // plus three that somebody remembered to hand-list. Everything else the app
  // can navigate to was unreachable by name: a parent could open Screening,
  // Find a professional, Care team, Reports or Timeline from a hub and then
  // never find it again by typing it. Fifteen routes were in that state.
  //
  // A hand-maintained list is the shape that failed here: it is only ever as
  // complete as the last person to remember it. So the remainder is derived
  // from ROUTE_IDS — the canonical list the router itself uses — and a route
  // is absent from search ONLY if it is named in UNSEARCHABLE_ROUTES with a
  // reason. searchRouteCoverage.test.ts holds the other end, so a new route
  // either gets a name or gets an explicit decision, and cannot quietly
  // become unfindable.
  for (const tab of ROUTE_IDS) {
    if (seenTabs.has(tab) || tab in UNSEARCHABLE_ROUTES || isRetired(tab)) continue;
    const en = translate("en", "nav.tab." + tab);
    // translate() falls back to the KEY when a string is missing, which would
    // print "nav.tab.foo" to a parent. An unlabelled route is left out and the
    // coverage guard fails, which is the right way round: a missing label is a
    // job to do, never something to render.
    if (en === "nav.tab." + tab) continue;
    seenTabs.add(tab);
    const naming = routeNaming(tab);
    entries.push(entry(
      `route:${tab}`,
      "route",
      naming.title,
      pair(translate("en", "nav.short.more"), translate("he", "nav.short.more")),
      { en: [], he: [] },
      tab,
      naming.aliases,
    ));
  }

  // 2. Learn Library cards (title en+he; hook + shelf label as keywords).
  const shelfLabel = new Map(LEARN_CATEGORIES.map((c) => [c.id, c.label]));
  for (const card of LEARN_CARDS) {
    const shelf = shelfLabel.get(card.category);
    entries.push(entry(
      `learn:${card.id}`,
      "learn",
      pair(card.title.en, card.title.he),
      pair(shelf?.en ?? card.category, shelf?.he ?? card.category),
      { en: [card.hook.en], he: [card.hook.he] },
      "learn",
    ));
  }

  // 3. Masterclasses (title/titleHe; hook + frame label as keywords).
  for (const mc of MASTERCLASSES) {
    const frame = FRAME_LABELS[mc.frame];
    entries.push(entry(
      `masterclass:${mc.id}`,
      "masterclass",
      pair(mc.title, mc.titleHe),
      pair(frame?.en ?? "", frame?.he ?? ""),
      { en: [mc.hook], he: [mc.hookHe] },
      "masterclasses",
    ));
  }

  // 4. Ready-made routines (title en+he; domains chip + why-line as keywords).
  for (const routine of ROUTINES) {
    entries.push(entry(
      `routine:${routine.id}`,
      "routine",
      pair(routine.title.en, routine.title.he),
      pair(routine.domains.en, routine.domains.he),
      { en: [routine.why.en], he: [routine.why.he] },
      // B-GROWTH-25: #/routines retired — a routine is a template on Plans.
      "plans",
    ));
  }

  // 5. Scholar frameworks (names are Latin-script canon; concept + theory
  //    as keywords — catalog carries no Hebrew, title falls back to EN).
  //    B-ASKJB-12: #/scholar retired; each entry keeps its name and opens Ask
  //    with that lens preselected (the ToneSheet's store, `selectedLens`).
  for (const scholar of scholarsInfo) {
    entries.push({
      ...entry(
        `scholar:${scholar.slug}`,
        "scholar",
        pair(scholar.name),
        pair(scholar.concept),
        { en: [scholar.theory, scholar.concept], he: [] },
        "coach",
      ),
      lens: scholar.name,
    });
  }

  // Hard-moment entries are resolved per call below, outside the static memo.

  // 7. Bedtime stories: generate-and-discard (lib/bedtimeStories.ts exports a
  //    prompt builder, no static preset catalog) — nothing static to index;
  //    the #/bedtime-stories route itself is covered by the route entries.

  // 8. Play activities (EN-only catalog; domain as sub/keyword).
  for (const activity of PLAY_ACTIVITIES) {
    entries.push(entry(
      `activity:${activity.id}`,
      "activity",
      pair(activity.title),
      pair(activity.domain),
      { en: [activity.domain], he: [] },
      "daily-play",
    ));
  }

  // 9. Milestones (EN-only catalog; domain as sub/keyword).
  for (const milestone of ALL_MILESTONES) {
    entries.push(entry(
      `milestone:${milestone.id}`,
      "milestone",
      pair(milestone.title),
      pair(milestone.domain),
      { en: [milestone.domain], he: [] },
      "development",
    ));
  }

  // 10. Hero journeys (EN-only catalog; pack as sub).
  for (const story of HERO_STORIES) {
    entries.push(entry(
      `journey:${story.id}`,
      "journey",
      pair(story.title),
      pair(story.pack),
      { en: [story.pack], he: [] },
      "stories",
    ));
  }

  // 11. Practice worlds (EN-only catalog).
  for (const world of WORLDS) {
    entries.push(entry(
      `world:${world.id}`,
      "world",
      pair(world.title),
      pair(world.status === "live" ? "available" : "coming soon"),
      { en: [], he: [] },
      "practice",
    ));
  }

  // 12. B-ASKJB-36 / v10.1 — the kept reader (the year book), now Moments,
  //     kind Kept: "kept" / "שמרנו" open `#/timeline?view=kept`, which
  //     lib/routes resolves to `#/timeline?kind=kept&reader=book`. Labels from
  //     the reader's own dictionary (i18n.ts carries i18nKept); the sub is
  //     My child's place.
  {
    const place = placeForTab("timeline");
    entries.push({
      ...entry(
        "page:development:kept",
        "page",
        pair(translate("en", "kept.view"), translate("he", "kept.view")),
        pair(place.en, place.he),
        {
          en: ["kept", "keepsakes", "kept things", "things we kept", "saved words", "firsts", "her words"],
          he: ["שמרנו", "ששמרנו", "שמרתם", "ששמרתם", "שמורים", "מזכרות", "פעמים ראשונות", "מילים ששמרנו"],
        },
        "timeline",
      ),
      view: "kept",
    });
    entries.push({
      ...entry(
        "page:development:year-book",
        "page",
        pair(translate("en", "kept.yearBook"), translate("he", "kept.yearBook")),
        pair(place.en, place.he),
        {
          en: ["year book", "yearbook", "this year", "words this year", "firsts this year"],
          he: ["ספר השנה", "השנה", "מילים השנה", "פעמים ראשונות השנה"],
        },
        "timeline",
      ),
      view: "kept",
    });
  }

  return Object.freeze(entries);
}

/** Module memo — the index is built exactly once, on first use. */
let memo: readonly SearchEntry[] | undefined;

/**
 * V15 KN-01: the memo is built once, but a Learn card that ships under the
 * editorial pilot is re-checked against the clock on every query — the same
 * call-time gate as a direct id (learnCardById, KN-03). A session that loaded
 * before the pilot expired, or before a card was withdrawn, never finds it by
 * question. An unreadable clock keeps no pilot card.
 */
function liveStatic(base: readonly SearchEntry[], now: Date): SearchEntry[] {
  return base.filter((e) => e.kind !== "learn" || learnCardById(e.id.slice("learn:".length), now) !== undefined);
}

/** Static metadata is cached; governed hard-moment and pilot Learn entries are revalidated each call. */
export function getSearchIndex(context?: HardMomentContext): readonly SearchEntry[] {
  const base = (memo ??= buildIndex());
  // Missing child context leaves this catalog out; never index an age guess.
  if (!context) return base;
  return [...liveStatic(base, context.now ?? new Date()), ...availableHardMomentCards(context).map((card) => entry(
    `hard-moment:${card.id}`, "hard-moment",
    pair(card.title.en, card.title.he),
    pair(translate("en", "hm.cat." + card.category), translate("he", "hm.cat." + card.category)),
    { en: [card.category], he: [] }, "behaviors",
  ))];
}

/* ── Forgiving matching + simple ranking ─────────────────────────────────── */

/** v10 (design system v10.1): the route the routines words land on. The
 *  twelve ready-made routines are Together › Routines (#/practice); starting
 *  one makes it a plan under Now › Plans, and "Routines" is the name of
 *  Together's pill only (one name per thing). */
export const ROUTINES_INTENT_TAB: ActiveTab = "practice";

/** The names #/plans was found by before v10 named it Plans again (IA-05r had
 *  renamed it Routines): exact only, so a parent typing an old name still
 *  lands on Now › Plans. */
const PLANS_OLD_NAMES: readonly string[] = [
  "plans", "plan", "תוכניות", "תוכנית",
  "Growth Plans", "תוכניות התפתחות", "Action Plans",
  translate("en", "plan.title"), translate("he", "plan.title"),
];

/** B-SHELL-37: the historical Visits intent uses today's existing routes.
 * v10 (design system v10.1): "Visits" is the name of Care's first pill
 * (#/consult), which holds the next visit, its preparation and the
 * appointments; so the visit words and Consult's own bilingual heading open
 * it. Appointments is a view inside Visits and keeps its own title. Exact
 * aliases only: partial or unrelated queries rank as before. */
const EXACT_ROUTE_QUERIES: Partial<Record<ActiveTab, readonly string[]>> = {
  consult: ["visit", "visits", "ביקור", "ביקורים", translate("en", "elev.consult.h1"), translate("he", "elev.consult.h1")].map(normalizeSearchText),
  // v3 IA-05 / v10: the word a parent types for the ready-made routines lands
  // where they live (ROUTINES_INTENT_TAB, Together › Routines). The retired
  // #/routines id stays retired (no row of its own); "rout" and every other
  // partial query rank exactly as before. Plans keeps its old names, exact.
  [ROUTINES_INTENT_TAB]: ["routines", "routine", "שגרות", "שגרה", translate("en", "nav.tab.routines"), translate("he", "nav.tab.routines")].map(normalizeSearchText),
  plans: PLANS_OLD_NAMES.map(normalizeSearchText),
};

/** v10: the route a query names exactly (an exact intent alias, or a route's
 *  own title in either language), so search can lead with it ahead of the
 *  parent's records. Null when no route is named exactly. */
export function exactRouteFor(query: string): ActiveTab | null {
  const q = normalizeSearchText(query);
  if (!q) return null;
  for (const [tab, words] of Object.entries(EXACT_ROUTE_QUERIES) as [ActiveTab, readonly string[]][]) {
    if (words.includes(q)) return tab;
  }
  const route = getSearchIndex().find((entry) => entry.kind === "route" && entry.normTitles.includes(q));
  return route ? route.tab : null;
}

/**
 * Score one entry against a normalized query. Both languages are always
 * searched regardless of UI language. Simple startsWith/substring ranking —
 * no fuzzy dependency (hygiene bar: fast, forgiving, HE+EN).
 */
function scoreEntry(e: SearchEntry, q: string): number {
  if (e.kind === "route" && EXACT_ROUTE_QUERIES[e.tab]?.includes(q)) return 110;
  let best = 0;
  for (const title of e.normTitles) {
    if (title.startsWith(q)) { best = Math.max(best, 100); continue; }
    if (title.split(/\s+/).some((w) => w.startsWith(q))) { best = Math.max(best, 80); continue; }
    if (title.includes(q)) best = Math.max(best, 60);
  }
  if (best >= 100) return best;
  for (const kw of e.normKeywords) {
    if (kw.startsWith(q)) best = Math.max(best, 40);
    else if (kw.includes(q)) best = Math.max(best, 25);
  }
  return best;
}

/* ── V15 KN-01: question-first matching ─────────────────────────────────── */

/** Words that frame a question rather than name its subject (EN + HE, normalized,
 *  apostrophes removed). Child/age words are framing too: nearly every question
 *  says who it is about, so they would match everything and rank nothing. */
const QUESTION_STOP_WORDS: ReadonlySet<string> = new Set([
  // EN question words, auxiliaries, pronouns, determiners, negations
  "why", "how", "what", "when", "where", "who", "whom", "which", "whats", "hows",
  "do", "does", "did", "doing", "done", "is", "are", "am", "was", "were", "be", "been", "being",
  "have", "has", "had", "having", "get", "gets", "getting", "got", "can", "could", "should", "would", "will", "shall", "may", "might", "must",
  "my", "our", "your", "his", "her", "hers", "their", "its", "me", "we", "us", "you", "he", "she", "it", "they", "them", "i", "im", "ive", "id",
  "a", "an", "the", "this", "that", "these", "those", "there", "here", "some", "any", "all", "every",
  "to", "of", "in", "on", "at", "for", "with", "from", "by", "about", "into", "after", "before", "during", "so", "and", "or", "but", "if", "then", "than", "as",
  "not", "no", "dont", "doesnt", "didnt", "wont", "cant", "isnt", "arent", "wasnt", "never",
  "always", "still", "keep", "keeps", "just", "very", "really", "too", "much", "many", "more", "most", "lot", "lots",
  "ok", "okay", "please", "help", "normal", "anymore", "suddenly", "start", "started", "starts", "stop", "stops",
  "child", "children", "kid", "kids", "toddler", "toddlers", "baby", "babies", "son", "daughter", "boy", "girl", "little", "one",
  "year", "years", "yr", "yrs", "old", "month", "months", "age", "aged",
  // HE question words, particles, pronouns, framing
  "למה", "מדוע", "איך", "כיצד", "מה", "מתי", "איפה", "היכן", "מי", "האם", "כמה", "איזה", "איזו",
  "של", "שלי", "שלו", "שלה", "שלנו", "שלכם", "שלהם", "יש", "אין", "לא", "כן", "גם", "רק", "עוד", "כל", "כך", "מאוד", "ממש", "תמיד", "פתאום",
  "את", "עם", "על", "אל", "אם", "או", "זה", "זו", "זאת", "הוא", "היא", "הם", "הן", "אני", "אנחנו", "אתה", "אתם", "לי", "לו", "לה", "לנו", "לכם", "אותו", "אותה",
  "לפני", "אחרי", "כמו", "כדי", "אצל", "בלי", "אבל", "כי", "אז", "עכשיו",
  "ילד", "ילדה", "ילדים", "ילדי", "פעוט", "פעוטה", "תינוק", "תינוקת", "בן", "בת", "שנה", "שנים", "שנתיים", "גיל", "חודש", "חודשים", "עושה", "קורה",
].map(normalizeSearchText));

const HE_PREFIXES = "והבלמשכ";
const HEBREW = /[\u05d0-\u05ea]/;

/** One query/index word's comparable forms: the word, its light EN stem, and a
 *  Hebrew word with one prefix letter removed (4+ letters). Two words match when
 *  their forms meet; stripping is a variant, never a replacement, so "שינה"
 *  and "השינה" meet on "שינה". */
function wordForms(word: string): string[] {
  const forms = [word];
  if (HEBREW.test(word)) {
    if (word.length >= 4 && HE_PREFIXES.includes(word[0])) forms.push(word.slice(1));
    return forms;
  }
  let stem = word;
  if (stem.length > 4 && stem.endsWith("ies")) stem = stem.slice(0, -3) + "y";
  else if (stem.length > 4 && /(ches|shes|sses|xes|zes)$/.test(stem)) stem = stem.slice(0, -2);
  else if (stem.length > 3 && stem.endsWith("s") && !stem.endsWith("ss")) stem = stem.slice(0, -1);
  else if (stem.length > 5 && stem.endsWith("ing")) stem = stem.slice(0, -3);
  else if (stem.length > 4 && stem.endsWith("ed")) stem = stem.slice(0, -2);
  if (stem !== word) forms.push(stem);
  return forms;
}

/** Normalized text → words (letters/digits only; apostrophes joined: won't → wont). */
function words(normalized: string): string[] {
  return normalized.replace(/['\u2019\u05f3]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

const QUESTION_OPENERS: ReadonlySet<string> = new Set([
  "why", "how", "what", "when", "where", "who", "which", "whats", "hows", "is", "are", "does", "do", "did", "can", "should", "will",
  "למה", "מדוע", "איך", "כיצד", "מה", "מתי", "איפה", "היכן", "מי", "האם", "כמה",
].map(normalizeSearchText));

/**
 * KN-01: is the query phrased as a question (sentence), not a keyword? Two+
 * words opening with a question word, or three+ words that include framing
 * words ("my 2 year old won't sleep at night"). A keyword query ("visit?",
 * "my routines", "puddle game calm") keeps exactly the phrase matcher.
 */
export function isQuestionPhrase(query: string): boolean {
  const chunks = normalizeSearchText(query).split(/\s+/).map((c) => words(c).join("")).filter(Boolean);
  if (chunks.length >= 2 && QUESTION_OPENERS.has(chunks[0])) return true;
  return chunks.length >= 3 && chunks.some((c) => wordForms(c).some((f) => QUESTION_STOP_WORDS.has(f)));
}

/** A query's subject terms: framing words, pure numbers and one-letter tokens dropped. */
export function questionTerms(query: string): string[][] {
  const out: string[][] = [];
  for (const w of words(normalizeSearchText(query))) {
    if (w.length < 2 || /^\d+$/.test(w)) continue;
    const forms = wordForms(w);
    if (forms.some((f) => QUESTION_STOP_WORDS.has(f))) continue;
    out.push(forms);
  }
  return out;
}

/** Per-entry word forms (title, keywords + sub), computed once per entry object. */
const entryForms = new WeakMap<SearchEntry, { title: Set<string>; keyword: Set<string> }>();
function formsOf(e: SearchEntry): { title: Set<string>; keyword: Set<string> } {
  let f = entryForms.get(e);
  if (!f) {
    const collect = (texts: readonly string[]) => new Set(texts.flatMap((t) => words(t).flatMap(wordForms)));
    f = { title: collect(e.normTitles), keyword: collect(e.normKeywords) };
    entryForms.set(e, f);
  }
  return f;
}

function termIn(forms: readonly string[], set: Set<string>): boolean {
  for (const f of forms) {
    if (set.has(f)) return true;
    // A 4+ letter subject word also finds a longer word it begins (night → nightmares).
    if (f.length >= 4) for (const w of set) if (w.length > f.length && w.startsWith(f)) return true;
  }
  return false;
}

/** Token overlap of a question with an entry: a title word 3, a keyword/sub word 1. */
function termScore(e: SearchEntry, terms: readonly (readonly string[])[]): number {
  if (!terms.length) return 0;
  const f = formsOf(e);
  let s = 0;
  for (const t of terms) s += termIn(t, f.title) ? 3 : termIn(t, f.keyword) ? 1 : 0;
  return s;
}

/**
 * Search the static catalog. Case/diacritic/HE-final-insensitive, EN+HE
 * always, ranked exact route intent > title-startsWith > word-startsWith >
 * title-substring > keyword; with no phrase match at all, (KN-01) question-word
 * overlap. Stable within a rank (catalog order). Returns up to `limit`.
 */
export function searchCatalog(query: string, limit = 12, context?: HardMomentContext): SearchEntry[] {
  const q = normalizeSearchText(query);
  if (!q) return [];
  const scored: { e: SearchEntry; s: number; i: number }[] = [];
  // KN-01: a question only ever reaches knowledge live right now, with or without child context.
  const index = context ? getSearchIndex(context) : liveStatic(getSearchIndex(), new Date());
  for (let i = 0; i < index.length; i++) {
    const s = scoreEntry(index[i], q);
    if (s > 0) scored.push({ e: index[i], s, i });
  }
  // KN-01: only when no phrase matches anything (so every short-phrase result
  // and its ranking stay exactly as they were) is a query phrased as a
  // question scored by the overlap of its subject words.
  if (!scored.length && isQuestionPhrase(query)) {
    const terms = questionTerms(query);
    for (let i = 0; i < index.length; i++) {
      const s = termScore(index[i], terms);
      if (s > 0) scored.push({ e: index[i], s, i });
    }
  }
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  return scored.slice(0, limit).map((x) => x.e);
}
