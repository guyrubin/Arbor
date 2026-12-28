/**
 * OBJ-LEARN-01 · OBJ-LEARN-02 · LC-05/RUN-11 · LC-26 · LC-33.
 *
 * The Learn Library's own surface contract says the shelf is age-banded. It
 * was not: all 93 cards rendered, 0–1 bands included, in one 23,000 px column
 * for a five-year-old — while Masterclasses, one route away, had shipped the
 * whole mechanism (filterByAge + windowFromYears + a persisted "Show all ages"
 * preference + an "N hidden by age" toggle). This ports that, and covers the
 * four smaller Learn·Care rows that ride with it.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { filterByAge, windowFromYears } from "./ageFilter";
import { LEARN_CARDS } from "../learn/learnCards";
import { en, he } from "./i18nElevation/careHonesty";
import { rankLearnCards } from "../learn/learnLibrary";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.join(here, "..", rel), "utf8");
const LEARN = read("components/sections/LearnLibrary.tsx");
const MASTER = read("components/sections/Masterclasses.tsx");
const CSS = read("components/foryou/foryou.css");

/** A five-year-old: the run's own seeded child. */
const FIVE_YEARS_MONTHS = 60;

describe("OBJ-LEARN-01 · negative control — the unfiltered shelf is the defect", () => {
  it("the whole catalogue includes bands a five-year-old has outgrown", () => {
    expect(LEARN_CARDS.length).toBeGreaterThan(60);
    const outgrown = LEARN_CARDS.filter((c) => c.ageMax < 4);
    expect(outgrown.length, "no infant-band cards in the catalogue at all").toBeGreaterThan(0);
  });
});

describe("OBJ-LEARN-01 · the age window is on by default", () => {
  const { visible, hidden } = filterByAge(
    LEARN_CARDS,
    (c) => windowFromYears(c.ageMin, c.ageMax),
    FIVE_YEARS_MONTHS,
  );

  it("hides cards written for another age, and keeps the rest", () => {
    expect(hidden.length).toBeGreaterThan(0);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length + hidden.length).toBe(LEARN_CARDS.length);
  });

  it("the default view is materially shorter than the whole shelf", () => {
    expect(visible.length).toBeLessThan(LEARN_CARDS.length);
  });

  it("nothing a five-year-old is squarely inside is hidden", () => {
    for (const c of hidden) {
      const inBand = c.ageMin <= 5 && c.ageMax >= 5;
      expect(inBand, `${c.id} (${c.ageMin}-${c.ageMax}) hidden for a 5yo`).toBe(false);
    }
  });

  it("the surface uses the SHARED mechanism, not a private copy", () => {
    expect(LEARN).toContain('from "../../lib/ageFilter"');
    expect(LEARN).toContain("windowFromYears(c.ageMin, c.ageMax)");
    expect(LEARN).toContain('loadShowAllAges("learn")');
    expect(LEARN).toContain('saveShowAllAges("learn", next)');
  });

  it("every card stays reachable behind the hidden-count toggle (law 6)", () => {
    expect(LEARN).toContain('data-testid={filter === "courses" ? "agefilter-toggle-courses" : "agefilter-toggle-learn"}');
    expect(LEARN).toContain('role="switch"');
    expect(LEARN).toContain("aria-checked={showAllAges}");
    expect(LEARN).toContain('agefilterText("elev.agefilter.hiddenCount", he, { n: ageHidden.length })');
    // The toggle renders only when it has something to say.
    // H22 (Arbor 2.0 R2): For you lists no course catalogue any more ("no generic
    // library"); every course stays reachable through the Library's Courses view.
    expect(LEARN).toContain("(ageHidden.length > 0 || showAllAges)");
    expect(MASTER).not.toContain('data-testid="agefilter-toggle-masterclasses"');
  });
  it("the visible count reported to the parent is the count they can see", () => {
    expect(LEARN).toContain('t("learn.count", { n: inScope.length })');
    expect(LEARN).not.toContain('t("learn.count", { n: LEARN_CARDS.length })');
  });
});

describe("OBJ-LEARN-02 · opening a read is a navigation", () => {
  it("the reader pushes one history entry carrying the card id", () => {
    expect(LEARN).toContain("arborLearnCard: id");
    expect(LEARN).toContain('window.addEventListener("popstate", onPop)');
    // It must NOT drive the hash: ArborContext owns `#/<tab>` and rewrites it.
    expect(LEARN).not.toMatch(/location\.hash\s*=/);
  });

  it("closing from inside the reader retires that entry", () => {
    expect(LEARN).toContain("const closeCard = () => {");
    expect(LEARN).toContain("window.history.back()");
    expect(LEARN).toContain("onBack={closeCard}");
    expect(LEARN).not.toContain("onBack={() => setOpenId(null)}");
  });

  it("focus moves to the reader's own heading", () => {
    expect(LEARN).toContain('data-testid="learn-reader-heading"');
    expect(LEARN).toContain("tabIndex={-1}");
    expect(LEARN).toContain("useEffect(() => { headingRef.current?.focus(); }, [card.id]);");
  });

  it("the sharing wizard focuses its first control", () => {
    const sharing = read("components/sections/TrustedSharing.tsx");
    expect(sharing).toContain("useEffect(() => { if (adding) recipientRef.current?.focus(); }, [adding]);");
    expect(sharing).toContain("<input ref={recipientRef}");
  });
});

