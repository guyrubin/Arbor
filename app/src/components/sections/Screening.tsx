import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { useToast } from "../../context/ToastContext";
import { ReceiptNoteLine, undoThen, useReceiptNote } from "../ui/Receipt";
import { TrustSafetyBar } from "../ui/kit";
import ChildStrip from "../companion/portrait/ChildStrip";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import "./screening.css";
import { AGE_BANDS, bandForAgeMonths, scoreScreening, type ScreenAnswer, type ScreeningResult } from "../../lib/screening";
import { domainLabel } from "../../lib/domains/registry";
import { comparisonAgeMonths, correctedAge } from "../../lib/milestoneData";
import { ageLabel } from "../../lib/childAge";
import { computeRecheckDueAt, isRecheckDue } from "../../lib/screeningRecheck";
import { buildMonitoringReportDoc, type DomainSignal } from "../../lib/monitoring";
import { useMonitoring } from "../../hooks/useMonitoring";
import { openPrintableReport } from "../../lib/reportExport";
import { en as screenCalmEn, he as screenCalmHe } from "../../lib/i18nElevation/screeningcalm";
import { fmtDay } from "../../lib/formatDate";
// GP-11 / GP-34 — answers survive a refresh; an uncertain answer becomes
// something the parent can actually watch for this week.
import { clearScreeningDraft, readScreeningDraft, writeScreeningDraft } from "../../lib/screeningDraft";
import { watchOffersForScreening, writeWatchFocus } from "../../lib/screeningWatch";
import { tGCare } from "../../lib/growthCareText";
import { ageMonthsOf, ageYearsOf } from "../../lib/age/forChild";

/** W0.3 — module-local string resolution for the calm-result reframe.
 *  i18nElevation/index.ts registration is that file's own recipe (one line per
 *  module, owned separately); resolving directly here keeps this workstream
 *  inside the files it owns while mirroring i18n.ts {var} interpolation. */
