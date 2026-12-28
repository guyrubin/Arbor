import React, { useMemo } from "react";
import { motion } from "motion/react";
import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import PatternInsights from "../behaviors/PatternInsights";
import { HardMomentGuides, HardMomentLastTimeCard } from "../behaviors/HardMomentsV10";
import { heldRowsSince, scriptCard } from "../behaviors/hardMomentLastTime";
import { availableHardMomentCards, matchToRecentBehaviors } from "../../content/selectCards";
import { locText, recentBehaviorTypes } from "../../content/hardMomentSurface";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { parentWritten } from "../../lib/kept/parentWritten";
import { ContentActionBar } from "../ui/ContentActionBar";
import { fmtDay, fmtDayMonthLongV10, fmtDayShort } from "../../lib/formatDate";
import { useShellRowEnd } from "../../lib/shellSlots";
import { patternEchoFor } from "../../lib/patternEcho";
import { UrgentSupport } from "../safety/UrgentSupport";
import KindSwitch from "../moments/v10/KindSwitch";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import HourDial from "../moments/v10/HourDial";
import ChildStrip from "../companion/portrait/ChildStrip";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { behaviorTypeLabel, isIncidentType } from "../../content/behaviorTaxonomy";
import "../behaviors/hardPage.css";
import { MOMENTS_V10_COPY } from "../moments/momentsV10Copy";
import { ReceiptNoteLine, undoThen, useReceiptNote } from "../ui/Receipt";

const DAY = 86_400_000;

