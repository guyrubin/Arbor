import { fmtDayV10 } from "../../lib/formatDate";
import { useReaderToday } from "./useReaderToday";
import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { celebrate } from "../../lib/celebrate";
import { Icon } from "../ui/Icon";
import { SpeakButton } from "../ui/SpeakButton";
import { useLanguage } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { MASTERCLASSES, FRAME_LABELS, type Masterclass } from "../../lib/masterclasses";
// W0.7 — age-fit filtering (shared helper; banding reused from playbank/stages)
import { filterByAge, loadShowAllAges, windowFromYears } from "../../lib/ageFilter";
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
import { devMapHasSignal, pickDayKey } from "../../learn/todaysPick";
// v3 EXTRA-FORYOU: courses and reads by area (the ONE domain registry: names,
// glyphs, order) and the family-ritual door's picture.
import { courseArea, readArea } from "../../learn/courseAreas";
import { DOMAIN_ART } from "../../lib/parentArt";
import { TrustLink } from "../trust/TrustLink";
// v10.1 — the design system's For you composition (N-ForYou-D / N-ForYou-M).
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { forYouCopy } from "../foryou/forYouCopy";
import { CoverArt } from "../foryou/CoverArt";
import { ForYouShelf } from "../foryou/ForYouShelf";
import PlaceScene from "../scene/PlaceScene";
import { openProgramPage, useForYouProgram } from "../foryou/ForYouPrograms";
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
  // The ONE primary move opens the brief; Listen stands beside it. What is behind the read
  // (its sources, the car, the questions to ask) is one tap away under the sources line.
  const askList = askChips.length > 0 && (
    <div className="fyw-col fyw-asks">
      <span className="fyw-ai">{fy.askAbout}</span>
      {askChips.map((a) => <button key={a} type="button" className="fyw-q" dir="auto" onClick={() => seedCoach?.({ prompt: a, source: "foryou-brief" })}>{a}</button>)}
    </div>
  );
  const pickScene = (
    <section className="fyw-cover on-night" data-testid="academy-hub-hero" data-focus={focus ? focus.source : undefined} data-area={pickArea ?? undefined} aria-labelledby="fy-pick-title">
      {pickArt && <CoverArt art={pickArt} className="fyw-cover-art" eager />}
      <div className="fyw-cover-words">
        <h2 className="fyw-brief-t" id="fy-pick-title" dir="auto">{noBriefOn ? fy.briefNoneOn(topicInSentence(noBriefOn.topic, lang)) : pickTitle ?? fy.briefNone}</h2>
        {pickMinutes != null && <span className="fyw-ai" data-testid="academy-pick-minutes">{todaysRead ? fy.briefKickerShort(pickMinutes) : copy.pickKickerCourse(pickMinutes)}</span>}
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
          <div className="fyw-cover-acts">
            <button
              type="button"
              data-primary-move="open-todays-pick"
              data-testid="academy-hero-cta"
              className="fyw-btn pri"
              onClick={() => todaysRead ? requestLearnRead({ cardId: todaysRead.card.id, source: "learn-hub-todays-pick" }) : setOpenId(nextCourse!.id)}
            >
              {todaysRead ? fy.read : t("elev.hero.academy.cta")}
            </button>
            {todaysRead && <span className="fyw-speak"><SpeakButton text={listenText} lang={uiLang} label={desk ? fy.listenMin(todaysRead.card.minutes) : fy.listen} size="md" /></span>}
          </div>
        )}
        {noBriefOn && (
          <button type="button" className="fyw-q" dir="auto" onClick={() => seedCoach?.({ prompt: fy.briefNoneAsk(topicInSentence(noBriefOn.topic, lang)), source: "foryou-brief" })}>{fy.briefNoneAsk(topicInSentence(noBriefOn.topic, lang))}</button>
        )}
        {todaysRead && (
          <details className="fyw-more" data-testid="foryou-brief-more">
            <summary><span>{fy.sources(sources.length + 1)}</span><Icon name="expand_more" size={20} /></summary>
            <div>
              <ul className="fyw-sources" data-testid="foryou-brief-sources">
                {sources.map((s) => <li key={s.title}><b>{s.org}</b><span dir="auto">{s.title}{s.year ? ` (${s.year})` : ""}</span></li>)}
                <li><b>{fy.arborSummary}</b><span>{fy.arborSummaryT}</span></li>
              </ul>
              <span className="fyw-small">{TOGETHER_FRAME_COPY[lang].areas[readArea(todaysRead.card.category)]} · {fy.ages(todaysRead.card.ageMin, todaysRead.card.ageMax)}</span>
              <span className="fyw-speak" title={fy.carNote} data-testid="foryou-brief-car">
                <SpeakButton text={listenText} lang={uiLang} label={fy.car} size="md" />
              </span>
              {askList}
              {!desk && <TrustLink surface="foryou-pick" />}
            </div>
          </details>
        )}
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

  // The place's scene heads its three views. Deeper in the Atlas the topic is the head, so the
  // place shrinks to its title and tabs and the topic starts in the first screen.
  const deep = view === "atlas" && !!query.get("d");
  const tabs = <ForYouViews view={view} c={fy} count={savedAnswers.length} />;
  // SHELL-02 / A2-03: the shell's scope chip ("You · Maya") is the screen's one marker,
  // so the page draws no "You" chip of its own.
  const title = (
    <>
      <span className="fyw-eyebrow">{fy.eyebrow(new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(today))}</span>
      <h1 className="display-title">{fy.h1Lead} <i>{view === "playbook" ? fy.h1Book : view === "atlas" ? ATLAS_COPY[lang].h1 : fy.h1Week}</i></h1>
    </>
  );
  const head = deep ? (
    <div className="fyw-head is-deep"><div className="fyw-col">{title}</div>{tabs}</div>
  ) : (
    <div className="fyw-head">
      <PlaceScene scene="foryou" className="fyw-scene" aside={desk ? tabs : undefined}>{title}</PlaceScene>
      {!desk && tabs}
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto w-full min-w-0 max-w-[1180px]">
      <DsRoot composition={composition} className="stack fy-col fy-page fyw" style={{ gap: desk ? 24 : 16 }} data-testid="foryou-page" data-view={view} dir={lang === "he" ? "rtl" : "ltr"}>
        {head}
        {view === "playbook" ? (
          <div className="fyw-book">
            <YourPlaybook />
          </div>
        ) : view === "atlas" ? (
          <KnowledgeAtlas lang={lang} query={query} />
        ) : (
          /* The cover; Arbor's read with the parent's own notes beside it; the shelf; what was made for them. */
          <div className="fyw-stack">
            <div data-module="academy-today">{pickScene}</div>
            <div data-module="foryou-aside" className="fyw-grid">
              <WeekRead c={fy} name={firstName} signals={signals} lang={lang} onOpenBook={() => openBook(signals.focusRow?.id)}
                onNotThisBrief={todaysRead ? () => setFeedback(setLearnFeedback(todaysRead.card.id, -1)) : null} />
              <aside className="fyw-aside" aria-label={fy.h1Week}>
                <CheckIn c={fy} lang={lang} onSafety={() => setActiveTab("safety")} helpLine={helpLine} helpWords={{ call: t("elev.carehonesty.safety.callPrimary", { number: helpLine.entry.number }), name: t(`elev.safety.helpline.${helpLine.entry.id}`), find: fy.helpFind }} />
                <NextForYou c={fy} lang={lang} items={nextItems} />
                <CoachEntry c={fy} onOpen={goProgram} />
              </aside>
            </div>
            <ForYouShelf c={fy} lang={lang} />
            <div data-module="foryou-made" className="fyw-pair">
              <ScriptCard c={fy} focusRow={signals.focusRow} briefTitle={pickTitle} focusName={focus?.topic.name ?? null} compact={!desk} lang={lang} />
              <YourPath c={fy} programs={program.models} courses={pathCourses} programDays={programDays} onOpenPrograms={() => setActiveTab("programs" as never)} onOpenCourse={nextCourse ? () => setOpenId(nextCourse.id) : null} />
            </div>
          </div>
        )}
      </DsRoot>
    </motion.div>
  );
}