function tCalm(uiLang: string, key: string, vars?: Record<string, string | number>): string {
  let s = (uiLang === "he" ? screenCalmHe[key] : undefined) ?? screenCalmEn[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

type SavedScreening = ScreeningResult & { id: string; recheckDueAt?: string };

// UND-1 — answer labels resolve through i18n ("screen.answer.<key>").
const ANSWERS: ScreenAnswer[] = ["yes", "sometimes", "not_yet"];

/* B-OCCL-03 (6 Oct): the route's ONE data-primary-move literal, spread on the
   control that performs the move — "Start the check" on the intro, "See the
   result" on the questions — never on the module wrapper (353 px at 375 EN,
   it ran under the capture dock). The page renders ScreeningFlow `stamped`;
   the inline sheet (ScreeningSheet) does not, so its host route keeps its own.
   The spread is this static const or undefined — whiteLabelContrast resolves
   it as a data attribute and can still prove the button's fill. */
const CHECK_STAMP = { "data-primary-move": "complete-check" } as const;

/** Child Intelligence › Development Check — non-diagnostic, age-banded screener
 *  that surfaces "worth a professional conversation" areas and routes to care. */
export default function Screening() {
  const { childProfile, behaviorLogs, milestones } = useArbor();
  const { toast } = useToast();
  const { t, uiLang } = useLanguage();
  const composition = useComposition();
  const first = childProfile.name.split(" ")[0];

  // Passive developmental-monitoring layer (Mission M8): derived from the child's
  // own milestones + behavior logs, surfaced as calm, non-diagnostic watch notes.
  // The ONE shared derivation (hooks/useMonitoring) — this surface previously
  // passed the coarse ageYearsOf(childProfile) while the noticed card and the bell fed a
  // months-precise age, so the same child could get different watch answers.
  const monitoring = useMonitoring();

  const exportMonitoring = () => {
    // The builder is clinician-ceiling-bound (IA W4.5) and fail-closed: a
    // blocked doc exports NOTHING.
    try {
      // GP-01: the printable carries the months-precise label ("7 months"),
      // never the legacy whole-years number ("age 0"). English on purpose —
      // the doc is the clinician-facing export.
      const doc = buildMonitoringReportDoc(monitoring, childProfile.name, ageLabel(childProfile));
      openPrintableReport(doc, childProfile.name);
      toast(t("screen.monitor.exportOpen"), "info");
    } catch {
      toast(t("screen.monitor.exportBlocked"), "error");
    }
  };

  // UND-1 — the parent-facing watch note renders through i18n templates built
  // from the signal's structured facts (counts + domain), mirroring
  // monitoring.ts buildNote(). monitoring.ts itself stays a pure EN-source
  // module feeding the clinician printable. Counts only — never a verdict.
  const watchNote = (d: DomainSignal): string => {
    const area = domainLabel("screen", d.domain, t).toLowerCase();
    const parts: string[] = [];
    if (d.reasons.includes("milestone_overdue")) {
      parts.push(
        d.overdueMilestones.length === 1
          ? t("screen.monitor.note.milestone.one", { area, name: first })
          : t("screen.monitor.note.milestone.many", { n: d.overdueMilestones.length, area, name: first }),
      );
    }
    if (d.reasons.includes("behavior_pattern")) {
      parts.push(t("screen.monitor.note.pattern", { n: d.patternMoments, area }));
    }
    parts.push(t("screen.monitor.note.close"));
    return parts.join(" ");
  };

  // Painted home (28 Dec 2026): the check is the wide column; what the notes
  // are showing sits beside it on a desk and under it on a phone. One tree.
  // Item 11 (IA-02): the surface contract reaches the DOM. `data-module` marks
  // a top-level sibling module (what moduleBudget counts); `data-primary-move`
  // marks the ONE control that performs the move surfaceContract.ts declares
  // for this route — B-OCCL-03: the flow's start / submit button (ScreeningFlow
  // stamped), not this wrapper. B-GROWTH-18: the check comes FIRST; the
  // monitoring card is the second module.
  const checkModule = (
    <div className="ck-flow">
      <div data-module="screening-check" style={{ display: "contents" }}>
        <ScreeningFlow stamped />
      </div>
      {/* B-OCCL-03: the non-diagnostic note sits UNDER the check. The intro
          still says "no score and no labels" and the basis line still says
          "Non-diagnostic". */}
      <div className="ck-trust"><TrustSafetyBar note={t("screen.trustNote")} /></div>
    </div>
  );
  const monitoringModule = (
    <div className="ck-notes" id="check-notes">
      {/* Passive developmental-monitoring layer — surveillance, never a test or diagnosis. */}
      <div data-module="screening-monitoring" style={{ display: "contents" }}>
      {/* W0.3 clinical firewall — ONE card tone regardless of outcome. */}
      <section className="ck-card" aria-labelledby="check-notes-title">
        <h2 id="check-notes-title">{t("monitor.title")}</h2>
        <p>
          {t("monitor.sub")}
        </p>
        {monitoring.elevated ? (
          <div className="ck-watch">
            <p className="ck-strong">
              {monitoring.watchAreas.length === 1
                ? t("screen.monitor.headline.one")
                : t("screen.monitor.headline.many", { n: monitoring.watchAreas.length })}.
            </p>
            {/* W0.3 — neutral rows: no wash, no warning mark. */}
            {monitoring.watchAreas.map((d) => (
              <div key={d.domain} className="ck-row">
                <h3>{domainLabel("screen", d.domain, t)}</h3>
                <p>{watchNote(d)}</p>
              </div>
            ))}
          </div>
        ) : (
          // B-CAREPRO-45: what the card does, never a reassurance ("Nothing stands out").
          <p data-testid="monitor-none" className="ck-quiet">
            {tCalm(uiLang, "elev.screencalm.monitor.none")}
          </p>
        )}
        {monitoring.elevated && (
          <button type="button" onClick={exportMonitoring} className="ck-btn min-h-11">
            <Icon name="description" size={20} /> {t("monitor.export")}
          </button>
        )}
      </section>
      </div>
    </div>
  );

  return (
    <DsRoot composition={composition} className="ds-check" dir={uiLang === "he" ? "rtl" : "ltr"}>
      <ChildStrip title={t("sec.screen.title")} titleId="check-title" />
      <div className="ck-page">
        <section className="ck-main" id="check-run" aria-labelledby="check-title">
          <p className="ck-lede">{t("sec.screen.sub", { name: first })}</p>
          {checkModule}
        </section>
        <aside className="ck-side">{monitoringModule}</aside>
      </div>
    </DsRoot>
  );
}

/** B-GROWTH-17 — the Consult reason box's prefill after an elevated check: the
 *  areas worth a conversation, named in the PAGE language via the domain registry.
 *  Pure so the wording and the area list are testable without a tap. */
export function visitPrefillReason(
  watchAreas: readonly { domain: string }[],
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const areas = watchAreas.map((d) => domainLabel("screen", d.domain, t)).join(", ");
  return t("screen.handoff.reason", { areas });
}

/** The screener phase machine (intro → questions → result), extracted so it can
 *  run as a full page OR inside an inline sheet (b2 My Child story spine). The
 *  optional `onClose` lets the sheet dismiss itself before routing to Care. */
export function ScreeningFlow({ onClose, stamped = false }: {
  onClose?: () => void;
  /** B-OCCL-03: the page's primary-move stamp (CHECK_STAMP) goes on the start
   *  / submit button only; the sheet leaves it off. */
  stamped?: boolean;
}) {
  const { childProfile, milestones, setActiveTab, requestConsultPrefill } = useArbor();
  const recheckReceipt = useReceiptNote();
  const { t, uiLang } = useLanguage();
  const first = childProfile.name.split(" ")[0];

  // UND-5 — months-precise, corrected-age band selection: the SAME corrected
  // comparison age the Milestones map uses (B0 spine + AAP preterm correction),
  // so a preemie is never screened against the uncorrected band one click away
  // from the corrected milestone view. Term children: comparisonAgeMonths is
  // the chronological months, so band selection is unchanged.
  const chronoMonths = ageMonthsOf(childProfile);
  const gestationalWeeks = childProfile.preterm?.gestationalWeeks;
  const corrected = correctedAge(chronoMonths, gestationalWeeks);
  const comparisonMonths = comparisonAgeMonths(chronoMonths, gestationalWeeks);
  const band = useMemo(() => bandForAgeMonths(comparisonMonths), [comparisonMonths]);

  const col = useChildCollection<SavedScreening>(childProfile.id, "screenings");
  const last = useMemo(
    () => [...col.items].sort((a, b) => (a.answeredAt < b.answeredAt ? 1 : -1))[0],
    [col.items]
  );

  // GP-11 — the questions phase is restored from sessionStorage on mount, so a
  // phone call mid-check no longer costs the parent every answer. Keyed by
  // child + band; unknown ids and values are dropped on read. A restored draft
  // also lands the parent back ON the questions — showing the intro again,
  // silently pre-filled, would read as if the answers were lost.
  const itemIds = useMemo(() => band.items.map((it) => it.id), [band]);
  const initialDraft = useMemo(
    () => readScreeningDraft(childProfile.id, band.id, itemIds) ?? {},
    // Read ONCE per mount; later reads go through the child/band effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [phase, setPhase] = useState<"intro" | "questions" | "result">(
    Object.keys(initialDraft).length > 0 ? "questions" : "intro",
  );
  const [answers, setAnswers] = useState<Record<string, ScreenAnswer>>(initialDraft);
  const [restored, setRestored] = useState(Object.keys(initialDraft).length > 0);
  const [result, setResult] = useState<ScreeningResult | null>(null);
  // GP-34 — the milestone the parent chose to watch for after this check.
  const [watchingId, setWatchingId] = useState<string | null>(null);

  // Which child+band the CURRENT `answers` belong to. It is state, not a ref,
  // so it is set in the same batch as `answers` and the two can never disagree.
  //
  // Without it these two effects leaked answers ACROSS SIBLINGS: passive effects
  // run in declaration order, so on a child switch the persist effect fired in a
  // render where `childProfile.id` was already the NEW child while `answers` was
  // still the previous child's — writing sibling A's answers under sibling B's
  // key. Same-band siblings (twins, or two children in one age band) then had
  // the item ids match, nothing filtered, and B's Development Check opened
  // pre-filled with A's answers, labelled as B's and submittable as B's record.
  const [answersFor, setAnswersFor] = useState(`${childProfile.id}|${band.id}`);

  useEffect(() => {
    const draft = readScreeningDraft(childProfile.id, band.id, itemIds);
    setAnswers(draft ?? {});
    setAnswersFor(`${childProfile.id}|${band.id}`);
    setRestored(Object.keys(draft ?? {}).length > 0);
    // A switch also has to drop the previous child's in-flight screen: an open
    // result, the record it was written onto, and any watch choice.
    setPhase("intro");
    setResult(null);
    setActiveId(null);
    setWatchingId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childProfile.id, band.id]);

  useEffect(() => {
    // Stale answers (still the previous child's) are never persisted.
    if (answersFor !== `${childProfile.id}|${band.id}`) return;
    writeScreeningDraft(childProfile.id, band.id, answers);
  }, [childProfile.id, band.id, answers, answersFor]);
  // Id of the saved screening record the result screen is showing — the
  // re-check reminder is written onto THIS record (UND-2: no fake done-state).
  const [activeId, setActiveId] = useState<string | null>(null);

  const allAnswered = band.items.every((it) => answers[it.id]);

  const submit = () => {
    const r = scoreScreening(band.items, answers);
    setResult(r);
    setPhase("result");
    const id = `screen-${Date.now()}`;
    setActiveId(id);
    void col.upsert({ ...r, id });
    // The answers are now a saved record; the draft has done its job.
    clearScreeningDraft(childProfile.id, band.id);
    setRestored(false);
  };

  // Live view of the active saved record (sandbox state / Firestore snapshot),
  // so the reminder button reflects a persisted — not merely toasted — due date.
  const activeSaved = useMemo(() => col.items.find((s) => s.id === activeId), [col.items, activeId]);
  const reminderDueAt = activeSaved?.recheckDueAt;

  // UND-2 — persist recheckDueAt (answeredAt + ~3 weeks) on the SAVED screening
  // record via the existing screenings upsert seam. No push channel is
  // registered here, so the toast claims only what happens: an in-app flag.
  const remind = () => {
    if (!activeId) return;
    const base = activeSaved ?? (result ? { ...result, id: activeId } : null);
    if (!base) return;
    void col.upsert({ ...base, recheckDueAt: computeRecheckDueAt(base.answeredAt) });
    // B-STATUS-01: the receipt line under the buttons, not a vanishing toast.
    // Critic r1: the reminder is reversible — Undo writes the record back as
    // it was (with no reminder, or the one it had).
    recheckReceipt.show({
      text: t("screen.recheck.toast"),
      undo: {
        label: t("elev.loop.notice.undo"),
        testId: "screen-recheck-undo",
        // B-STATUS-01: the line clears only once the write went through.
        onUndo: undoThen(() => col.upsert(base), recheckReceipt.clear),
      },
    });
  };

  const restart = () => {
    setAnswers({});
    setRestored(false);
    clearScreeningDraft(childProfile.id, band.id);
    setResult(null);
    setWatchingId(null);
    setPhase("questions");
  };

  // GP-34 — carry ONE uncertain answer forward as this week's thing to watch
  // for, and book the re-check in the same tap. The offers are derived from
  // the answers the parent just gave (never from a score): "sometimes"/"not
  // yet" items mapped to an open milestone in the SAME domain inside the
  // child's corrected age window.
  const watchOffers = useMemo(
    () => (result ? watchOffersForScreening(band.items, answers, milestones, comparisonMonths).slice(0, 3) : []),
    [result, band.items, answers, milestones, comparisonMonths],
  );
  // B-CAREPRO-45 — the answers the result screen lists (band order), and the
  // areas holding a "not yet" (the quiet Care line's prefill). Records saved
  // before the answers were kept show the saved line only.
  const savedAnswers = useMemo(() => {
    if (!result?.answers) return [] as { id: string; answer: ScreenAnswer; domain: string }[];
    const items = AGE_BANDS.find((b) => b.id === result.bandId)?.items ?? [];
    return items
      .filter((it) => result.answers?.[it.id])
      .map((it) => ({ id: it.id, answer: result.answers![it.id], domain: it.domain as string }));
  }, [result]);
  const notYetAreas = useMemo(
    () => [...new Set(savedAnswers.filter((a) => a.answer === "not_yet").map((a) => a.domain))].map((domain) => ({ domain })),
    [savedAnswers],
  );
  const chooseWatch = (milestoneId: string, screenItemId: string) => {
    writeWatchFocus(childProfile.id, { milestoneId, screenItemId, chosenAt: new Date().toISOString() });
    setWatchingId(milestoneId);
    if (!reminderDueAt) remind();
  };

  // B-GROWTH-17 — ONE action after an elevated result: Consult, with the reason
  // box pre-filled naming the areas. It used to offer an export MENU ("reports",
  // with a toast promising a handoff builder it did not open) and an EMPTY
  // professional directory ("find-pro"). From the sheet, close first then route.
  // B-CAREPRO-13: the areas land in the REASON box (not the note field).
  const prepareForVisit = (watchAreas: readonly { domain: string }[]) => {
    requestConsultPrefill({ reason: visitPrefillReason(watchAreas, t) });
    onClose?.();
    setActiveTab("consult");
  };

  return (
    <div className="ck-steps">
      {phase === "intro" && (
        <section className="ck-card">
          <h2>{t("screen.introTitle", { name: first, band: t(`screen.band.${band.id}`) })}</h2>
          <p>
            {t("screen.intro.body", { n: band.items.length })}
          </p>
          {/* B-OCCL-03: the move comes right after what it does — the basis
              line, the corrected-age note and the last check follow it. */}
          <button
            onClick={() => setPhase("questions")}
            {...(stamped ? CHECK_STAMP : undefined)}
            data-testid="screen-start"
            className="ck-btn on touch-target"
          >
            <Icon name="fact_check" size={20} /> {t("screen.start")}
          </button>
          <div data-testid="screen-basis" className="ck-quiet">
            {t("screen.intro.basis")}
          </div>
          {/* UND-5 — corrected-age treatment is visible, not silent: badge (same
              pattern as the Milestones map) + one observational intro sentence. */}
          {corrected.applied && (
            <div className="ck-row" data-testid="screen-corrected-intro">
              <span className="ck-strong">
                {t("ms.correctedBadge")} · {corrected.correctedMonths}m
              </span>
              <p>
                {t("screen.intro.corrected", { name: first, months: Math.round(corrected.correctedMonths) })}
              </p>
            </div>
          )}
          {last && (
            <div className="ck-row">
              <div className="ck-line">
                <span>
                  {t("screen.last.line", {
                    date: fmtDay(last.answeredAt, uiLang),
                    // B-CAREPRO-45: the last check is a saved set of answers,
                    // never a verdict line (no "no area to talk over").
                    status: tCalm(uiLang, "elev.screencalm.saved.last"),
                  })}
                </span>
                <button onClick={() => { setActiveId(last.id); setResult(last); setPhase("result"); }} className="ck-link touch-target">{t("screen.viewLast")}</button>
              </div>
              {/* UND-2 — the parent-requested re-check is a real, inspectable fact. */}
              {last.recheckDueAt && (
                <span
                  data-testid="screen-recheck-due"
                  className="ck-due"
                >
                  <Icon name="notifications" size={20} />
                  {isRecheckDue(last.recheckDueAt)
                    ? t("screen.recheck.dueNow")
                    : t("screen.recheck.dueOn", { date: fmtDay(last.recheckDueAt, uiLang) })}
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {phase === "questions" && (
        <div className="ck-card">
          {/* GP-11 — say that the answers came back; a silently pre-filled form
              reads as a bug. The escape hatch is right next to it. */}
          {restored && (
            <div
              data-testid="screen-draft-restored"
              className="ck-line"
            >
              <span>
                {tGCare(uiLang, "elev.gcare.screen.draft.restored")}
              </span>
              <button
                type="button"
                onClick={() => { setAnswers({}); setRestored(false); clearScreeningDraft(childProfile.id, band.id); }}
                className="ck-link touch-target"
              >
                {tGCare(uiLang, "elev.gcare.screen.draft.clear")}
              </button>
            </div>
          )}
          {band.items.map((it, idx) => (
            <div key={it.id} className="ck-q">
              <p id={`ck-${it.id}`}><span className="ck-n">{idx + 1}</span>{t(`screen.item.${it.id}`)}</p>
              <div className="ck-answers" role="group" aria-labelledby={`ck-${it.id}`}>
                    {ANSWERS.map((a) => {
                      const on = answers[it.id] === a;
                      return (
                        <button
                          key={a}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setAnswers((p) => ({ ...p, [it.id]: a }))}
                          // GP-12 — 44px. These chips were ~30px tall and are
                          // the surface's primary move on a 390px phone; a
                          // mis-tap between "Not sure" and "Not yet" changes
                          // what monitoring counts as an answer.
                          className="ck-pill min-h-11"
                        >
                          {t(`screen.answer.${a}`)}
                        </button>
                      );
                    })}
              </div>
            </div>
          ))}
          <div className="ck-line">
            <button onClick={() => setPhase("intro")} className="ck-link touch-target">{t("screen.cancel")}</button>
            <button
              onClick={submit}
              disabled={!allAnswered}
              {...(stamped ? CHECK_STAMP : undefined)}
              className="ck-btn on touch-target"
            >
              {t("screen.seeResult")} <Icon name="arrow_forward" size={20} className="rtl:-scale-x-100" />
            </button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {phase === "result" && result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="ck-steps">
            {/* B-CAREPRO-45 — the Development Check never reassures and never
                grades. Every result reads the same way: the answers are saved
                for the next check-up, listed as the parent gave them. When any
                answer is "not yet", one quiet line routes to Care. No headline
                count, no per-area marker, no "nothing stood out". */}
            <div data-testid="screen-saved" className="ck-card">
              <h2>
                {tCalm(uiLang, "elev.screencalm.saved.title")}
              </h2>
              {savedAnswers.length > 0 && (
                <>
                  <p className="ck-quiet">{tCalm(uiLang, "elev.screencalm.saved.listLabel")}</p>
                  <ul data-testid="screen-saved-answers" className="ck-list">
                    {savedAnswers.map(({ id, answer }) => (
                      <li key={id} className="ck-row ck-line">
                        <span>{t(`screen.item.${id}`)}</span>
                        <span className="ck-given">{t(`screen.answer.${answer}`)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {notYetAreas.length > 0 && (
                <p data-testid="screen-worth">
                  {tCalm(uiLang, "elev.screencalm.saved.worth")}{" "}
                  <button
                    type="button"
                    data-testid="screen-prepare-visit"
                    onClick={() => prepareForVisit(notYetAreas)}
                    className="ck-link touch-target"
                  >
                    {t("screen.next.summary")}
                  </button>
                </p>
              )}
            </div>

            {/* GP-34 — close the loop. Every "sometimes"/"not yet" answer that
                maps to an open milestone in the SAME domain and the child's own
                age window becomes one concrete thing to watch for this week.
                Choosing one writes the Development hub's focus and books the
                re-check in the same tap. Observational language only; the offer
                exists whether or not the check came back calm. */}
            {watchOffers.length > 0 && (
              <section className="ck-card">
                <h2>{tGCare(uiLang, "elev.gcare.screen.watch.title")}</h2>
                <p>
                  {tGCare(uiLang, "elev.gcare.screen.watch.body")}
                </p>
                <ul className="ck-list" data-testid="screen-watch-offers">
                  {watchOffers.map(({ item, milestone }) => {
                    const chosen = watchingId === milestone.id;
                    return (
                      <li key={item.id} className="ck-row ck-line">
                        <span>
                          <span className="ck-strong">{milestone.title}</span>
                          <span className="ck-quiet">{domainLabel("screen", item.domain, t)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => chooseWatch(milestone.id, item.id)}
                          disabled={chosen}
                          aria-pressed={chosen}
                          data-testid="screen-watch-cta"
                          className="ck-btn touch-target"
                        >
                          <Icon name={chosen ? "check" : "visibility"} size={20} />
                          {chosen
                            ? tGCare(uiLang, "elev.gcare.screen.watch.chosen")
                            : tGCare(uiLang, "elev.gcare.screen.watch.cta")}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Next steps */}
            <section className="ck-card">
              <h2>{t("screen.next.title")}</h2>
              <div className="ck-next">
                {/* GP-11 — every result has somewhere to go: today's play idea or
                    the record (B-CAREPRO-45: no longer behind a "calm" card). */}
                <span data-testid="screen-calm-next" style={{ display: "contents" }}>
                  <button
                    onClick={() => { onClose?.(); setActiveTab("daily-play"); }}
                    className="ck-btn touch-target"
                  >
                    <Icon name="toys" size={20} /> {tGCare(uiLang, "elev.gcare.screen.calm.play")}
                  </button>
                  <button
                    onClick={() => { onClose?.(); setActiveTab("milestones"); }}
                    className="ck-btn touch-target"
                  >
                    <Icon name="edit_note" size={20} /> {tGCare(uiLang, "elev.gcare.screen.calm.record")}
                  </button>
                </span>
                <button
                  onClick={remind}
                  disabled={!!reminderDueAt}
                  aria-pressed={!!reminderDueAt}
                  data-testid="screen-recheck-btn"
                  className="ck-btn touch-target"
                >
                  <Icon name={reminderDueAt ? "check" : "notifications"} size={20} />
                  {reminderDueAt
                    ? t("screen.recheck.dueOn", { date: fmtDay(reminderDueAt, uiLang) })
                    : t("screen.recheck.btn")}
                </button>
                <button onClick={restart} className="ck-link touch-target">
                  {t("screen.next.retake")}
                </button>
              </div>
              <ReceiptNoteLine note={recheckReceipt.note} testId="screen-recheck-receipt" className="mt-3" />
              <p>
                {t("screen.safetyNote")}
              </p>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