describe("LC-05 / RUN-11 · the parent-learning hub carries no kid-register doors", () => {
  it("the Story-journeys and Comic-library tiles are gone", () => {
    expect(MASTER).not.toContain('setActiveTab("journey")');
    expect(MASTER).not.toContain('setActiveTab("comics")');
    expect(MASTER).not.toContain("Choose an Academy experience");
  });

  // H22 (Arbor 2.0 R2): the brief and its why-line remain; the courses gallery left For you
  // (no generic library) — the next course is on Your path and every course in the Library.
  it("the brief and its why-line remain; the courses gallery is the Library's (law 6, H22)", () => {
    expect(MASTER).toContain('data-testid="academy-hub-hero"');
    expect(MASTER).toContain('data-testid="academy-pick-why"');
    expect(MASTER).not.toContain('data-testid="academy-courses"');
    expect(MASTER).toContain("<YourPath ");
  });
});

describe("LC-26 · the reader body sits on the type token", () => {
  it("no raw 14 px body paragraphs remain in the reader", () => {
    expect(LEARN).not.toContain('className="text-[14px] leading-relaxed"');
    expect(LEARN).not.toContain('className="text-[14.5px] leading-relaxed max-w-[72ch]"');
    expect((LEARN.match(/className="t-base leading-relaxed/g) ?? []).length).toBe(3);
  });
});

describe("LC-33 · the saved shelf's empty state offers a way forward", () => {
  it("it hands the parent a CTA back into the library", () => {
    expect(LEARN).toContain('t("elev.learnCare.saved.browse", { name: firstName })');
    expect(LEARN).toContain('onCta={filter === "saved" ? () => { setFilter("all"); setQuery(""); }');
    expect(LEARN).not.toContain('filter === "saved" ? undefined :');
  });

  it("the CTA copy ships in both locales (law 7)", () => {
    expect(en["elev.learnCare.saved.browse"]).toContain("{name}");
    expect(he["elev.learnCare.saved.browse"]).toContain("{name}");
    expect(he["elev.learnCare.saved.browse"]).toMatch(/[֐-׿]/);
  });
});

describe("R12 · the default shelf is short, and every control says what it does", () => {
  /** Exactly what LearnLibrary computes for the run's seeded five-year-old. */
  const SHELF_PAGE = 30;
  const { visible: ageVisible, hidden: ageHidden } = filterByAge(
    LEARN_CARDS,
    (c) => windowFromYears(c.ageMin, c.ageMax),
    FIVE_YEARS_MONTHS,
  );
  // `focusDomain: null` is the no-focus form learnLibrary itself uses
  // (todaysPick, learnLibrary.ts:277); omitting the key left the file failing
  // `tsc` while vitest ran it happily, so the branch was red on a test whose
  // assertions all passed. Null and absent score identically — learnCardScore
  // reads focusDomain for truthiness only — so the shelf under test is
  // unchanged: this is the age-only ranking it was always meant to be.
  const ranked = rankLearnCards(ageVisible, { ageYears: 5, focusDomain: null });
  const featured = ranked.slice(0, 2);
  const gridAll = ranked.filter((c) => !featured.some((f) => f.id === c.id));
  const firstPage = gridAll.slice(0, SHELF_PAGE - featured.length);

  it("NEGATIVE CONTROL: the age filter alone cannot make this shelf short", () => {
    // The rejection read as "the filter is off". It is not — it is applied and
    // it removes 14 cards. 79 of the 93 name a five-year-old in their own band
    // (0-12, 1-10, 2-8 ...), so the uncapped shelf is still far past 30.
    expect(ageHidden.length).toBeGreaterThan(0);
    expect(ageVisible.length).toBeGreaterThan(SHELF_PAGE);
    expect(gridAll.length + featured.length).toBe(ageVisible.length);
  });

  it("the shelf a five-year-old lands on is 30 reads or fewer", () => {
    expect(featured.length + firstPage.length).toBeLessThanOrEqual(SHELF_PAGE);
  });

  it("the page is the best-ranked page, not a slice of the catalogue file", () => {
    // Ranking is applied BEFORE the cut, so the first page is what ranking chose.
    expect(firstPage[0]).toBe(gridAll[0]);
    expect(firstPage.every((c) => ageVisible.includes(c))).toBe(true);
  });

  it("the surface caps the browse shelf, and only the browse shelf (law 6)", () => {
    expect(LEARN).toContain("const SHELF_PAGE = 30;");
    expect(LEARN).toContain("browsing && !showAllShelf && gridAll.length > SHELF_PAGE - featured.length");
    expect(LEARN).toContain("gridCards = shelfCapped ? gridAll.slice(0, SHELF_PAGE - featured.length) : gridAll");
    // Filtered/searched views are never capped.
    expect(LEARN).toContain("const gridAll = browsing ? visible.filter");
  });

  it("every read stays one tap away: by area, 'All in this area', and the shelf's own 'All reads' control (V77: no count)", () => {
    expect(LEARN).toContain('data-testid="learn-shelf-more"');
    expect(LEARN).toContain("aria-expanded={showAllShelf}");
    expect(LEARN).toContain("{showAllShelf ? copy.libByArea : copy.libAllReads}");
    // NEGATIVE CONTROL: the v10.1 counted label is caught.
    expect("{showAllShelf ? copy.libByArea : copy.libAllReads(inScope.length)}").not.toContain("{showAllShelf ? copy.libByArea : copy.libAllReads}");
    // V77: the desk says "All in this area"; the phone's area head says "All".
    expect(LEARN).toContain("<MoreLink onClick={() => setFilter(cat.id)}>{desk ? copy.libAllInArea : t(\"learn.all\")}</MoreLink>");
    // Opened, the shelf is the whole age-fit list (never capped).
    expect(LEARN).toContain("browsing && !showAllShelf ? browseByArea : flatGrid");
  });
  it("the length control never borrows the age control's sentence", () => {
    // "N more for other ages" is the AGE toggle's line and stays only there:
    // 79 in-band cards are not hidden by age, and must not be labelled so.
    expect(en["elev.learnCare.shelf.more"]).not.toMatch(/age/i);
    expect(en["elev.learnCare.shelf.more"]).toContain("{n}");
    expect(he["elev.learnCare.shelf.more"]).toContain("{n}");
    expect(he["elev.learnCare.shelf.more"]).toMatch(/[֐-׿]/);
    expect(he["elev.learnCare.shelf.fewer"]).toMatch(/[֐-׿]/);
  });

  it("the age switch can actually be reached at 390 (the controls row wraps)", () => {
    expect(LEARN).not.toContain('<div className="flex items-baseline justify-between mb-2.5">');
    expect(CSS).toMatch(/\.ds \.lib-controls \{[^}]*flex-wrap: wrap/);
    expect(CSS).toMatch(/\.ds-phone \.lib-search \{ flex: 1 1 100%; \}/);
  });
});

describe("R20 · the age switch is on its own row below sm, not a wrap that might", () => {
  /* Round 2c re-measured the switch at x=1119 — a desktop coordinate, so the
     reading could not settle whether 390 was fixed. `flex-wrap` only wraps
     when the line actually overflows, which depends on the rendered width of
     "All reads", the "N reads · M read" count and the "N more for other ages"
     line — all translated strings. The source now states the outcome instead
     of leaving it to measurement: below sm the meta group is a full-width row. */
  const HEADER = LEARN.slice(LEARN.indexOf('t("learn.allReads")}'), LEARN.indexOf('data-testid="agefilter-toggle-learn"'));

  it("the count, the hidden-count line and the switch live in ONE controls group", () => {
    const controls = LEARN.slice(LEARN.indexOf('data-module="learn-filters"'), LEARN.indexOf("const pickedStage = ("));
    expect(controls).toContain('t("learn.count", { n: inScope.length })');
    expect(controls).toContain('agefilterText("elev.agefilter.hiddenCount", he, { n: ageHidden.length })');
    expect(controls).toContain('<span className="lib-age">');
  });
  it("the age group itself wraps, so its line never pushes the switch off-screen", () => {
    expect(CSS).toMatch(/\.ds \.lib-age \{[^}]*flex-wrap: wrap/);
  });
  it("the switch clears the 44 px floor and keeps its label", () => {
    const at = LEARN.indexOf('"agefilter-toggle-learn"');
    const shell = LEARN.slice(at, at + 400);
    expect(shell).toMatch(/min-h-11|touch-target|min-h-\[4[4-9]px\]/);
    expect(LEARN).toContain('agefilterText("elev.agefilter.showAll", he)');
  });
  it("NEGATIVE CONTROL: both pre-fix shapes fail the rule this pins", () => {
    // R12's shape: wrap allowed, but the group could still share the line and
    // overflow it. Round 2b's shape: no wrap at all.
    const r12 = '<span className="inline-flex flex-wrap items-center gap-2">';
    const r2b = '<div className="flex items-baseline justify-between mb-2.5">';
    expect(r12).not.toContain("w-full");
    expect(r2b).not.toContain("flex-wrap");
    expect(LEARN).not.toContain(r12);
    expect(LEARN).not.toContain(r2b);
  });
});
