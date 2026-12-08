import { fmtDayMonthLongV10, fmtDayV10 } from "../../lib/formatDate";
import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { celebrate } from "../../lib/celebrate";
import { Icon } from "../ui/Icon";
import { SpeakButton } from "../ui/SpeakButton";
import { EvidenceChip } from "../ui/EvidenceChip";
import { IconBadge, type PastelKey } from "../ui/kit";
import { useLanguage } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { MASTERCLASSES, FRAME_LABELS, type FrameId, type Masterclass } from "../../lib/masterclasses";
import { loadCharter, aimVirtues } from "../../lib/becoming";
// W0.7 — age-fit filtering (shared helper; banding reused from playbank/stages)
import { filterByAge, loadShowAllAges, saveShowAllAges, windowFromYears } from "../../lib/ageFilter";
import { agefilterText } from "../../lib/i18nElevation/agefilter";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { track } from "../../lib/analytics";
// LC-04 — the Learn hub's "today's pick" is the REAL ranking, not file order.
import { useDevScore } from "../../hooks/useDevScore";
import { ageYearsFromProfile } from "../../lib/childAge";
import { concernsForBehaviors } from "../../content/selectCards";
import { recentBehaviorTypes } from "../../content/hardMomentSurface";
import { readLearnFeedback, setLearnFeedback, type LearnFeedback } from "../../learn/learnFeedback";
import { LEARN_CARDS } from "../../learn/learnCards";
import type { LearnRankSignals } from "../../learn/learnLibrary";
import { devMapHasSignal, pickDayKey, todaysLearnPick } from "../../learn/todaysPick";
// v3 EXTRA-FORYOU: courses and reads by area (the ONE domain registry: names,
// glyphs, order) and the family-ritual door's picture.
import { courseArea, courseAreaCounts, readArea } from "../../learn/courseAreas";
import { domainName, type DomainId } from "../../lib/domains/registry";
import { DOMAIN_ART, EMPTY_ART, TOGETHER_ART } from "../../lib/parentArt";
import type { DevelopmentMetricId } from "../../types";
// AP-055: Scholar Hub weekly concept feed
import ScholarHubCard from "./ScholarHubCard";
import { TrustLink } from "../trust/TrustLink";
// AP-053: Academy "For You" — copilot focus + Learning Map join
import AcademyForYou from "./AcademyForYou";
// v10.1 — the design system's For you composition (N-ForYou-D / N-ForYou-M).
import { DsRoot, Guide, MoreLink, Route, RouteHead, RouteSection, Row12, Scene, StartHere, Tile, type GuideStop } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { forYouCopy } from "../foryou/forYouCopy";
import { AreaForm } from "../foryou/AreaForm";
import { ForYouPrograms, openProgramPage, programWeekLine, useForYouProgram } from "../foryou/ForYouPrograms";
import YourPlaybook from "../foryou/YourPlaybook";
import KnowledgeAtlas from "../foryou/atlas/KnowledgeAtlas";
import { ATLAS_COPY } from "../foryou/atlas/atlasCopy";
import { CheckIn, CoachEntry, parentHelpLine, ForYouViews, NextForYou, ScriptCard, WeekRead, YourPath, forYouViewOf, weekSignals } from "../foryou/ForYouWeek";
import { FOR_YOU_WEEK_COPY } from "../foryou/forYouWeekCopy";
import { focusBriefPick, topicInSentence, weekFocus } from "../foryou/weekFocus";
import { briefSources } from "../../learn/briefSources";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import "../foryou/forYouWeek.css";
import { TOGETHER_FRAME_COPY } from "../together/togetherFrameCopy";
import "../foryou/foryou.css";

const FRAME_TONE: Record<FrameId, PastelKey> = {
  aim: "sky",
  twoAxes: "mint",
  story: "lav",
  shadow: "coral",
  marriage: "pink",
  shepherd: "yellow",
};

/** Which virtues each masterclass builds — used to recommend by the Family Charter. */
const MASTERCLASS_VIRTUES: Record<string, DevelopmentMetricId[]> = {
  "holding-the-line-without-anger": ["wisdom", "responsibility"],
  "building-responsibility-by-age": ["responsibility"],
  "repair-after-conflict": ["empathy", "truth"],
  "raising-courage-without-harshness": ["courage", "resilience"],
};


const DONE_KEY = "arbor.masterclasses.done";
export const loadDone = (): Record<string, boolean> => {
  try { return JSON.parse(localStorage.getItem(DONE_KEY) || "{}"); } catch { return {}; }
};

