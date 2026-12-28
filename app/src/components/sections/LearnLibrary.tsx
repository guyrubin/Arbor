/**
 * Learn Library — Academy's browsable developmental-education shelf.
 *
 * The clarity+capture surface: every read is a Learn Card (5 key points →
 * full read → one thing to try today), saveable in one tap, shareable, and
 * wired into Ask Arbor via the seedCoach seam (prefill only, parent sends).
 *
 * Personalization is explainable and nothing more: the child's age and the
 * Development Map focus domain float matching cards up, and the rail says so
 * in one sentence. FRAMING GATE (inherited from Scholar Hub AP-055): the
 * focus domain is an opportunity to nurture, never a deficit.
 *
 * Static catalogue, no AI call at browse time, no child-data write beyond
 * the bookmark (card id only). TOKEN-DRIVEN styling; HE/RTL via logical CSS.
 */
import { useReaderToday } from "./useReaderToday";
import { useAskAbout } from "../coach/objects/askAbout";
import { fmtDayV10 } from "../../lib/formatDate";
import { useShellCrumb } from "../../lib/shellSlots";
import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Icon } from "../ui/Icon";
import { PASTEL } from "../../lib/tokens";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useDevScore } from "../../hooks/useDevScore";
import { useArborVoice } from "../../hooks/useArborVoice";
import { ageMonthsFromProfile, ageYearsFromProfile } from "../../lib/childAge";
import { filterByAge, loadShowAllAges, saveShowAllAges, windowFromYears } from "../../lib/ageFilter";
import { agefilterText } from "../../lib/i18nElevation/agefilter";
import { track } from "../../lib/analytics";
import { concernsForBehaviors } from "../../content/selectCards";
import { recentBehaviorTypes } from "../../content/hardMomentSurface";
import { readLearnFeedback, setLearnFeedback, type LearnFeedback } from "../../learn/learnFeedback";
import { learnReadCount } from "../../learn/learnReadState";
import {
  LEARN_CATEGORIES,
  concernsContributed,
  continuesSaved,
  learnCategoryById,
  learnContinuationTopics,
  rankLearnCards,
  searchLearnCards,
  type LearnCard,
  type LearnCategoryId,
  type LearnRankSignals,
} from "../../learn/learnLibrary";
import { continueText } from "../../lib/i18nElevation/continue";
import { LEARN_CARDS, learnCardById } from "../../learn/learnCards";
import { isLearnPilotCard, learnPilotText } from "../../learn/learnPilotRelease";
import { focusDomainContributed, pickDayKey, todaysLearnPick } from "../../learn/todaysPick";
import { ContentActionBar, ContentWhyLine } from "../ui/ContentActionBar";
import { TrustLink } from "../trust/TrustLink";
import { MasterclassReader, loadDone as loadCourseDone } from "./Masterclasses";
import { MASTERCLASSES } from "../../lib/masterclasses";
import { DOMAIN_ART, EMPTY_ART } from "../../lib/parentArt";
// v10.1 — the design system's Library composition (N-Library-D / N-Library-M).
import { DsRoot, MoreLink } from "../../design/primitives";
import PlaceScene from "../scene/PlaceScene";
import { EmptyState } from "../ui/EmptyState";
import { useComposition } from "../../design/useComposition";
import { forYouCopy } from "../foryou/forYouCopy";
import { CoverArt } from "../foryou/CoverArt";
import { pickShortReads } from "../../learn/shortReads";
import { courseArea, readArea } from "../../learn/courseAreas";
import "../foryou/foryou.css";

// B-PLAY-17: "courses" lists the Masterclasses inside the Library (same age switch).
type Filter = "all" | "saved" | "courses" | LearnCategoryId;

/**
 * R12 — how many reads the browse shelf shows before the parent asks for more.
 *
 * The age filter is ON and IS applied (filterByAge below); it removes 14 of 93
 * cards for a five-year-old, because 79 of the 93 declare a band that really
 * does contain age 5 (0–12, 1–10, 2–8 …). So age alone cannot make this shelf
 * short, and pushing in-band cards behind the "hidden by age" toggle would put
 * a false sentence on screen. The LENGTH problem gets its own, truthfully
 * labelled control: the shelf pages, the age toggle filters, and each says
 * only what it does. Every card stays one tap away (law 6).
 */
const SHELF_PAGE = 30;

const pick = (he: boolean, t: { en: string; he: string }) => (he ? t.he : t.en);