/**
 * B-PLAY-17 — the course reader, exported so the Learn Library's "Courses"
 * filter opens the SAME reader inline. It carries the Learn reader's actions:
 * "Add to today" (only when the slot is confirmed empty), "Ask Arbor" (seedCoach prefill, the parent
 * sends) and Listen (SpeakButton over the course body). Done and the private
 * reflection persist through this file's own device keys; a caller that does
 * not pass them (Learn) gets the same stored state.
 */
export function MasterclassReader({ m, isDone: isDoneProp, onDone: onDoneProp, onBack, reflection: reflectionProp, onReflect: onReflectProp }: {
  m: Masterclass; isDone?: boolean; onDone?: () => void; onBack: () => void; reflection?: string; onReflect?: (v: string) => void;
}) {
  const { t, uiLang } = useLanguage();
  const { childProfile, seedCoach } = useArbor();
  // S9 FORYOU-09: the course's static text in the page's language.
  const he = uiLang === "he";
  const frameLabel = he ? FRAME_LABELS[m.frame].he : FRAME_LABELS[m.frame].en;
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
  const today = useReaderToday("course", m.id, tryTonight, () => {
    track("learn_add_today", { course: m.id });
  });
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
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rd">
      <button onClick={onBack} className="rd-back">
        <Icon name="arrow_back" size={20} className="rtl:-scale-x-100" /> {t("master.all")}
      </button>

      <div className="rd-hero bg-[var(--arbor-paper-elevated)]">
        <CoverArt art={DOMAIN_ART[courseArea(m.id) ?? "family"]} eager />
        <div className="rd-words">
          <h1 className="rd-title" dir="auto">
            {he ? m.titleHe : m.title}
          </h1>
          <p className="rd-lede" dir="auto">
            {he ? m.hookHe : m.hook}
          </p>
          <p className="rd-meta">{frameLabel} · {m.durationMin} {t("master.min")}</p>
          {/* B-PLAY-17: the Learn reader's actions: Add to today, Ask Arbor, Listen. */}
          <div className="rd-acts" data-testid="course-reader-actions">
            <button
              type="button"
              onClick={today.onAddToday}
              disabled={today.saving}
              aria-busy={today.saving}
              data-testid="course-add-today"
              className="min-h-11 disabled:opacity-70"
              style={today.added
                ? { background: "var(--arbor-green-soft)", color: "var(--arbor-green-ink)" }
                : today.view
                  ? { background: "var(--arbor-paper-deep)", color: "var(--arbor-ink-soft)", border: "1px solid var(--arbor-rule)" }
                  : { background: "var(--gradient-cta)", color: "var(--arbor-on-accent)" }}
            >
              <Icon name={today.icon} size={20} fill={today.added ? 1 : 0} />
              {today.label}
            </button>
            <button
              type="button"
              onClick={ask}
              data-testid="course-ask"
              className="min-h-11"
              style={{ background: "var(--arbor-tint)", color: "var(--arbor-clay-deep)" }}
            >
              {t("nav.tab.coach")}
            </button>
            <SpeakButton text={listenText} lang={uiLang} label={t("learn.listen")} size="md" className="touch-target" />
          </div>
          <p role="status" aria-atomic="true" data-testid={today.failed ? "course-add-today-failed" : "course-add-today-status"}
            className="rd-note">{today.status}</p>
        </div>
      </div>

      {m.sections.map((s, i) => (
        <section key={i}>
          <h2 className="rd-h" dir="auto">{he ? s.headingHe : s.heading}</h2>
          <p className="rd-p text-[length:var(--t-base)] leading-relaxed" dir="auto" style={{ color: "var(--arbor-ink-soft)" }}>{he ? s.bodyHe : s.body}</p>
        </section>
      ))}

      {/* What to say: the verbatim parent script */}
      <section className="rd-block paint">
        <h2 className="rd-h">{t("master.whatToSay")}</h2>
        <p className="t-base rd-say" dir="auto" style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-sans)", fontStyle: "normal" }}>{he ? m.parentScriptHe : m.parentScript}</p>
      </section>

      {/* Try tonight */}
      <section className="rd-block on-night">
        <h2 className="rd-h">{t("master.tryTonight")}</h2>
        <p className="rd-say" dir="auto">{he ? m.tryTonightHe : m.tryTonight}</p>
      </section>

      {/* Wave-8: private parent reflection — client-only localStorage, never sent or stored server-side. */}
      <section>
        {/* B-PLAY-17: a real <label> names the field. */}
        <label htmlFor={`course-reflect-${m.id}`} className="rd-h">{t("master.reflect.label")}</label>
        <textarea
          id={`course-reflect-${m.id}`}
          value={reflection}
          onChange={(e) => onReflect(e.target.value)}
          placeholder={t("master.reflect.placeholder")}
          dir="auto"
          rows={3}
          className="rd-field"
        />
        <p className="rd-note">{t("master.reflect.hint")}</p>
      </section>

      {isDone ? (
        <p className="rd-meta inline-flex items-center gap-2" style={{ color: "var(--arbor-green-ink)" }}>
          <Icon name="check" size={20} fill={1} /> {t("master.markedComplete")}
        </p>
      ) : (
        <button onClick={onComplete} data-testid="course-mark-complete" className="rd-btn min-h-11 self-start" style={{ background: "var(--arbor-paper-elevated)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}>
          <Icon name="check" size={20} /> {t("master.markComplete")}
        </button>
      )}
    </motion.div>
  );
}