export default function BehaviorsTab() {
  const {
    handleAnalyzeBehaviors, isAnalyzingBehavior, behaviorLogs, behaviorAnalysis,
    behaviorAnalysisRecord, keepBehaviorInsight, unkeepBehaviorInsight, seedCoach, setActiveTab,
    childProfile, openCaptureSheet, openHardMomentNow, actionLoop,
    requestJournalFilter, lastSavedBehavior, dismissBehaviorEcho, escalatedSurface,
  } = useArbor();
  const { t, uiLang, aiLang } = useLanguage();
  const composition = useComposition();
  const v = MOMENTS_V10_COPY[uiLang === "he" ? "he" : "en"];
  const locale = uiLang === "he" ? "he-IL" : "en-GB";
  // The picked entry lives in the address (`?entry=`), so Back returns to it.
  const selectedId = useHashQuery().get("entry");
  // v10.3: the hard moments the parent logged (an incident type, never the neutral "Moment"), newest first.
  const hardLogs = useMemo(() => [...behaviorLogs].filter((l) => isIncidentType(l.behaviorType))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()), [behaviorLogs]);
  const behFirst = (childProfile.name || "").split(" ")[0];
  // B-STATUS-01: "Keep this" answers under the bar it was tapped on, with Undo.
  const keptReceipt = useReceiptNote();
  const answerKept = (id: string | null) => {
    if (!id) return;
    keptReceipt.show({
      text: t("beh.analysis.kept", { name: behFirst }),
      undo: { label: t("elev.keep.undo"), testId: "beh-kept-undo", onUndo: undoThen(() => unkeepBehaviorInsight(id), keptReceipt.clear) },
    });
  };
  // N-Hard-D: the pill row ends with the day and "since you started on <the first hard moment logged>"; nothing logged, no suffix.
  const firstLogged = hardLogs.length ? hardLogs[hardLogs.length - 1].timestamp : null;
  useShellRowEnd(firstLogged ? { suffix: v.hard.sinceStarted(fmtDayMonthLongV10(firstLogged, uiLang)) } : null);
  const analysisWhy = t("beh.analysis.why", {
    n: behaviorAnalysisRecord?.inputs?.logCount ?? behaviorLogs.length,
    date: fmtDay(behaviorAnalysisRecord?.createdAt ?? Date.now(), uiLang),
  });
  // The shared capture sheet owns saving. Echo only its last newly committed
  // row for this child; edits never arm it, and Undo/deletion removes it.
  const echoLog = lastSavedBehavior?.childId === childProfile.id
    ? behaviorLogs.find((log) => log.id === lastSavedBehavior.id) : undefined;
  const patternEcho = useMemo(
    () => patternEchoFor(behaviorLogs, echoLog?.behaviorType ?? null, new Date().toISOString().slice(0, 10)),
    [behaviorLogs, echoLog],
  );
  const types = useMemo(() => Array.from(new Set(behaviorLogs.map((l) => l.behaviorType))), [behaviorLogs]);
  const heroStats = useMemo(() => {
    const now = Date.now();
    const last7 = behaviorLogs.filter((l) => now - new Date(l.timestamp).getTime() < 7 * DAY);
    const resolvedWeek = last7.filter((l) => l.resolved).length;
    const contexts = new Set(last7.map((l) => l.context).filter(Boolean)).size;
    return {
      events: last7.length,
      contexts,
      // B-ASKJB-22 (was RUN-08's ratio): the resolved stat is the plain count
      // of moments that settled this week — never "{n}/{total}", which reads
      // as a grade on the child's week. Zero stays 0, so the teach line fires.
      resolved: resolvedWeek,
    };
  }, [behaviorLogs]);
  const hasWeek = heroStats.events > 0;

  // Critic r2 (behaviors design P1 G2 / B-ASKJB-NEW-2f): the shelf's lead guide
  // — the same deterministic match HardMomentsSection rests on (the parent's
  // own logged types against the guide concerns; catalogue order otherwise).
  const guideLead = useMemo(() => {
    const now = new Date();
    const locale = uiLang === "he" ? "he" : "en";
    const ageMonths = ageMonthsFromProfile(childProfile, now);
    const cards = availableHardMomentCards({ now, ageMonths, locale });
    const matched = matchToRecentBehaviors(recentBehaviorTypes(behaviorLogs || [], now), cards, now, ageMonths, locale);
    const top = (matched.length ? matched : cards)[0];
    return { any: cards.length > 0, title: top ? locText(top.title, locale) : "" };
  }, [childProfile, uiLang, behaviorLogs]);

  // One warm line in the capture card: the parent's own last words (never
  // generated; first 70 characters; the date is the fact), else — on day 0 —
  // the child's top matched guide by name. No count, no verdict, no colour on
  // a hard moment beyond the page's one peach accent.
  // P1-NEXTLEVEL critic r2 (one warm moment per screen): while the hard-moment
  // section leads with a held "Last time, this helped" row (peach + editorial
  // serif), the capture card's last-words line is quiet body text.
  // B-DATA-16: a hard moment logged with a guide's words leads that section too.
  const heldRowShown = heldRowsSince(actionLoop ?? [], 0).length > 0 || behaviorLogs.some((l) => !!scriptCard(l.coRegulationScript));
  const warmLine = useMemo((): { kind: "quote"; words: string; day: string } | { kind: "guide"; guide: string } | null => {
    // "Last time you wrote" quotes only a row the parent wrote: never a
    // conversation proposal, an Arbor draft or a co-parent's note
    // (kept/parentWritten, the provenance rule every quote reader shares).
    const latest = [...behaviorLogs]
      .filter((l) => (l.trigger || "").trim() && parentWritten(l))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
    if (latest) {
      const words = latest.trigger.trim();
      return { kind: "quote", words: words.length > 70 ? `${words.slice(0, 70).trimEnd()}…` : words, day: fmtDayShort(latest.timestamp, uiLang) };
    }
    return guideLead.title ? { kind: "guide", guide: guideLead.title } : null;
  }, [behaviorLogs, guideLead.title, uiLang]);

  // Per-type 30-day FLAT COUNT (Wave-3 clinical subtraction, 2026-06-26).
  // Replaces the prior 30-day intensity-over-time sparkline series — a behavior-
  // intensity trend per type on a child metric = verdict-shaped (same firewall
  // class as TrendsChart). The replacement is a flat parent-log count per type
  // in the window; no time axis, no avg, no line, no verdict.
  const typeCounts30d = useMemo(() => {
    const now = Date.now();
    return types.map((type) => ({
      type,
      count: behaviorLogs.filter(
        (l) => l.behaviorType === type && now - new Date(l.timestamp).getTime() < 30 * DAY,
      ).length,
    }));
  }, [behaviorLogs, types]);

  // Painted home (28 Dec 2026): #/behaviors is Moments with the kind Hard
  // moments selected — the strip, the kinds, the one way to log, then the
  // newest entries in the parent's words, the last time something helped and
  // the closest guides; beside them the hour, what helped in your own log and
  // the patterns. B-ASKJB-23: capture, guides and patterns only; Journal owns
  // the complete record.
  const hc = v.hard;
  const settledAll = hardLogs.length > 0 && hardLogs.every((l) => l.resolved);
  const settledCount = hardLogs.filter((l) => l.resolved).length;
  const timeOf = (iso: string) => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  const dayOf = (iso: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
  const entries = hardLogs.slice(0, 3);
  const selectedLog = entries.find((l) => l.id === selectedId) ?? entries[0] ?? null;
  const entryName = (l: (typeof hardLogs)[number]) => (parentWritten(l) && (l.trigger || "").trim()) || behaviorTypeLabel(l.behaviorType, t);
  const dialMarks = hardLogs.slice(0, 24).map((l) => { const d = new Date(l.timestamp); return { id: l.id, hour: d.getHours(), minute: d.getMinutes() }; });
  const capture = (
    /* v10.1: the dock owns voice, photo and "A hard moment?" (the same
       handlers and the same guide gate, launcher-hard-moment); N-Hard V77:
       the page keeps one way to log. */
    <section data-module="behaviors-capture" data-primary-move="log-behavior" className="hd-capture" aria-label={t("beh.captureTitle")}>
      <button type="button" data-testid="behaviors-log-hard" onClick={() => openCaptureSheet({ mode: "text" })} className="hd-btn on touch-target">
        <Icon name="favorite" size={20} />{v.logHard}
      </button>
    </section>
  );
  const settledLine = settledAll ? hc.allSettled : settledCount > 0 ? hc.someSettled(settledCount) : "";
  const entriesCard = entries.length > 0 ? (
    <section className="hd-card" aria-labelledby="hd-entries">
      <h2 id="hd-entries">{hardLogs.length} {hc.figureUnit(hardLogs.length)}</h2>
      {settledLine && <p className="hd-quiet">{settledLine}</p>}
      <div className="hd-rows" role="group" aria-label={hc.entriesLabel}>
        {entries.map((l) => (
          <button key={l.id} type="button" className="hd-entry" aria-pressed={selectedLog?.id === l.id} onClick={() => goToRoute("behaviors", { entry: l.id })}>
            <span className="hd-words" dir="auto">{entryName(l)}</span>
            <span className="hd-quiet"><bdi>{dayOf(l.timestamp)}</bdi>{" · "}<bdi>{timeOf(l.timestamp)}</bdi>{l.resolved && <>{" · "}{hc.settled}</>}</span>
          </button>
        ))}
      </div>
      <p className="hd-quiet">{hardLogs.length < 5 ? hc.capFew : hc.cap}</p>
    </section>
  ) : (
    /* N-Hard V77: with no hard moment logged the page asks the question; once there is one, the entries and the last-time card carry it. */
    <section className="hd-card">
      <h2 data-testid="behaviors-capture-label" className="hd-question">
        {t("beh.capture.label", { name: behFirst })}
      </h2>
      {hasWeek && (
        <p className="hd-quiet">
          <span data-testid="behaviors-week-line">
            {t(heroStats.events === 1 ? "elev.beh.week.one" : "elev.beh.week", { n: heroStats.events })}
            {heroStats.resolved > 0 && <>{" · "}{t("elev.beh.week.settled", { n: heroStats.resolved })}</>}
          </span>
        </p>
      )}
      {warmLine && (
        /* NEXTLEVEL critic r1 (Law 8): the paragraph keeps the PAGE
           direction; only the parent's words (with their quote marks) are
           an auto-direction island and the day is its own island — an
           English quote on a Hebrew page no longer flips its marks. */
        <p data-testid="behaviors-warm-line" data-warm={warmLine.kind} data-quiet={heldRowShown ? "true" : undefined} dir={uiLang === "he" ? "rtl" : "ltr"} className={heldRowShown ? "hd-quiet" : "hd-warm"}>
          {warmLine.kind === "quote"
            ? <>{t("beh.warm.quoteLead")}{" "}<bdi dir="auto">{uiLang === "he" ? "„" : "“"}{warmLine.words}{"”"}</bdi>{" · "}<bdi>{warmLine.day}</bdi></>
            : t("beh.warm.guide", { guide: warmLine.guide, name: behFirst })}
        </p>
      )}
      <p className="hd-quiet">{hc.noEntries}</p>
    </section>
  );
  const echoCard = patternEcho && (
    /* Arbor's draft step (N-Hard "Arbor draft · you decide"): a count of
       the parent's own logs and one step for the plans page; never a verdict. */
    <section data-testid="behaviors-pattern-echo" className="hd-card" role="status">
      <span className="hd-quiet">{t("coach.report.draftLabel")}</span>
      <h2 dir="auto">
        {t("elev.closeloop.echo.title", { type: behaviorTypeLabel(patternEcho.type, t), n: patternEcho.count, days: patternEcho.windowDays })}
      </h2>
      <p>{t("elev.closeloop.echo.body")}</p>
      <div className="hd-acts">
        <button type="button" onClick={() => { dismissBehaviorEcho(echoLog?.id ?? ""); setActiveTab("plans"); }} className="hd-btn touch-target">
          {t("elev.closeloop.echo.cta")}<Icon name="arrow_forward" size={18} className="rtl:-scale-x-100" />
        </button>
        <button type="button" onClick={() => dismissBehaviorEcho(echoLog?.id ?? "")} className="hd-link touch-target">
          {t("elev.closeloop.echo.dismiss")}
        </button>
      </div>
    </section>
  );
  const hourCard = dialMarks.length > 0 && (
    <section className="hd-card hd-hour" aria-labelledby="hd-hour">
      <h2 id="hd-hour">{hc.stage}</h2>
      <HourDial marks={dialMarks} selected={selectedLog?.id} center={hc.dialCenter} label={hc.dialLabel(dialMarks.map((m) => `${String(m.hour).padStart(2, "0")}:${String(m.minute).padStart(2, "0")}`).join(", "))} size={248} />
      {selectedLog && <p className="hd-quiet">{hc.selected(`${dayOf(selectedLog.timestamp)} · ${timeOf(selectedLog.timestamp)}`)}</p>}
    </section>
  );
  const findPattern = (
    <div className="hd-acts">
      <button type="button" onClick={handleAnalyzeBehaviors} disabled={isAnalyzingBehavior} data-testid="behaviors-find-pattern" className="hd-btn touch-target">
        {isAnalyzingBehavior ? (<><Icon name="progress_activity" size={18} className="animate-spin" /> {t("beh.synthesizing")}</>) : t("beh.analyze")}
      </button>
      <button type="button" data-testid="behaviors-day-glance" onClick={() => setActiveTab("day-windows")} className="hd-link touch-target">
        {hc.dayAtAGlance}<Icon name="chevron_right" size={20} className="rtl:-scale-x-100" />
      </button>
    </div>
  );
  // N-Hard V77: the detected patterns read as one line and their two moves.
  const patternsHead = behaviorLogs.length > 0
    ? <PatternInsights logs={behaviorLogs} compact actions={findPattern} />
    : <div className="hd-card">{findPattern}</div>;
  const helped = heldRowsSince(actionLoop ?? [], 0).slice(0, 4);
  const helpedCard = (
    <section className="hd-card" aria-labelledby="hd-helped">
      <h2 id="hd-helped">{hc.helped}</h2>
      {helped.length > 0 ? (
        <ul className="hd-list">
          {helped.map((r) => <li key={r.id} dir="auto">{r.recommendation}</li>)}
        </ul>
      ) : <p className="hd-quiet">{hc.helpedNone}</p>}
      {helped.length > 0 && <p className="hd-quiet">{hc.helpedKey}</p>}
    </section>
  );
  const patterns = (
    <section data-module="behaviors-patterns" className="hd-patterns" aria-label={t("beh.analyze")}>
      {patternsHead}
      {(escalatedSurface === "behaviors" || behaviorAnalysis) && (
        <div className="hd-card">
            {/* B-ASKJB-49: the crisis screen answered 409: the shared crisis
                card (helplines in the request's language) in the result's place. */}
            {escalatedSurface === "behaviors" && (
              <UrgentSupport testId="behaviors-urgent-support" requestLang={aiLang} lead={t("elev.safety.paused")} onSafety={() => setActiveTab("safety")}
                className="min-w-0 rounded-xl border border-[var(--arbor-rule-strong)] bg-[var(--arbor-paper-deep)] px-3 py-2 t-sm leading-relaxed text-[var(--arbor-ink)]" />
            )}
            {behaviorAnalysis && escalatedSurface !== "behaviors" && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="hd-found">
                <h2>{t("beh.patternShows")}</h2>
                {/* W0.4: the "Parent Response Evaluation" (effectivenessRating) card was
                    removed — the app never grades the parent's responses. */}
                <div><h3>{t("beh.devRec")}</h3><p>{behaviorAnalysis.actionPlanSuggestion}</p></div>
                <div className="hd-insights">
                  <h3>{t("beh.expertInsights")}</h3>
                  <div>
                    {behaviorAnalysis.expertInsights.map((ins, i) => (
                      <div key={i} className="hd-insight">
                        <span className="hd-quiet">{ins.scholarLens || t("beh.theoryFallback")}</span>
                        <strong>{ins.heading}</strong>
                        <p>{ins.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
                {/* TJB-04 (law #4): every model output carries a visible why /
                    provenance line chained to the Trust Center, and ONE tap keeps
                    the suggestion into the child's record (insights subcollection).
                    The shared ContentActionBar owns the slot: why-line + TrustLink
                    surface "behavior-analysis", "Keep this" as the canonical save
                    verb, and the existing Ask-Arbor hand-off as an extra. */}
                <div>
                  <ContentActionBar
                    surface="behavior-analysis"
                    why={analysisWhy}
                    trustLink
                    variant="bar"
                    actions={[
                      { verb: "save", label: t("beh.analysis.keep"), icon: "bookmark_add", onClick: () => answerKept(keepBehaviorInsight(behaviorAnalysis.actionPlanSuggestion)) },
                    ]}
                    extras={[
                      {
                        id: "coach",
                        label: t("beh.analyzeCoachCta"),
                        icon: "auto_awesome",
                        fill: 1,
                        onClick: () => {
                          seedCoach({ prompt: `${t("beh.analyzeCoachPrompt", { name: behFirst })}\n\n${behaviorAnalysis.actionPlanSuggestion}`, source: "behavior-analysis" });
                        },
                      },
                    ]}
                  />
                  <ReceiptNoteLine note={keptReceipt.note} testId="beh-kept-receipt" size="sm" className="mt-2" />
                </div>
              </motion.div>
            )}

        </div>
      )}
          {typeCounts30d.length > 0 && (
            <details className="hd-card hd-counts">
              <summary className="touch-target">{t("beh.countLabel")}<Icon name="expand_more" size={20} /></summary>
              <dl>
                {typeCounts30d.map(({ type, count }) => (
                  <div key={type}><dt>{behaviorTypeLabel(type, t)}</dt><dd>{t("beh.countEntry", { count })}</dd></div>
                ))}
              </dl>
            </details>
          )}
      <button type="button" data-testid="behaviors-journal-link" className="hd-door touch-target" onClick={() => { requestJournalFilter("hard"); setActiveTab("journal"); }}>
        <span>{t("beh.journal.hardMoments")}</span><Icon name="chevron_right" size={20} className="rtl:-scale-x-100" />
      </button>
    </section>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="w-full min-w-0">
      <DsRoot composition={composition} className="ds-hard" dir={uiLang === "he" ? "rtl" : "ltr"} data-testid="behaviors-v10">
        <ChildStrip title={hc.title} className="long" />
        <div className="hd-page">
          <div className="hd-main">
            <div className="hd-head">
              <KindSwitch kind="hard" />
              <p className="hd-lede">{hc.sub}</p>
              {capture}
            </div>
            {entriesCard}
            <HardMomentLastTimeCard />
            {echoCard}
            <div data-module="behaviors-hard-moments" className="min-w-0"><HardMomentGuides /></div>
          </div>
          <aside className="hd-side">{hourCard}{helpedCard}{patterns}</aside>
        </div>
      </DsRoot>
    </motion.div>
  );
}