// Wave-8: private parent reflection — client-only localStorage, never sent/stored server-side.
const REFLECT_KEY = "arbor.masterclasses.reflection";
const loadReflection = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(REFLECT_KEY) || "{}"); } catch { return {}; }
};


/** For you, the parent › For you — today's pick tied to what the parent wrote,
 *  courses by area, the family's program, and the doors to the Library and a
 *  family ritual. Arbor Academy › Parent Masterclasses: short, frame-routed
 *  lessons that build the parent's own competence. Text-first, bilingual. */
export default function Masterclasses() {
  const { t, uiLang } = useLanguage();
  const arbor = useArbor();
  const { childProfile, behaviorLogs, savedLearnIds, requestLearnRead, setActiveTab, activeFamilyTopic, seedCoach } = arbor;
  const query = useHashQuery();
  // H22: the brief's sources list (page state only).
  const [srcOpen, setSrcOpen] = useState(false);
  // S9 FORYOU-09: static titles, chips and course names follow the page's language (uiLang);
  // aiLang only steers model-generated text.
  const he = uiLang === "he";
  const copy = forYouCopy(uiLang);
  const composition = useComposition();
  const desk = composition === "desk";
  const [openId, setOpenId] = useState<string | null>(null);
  // V77 "Not this one": the Library's own per-card pulse (-1), which lowers that
  // read in this device's ranking, so today's pick moves to the next read.
  const [feedback, setFeedback] = useState<LearnFeedback>(() => readLearnFeedback());
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [reflection, setReflection] = useState<Record<string, string>>({});
  // LC-04: the same shared dev-score derivation the Learn Library ranks on.
  const devScore = useDevScore();
  // B-PROG-05: the family's program, read through the program page's own model.
  const program = useForYouProgram(uiLang === "he" ? "he" : "en");

  // W0.7 — default the catalog to the child's age band; "Show all ages"
  // (persisted per surface) keeps every course reachable (UC-1 rule).
  // H22: For you lists no catalogue; the preference still decides which course is "next" on Your path.
  const [showAllAges] = useState<boolean>(() => loadShowAllAges("masterclasses"));
  const childMonths = ageMonthsFromProfile(childProfile);
  const { visible: ageVisible } = filterByAge(
    MASTERCLASSES,
    (m) => windowFromYears(m.ageMinYears, m.ageMaxYears),
    childMonths,
  );
  const catalog = showAllAges ? MASTERCLASSES : ageVisible;

  useEffect(() => { setDone(loadDone()); setReflection(loadReflection()); }, []);
  const markDone = (id: string) => {
    setDone((d) => {
      const next = { ...d, [id]: true };
      try { localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const saveReflection = (id: string, val: string) => {
    setReflection((r) => {
      const next = { ...r, [id]: val };
      try { localStorage.setItem(REFLECT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const open = openId ? MASTERCLASSES.find((m) => m.id === openId) ?? null : null;

  // ── Reader ───────────────────────────────────────────────────────────────
  if (open) return <MasterclassReader m={open} isDone={!!done[open.id]} onDone={() => markDone(open.id)} onBack={() => setOpenId(null)} reflection={reflection[open.id] || ""} onReflect={(val) => saveReflection(open.id, val)} />;

  // ── Hub ──────────────────────────────────────────────────────────────────
  const firstName = (childProfile.name || "").split(" ")[0];
  const childName = firstName || (he ? "ילדכם" : "your child");

  // B-PLAY-18: no stat trio, no catalogue completion bar — scorekeeping on a
  // reading hub. "Done" stays on each course. W0.7: the fallback move points
  // at the next unfinished course the parent can SEE (age-visible catalog).
  const nextCourse = catalog.find((m) => !done[m.id]);

  // LC-04 — TODAY'S READ: the Learn Library's explainable ranking (age band,
  // focus domain, the concerns the parent logged, their helpful pulse, saved
  // topics, the open family question) with a per-day seed (childId + UTC day),
  // so the pick is stable today and rotates tomorrow.
  // FIREWALL: the signals are the parent's own inputs; no score about the child
  // is read or shown, and the why-line claims only signals that contributed.
  // S9 FORYOU-01: the week's ONE focus, worked out once (the page being tried,
  // else the newest saved page, else the open family question). The brief, the
  // read and the script all follow it.
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const savedAnswers = arbor.savedAnswers ?? [];
  const focus = weekFocus({ savedAnswers, familyTopic: activeFamilyTopic ?? null, lang });
  const learnSignals: LearnRankSignals = {
    ageYears: ageYearsFromProfile(childProfile),
    focusDomain: devScore.focusDomain,
    recentConcerns: concernsForBehaviors(recentBehaviorTypes(behaviorLogs, new Date())),
    helpfulness: feedback,
    savedIds: savedLearnIds,
    // v3 EXTRA-FORYOU: the open family question, in the parent's own words.
    topicText: activeFamilyTopic?.title ?? null,
  };
  // With a focus, the brief is drawn only from reads that match it; none → no brief (said so below).
  const todaysRead = focusBriefPick(LEARN_CARDS, learnSignals, {
    childId: childProfile.id,
    dayKey: pickDayKey(new Date()),
    logs: behaviorLogs,
  }, focus);
  // Every branch names a signal that DEMONSTRABLY moved this card: the focus
  // branch reads `todaysRead.fromFocus` (the pick's own re-derivation), gated
  // by `devMapHasSignal` (R2: at least one milestone actually noticed), never
  // the raw `devScore.focusDomain`. If a new why-line is needed, add its
  // re-derived flag to `todaysLearnPick` (learn/todaysPick.ts).
  // B-SHELL-NEW-2j: the parent's own note only on the logs branch (saved outranks it).
  const pickMoment = todaysRead && !todaysRead.fromSaved && todaysRead.fromConcerns ? todaysRead.fromMoment : null;
  // V77: the parent's knot reads "You wrote · Fri 6 Nov" (the boards' day-first short date).
  const pickMomentLead = pickMoment
    ? copy.youWrote(fmtDayV10(pickMoment.at, uiLang === "he" ? "he" : "en"))
    : "";
  const pickWhy = !todaysRead
    ? ""
    : todaysRead.fromSaved
      ? t("elev.learnCare.pick.why.saved")
      : todaysRead.fromConcerns
        ? t("elev.learnCare.pick.why.logs")
        : todaysRead.fromFocus && devMapHasSignal(devScore)
          ? t("elev.learnCare.pick.why.focus", { name: childName })
          : t("elev.learnCare.pick.why.age", { name: childName });

  // A plain duration fact about the ONE move (never a completion count).
  const pickMinutes = todaysRead ? todaysRead.card.minutes : !focus && nextCourse ? nextCourse.durationMin : null;

  // v3 EXTRA-FORYOU: "Picked for your question" renders only when the open
  // family question DEMONSTRABLY moved today's read (todaysRead.fromTopic),
  // never because a question merely exists. The question is the parent's own
  // words, quoted (bidi-isolated), never paraphrased.
  const pickTopic = todaysRead?.fromTopic && activeFamilyTopic && (!focus || focus.source === "question") ? activeFamilyTopic.title : null;


  // H22 (Arbor 2.0): For you has two tabs (This week · Your playbook) and no
  // generic library — the courses-by-area catalogue, the Library door and the
  // ritual door left this place. A course is reached from Your path (its next
  // lesson) and #/learn still opens a read from the brief.
  const goProgram = (program?: unknown) => openProgramPage(setActiveTab as never, { program: typeof program === "string" ? program : undefined, from: "masterclasses" });
  const fy = FOR_YOU_WEEK_COPY[lang];
  // H22 (fix): the parent line "I need help" dials, from the market order Safety uses.
  const helpLine = parentHelpLine(uiLang);
  const view = forYouViewOf(query);
  // S9 FORYOU-01: a focus with no matching read shows no brief (never a course or an unrelated read under it).
  const noBriefOn = focus && !todaysRead ? focus : null;
  const pickTitle = todaysRead ? (he ? todaysRead.card.title.he : todaysRead.card.title.en) : !noBriefOn && nextCourse ? (he ? nextCourse.titleHe : nextCourse.title) : null;
  const pickArt = todaysRead ? DOMAIN_ART[readArea(todaysRead.card.category)] : !noBriefOn && nextCourse ? DOMAIN_ART[courseArea(nextCourse.id) ?? "family"] : null;
  const pickArea = todaysRead ? readArea(todaysRead.card.category) : !noBriefOn && nextCourse ? courseArea(nextCourse.id) : null;
  const sources = todaysRead ? briefSources(todaysRead.card.category) : [];

  // ── 1 · Arbor's read on your week (the parent's own signals, never another family's) ──
  const signals = weekSignals({ now: new Date(), savedAnswers, behaviorLogs, actionPlans: arbor.actionPlans ?? [], program: program.model, familyTopic: activeFamilyTopic ?? null, lang });
  const focusName = focus ? topicInSentence(focus.topic, lang) : null;
  // The brief's why-line names the focus it is about (trying / saved); the open question keeps its quoted tag.
  const focusWhy = !todaysRead || !focus || focus.source === "question" || !focusName
    ? null
    : focus.source === "trying" && signals.trying
      ? fy.briefWhyTrying(focusName, fmtDayV10(signals.trying.endsOn, lang))
      : fy.briefWhySaved(focusName, fmtDayV10(focus.row?.createdAt ?? new Date(), lang));
  const openBook = (id?: string) => goToRoute("masterclasses", { view: "playbook", ...(id ? { sit: id } : {}) });

  // ── 2 · This week's focus: the brief, with sources ──────────────────────
  const listenText = todaysRead ? [he ? todaysRead.card.title.he : todaysRead.card.title.en, ...(todaysRead.card.keyPoints ?? []).map((k) => (he ? k.he : k.en))].join(". ") : "";
  const askChips = todaysRead ? [he ? todaysRead.card.ask.he : todaysRead.card.ask.en, fy.askStart, fy.askNotWorking] : [];
  const hasPick = !!todaysRead || (!noBriefOn && !!nextCourse);
  // The ONE primary move opens the brief: the soft "Read" pill on a desk; on the phone
  // (AB-ForYou-Phone: Listen · Car · sources fit one line) the brief's title itself.
  const readMove = (
    <button
      type="button"
      data-primary-move="open-todays-pick"
      data-testid="academy-hero-cta"
      className={!desk ? "fyw-brief-open" : todaysRead ? "fyw-btn soft" : "fyw-btn pri"}
      onClick={() => todaysRead ? requestLearnRead({ cardId: todaysRead.card.id, source: "learn-hub-todays-pick" }) : setOpenId(nextCourse!.id)}
    >
      {desk ? <><Icon name="menu_book" size={16} />{todaysRead ? fy.read : t("elev.hero.academy.cta")}</> : pickTitle}
    </button>
  );
  const pickScene = (
    <section className="fyw-brief" data-testid="academy-hub-hero" data-focus={focus ? focus.source : undefined} aria-labelledby="fy-pick-title">
      {pickArt && <AreaForm art={pickArt} width={desk ? 150 : 96} ratio={desk ? 1 : 0.8} zoom={1.13} className="fyw-brief-art" />}
      <div className="fyw-col" style={{ gap: 10, minWidth: 0, flex: 1 }}>
        <div className="fyw-row">
          {pickMinutes != null && <span className="fyw-ai" data-testid="academy-pick-minutes">{todaysRead ? (desk ? fy.briefKicker(pickMinutes, sources.length + 1) : fy.briefKickerShort(pickMinutes)) : copy.pickKickerCourse(pickMinutes)}</span>}
          {noBriefOn && <span className="fyw-ai">{fy.briefFocusKicker}</span>}
          {pickArea && <span className="fyw-area" title={domainName(pickArea, t)}>{TOGETHER_FRAME_COPY[lang].areas[pickArea]}{todaysRead ? ` · ${fy.ages(todaysRead.card.ageMin, todaysRead.card.ageMax)}` : ""}</span>}
        </div>
        {/* The phone has no Read pill (AB-ForYou-Phone: Listen · Car · sources fit one line): the title opens the read. */}
        <h2 className="fyw-brief-t" id="fy-pick-title" dir="auto">
          {noBriefOn ? fy.briefNoneOn(topicInSentence(noBriefOn.topic, lang)) : !desk && hasPick ? readMove : <>{pickTitle ?? fy.briefNone}</>}
        </h2>
        {noBriefOn && <p className="fyw-p" data-testid="foryou-brief-none">{fy.briefNoneOnD}</p>}
        {todaysRead && (
          <span className="fyw-why" dir="auto">
            <b>{fy.briefWhy}</b>{" "}
            {focusWhy ? <span data-testid="academy-pick-why" data-why="focus">{focusWhy}</span>
              : pickTopic ? <b data-testid="academy-pick-topic">{t("elev.learnCare.pick.topicTag")}</b> : <span data-testid="academy-pick-why" data-why={pickMoment ? "moment" : undefined}>{pickMoment ? t("elev.learnCare.pick.moment.tail") : pickWhy}</span>}
            {!focusWhy && (pickTopic || pickMoment) && <> {pickTopic ? "" : pickMomentLead} “<bdi>{pickTopic ?? pickMoment!.text}</bdi>”</>}
          </span>
        )}
        {hasPick && (
          <div className="fyw-row fyw-brief-row">
            {todaysRead && <span className="fyw-speak pri"><SpeakButton text={listenText} lang={uiLang} label={fy.listenMin(todaysRead.card.minutes)} size="md" /></span>}
            {desk && readMove}
            {todaysRead && (
              <span className="fyw-speak car" title={fy.carNote} data-testid="foryou-brief-car">
                <SpeakButton text={listenText} lang={uiLang} label={desk ? fy.car : fy.carShort} size="md" />
              </span>
            )}
            {todaysRead && <button type="button" className="fyw-btn" aria-expanded={srcOpen} onClick={() => setSrcOpen((v) => !v)}><Icon name="menu_book" size={15} className="fyw-src-ic" />{fy.sources(sources.length + 1)}</button>}
          </div>
        )}
        {noBriefOn && (
          <div className="fyw-row">
            <button type="button" className="fyw-q" dir="auto" onClick={() => seedCoach?.({ prompt: fy.briefNoneAsk(topicInSentence(noBriefOn.topic, lang)), source: "foryou-brief" })}>{fy.briefNoneAsk(topicInSentence(noBriefOn.topic, lang))}</button>
          </div>
        )}
        {srcOpen && todaysRead && (
          <ul className="fyw-sources" data-testid="foryou-brief-sources">
            {sources.map((s) => <li key={s.title}><b>{s.org}</b><span dir="auto">{s.title}{s.year ? ` (${s.year})` : ""}</span></li>)}
            <li><b>{fy.arborSummary}</b><span>{fy.arborSummaryT}</span></li>
          </ul>
        )}
        {askChips.length > 0 && (
          <div className="fyw-col fyw-asks">
            <span className="fyw-ai">{fy.askAbout}</span>
            <div className="fyw-row">{askChips.map((a) => <button key={a} type="button" className="fyw-q" dir="auto" onClick={() => seedCoach?.({ prompt: a, source: "foryou-brief" })}>{a}</button>)}</div>
          </div>
        )}
        {!desk && <TrustLink surface="foryou-pick" />}
      </div>
    </section>
  );

  // ── 3 · Your path: programs and courses, one line each ──────────────────
  const doneCount = MASTERCLASSES.filter((m) => done[m.id]).length;
  const lastDone = MASTERCLASSES.find((m) => done[m.id]);
  const pathCourses = {
    done: doneCount,
    total: catalog.length,
    name: lastDone ? (he ? lastDone.titleHe : lastDone.title) : null,
    next: nextCourse ? { title: he ? nextCourse.titleHe : nextCourse.title, min: nextCourse.durationMin } : null,
  };
  const programDays = program.models.reduce((n, m) => n + (m.counts.find((x) => x.id === "dose")?.value ?? 0), 0);

  // ── 4 · Next for you: dated on their real days (S9 FORYOU-06) ─────────────
  // The try's look-back on the Sunday it ends; the program's next week on the day
  // it starts; the next course lesson today (it is open now). Soonest first.
  const today = new Date();
  const dayOf = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const programNext = (() => {
    const m = program.model;
    if (!m || m.status !== "active" || m.week >= m.weeks) return null;
    const start = dayOf(m.enrolment.startedAt.slice(0, 10));
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * m.week);
    return day.getTime() > today.getTime() ? { day, week: m.week + 1 } : null;
  })();
  const nextItems = [
    ...(signals.trying ? [{ day: dayOf(signals.trying.endsOn), kind: fy.nextTry, title: signals.focus ?? signals.trying.text, go: () => openBook(signals.trying!.row.id) }] : []),
    ...(nextCourse ? [{ day: today, kind: fy.nextCourse, title: he ? nextCourse.titleHe : nextCourse.title, go: () => setOpenId(nextCourse.id) }] : []),
    ...(programNext && program.model ? [{ day: programNext.day, kind: fy.nextProgramWeek(programNext.week), title: program.model.name, go: goProgram }] : []),
  ].sort((x, y) => x.day.getTime() - y.day.getTime()).slice(0, 3);

  const head = (
    <div className="fyw-head">
      <div className="fyw-col" style={{ gap: 6 }}>
        <span className="fyw-row" style={{ gap: 10 }}>
          {/* SHELL-02 / A2-03: the shell's scope chip ("You · Maya") is the screen's one marker,
              so the page draws no "You" chip of its own. */}
          <span className="fyw-eyebrow">{fy.eyebrow(new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(today))}</span>
        </span>
        <h1 className="fyw-h1">{fy.h1Lead} <i>{view === "playbook" ? fy.h1Book : view === "atlas" ? ATLAS_COPY[lang].h1 : fy.h1Week}</i></h1>
      </div>
      <ForYouViews view={view} c={fy} count={savedAnswers.length} />
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto w-full min-w-0 max-w-[1180px]">
      <DsRoot composition={composition} className="stack fy-col fy-page fyw" style={{ gap: desk ? 20 : 14 }} data-testid="foryou-page" data-view={view} dir={lang === "he" ? "rtl" : "ltr"}>
        {head}
        {view === "playbook" ? (
          <div className="fyw-book">
            <YourPlaybook />
          </div>
        ) : view === "atlas" ? (
          <KnowledgeAtlas lang={lang} />
        ) : (
          <div className={desk ? "fyw-grid" : "fyw-stack"}>
            <div className="fyw-col" style={{ gap: 16, minWidth: 0 }}>
              <div data-module="academy-today" className="fyw-col" style={{ gap: 16 }}>
                <WeekRead c={fy} name={firstName} signals={signals} lang={lang} onOpenBook={() => openBook(signals.focusRow?.id)}
                  onNotThisBrief={todaysRead ? () => setFeedback(setLearnFeedback(todaysRead.card.id, -1)) : null} />
                {pickScene}
              </div>
              <div data-module="foryou-made" className={desk ? "fyw-pair" : "fyw-col"} style={desk ? undefined : { gap: 16 }}>
                <ScriptCard c={fy} focusRow={signals.focusRow} briefTitle={pickTitle} focusName={focus?.topic.name ?? null} compact={!desk} lang={lang} />
                <YourPath c={fy} programs={program.models} courses={pathCourses} programDays={programDays} onOpenPrograms={() => setActiveTab("programs" as never)} onOpenCourse={nextCourse ? () => setOpenId(nextCourse.id) : null} />
              </div>
            </div>
            <aside data-module="foryou-aside" className="fyw-col fyw-aside" style={{ gap: 14 }} aria-label={fy.h1Week}>
              <CheckIn c={fy} lang={lang} onSafety={() => setActiveTab("safety")} helpLine={helpLine} helpWords={{ call: t("elev.carehonesty.safety.callPrimary", { number: helpLine.entry.number }), name: t(`elev.safety.helpline.${helpLine.entry.id}`), find: fy.helpFind }} />
              <NextForYou c={fy} lang={lang} items={nextItems} />
              <CoachEntry c={fy} onOpen={goProgram} />
            </aside>
          </div>
        )}
      </DsRoot>
    </motion.div>
  );
}

/**
 * B-PLAY-17 — the course reader, exported so the Learn Library's "Courses"
 * filter opens the SAME reader inline. It carries the Learn reader's actions:
 * "Add to today" (acceptTodayAction(tryTonight, "tiny", "learn-read") — one
 * action-loop row, never twice), "Ask Arbor" (seedCoach prefill, the parent
 * sends) and Listen (SpeakButton over the course body). Done and the private
 * reflection persist through this file's own device keys; a caller that does
 * not pass them (Learn) gets the same stored state.
 */
export function MasterclassReader({ m, isDone: isDoneProp, onDone: onDoneProp, onBack, reflection: reflectionProp, onReflect: onReflectProp }: {
  m: Masterclass; isDone?: boolean; onDone?: () => void; onBack: () => void; reflection?: string; onReflect?: (v: string) => void;
}) {
  const { t, uiLang } = useLanguage();
  const { childProfile, actionLoop, actionLoopConfirmed, acceptTodayAction, seedCoach } = useArbor();
  // S9 FORYOU-09: the course's static text in the page's language.
  const he = uiLang === "he";
  const frameLabel = he ? FRAME_LABELS[m.frame].he : FRAME_LABELS[m.frame].en;
  const tone = FRAME_TONE[m.frame];
  // Self-contained persistence when the caller does not own it (Learn's Courses).
  const [ownDone, setOwnDone] = useState<boolean>(() => !!loadDone()[m.id]);
  const [ownReflection, setOwnReflection] = useState<string>(() => loadReflection()[m.id] || "");
  const isDone = isDoneProp ?? ownDone;
  const reflection = reflectionProp ?? ownReflection;
  const onDone = () => {
    if (onDoneProp) { onDoneProp(); return; }
    const next = { ...loadDone(), [m.id]: true };
    try { localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setOwnDone(true);
  };
  const onReflect = (val: string) => {
    if (onReflectProp) { onReflectProp(val); return; }
    const next = { ...loadReflection(), [m.id]: val };
    try { localStorage.setItem(REFLECT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setOwnReflection(val);
  };
  const tryTonight = (he ? m.tryTonightHe : m.tryTonight).trim();
  const todayTaken = actionLoop.some((a) => a.source === "learn-read" && a.recommendation === tryTonight);
  // v3 EXTRA-FORYOU: "Added to today" shows only after the write resolved.
  // The action-loop row appears locally before the server has it (latency
  // compensation), so the row alone is no receipt: the button says "Adding…"
  // while this tap's write is in flight and "Added" once it resolved; a failed
  // write says so under the actions. The call keeps the shared seam's default
  // settlement (the exact call is pinned in learnCourses.test.ts), and under
  // that seam a write the server has not answered in QUEUED_ACK_MS, or one made
  // offline, counts as KEPT: it is in the persistent local cache and syncs on
  // reconnect (lib/firestoreWrite.ts). A rejection that arrives in time still
  // fails. On a later visit, a row in a server-CONFIRMED ledger reads "Added";
  // a row the ledger has not confirmed yet (cache or pending snapshot) reads
  // the neutral "On today's list", never "Added" and never a live "Add".
  const [addState, setAddState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const readerMounted = useRef(true);
  useEffect(() => { readerMounted.current = true; return () => { readerMounted.current = false; }; }, []);
  const addedShown = addState === "saved" || (addState === "idle" && todayTaken && actionLoopConfirmed === true);
  const addListed = !addedShown && addState === "idle" && todayTaken;
  const addToday = () => {
    if (todayTaken) return;
    if (addState === "saving") return;
    setAddState("saving");
    const write = acceptTodayAction(tryTonight, "tiny", "learn-read");
    write.then(
      () => { if (readerMounted.current) setAddState("saved"); },
      () => { if (readerMounted.current) setAddState("failed"); },
    );
    try { track("learn_add_today", { course: m.id }); } catch { /* noop */ }
  };
  const firstName = (childProfile.name || "").split(" ")[0];
  const ask = () => seedCoach({ prompt: t("master.ask.prompt", { title: he ? m.titleHe : m.title, name: firstName || t("learn.yourChild") }), source: "learn-course" });
  const listenText = [
    he ? m.titleHe : m.title,
    he ? m.hookHe : m.hook,
    ...m.sections.flatMap((s) => [he ? s.headingHe : s.heading, he ? s.bodyHe : s.body]),
    he ? m.parentScriptHe : m.parentScript,
    tryTonight,
  ].join(". ");
  // Wave-8: a single subtle brand-colored burst on completing a lesson
  // (capped + reduced-motion-safe via lib/celebrate — Law 7).
  const onComplete = () => {
    celebrate({ kind: "lesson" });
    onDone();
  };
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5 max-w-[760px]">
      <button onClick={onBack} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold" style={{ color: "var(--arbor-muted)" }}>
        <Icon name="arrow_back" size={16} className="rtl:-scale-x-100" /> {t("master.all")}
      </button>

      <div>
        <div className="flex items-center gap-2 mb-2">
          <IconBadge tone={tone}><Icon name="school" size={20} /></IconBadge>
          <span className="text-xs font-bold uppercase tracking-wide px-2 py-0.5 rounded-full" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-muted)" }}>{frameLabel}</span>
          <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: "var(--arbor-muted)" }}><Icon name="schedule" size={13} /> {m.durationMin} {t("master.min")}</span>
        </div>
        <h1 className="text-2xl md:text-[34px] leading-tight tracking-tight" dir="auto" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>
          {he ? m.titleHe : m.title}
        </h1>
        <p className="text-[15px] leading-relaxed mt-2" dir="auto" style={{ color: "var(--arbor-ink-soft)" }}>
          {he ? m.hookHe : m.hook}
        </p>
      </div>

      {/* B-PLAY-17: the Learn reader's actions — Add to today · Ask Arbor · Listen. */}
      <div className="flex flex-wrap items-center gap-2" data-testid="course-reader-actions">
        <button
          type="button"
          onClick={addToday}
          disabled={todayTaken}
          aria-busy={addState === "saving"}
          data-testid="course-add-today"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold transition disabled:opacity-70"
          style={addedShown
            ? { background: "var(--arbor-green-soft)", color: "var(--arbor-green-ink)" }
            : addListed
              ? { background: "var(--arbor-paper-deep)", color: "var(--arbor-ink-soft)", border: "1px solid var(--arbor-rule)" }
              : { background: "var(--gradient-cta)", color: "var(--arbor-on-accent)" }}
        >
          {/* W2-SHELLPLAY r2 (learn design): the course reader's one --gradient-cta is the
              target's own move, "Add to today"; "Mark complete" below is a ghost. */}
          <Icon name={addedShown ? "check_circle" : addListed ? "event_available" : "add_task"} size={16} fill={addedShown ? 1 : 0} />
          {addState === "saving"
            ? t("elev.learnCare.addToday.saving")
            : addedShown
              ? t("learn.addedToday")
              : addListed
                ? t("elev.learnCare.addToday.listed")
                : t("learn.addToday")}
        </button>
        <button
          type="button"
          onClick={ask}
          data-testid="course-ask"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold transition"
          style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}
        >
          <Icon name="forum" size={16} /> {t("nav.tab.coach")}
        </button>
        <SpeakButton text={listenText} lang={uiLang} label={t("learn.listen")} size="md" className="touch-target" />
      </div>
      {addState === "failed" && (
        <p role="alert" data-testid="course-add-today-failed" className="t-sm" style={{ color: "var(--arbor-ink-soft)" }}>{t("elev.learnCare.addToday.failed")}</p>
      )}

      <div className="space-y-5">
        {m.sections.map((s, i) => (
          <section key={i}>
            <h2 className="text-[15px] font-extrabold mb-1" dir="auto" style={{ color: "var(--arbor-ink)" }}>{he ? s.headingHe : s.heading}</h2>
            <p className="text-[length:var(--t-base)] leading-relaxed" dir="auto" style={{ color: "var(--arbor-ink-soft)" }}>{he ? s.bodyHe : s.body}</p>
          </section>
        ))}
      </div>

      {/* What to say — the verbatim parent script */}
      <div className="rounded-2xl p-4" style={{ background: "var(--arbor-green-soft)", border: "1px solid rgba(52,178,119,0.25)" }}>
        <p className="text-xs uppercase tracking-widest font-bold mb-1.5 inline-flex items-center gap-1.5" style={{ color: "var(--arbor-green-ink)" }}>
          <Icon name="format_quote" size={15} fill={1} /> {t("master.whatToSay")}
        </p>
        <p className="t-base leading-relaxed" dir="auto" style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-sans)", fontStyle: "normal" }}>{he ? m.parentScriptHe : m.parentScript}</p>
      </div>

      {/* Try tonight */}
      <div className="rounded-2xl p-4" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
        <p className="text-xs uppercase tracking-widest font-bold mb-1.5 inline-flex items-center gap-1.5" style={{ color: "var(--arbor-muted)" }}>
          <Icon name="bedtime" size={15} fill={1} /> {t("master.tryTonight")}
        </p>
        <p className="text-[length:var(--t-base)] leading-relaxed" dir="auto" style={{ color: "var(--arbor-ink)" }}>{he ? m.tryTonightHe : m.tryTonight}</p>
      </div>

      {/* Wave-8: private parent reflection — client-only localStorage, never sent or stored server-side. */}
      <div className="rounded-2xl p-4" style={{ background: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-rule)" }}>
        {/* B-PLAY-17: a real <label> names the field (was a <p> caption). */}
        <label htmlFor={`course-reflect-${m.id}`} className="text-xs uppercase tracking-widest font-bold mb-1.5 inline-flex items-center gap-1.5" style={{ color: "var(--arbor-muted)" }}>
          <Icon name="edit_note" size={16} fill={1} /> {t("master.reflect.label")}
        </label>
        <textarea
          id={`course-reflect-${m.id}`}
          value={reflection}
          onChange={(e) => onReflect(e.target.value)}
          placeholder={t("master.reflect.placeholder")}
          dir="auto"
          rows={2}
          className="w-full text-[length:var(--t-base)] leading-relaxed rounded-lg px-3 py-2 resize-y min-h-[64px] focus:outline-none focus:ring-2"
          style={{ color: "var(--arbor-ink)", background: "var(--arbor-paper-sunk)", border: "1px solid var(--arbor-rule)" }}
        />
        <p className="text-xs mt-1.5" style={{ color: "var(--arbor-faint)" }}>{t("master.reflect.hint")}</p>
      </div>

      {isDone ? (
        <div className="text-center text-sm font-bold inline-flex items-center justify-center gap-2 w-full" style={{ color: "var(--arbor-green-ink)" }}>
          <Icon name="check" size={17} fill={1} /> {t("master.markedComplete")}
        </div>
      ) : (
        <button onClick={onComplete} data-testid="course-mark-complete" className="w-full min-h-11 py-3 font-bold text-sm rounded-2xl flex items-center justify-center gap-2 active:scale-[0.98]" style={{ background: "transparent", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}>
          <Icon name="check" size={17} fill={1} /> {t("master.markComplete")}
        </button>
      )}
    </motion.div>
  );
}