export default function LearnLibrary() {
  const askAbout = useAskAbout();
  const {
    childProfile,
    savedLearnIds,
    toggleSavedLearn,
    behaviorLogs,
    pendingLearnRequest,
    consumeLearnRequest,
    activeFamilyTopic,
    learnReadIds,
    markLearnRead,
  } = useArbor();
  const { t, uiLang, aiLang } = useLanguage();
  const composition = useComposition();
  const desk = composition === "desk";
  const copy = forYouCopy(uiLang);
  const he = aiLang === "he";
  const isRtl = uiLang === "he";
  const firstName = (childProfile.name || "").split(" ")[0];
  const score = useDevScore();
  const ageYears = ageYearsFromProfile(childProfile);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [openCourseId, setOpenCourseId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<LearnFeedback>(() => readLearnFeedback());

  // LC-21 — reads the parent has already opened for THIS child (the shelf is
  // child-scoped throughout: age window, ranking, saved). B-PLAY-20: the
  // registered `learnReads` collection, so a read on one signed-in device
  // shows on the other; signed out it is the device's own copy. Nothing read
  // yet renders the same correct, unmarked library the surface shipped with.
  const readIds = learnReadIds;
  const markRead = markLearnRead;

  // LL — deep-link seam: another surface asked for one read or one shelf.
  useEffect(() => {
    if (!pendingLearnRequest) return;
    if (pendingLearnRequest.cardId && learnCardById(pendingLearnRequest.cardId)) {
      setOpenId(pendingLearnRequest.cardId);
      // A deep-linked open is an open: mark it here too, or arriving from the
      // hub's "today's read" would leave the library still showing it unread.
      markRead(pendingLearnRequest.cardId);
    } else if (pendingLearnRequest.category) {
      setFilter(pendingLearnRequest.category as Filter);
      setOpenId(null);
    }
    consumeLearnRequest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLearnRequest]);

  // LL-A2 — observed-signal ranking input: recent logged behavior types mapped
  // through the controlled concern vocabulary. Counts, never verdicts.
  const recentConcerns = useMemo(
    () => concernsForBehaviors(recentBehaviorTypes(behaviorLogs, new Date())),
    [behaviorLogs]
  );

  // W2 2.5: saved bookmarks feed the ranking as a topic-continuation nudge
  // ("continues what you saved") — card ids only, no child data.
  const signals: LearnRankSignals = useMemo(
    () => ({
      ageYears,
      focusDomain: score.focusDomain,
      recentConcerns,
      helpfulness: feedback,
      savedIds: savedLearnIds,
    }),
    [ageYears, score.focusDomain, recentConcerns, feedback, savedLearnIds]
  );

  const ranked = useMemo(() => rankLearnCards(LEARN_CARDS, signals), [signals]);

  // OBJ-LEARN-01 — the surface contract says the shelf is age-banded, and it
  // was not: 93 cards, 0–1 bands included, in one 23,000 px column for a
  // five-year-old. This is the SAME mechanism Masterclasses already uses
  // (lib/ageFilter `filterByAge` + `windowFromYears`, the per-surface
  // "Show all ages" preference, and the "N hidden by age" toggle) — ported,
  // not reinvented, so both shelves behave identically. LearnCard states its
  // band in YEARS, which is exactly what `windowFromYears` takes.
  const [showAllAges, setShowAllAges] = useState<boolean>(() => loadShowAllAges("learn"));
  const childMonths = ageMonthsFromProfile(childProfile);
  const { visible: ageVisible, hidden: ageHidden } = useMemo(
    () => filterByAge(ranked, (c) => windowFromYears(c.ageMin, c.ageMax), childMonths),
    [ranked, childMonths]
  );
  const toggleShowAllAges = () => {
    setShowAllAges((prev) => {
      const next = !prev;
      saveShowAllAges("learn", next);
      try { track("agefilter_toggle", { surface: "learn", showAll: next }); } catch { /* noop */ }
      return next;
    });
  };
  const inScope = showAllAges ? ranked : ageVisible;

  // B-PLAY-17: the courses shelf rides the SAME age switch as the reads shelf
  // (lib/ageFilter over each course's year band; "Show all ages" lifts it).
  const { visible: coursesAgeVisible, hidden: coursesAgeHidden } = useMemo(
    () => filterByAge(MASTERCLASSES, (m) => windowFromYears(m.ageMinYears, m.ageMaxYears), childMonths),
    [childMonths]
  );
  const courses = showAllAges ? MASTERCLASSES : coursesAgeVisible;
  const courseDone = useMemo(() => loadCourseDone(), [openCourseId]);

  const visible = useMemo(() => {
    let list = inScope;
    if (filter === "saved") list = list.filter((c) => savedLearnIds.includes(c.id));
    else if (filter === "courses") list = [];
    else if (filter !== "all") list = list.filter((c) => c.category === filter);
    return searchLearnCards(list, query, he);
  }, [inScope, filter, query, he, savedLearnIds]);

  const featured = inScope.slice(0, 2);
  const browsing = filter === "all" && query.trim() === "";
  // The featured rail already shows these two; don't repeat them in the grid.
  const gridAll = browsing ? visible.filter((c) => !featured.some((f) => f.id === c.id)) : visible;
  // R12: page the BROWSE shelf only. Once the parent has filtered or searched
  // they have narrowed it themselves, and every match should land. Order is
  // rankLearnCards' — the first page is the best-ranked page, not a slice of
  // the catalogue file. featured + grid together stay within SHELF_PAGE.
  const [showAllShelf, setShowAllShelf] = useState(false);
  const shelfCapped = browsing && !showAllShelf && gridAll.length > SHELF_PAGE - featured.length;
  const gridCards = shelfCapped ? gridAll.slice(0, SHELF_PAGE - featured.length) : gridAll;

  // OBJ-LEARN-02 — a read used to open in place: focus stayed on the card the
  // parent had just left, and the browser Back button left the library
  // entirely. The reader now pushes ONE history entry carrying the card id, so
  // Back closes the read and returns to the shelf. The entry keeps the CURRENT
  // hash on purpose: ArborContext owns `#/<tab>` and rewrites anything else, so
  // a `#/learn/<cardId>` hash would be fought back within a tick. The card id
  // rides in history state instead, and only `popstate` (never `hashchange`)
  // drives this, so the two mechanisms never collide.
  const openCard = (id: string) => {
    setOpenId(id);
    markRead(id);
    try {
      window.history.pushState({ ...(window.history.state ?? {}), arborLearnCard: id }, "", window.location.href);
    } catch { /* history unavailable — the reader still opens */ }
    try { track("learn_open_card", { card: id }); } catch { /* noop */ }
  };

  useEffect(() => {
    const onPop = () => {
      const state = (window.history.state ?? {}) as { arborLearnCard?: string };
      setOpenId(state.arborLearnCard && learnCardById(state.arborLearnCard) ? state.arborLearnCard : null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** Closing from inside the reader must retire the history entry it pushed,
   *  or Back would re-open the read the parent just closed. */
  const closeCard = () => {
    setOpenId(null);
    const state = (window.history.state ?? {}) as { arborLearnCard?: string };
    if (state.arborLearnCard) { try { window.history.back(); } catch { /* noop */ } }
  };

  // A count of what the PARENT read. Intersected with the catalogue so a read
  // id left behind by a card that has gone dark cannot overstate it. Never a
  // fraction, a ring, or anything that reads as a verdict on the child.
  const readCount = useMemo(
    () => learnReadCount(readIds, LEARN_CARDS.map((c) => c.id)),
    [readIds]
  );

  // V77 (N-Library-D): the breadcrumb's last level names the view showing,
  // "Library › Reads" or "Library › Courses" (a hook, so before any early return).
  useShellCrumb(filter === "courses" ? t("learn.courses") : copy.libReads);

  const openCourse = openCourseId ? MASTERCLASSES.find((m) => m.id === openCourseId) : undefined;
  if (openCourse) {
    return <MasterclassReader m={openCourse} onBack={() => setOpenCourseId(null)} />;
  }

  const open = openId ? learnCardById(openId) : undefined;
  if (open) {
    // LL-A8 — context-rich ask: mention recent related logging only when true.
    const related = concernsContributed(open, recentConcerns);
    const askPrompt = pick(he, open.ask) + (related ? ` ${t("learn.askContext")}` : "");
    return (
      <LearnReader
        card={open}
        he={he}
        isRtl={isRtl}
        saved={savedLearnIds.includes(open.id)}
        onBack={closeCard}
        onToggleSave={() => toggleSavedLearn(open.id)}
        // V15 context-in: the read rides as a removable "About" chip; the card's own question stays the draft.
        onAsk={() => askAbout({ kind: "learn", id: open.id }, askPrompt, "learn-library")}
        pulse={feedback[open.id]}
        onPulse={(v) => {
          const next = setLearnFeedback(open.id, feedback[open.id] === v ? null : v);
          setFeedback({ ...next });
          try { track("learn_pulse", { card: open.id, value: String(v) }); } catch { /* noop */ }
        }}
        t={t}
      />
    );
  }

  // ── v10.1 composition (N-Library-D/M) ──────────────────────────────────
  const libName = firstName || t("learn.yourChild");
  const featuredIds = new Set(featured.map((c) => c.id));
  // Linked from your week: the same short-reads rule For you used (the reads
  // that meet the open family question first, then the next in rank order),
  // never repeating the two picked reads.
  const linked = pickShortReads(inScope.filter((c) => !featuredIds.has(c.id)), activeFamilyTopic?.title);
  // V77: Linked from your week is the read For you picked today (the same
  // todaysLearnPick call, the same signals), else the first short read.
  const forYouPick = todaysLearnPick(LEARN_CARDS, { ...signals, topicText: activeFamilyTopic?.title ?? null }, {
    childId: childProfile.id,
    dayKey: pickDayKey(new Date()),
    logs: behaviorLogs,
  });
  const linkedRead = forYouPick?.card ?? linked.reads[0] ?? null;
  const linkedNote = forYouPick && !forYouPick.fromSaved && forYouPick.fromConcerns ? forYouPick.fromMoment : null;
  // V77: areas in the order of their best-ranked read (the same ranking as the shelf).
  const areaGroups = LEARN_CATEGORIES
    .map((cat) => ({ cat, reads: gridAll.filter((c) => c.category === cat.id) }))
    .filter((g) => g.reads.length > 0)
    .sort((a, b) => gridAll.indexOf(a.reads[0]) - gridAll.indexOf(b.reads[0]));
  // Honest why-line: claim only the signals that actually contributed.
  const pickedWhy = (() => {
    const name = libName;
    const logsContributed = featured.some((c) => concernsContributed(c, recentConcerns));
    // ENG-07: `score.focusDomain` alone is NOT evidence of a Development Map
    // (it is set for a day-0 profile too). focusDomainContributed applies
    // fromFocus's standard: an observation on the map AND the domain on a
    // card actually shown; otherwise the line falls to the age-only variant.
    const focusContributed = focusDomainContributed(score, featured);
    const base =
      focusContributed && logsContributed ? t("learn.whyFullLogs", { name })
      : focusContributed ? t("learn.whyFull", { name })
      : logsContributed ? t("learn.whyAgeLogs", { name })
      : t("learn.whyAge", { name });
    // W2 2.5: the continuation variant ONLY when a saved read's topic boosted
    // a featured card — the bookmark signal, never an outcome claim.
    const topics = learnContinuationTopics(LEARN_CARDS, signals);
    const savedBoosted = featured.some((c) => continuesSaved(c, topics));
    return savedBoosted ? `${base} ${continueText("elev.continue.learn.why", uiLang === "he")}` : base;
  })();

  const card = (c: LearnCard, i: number, primary = false, isFeatured = false, inArea = false) => (
    <LearnGridCard
      key={c.id}
      card={c}
      he={he}
      featured={isFeatured}
      inArea={inArea}
      primary={primary}
      index={i}
      saved={savedLearnIds.includes(c.id)}
      read={readIds.includes(c.id)}
      onOpen={() => openCard(c.id)}
      onToggleSave={() => toggleSavedLearn(c.id)}
      t={t}
    />
  );

  // Controls: search, Reads · Courses, Saved, the count and the age switch.
  const controls = (
    <div data-module="learn-filters" className="lib-controls">
      <label className="lib-search">
        <span className="sr-only">{t("learn.search")}</span>
        <Icon name="search" size={18} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("learn.search")} dir="auto" />
      </label>
      <div className="segr" role="group" aria-label={copy.libViewLabel}>
        <button type="button" aria-pressed={filter !== "courses"} className={filter !== "courses" ? "on" : undefined} onClick={() => setFilter("all")}>{copy.libReads}</button>
        <button type="button" aria-pressed={filter === "courses"} className={filter === "courses" ? "on" : undefined} onClick={() => setFilter(filter === "courses" ? "all" : "courses")}>{t("learn.courses")}</button>
      </div>
      <button
        type="button"
        aria-pressed={filter === "saved"}
        onClick={() => setFilter(filter === "saved" ? "all" : "saved")}
        className={`lib-saved${filter === "saved" ? " on" : ""}`}
      >
        <Icon name="bookmark" size={16} />
        {`${t("learn.saved")}${savedLearnIds.length > 0 ? ` · ${savedLearnIds.length}` : ""}`}
      </button>
      <span className="lib-meta">
        <span>
        {filter === "courses" ? t("learn.courses.count", { n: courses.length }) : t("learn.count", { n: inScope.length })}
        {filter !== "courses" && !showAllAges && <span className="lib-forage"> {copy.libForAge(firstName)}</span>}
        {filter !== "courses" && readCount > 0 && ` · ${t("elev.learnCare.read.count", { n: readCount })}`}
        </span>
      {/* OBJ-LEARN-01 — the Masterclasses toggle, verbatim: rendered only when
          the age view actually hides something (or the parent already opted
          in), so every card stays reachable. One switch drives reads and courses. */}
      {(filter === "courses" ? (coursesAgeHidden.length > 0 || showAllAges) : (ageHidden.length > 0 || showAllAges)) && (
          <span className="lib-age">
            {!showAllAges && (filter === "courses" ? coursesAgeHidden.length : ageHidden.length) > 0 && (
              <span dir="auto">
                {filter === "courses"
                  ? agefilterText("elev.agefilter.hiddenCount", he, { n: coursesAgeHidden.length })
                  : agefilterText("elev.agefilter.hiddenCount", he, { n: ageHidden.length })}
              </span>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={showAllAges}
              onClick={toggleShowAllAges}
              data-testid={filter === "courses" ? "agefilter-toggle-courses" : "agefilter-toggle-learn"}
              className="lib-more min-h-11"
            >
              {showAllAges && <Icon name="check" size={18} />}
              {agefilterText("elev.agefilter.showAll", he)}
            </button>
          </span>
        )}
      </span>
    </div>
  );

  const whyLine = <div className="lib-why"><ContentWhyLine surface="learn-rail" trustLink why={pickedWhy} /></div>;
  // 1 · Picked for {name}: two covers, the first one the page's move.
  const pickedStage = (
    <section id="lib-picked" data-module="learn-picked" className="lib-sec" aria-labelledby="lib-picked-title">
      <h2 className="lib-h" id="lib-picked-title">{t("learn.pickedTitle", { name: libName })}</h2>
      <div className="lib-featured">{featured.map((c, i) => <React.Fragment key={c.id}>{card(c, i, i === 0, true)}</React.Fragment>)}</div>
      {whyLine}
    </section>
  );

  // 2 · Linked from your week, and what the parent saved: two plain rows.
  const linkedReads = (
    <section id="lib-linked" className="lib-sec" aria-label={copy.libGuideLinked}>
      <ul className="lib-rows" data-testid="learn-linked">
        {linkedRead && (
          <li className="lib-row">
            <button key={linkedRead.id} type="button" className="lib-rowopen" data-testid="learn-linked-read" onClick={() => openCard(linkedRead.id)}>
              <CoverArt art={DOMAIN_ART[readArea(linkedRead.category)]} />
              <span className="nm" dir="auto">
                {pick(he, linkedRead.title)}
                <small>{forYouPick ? copy.libOnForYou : pick(he, learnCategoryById(linkedRead.category).label)} · {t("learn.minutes", { n: linkedRead.minutes })}{linkedNote ? ` · ${copy.libFromNote(fmtDayV10(linkedNote.at, he ? "he" : "en"))}` : !forYouPick && linked.matched.has(linkedRead.id) ? ` · ${t("elev.learnCare.shortReads.matched")}` : ""}</small>
              </span>
              <Icon name="chevron_right" size={20} className="chev rtl:-scale-x-100" />
            </button>
          </li>
        )}
        <li className="lib-row">
          <span className="lib-rowopen" style={{ cursor: "default" }}>
            <span className="nm">
              {t("learn.saved")}
              <small>{savedLearnIds.length > 0 ? copy.libSavedCount(savedLearnIds.length) : t("learn.emptySaved")}</small>
            </span>
          </span>
          {savedLearnIds.length > 0 && <MoreLink onClick={() => setFilter("saved")}>{copy.libSavedOpen}</MoreLink>}
        </li>
      </ul>
    </section>
  );

  // 3 · Choose an area.
  const areaTiles = (
    <div className="lib-areas" role="group" aria-label={copy.libGuideAreas} data-module="learn-areas">
      <button type="button" aria-pressed={filter === "all"} className={`topic all min-h-11${filter === "all" ? " on" : ""}`} onClick={() => setFilter("all")}>
        <span>{t("learn.all")}</span>
      </button>
      {LEARN_CATEGORIES.map((c) => (
        <button key={c.id} type="button" data-shelf={c.id} aria-pressed={filter === c.id} className={`topic min-h-11${filter === c.id ? " on" : ""}`} onClick={() => setFilter(filter === c.id ? "all" : c.id)}>
          <CoverArt art={DOMAIN_ART[readArea(c.id)]} />
          <span dir="auto">{pick(he, c.label)}</span>
        </button>
      ))}
    </div>
  );

  // 4 · Browse the library: by area, three reads each, every read one tap
  // from "All in this area" or "All N reads" (R12: the shelf's own length
  // control, separate from the age switch).
  const browseByArea = (
    <div className="lib-browse">
      {areaGroups.map(({ cat, reads }) => (
        <div key={cat.id} className="lib-area">
          <CoverArt art={DOMAIN_ART[readArea(cat.id)]} />
          <div>
            <div className="lib-sechead">
              <h3 className="h3" dir="auto">{pick(he, cat.label)}</h3>
              <MoreLink onClick={() => setFilter(cat.id)}>{desk ? copy.libAllInArea : t("learn.all")}</MoreLink>
            </div>
            <ul className="lib-rows">
              {reads.slice(0, 3).map((c) => (
                <li key={c.id} className="lib-row">
                  <button type="button" className="lib-rowopen" onClick={() => openCard(c.id)}>
                    <span className="nm" dir="auto">
                      {pick(he, c.title)}
                      <small>{t("learn.minutes", { n: c.minutes })} · {t("learn.ages", { min: c.ageMin, max: c.ageMax })}{readIds.includes(c.id) ? ` · ${t("elev.learnCare.read.badge")}` : ""}</small>
                    </span>
                  </button>
                  <ContentActionBar
                    variant="inline"
                    surface="learn-card"
                    actions={[{ verb: "save", onClick: () => toggleSavedLearn(c.id), active: savedLearnIds.includes(c.id), label: savedLearnIds.includes(c.id) ? t("learn.savedLabel") : t("learn.save"), icon: savedLearnIds.includes(c.id) ? "bookmark_added" : "bookmark", fill: savedLearnIds.includes(c.id) ? 1 : 0 }]}
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>
      ))}
    </div>
  );
  const flatGrid = (
    <div className="lib-grid">{gridCards.map((c, i) => card(c, i, !(browsing && featured.length > 0) && i === 0))}</div>
  );
  const shelfToggle = browsing && gridAll.length > 0 && (
    <button
      type="button"
      onClick={() => {
        setShowAllShelf((prev) => {
          const next = !prev;
          try { track("learn_shelf_page", { showAll: next }); } catch { /* noop */ }
          return next;
        });
      }}
      data-testid="learn-shelf-more"
      aria-expanded={showAllShelf}
      className="lib-more"
    >
      {showAllShelf ? copy.libByArea : copy.libAllReads}
      <Icon name={showAllShelf ? "expand_less" : "chevron_right"} size={16} className={showAllShelf ? undefined : "rtl:-scale-x-100"} />
    </button>
  );

  // The shelf: Courses, the browse, or the narrowed results (search, Saved, an area).
  const shelfTitle = filter === "courses" ? t("learn.courses") : browsing ? t("learn.allReads") : filter === "saved" ? t("learn.saved") : filter !== "all" ? pick(he, learnCategoryById(filter).label) : copy.libResults(visible.length);
  const shelf = (
    <div data-module="learn-shelf" className="lib-sec">
      <div className="lib-sechead"><h2 className="lib-h" id="lib-browse-title" dir="auto">{shelfTitle}</h2>{shelfToggle}</div>
      {filter === "courses" ? (
        /* B-PLAY-17: Courses — the Masterclasses, opened in the same course reader. */
        <ul className="lib-rows" data-testid="learn-courses">
          {courses.map((m, i) => (
            <li key={m.id} className="lib-row">
              <button
                type="button"
                {...(i === 0 ? LEARN_MOVE_STAMP : {})}
                onClick={() => setOpenCourseId(m.id)}
                data-testid="learn-course-row"
                className="lib-rowopen"
              >
                <CoverArt art={DOMAIN_ART[courseArea(m.id) ?? "family"]} />
                <span className="nm" dir="auto">
                  {he ? m.titleHe : m.title}
                  <small className="hook">{he ? m.hookHe : m.hook}</small>
                  <small>{m.durationMin} {t("master.min")}{courseDone[m.id] && ` · ${t("learn.courses.done")}`}</small>
                </span>
                <Icon name="chevron_right" size={20} className="chev rtl:-scale-x-100" />
              </button>
            </li>
          ))}
        </ul>
      ) : gridCards.length > 0 ? (
        browsing && !showAllShelf ? browseByArea : flatGrid
      ) : (
        <EmptyState
          illustration={filter === "saved" ? EMPTY_ART.learn : undefined}
          artTestId="learn-empty-art"
          icon={<Icon name="search_off" size={32} />}
          headline={filter === "saved" ? t("learn.emptySaved") : t("learn.emptySearch", { q: query.trim() })}
          // LC-33: the saved shelf's empty state was a dead end.
          cta={filter === "saved" ? t("elev.learnCare.saved.browse", { name: firstName }) : t("learn.clearSearch")}
          onCta={filter === "saved" ? () => { setFilter("all"); setQuery(""); } : () => setQuery("")}
        />
      )}
    </div>
  );

  return (
    <DsRoot composition={composition} className="stack fy-col lib-page" style={{ gap: desk ? 48 : 34 }} dir={isRtl ? "rtl" : "ltr"}>
      <PlaceScene scene="foryou" size="strip">
        <h1 className="display-title">{t("learn.title")}</h1>
        {desk && <p>{t("learn.subtitle")}</p>}
      </PlaceScene>
      {controls}
      {browsing && featured.length > 0 ? (
        <>
          {pickedStage}
          {linkedReads}
          <section id="lib-areas" className="lib-sec" aria-labelledby="lib-areas-title">
            <h2 className="lib-h" id="lib-areas-title">{copy.libGuideAreas}</h2>
            {areaTiles}
          </section>
          <section id="lib-browse" aria-labelledby="lib-browse-title">{shelf}</section>
        </>
      ) : (
        <>
          {filter !== "courses" && filter !== "saved" && areaTiles}
          {shelf}
        </>
      )}
      {/* Provenance — editorial stance, no assessment */}
      <p className="lib-provenance">{t("learn.provenance")}</p>
    </DsRoot>
  );
}

/** W2-SHELLPLAY critic r1: the page's ONE primary-move stamp (check:framework
 *  counts exactly one in source), spread onto the first rendered card's open
 *  control — the first Picked card, else the first shelf card, or the first
 *  course row under Courses. Never a section. */
const LEARN_MOVE_STAMP = { "data-primary-move": "open-learn-card" } as const;

/* ── Grid card ──────────────────────────────────────────────────────────── */

function LearnGridCard({
  card,
  he,
  saved,
  read,
  featured,
  inArea,
  primary,
  index,
  onOpen,
  onToggleSave,
  t,
}: {
  card: LearnCard;
  he: boolean;
  saved: boolean;
  /** LC-21 — the parent already opened this read on this device. */
  read?: boolean;
  featured?: boolean;
  /** V77: inside an area row the area is the row's heading, so the card drops it. */
  inArea?: boolean;
  /** W2-SHELLPLAY critic r1: this card's open control carries the page's ONE
   *  data-primary-move (the first rendered card). */
  primary?: boolean;
  index: number;
  onOpen: () => void;
  onToggleSave: () => void;
  t: (k: string, vars?: Record<string, string | number>) => string;
}) {
  const cat = learnCategoryById(card.category);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.24) }}
      className={`lib-card${featured ? ` featured${index === 0 ? " lead on-night" : ""}` : ""}`}
    >
      <button
        type="button"
        onClick={onOpen}
        {...(primary ? LEARN_MOVE_STAMP : {})}
        className="lib-rdc"
      >
        {featured && <CoverArt art={DOMAIN_ART[readArea(card.category)]} eager />}
        <span className={featured ? "words" : "contents"}>
          <h3 className="ttl" dir="auto">
            {pick(he, card.title)}
          </h3>
          {/* LC-21: "Read" is a quiet word for a read the PARENT already opened; absent when nothing is known. */}
          <span className="meta">
            {!inArea && `${pick(he, cat.label)} · `}{t("learn.minutes", { n: card.minutes })} · {t("learn.ages", { min: card.ageMin, max: card.ageMax })}{read && ` · ${t("elev.learnCare.read.badge")}`}
          </span>
          {featured && <span className="go">{t("learn.readCard")}</span>}
        </span>
      </button>
      {/* Bookmark: a sibling, never nested inside the open button; same verb and handler as the reader's bar. */}
      <div className="lib-save">
        <ContentActionBar
          variant="inline"
          surface="learn-card"
          actions={[
            {
              verb: "save",
              onClick: onToggleSave,
              active: saved,
              label: saved ? t("learn.savedLabel") : t("learn.save"),
              icon: saved ? "bookmark_added" : "bookmark",
              fill: saved ? 1 : 0,
            },
          ]}
        />
      </div>
    </motion.div>
  );
}

/* ── Reader ─────────────────────────────────────────────────────────────── */

function LearnReader({
  card,
  he,
  isRtl,
  saved,
  onBack,
  onToggleSave,
  onAsk,
  pulse,
  onPulse,
  t,
}: {
  card: LearnCard;
  he: boolean;
  isRtl: boolean;
  saved: boolean;
  onBack: () => void;
  onToggleSave: () => void;
  onAsk: () => void;
  pulse: 1 | -1 | undefined;
  onPulse: (v: 1 | -1) => void;
  t: (k: string, vars?: Record<string, string | number>) => string;
}) {
  const [inlineReceipt, setInlineReceipt] = useState(false);
  const today = useReaderToday("card", card.id, pick(he, card.tryToday), () => {
    track("learn_add_today", { card: card.id });
  });
  // Both entry points share a request. Anchor one live receipt beside its opener.
  const chooseToday = (inline: boolean) => {
    setInlineReceipt(inline);
    return today.onAddToday();
  };
  const receipt = <p role="status" aria-atomic="true" className="rd-note">{today.status}</p>;
  const cat = learnCategoryById(card.category);
  const tone = PASTEL[cat.tone];
  const [copied, setCopied] = useState(false);
  // LL-A7 — listen mode: the whole read, spoken via the shared voice stack.
  const voice = useArborVoice();
  const listenText = useMemo(
    () =>
      [pick(he, card.title), ...card.keyPoints.map((k) => pick(he, k)), pick(he, card.body)].join(
        "\n\n"
      ),
    [card, he]
  );
  useEffect(() => () => voice.stop(), [card.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    const points = card.keyPoints.map((k, i) => `${i + 1}. ${pick(he, k)}`).join("\n");
    // A pilot read leaving the app keeps its label. Without this, unreviewed
    // content travels attributed to Arbor with nothing saying it is a pilot.
    const pilotLine = isLearnPilotCard(card.id) ? `\n\n${learnPilotText(he ? "he" : "en").note}` : "";
    const text = `${pick(he, card.title)}\n\n${points}${pilotLine}\n\n— Arbor`;
    try { track("learn_share", { card: card.id }); } catch { /* noop */ }
    try {
      if (navigator.share) {
        await navigator.share({ title: pick(he, card.title), text });
        return;
      }
    } catch { /* fall through to clipboard */ }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* noop */ }
  };

  const headingRef = React.useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { headingRef.current?.focus(); }, [card.id]);

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rd"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <button
        onClick={onBack}
        className="rd-back min-h-[44px]"
      >
        <Icon name="arrow_back" size={20} className="rtl:-scale-x-100" />
        {t("learn.back")}
      </button>

      {/* The head: the area's painting over ONE flat band of its paint. */}
      <div
        className="rd-hero"
        data-testid="learn-reader-hero"
        style={{ background: tone.soft }}
      >
        <CoverArt art={DOMAIN_ART[readArea(card.category)]} eager />
        <div className="rd-words">
        {/* OBJ-LEARN-02: focus moves here on open, so a screen reader announces
            the read instead of leaving the cursor on the shelf behind it. It is
            an h2, not an h1 — the page's one h1 belongs to the hub (CR-21). */}
        <h2
          ref={headingRef}
          tabIndex={-1}
          data-testid="learn-reader-heading"
          className="rd-title"
          dir="auto"
        >
          {pick(he, card.title)}
        </h2>
        <p className="rd-lede" dir="auto">
          {pick(he, card.hook)}
        </p>
        <p className="rd-meta">{pick(he, cat.label)} · {t("learn.minutes", { n: card.minutes })} · {t("learn.ages", { min: card.ageMin, max: card.ageMax })}</p>
        {isLearnPilotCard(card.id) && (
          <p
            className="rd-note"
            dir="auto"
            data-testid="learn-pilot-note"
          >
            <span className="font-bold" style={{ color: "var(--arbor-ink)" }}>
              {learnPilotText(he ? "he" : "en").status}
            </span>
            {" — "}
            {learnPilotText(he ? "he" : "en").note}
          </p>
        )}
        </div>
      </div>

      {/* Action bar — the shared ContentActionBar: canonical done · save ·
          share, then this surface's extras (listen · ask). "Add to today" also
          keeps its in-context CTA in the try-today section below — same
          handler, contextual primary (documented judgment call). */}
      <ContentActionBar
        variant="bar"
        className="rd-bar"
        surface="learn-reader"
        actions={[
          {
            verb: "done",
            onClick: () => chooseToday(false),
            disabled: today.saving,
            label: today.label,
            icon: today.icon,
            fill: today.added ? 1 : 0,
          },
          {
            verb: "save",
            onClick: onToggleSave,
            active: saved,
            label: saved ? t("learn.savedLabel") : t("learn.save"),
            icon: saved ? "bookmark_added" : "bookmark",
            fill: saved ? 1 : 0,
          },
          {
            verb: "share",
            onClick: () => void share(),
            label: copied ? t("learn.copied") : t("learn.share"),
            icon: copied ? "check" : "ios_share",
          },
        ]}
        extras={[
          ...(voice.supported
            ? [
                {
                  id: "listen",
                  label: voice.speaking ? t("learn.listening") : t("learn.listen"),
                  icon: voice.speaking ? "stop_circle" : "graphic_eq",
                  active: voice.speaking,
                  onClick: () => {
                    voice.toggle(listenText);
                    try { track("learn_listen", { card: card.id }); } catch { /* noop */ }
                  },
                },
              ]
            : []),
          { id: "ask", label: t("nav.tab.coach"), icon: "forum", onClick: onAsk },
        ]}
      />

      {!inlineReceipt && receipt}

      {/* Key points */}
      <section aria-label={t("learn.keyPoints")}>
        <h3 className="rd-h">
          {t("learn.keyPoints")}
        </h3>
        <ol className="rd-points">
          {card.keyPoints.map((point, i) => <li key={i}><p className="t-base leading-relaxed m-0" dir="auto">{pick(he, point)}</p></li>)}
        </ol>
      </section>

      {/* Full read */}
      <section aria-label={t("learn.fullRead")}>
        <h3 className="rd-h">
          {t("learn.fullRead")}
        </h3>
        <div className="grid gap-5">
          {pick(he, card.body)
            .split("\n\n")
            .map((para, i) => (
              <p key={i} className="t-base leading-relaxed rd-p" dir="auto">
                {para}
              </p>
            ))}
        </div>
      </section>

      {/* Try this today */}
      <section
        aria-label={t("learn.tryToday")}
        className="rd-block on-night"
      >
        <h3 className="rd-h">{t("learn.tryToday")}</h3>
        <p className="t-base leading-relaxed rd-say" dir="auto">
          {pick(he, card.tryToday)}
        </p>
        {/* LL-A6 — one tap into the Today action loop, honest provenance */}
        <button
          type="button"
          onClick={() => chooseToday(true)}
          disabled={today.saving}
          aria-busy={today.saving}
          className="rd-btn self-start disabled:opacity-70"
          style={{ background: "var(--arbor-clay)", color: "var(--arbor-on-accent)" }}
        >
          <Icon name={today.icon} size={20} fill={today.added ? 1 : 0} />
          {today.label}
        </button>
        {inlineReceipt && receipt}
      </section>

      {/* LL-A11 — helpful pulse: counts only, tunes this device's ranking */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <span className="rd-meta">
          {t("learn.pulseAsk")}
        </span>
        <button
          onClick={() => onPulse(1)}
          aria-pressed={pulse === 1}
          className="rd-btn min-h-11"
          style={
            pulse === 1
              ? { background: "var(--arbor-green-soft)", color: "var(--arbor-green-ink)" }
              : { background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)" }
          }
        >
          <Icon name="thumb_up" size={15} fill={pulse === 1 ? 1 : 0} />
          {t("learn.pulseYes")}
        </button>
        <button
          onClick={() => onPulse(-1)}
          aria-pressed={pulse === -1}
          className="rd-btn min-h-11"
          style={
            pulse === -1
              ? { background: "var(--arbor-paper-deep)", color: "var(--arbor-ink-soft)" }
              : { background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)" }
          }
        >
          <Icon name="thumb_down" size={15} fill={pulse === -1 ? 1 : 0} />
          {t("learn.pulseNo")}
        </button>
      </div>

      {/* Provenance hedge — editorial, not diagnostic. Masterplan 3.1: the
          TrustLink chip closes the why → Trust Center chain, after the
          provenance text on the same wrapping row (scholar-hub-reader parity;
          UI-WIRE 2026-08-20 inventory gap). */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rd-note">
        <span dir="auto">{t("learn.provenance")}</span>
        <TrustLink surface="learn-reader" />
      </div>
    </motion.article>
  );
}
