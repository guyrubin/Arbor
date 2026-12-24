import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useObservationRecord } from "../../hooks/useObservationRecord";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import { useSheetHistory } from "../../hooks/useSheetHistory";
import { domainName, domainShortName, isDomainId, type DomainId } from "../../lib/domains/registry";
import { domainHue, domainInk, domainSoft } from "../../lib/domains/visuals";
import type { Observation, ObservationOrigin } from "../../lib/observations";
import { milestoneText } from "../../lib/milestoneData";
import { noticeMilestoneId, openNoticeDetail } from "../../lib/noticeNavigation";
import { NOTICE_DETAIL_COPY } from "../companion/noticeDetailCopy";
import { behaviorTypeLabel } from "../../content/behaviorTaxonomy";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { SheetBreadcrumb } from "../layout/Breadcrumb";
import { portraitDiscussionPrompt } from "../companion/portraitModel";
import { PORTRAIT_COPY } from "../companion/portraitCopy";
import { portraitEvidenceLines, reviewedPortraitDraft } from "../companion/portraitEvidence";
import { openFamilyTopicSheet } from "../companion/familyTopicEvents";
import { PLACE_LABEL_KEYS } from "../overview/CaptureWhereArea";
import { dayIdOf, dayStrip, inFilter, isKind, journalCounts, journalWeeks, parseJournalFilter, placeOf, recordSinceIso, type JournalFilter } from "./momentsModel";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { fmtDayMonthLongV10, fmtDayTimeV10, fmtDayV10 } from "../../lib/formatDate";
import { useShellRowEnd } from "../../lib/shellSlots";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { ageMonthsOf } from "../../lib/age/forChild";
import { comparisonAgeMonths } from "../../lib/milestoneData";
import { routeHash } from "../../lib/routes";
import KeptThingsPage from "../kept/KeptThingsPage";
import { useNoticePicks } from "../companion/NoticeNext";
import { useNowClock } from "../companion/useNowClock";
import MyChildPhone from "../companion/portrait/MyChildPhone";
import { fileOnRecord, placePattern, portraitLeaves } from "../companion/portrait/portraitRings";
import { portraitRingsCopy } from "../companion/portrait/portraitRingsCopy";
import WaitingQueue from "./WaitingQueue";
import ArborNoticed from "./ArborNoticed";
import { MOMENTS_V10_COPY } from "./momentsV10Copy";
import { journalCopy } from "./journalCopy";
import "./moments.css";
import "./mychild.css";
import "./journal.css";
import "../companion/portrait/portrait.css";

/**
 * F-CHILD-2 / AB-Child-D (design system 2030) — Moments (#/timeline): the
 * parent's kept record as ONE dated journal. Under the eyebrow "My child ·
 * your record since <date>" and the title "Moments, in your words": an ask
 * card (ask the moments in Talk, three suggestions, or keep a new one by
 * voice), the last two weeks by day (tap a day to see only its moments), the
 * area chips with their counts and Hard moments (?area= / ?kind=hard), then
 * the moments week by week on a date spine — each the parent's words as a
 * serif quote on its area's tint, with area · place · who and Details (the
 * evidence sheet: Discuss · Save question · Open the original).
 *
 * The rail: Waiting for you (the unfiled moments with Arbor's area guess and
 * Keep — the queue Portrait shares), Arbor noticed (where and when, never how
 * the child is doing) and the reassurance note. On a phone (AB-MyChild-Phone)
 * Moments opens as "<name>, week by week", with doors to the pattern and the
 * next-step screens, then the same journal.
 *
 * Counts only: no rates, no shares, no colour scale by value, no progress
 * shape. An area colour names the area, never a state; a hard moment carries
 * its rose dot and is never hidden. The route's stamps arrive as props from
 * TimelineTab, the leaf. ?kind=kept&reader=book still opens the year book.
 */

type DataAttrs = Record<string, string>;
const WEEKS_STEP = 6;

export default function MomentsBody({ primaryMoveProps, toolbarModule, viewModule, sectionModules }: {
  primaryMoveProps: DataAttrs;
  toolbarModule: DataAttrs;
  viewModule: DataAttrs;
  /** The rail's three sections (Waiting for you · Arbor noticed · the note and doors). */
  sectionModules: { kinds: DataAttrs; newest: DataAttrs; shelves: DataAttrs };
}) {
  const { childProfile, milestones, setActiveTab, seedCoach, openCaptureSheet, behaviorLogs } = useArbor();
  const { user } = useAuth();
  const { t, uiLang } = useLanguage();
  const he = uiLang === "he";
  const lang = he ? "he" : "en";
  const copy = PORTRAIT_COPY[he ? "he" : "en"];
  const noticeCopy = NOTICE_DETAIL_COPY[he ? "he" : "en"];
  const c = journalCopy(uiLang);
  const v = MOMENTS_V10_COPY[he ? "he" : "en"];
  const query = useHashQuery();
  const filter: JournalFilter = parseJournalFilter(query.get("area"), query.get("kind"));
  const area: DomainId | null = isDomainId(query.get("area")) ? (query.get("area") as DomainId) : null;
  // v10.1: Moments, kind Kept, the reader (the year book): #/timeline?kind=kept&reader=book[&year=YYYY].
  const reader = query.get("kind") === "kept" && query.get("reader") === "book";
  const openReader = (year?: string) => goToRoute("timeline", { kind: "kept", reader: "book", year });
  const firstName = (childProfile.name || "").trim().split(/\s+/)[0] || t("companion.together-view.your-child");
  const gender = childProfile.gender ?? null;
  const [day, setDay] = useState<string | null>(null);
  const [weeksShown, setWeeksShown] = useState(WEEKS_STEP);
  const [ask, setAsk] = useState("");
  const [selection, setSelection] = useState<{ childId: string; title: string; ids: string[]; domain?: DomainId } | null>(null);
  const [dismissedSource, setDismissedSource] = useState<string | null>(null);
  const [reviewSelection, setReviewSelection] = useState<{ childId: string; ids: string[] }>({ childId: childProfile.id, ids: [] });
  const [visible, setVisible] = useState(20);
  const compact = useCompactSurface();
  const composition = useComposition();
  const desk = composition === "desk";
  const Surface = compact ? Sheet : Modal;
  const now = useNowClock();
  useEffect(() => { setDay(null); setWeeksShown(WEEKS_STEP); }, [childProfile.id]);

  const record = useObservationRecord();
  // Moments shows the parent's kept record only: a child's own practice, a
  // screening's answers and a measurement never enter a card or a count.
  // S5C2-01: every entry filed by the Portrait's one filing (recordAreas), so a
  // chip, a row's area and the Portrait's wedge count the same things.
  const observations = useMemo(() => fileOnRecord(record.observations.filter(o => o.childId === childProfile.id), milestones), [record.observations, childProfile.id, milestones]);
  // N-Moments-D: the pill row ends with the Professional view link (the same view the rail's door opens).
  useShellRowEnd({ link: { label: t("elev.shelfJournal.flip"), onClick: () => goToRoute("journal", { view: "pro" }), testId: "moments-row-pro" } });
  const newestFirst = useMemo(() => [...observations].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), [observations]);
  const sourceScope = `${user?.uid ?? "signed-out"}:${childProfile.id}`;
  const sourceOwnerRef = useRef({ key: sourceScope, active: true });
  if (sourceOwnerRef.current.key !== sourceScope) {
    sourceOwnerRef.current.active = false;
    sourceOwnerRef.current = { key: sourceScope, active: true };
  }
  const sourceOwner = sourceOwnerRef.current;
  useEffect(() => { sourceOwner.active = true; return () => { sourceOwner.active = false; }; }, [sourceOwner]);
  const currentSource = useRef({ record, observations, milestones });
  currentSource.current = { record, observations, milestones };
  const logMap = useMemo(() => new Map((record.sources.behaviorLogs ?? []).map(log => [`behaviorLogs:${log.id}`, log])), [record.sources.behaviorLogs]);

  // The journal: one filter (area or hard), then an optional day from the strip.
  const counts = useMemo(() => journalCounts(observations), [observations]);
  const filtered = useMemo(() => newestFirst.filter(o => inFilter(o, filter)), [newestFirst, filter]);
  const strip = useMemo(() => dayStrip(filtered, now), [filtered, now]);
  const shown = useMemo(() => (day ? filtered.filter(o => dayIdOf(o.at) === day) : filtered), [filtered, day]);
  const weeks = useMemo(() => journalWeeks(shown), [shown]);
  const since = useMemo(() => recordSinceIso(observations), [observations]);
  const unfiledDates = useMemo(() => observations.filter(o => o.domains.length === 0).map(o => o.at), [observations]);

  // Phone (AB-MyChild-Phone): Moments opens as the record week by week.
  const leaves = useMemo(() => (desk ? null : portraitLeaves(record.observations.filter(o => o.childId === childProfile.id), milestones, record.sources.behaviorLogs ?? behaviorLogs ?? [], now)),
    // the clock only matters per day here
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [desk, record.observations, childProfile.id, milestones, record.sources.behaviorLogs, behaviorLogs, now.toDateString()]);
  // S5C1-04: the "Where things happen" door only when there is a place pattern to read.
  const hasPattern = useMemo(() => !!leaves && !!placePattern(leaves, record.sources.behaviorLogs ?? behaviorLogs ?? [], now), [leaves, record.sources.behaviorLogs, behaviorLogs, now]);
  const { picks } = useNoticePicks(childProfile.id, milestones, comparisonAgeMonths(ageMonthsOf(childProfile), childProfile.preterm?.gestationalWeeks));

  // ID-only deep links resolve against the current child's live reader. A
  // removed response cannot linger as an old source copied into route state.
  const requestedId = query.get("child") === childProfile.id ? query.get("observation") : null;
  const requestKey = requestedId ? `${childProfile.id}:${requestedId}` : null;
  const requestedObservation = requestedId && dismissedSource !== requestKey && record.confirmed && !record.error ? observations.find((o) => o.id === requestedId) : null;
  const selected = selection?.childId === childProfile.id ? selection : requestedObservation ? {
    childId: childProfile.id, title: noticeCopy.title, ids: [requestedObservation.id], domain: requestedObservation.domains[0],
  } : null;
  const reviewedIds = reviewSelection.childId === childProfile.id ? reviewSelection.ids : [];
  const selectedObservations = selected ? observations.filter(o => selected.ids.includes(o.id)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : [];
  const closeSelection = useSheetHistory(!!selected, () => { setSelection(null); if (requestKey) setDismissedSource(requestKey); });

  // A note's YYYY-MM-DD is the day the parent chose, not midnight UTC.
  // v10.3: the boards' day-first short day ("Sun 15 Nov"); a date-only value reads at noon.
  const dayOnly = (at: string) => /^\d{4}-\d{2}-\d{2}$/.test(at);
  // The boards' day (fmtDayV10: "Sun 15 Nov", the year only outside this year); with the clock when the record has one.
  const date = (at: string, withTime = false) => {
    const when = dayOnly(at) ? `${at}T12:00:00` : at;
    return withTime && !dayOnly(at) ? fmtDayTimeV10(when, uiLang) : fmtDayV10(when, uiLang);
  };
  const sourceLabel = (o: Observation) => ({
    parent_typed: t("companion.portrait.parentTyped"),
    parent_voice: t("companion.portrait.parentVoice"),
    ai_proposed_parent_confirmed: t("companion.portrait.confirmed"),
    kid_practice: t("companion.portrait.childPractice"),
    professional_entered: t("companion.portrait.professional"),
    document_extracted: t("companion.portrait.document"),
    unverified: t("companion.portrait.unverified"),
  }[o.source]);
  const title = (o: Observation): string => {
    const v = o.value;
    switch (v.type) {
      case "moment": { const log = logMap.get(o.id); return log?.trigger?.trim() || log?.notes?.trim() || behaviorTypeLabel(v.behaviorType, t); }
      case "milestone": { const found = milestones.find(item => item.id === v.milestoneId); return found ? milestoneText(found, "title", t, { gender: childProfile.gender ?? null }) : v.title; }
      case "keepsake": return v.note;
      case "word": return v.phrase;
      case "goal_note": return v.text;
      case "fact": return v.fact;
      case "play": return v.title;
      case "practice": return o.origin === "speechAttempts" ? copy.speech : o.origin === "mimicSessions" ? copy.mimic : o.origin === "adventureResults" ? copy.adventure : o.origin === "missionRecords" ? copy.mission : t("companion.portrait.practice");
      case "measurement": return t("companion.portrait.measurement");
      case "check": return t("companion.portrait.check");
    }
  };

  /** Only the parent's own words get quotation marks; a catalogue title or a fallback label ("A shared activity") reads plain. */
  const inTheirWords = (o: Observation): boolean => {
    const v = o.value;
    if (v.type === "moment") { const log = logMap.get(o.id); return !!(log?.trigger?.trim() || log?.notes?.trim()); }
    return v.type === "keepsake" || v.type === "word" || v.type === "goal_note" || v.type === "fact";
  };

  const select = (items: Observation[], heading: string, domain?: DomainId) => {
    setVisible(20);
    setReviewSelection({ childId: childProfile.id, ids: [] });
    setSelection({ childId: childProfile.id, title: heading, ids: items.map(o => o.id), domain });
  };
  const openMomentCard = (o: Observation) => {
    if (sourceOwnerRef.current !== sourceOwner || !sourceOwner.active) return;
    const milestoneId = noticeMilestoneId(o.origin, o.id);
    if (milestoneId && currentSource.current.milestones.some((m) => m.id === milestoneId)) {
      openNoticeDetail(childProfile.id, milestoneId);
      return;
    }
    select([o], date(o.at), o.domains[0]);
  };
  const question = () => {
    const domains = selected?.domain ? [selected.domain] : [...new Set(selectedObservations.flatMap(o => o.domains))];
    return portraitDiscussionPrompt(domains, domain => domainName(domain, t), he);
  };
  const reviewedDraft = () => {
    const sources = selectedObservations.filter(o => reviewedIds.includes(o.id)).map(o => ({
      childId: o.childId, id: o.id, at: o.at, source: sourceLabel(o),
      text: [title(o), ...portraitEvidenceLines(o, record.sources, he).map(line => `${line.label}: ${line.text}`)].join("\n"),
    }));
    return reviewedPortraitDraft(question(), childProfile.id, sources, he);
  };
  const discuss = () => {
    if (!selected) return;
    const prompt = reviewedDraft();
    closeSelection(() => seedCoach({ prompt, source: "child-portrait" }));
  };
  const saveQuestion = () => {
    if (!selected) return;
    const draft = question();
    const observationIds = reviewedIds.length ? reviewedIds : selected.ids;
    closeSelection(() => openFamilyTopicSheet({ startNew: true, draft, observationIds }));
  };
  const openOriginal = (o: Observation) => closeSelection(() => {
    // Closing a sheet completes after browser Back. Re-resolve the exact row
    // then; a child switch or removed source cannot open a held preview.
    const current = currentSource.current;
    if (sourceOwnerRef.current !== sourceOwner || !sourceOwner.active || !current.record.confirmed || current.record.error) return;
    const source = current.observations.find((item) => item.id === o.id && item.childId === childProfile.id);
    if (!source) return;
    if (source.origin === "behaviorLogs") {
      const original = current.record.sources.behaviorLogs?.find((log) => `behaviorLogs:${log.id}` === source.id);
      if (original) openCaptureSheet({ editLogId: original.id, editLog: original });
      return;
    }
    const milestoneId = noticeMilestoneId(source.origin, source.id);
    if (milestoneId && current.milestones.some((m) => m.id === milestoneId)) { openNoticeDetail(childProfile.id, milestoneId); return; }
    const routes: Partial<Record<ObservationOrigin, Parameters<typeof setActiveTab>[0]>> = { milestones: "milestones", keepsakes: "milestones", growthEntries: "profile", langObs: "language", screenings: "screening", memory: "memory", goalObservations: "practice", actionLoops: "journal", playLogs: "journal", practiceEvents: "journal", speechAttempts: "speech", mimicSessions: "mimic", adventureResults: "adventures", missionRecords: "journal" };
    setActiveTab(routes[source.origin] ?? "journal");
  });


  const setFilter = (next: JournalFilter) => {
    setDay(null);
    goToRoute("timeline", next === "all" ? {} : next === "hard" ? { kind: "hard" } : { area: next });
  };
  const askMoments = (question: string) => {
    const words = question.trim();
    if (!words) return;
    setAsk("");
    seedCoach({ prompt: words, source: "moments-ask" });
  };
  const onAsk = (event: FormEvent) => { event.preventDefault(); askMoments(ask); };
  /** Who kept it: the record's own provenance, never a guessed name. */
  const byLine = (o: Observation) => {
    const log = logMap.get(o.id);
    if (log?.captureSource === "co_parent") return c.by.coParent;
    switch (o.source) {
      case "parent_typed": return c.by.you;
      case "parent_voice": return c.by.voice;
      case "ai_proposed_parent_confirmed": return c.by.confirmed;
      case "professional_entered": return c.by.professional;
      case "document_extracted": return c.by.document;
      default: return c.by.other;
    }
  };
  /** A row's area: the hard-moment kind first, then the first area it is filed in, else "not filed yet". */
  const tone = (o: Observation): { label: string; vars: CSSProperties } => {
    if (isKind(o, "hard")) return { label: c.hardOne, vars: { ["--c" as string]: "var(--k-hard)", ["--w" as string]: "var(--k-hard-w)", ["--c-ink" as string]: "var(--k-hard-i)" } };
    const d = o.domains[0];
    if (!d) return { label: c.waitingArea, vars: {} };
    return { label: domainShortName(d, t), vars: { ["--c" as string]: domainHue(d), ["--w" as string]: domainSoft(d), ["--c-ink" as string]: domainInk(d) } };
  };
  const dotOf = (o: Observation) => (isKind(o, "hard") ? "var(--k-hard)" : o.domains[0] ? domainHue(o.domains[0]) : "var(--lav-ink)");
  const placeLine = (o: Observation) => { const p = placeOf(o); return p ? t(PLACE_LABEL_KEYS[p as keyof typeof PLACE_LABEL_KEYS]) : null; };
  const emptyRecord = !record.loading && !record.error && record.confirmed && observations.length === 0;
  const todayId = dayIdOf(now);
  const weekday = (d: Date) => new Intl.DateTimeFormat(he ? "he-IL" : "en-GB", { weekday: "narrow" }).format(d);

  // ── toolbar: ask, two weeks by day, the area chips ─────────────────────────
  const askCard = (
    <form className="mj-ask" onSubmit={onAsk} role="search" aria-label={c.askLabel} data-testid="moments-ask">
      <div className="mj-ask-row">
        <Icon name="auto_awesome" size={18} />
        <input className="mj-ask-in" value={ask} onChange={e => setAsk(e.target.value)} placeholder={c.askPlaceholder} aria-label={c.askLabel} dir="auto" enterKeyHint="send" data-testid="moments-ask-input" />
        <button type="button" className="mj-mic" aria-label={c.keepNew} onClick={() => openCaptureSheet({ mode: "voice" })} data-testid="moments-ask-voice"><Icon name="mic" size={20} /></button>
      </div>
      <div className="mj-asks">
        {c.asks(firstName).map(q => {
          const question = resolveHebrewSlash(q, gender);
          return <button key={q} type="button" className="jchip" onClick={() => askMoments(question)} data-testid="moments-ask-chip">{question}</button>;
        })}
      </div>
    </form>
  );
  const stripCard = (
    <div className="mj-strip" data-testid="moments-days">
      <div className="mj-strip-h">
        <h2 className="mj-ey">{c.twoWeeks}</h2>
        {day ? <button type="button" className="ds-link mj-strip-hint" onClick={() => setDay(null)}>{c.dayClear}</button> : <span className="mj-strip-hint">{c.dayHint}</span>}
      </div>
      <div className="mj-days" role="group" aria-label={c.twoWeeks}>
        {strip.map(d => (
          <button key={d.id} type="button" className={`mj-day${d.id === todayId ? " today" : ""}`} aria-pressed={day === d.id}
            aria-label={c.dayAria(fmtDayV10(d.date, lang, now), d.observations.length)} disabled={d.observations.length === 0 && day !== d.id}
            onClick={() => setDay(cur => (cur === d.id ? null : d.id))} data-testid="moments-day" data-count={d.observations.length}>
            <small aria-hidden="true">{weekday(d.date)}</small>
            <span aria-hidden="true">{d.date.getDate()}</span>
            <span className="dots" aria-hidden="true">{d.observations.slice(0, 3).map(o => <i key={o.id} style={{ background: dotOf(o) }} />)}</span>
          </button>
        ))}
      </div>
    </div>
  );
  const chips: { id: JournalFilter; label: string; n: number; dot?: string }[] = [
    { id: "all", label: c.all, n: counts.all },
    ...counts.areas.filter(a => a.n > 0 || a.domain === area).map(a => ({ id: a.domain as JournalFilter, label: domainShortName(a.domain, t), n: a.n, dot: domainHue(a.domain) })),
    ...(counts.hard > 0 || filter === "hard" ? [{ id: "hard" as JournalFilter, label: c.hard, n: counts.hard, dot: "var(--k-hard)" }] : []),
  ];
  const filterChips = (
    <div {...primaryMoveProps} role="group" aria-label={c.filtersLabel} className="mj-filters" data-moments-filters>
      {chips.map(chip => (
        <button key={chip.id} type="button" className="jfc" style={{ minHeight: "var(--touch-min)" }} aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)} data-moments-filter={chip.id}>
          {chip.dot && <i aria-hidden="true" style={{ background: chip.dot }} />}{chip.label}<span>{chip.n}</span>
        </button>
      ))}
    </div>
  );

  // ── the journal ────────────────────────────────────────────────────────────
  const journal = (
    <div {...viewModule} className="mj-journal" data-testid="moments-journal">
      {requestedId && dismissedSource !== requestKey && !requestedObservation && !record.loading && <div className="moments-note" role="status" data-testid="moments-source-unavailable">
        <span>{record.error || !record.confirmed ? noticeCopy.loadFailed : noticeCopy.missing}</span>
        {record.more && <button type="button" className="moments-text-button" onClick={record.loadMore}>{t("companion.moments.loadMore")}</button>}
      </div>}
      {record.loading && observations.length === 0 && <p className="moments-note" role="status"><Icon name="history" size={18} />{copy.loading}</p>}
      {record.error && <p className="moments-note" role="status"><Icon name="info" size={18} />{copy.failed}<button type="button" className="moments-text-button" onClick={record.reload}>{copy.retry}</button></p>}
      {reader ? (
        <KeptThingsPage key={childProfile.id} onOpenYear={openReader} />
      ) : emptyRecord ? (
        <div className="moments-empty">
          <h2>{t("companion.portrait.emptyAll")}</h2>
          <p>{t("companion.portrait.emptyAllSub")}</p>
        </div>
      ) : <>
        {weeks.length === 0 && !record.loading && <p className="mj-empty">{day ? c.nothingDay : c.nothingHere}</p>}
        {weeks.slice(0, weeksShown).map(week => (
          <section key={week.id} aria-labelledby={`mj-w-${week.id}`} data-moments-week={week.id}>
            <h2 className="mj-week" id={`mj-w-${week.id}`}>{c.weekOf(fmtDayMonthLongV10(`${week.id}T12:00:00`, lang, now))}</h2>
            <ul className="mj-list">
              {week.observations.map(o => {
                const { label, vars } = tone(o);
                const place = placeLine(o);
                return (
                  <li key={o.id} className="mj-row" style={vars} data-observation-id={o.id} data-tone={isKind(o, "hard") ? "hard" : o.domains[0] ?? "unfiled"}>
                    <time className="mj-date" dateTime={o.at}>{date(o.at)}</time>
                    <span className="mj-dot" aria-hidden="true" />
                    <button type="button" className="mj-open" data-testid="moments-card-open" onClick={() => openMomentCard(o)} aria-label={`${c.details}: ${title(o)}`}>
                      {inTheirWords(o)
                        ? <span className="mj-q" dir="auto">{t("elev.loop.ms.quoted", { text: title(o) })}</span>
                        : <span className="mj-q plain" dir="auto" data-plain-title>{title(o)}</span>}
                      <span className="mj-meta">
                        <b>{label}</b>
                        <span>{[place, byLine(o)].filter(Boolean).join(" · ")}</span>
                        <span className="go" aria-hidden="true">{c.details}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {weeks.length > weeksShown && (
          <button type="button" className="mj-more" onClick={() => setWeeksShown(n => n + WEEKS_STEP)}>{t("companion.moments.showMore")}<Icon name="expand_more" size={18} /></button>
        )}
        {weeks.length <= weeksShown && record.more && !record.error && (
          <button type="button" className="mj-more" disabled={record.loading} onClick={record.loadMore}>
            {record.loading ? copy.loading : t("companion.moments.loadMore")}<Icon name="expand_more" size={18} />
          </button>
        )}
      </>}
    </div>
  );

  // ── the rail ───────────────────────────────────────────────────────────────
  // One control each (F-INT-1: one opens the journal), on both compositions.
  const links = (
    <nav className="mj-links" aria-label={v.links}>
      {([
        ["moments-year-book", "menu_book", v.keptTitle, () => openReader()],
        ["moments-journal-door", "auto_stories", t("companion.moments.journal"), () => setActiveTab("journal")],
        ["moments-pro-door", "swap_horiz", t("elev.shelfJournal.flip"), () => goToRoute("journal", { view: "pro" })],
      ] as const).map(([id, icon, label, open]) => (
        <button key={id} type="button" data-testid={id} onClick={open}><Icon name={icon} size={16} />{label}</button>
      ))}
    </nav>
  );
  const waiting = <div {...sectionModules.kinds}><WaitingQueue key={childProfile.id} variant="rail" now={now} /></div>;
  const noticed = <div {...sectionModules.newest}><ArborNoticed key={childProfile.id} observations={observations} now={now} name={firstName} /></div>;
  const note = (
    <div {...sectionModules.shelves} className="mj-stack">
      <p className="mj-note">{c.reassure}</p>
      {links}
    </div>
  );

  const kicker = since ? c.kicker(fmtDayMonthLongV10(since, lang, now)) : c.kickerNew;
  const prc = portraitRingsCopy(uiLang);

  return (
    <DsRoot composition={composition} className={`ds-mychild moments-j${desk ? "" : " mj-phone"}`} dir={he ? "rtl" : "ltr"} data-testid="moments-body">
      {!desk && !reader && <h1 className="sr-only">{c.title}</h1>}
      {(desk || reader) && (
        <header className="mj-head">
          <p className="mj-kicker">{kicker}</p>
          <h1 className="mj-title">{reader ? v.headline.reader : c.title}</h1>
        </header>
      )}
      {desk ? (
        <div className="mj-grid">
          <div className="mj-main">
            <div {...toolbarModule} className="mj-stack">
              {!reader && askCard}
              {!reader && stripCard}
              {!reader && filterChips}
            </div>
            {journal}
          </div>
          <aside className="mj-rail">{waiting}{noticed}{note}</aside>
        </div>
      ) : (
        <div className="mj-stack">
          <div {...toolbarModule} className="mj-stack">
            {!reader && leaves && <MyChildPhone leaves={leaves} picks={picks} name={firstName} copy={prc} now={now} screen="week" stampModule={false} since={since} unfiled={unfiledDates} />}
            {!reader && (
              <nav className="mj-doors" aria-label={c.phone.time}>
                {hasPattern && <a className="mj-door" href={`#${routeHash("development", { screen: "pattern" })}`} data-testid="moments-door-pattern">{c.phone.patternDoor}<Icon name="chevron_right" size={18} className="rtl:-scale-x-100" /></a>}
                <a className="mj-door" href={`#${routeHash("development", { screen: "next" })}`} data-testid="moments-door-next">{c.phone.nextDoor}<Icon name="chevron_right" size={18} className="rtl:-scale-x-100" /></a>
              </nav>
            )}
            {!reader && askCard}
            {!reader && filterChips}
          </div>
          {waiting}
          {journal}
          {noticed}
          {note}
        </div>
      )}

      <Surface open={!!selected} onClose={() => closeSelection()} scrimBlur title={selected?.title ?? t("companion.portrait.sourceTitle")} maxWidth="max-w-2xl">
        <SheetBreadcrumb label={selected?.title ?? t("companion.portrait.sourceTitle")} close={closeSelection} />
        <div className="moments-evidence" dir={he ? "rtl" : "ltr"}>
          {selectedObservations.length === 0 && <p>{t("companion.portrait.noDomain")}</p>}
          {selectedObservations.length > 0 && <p className="moments-note">{copy.selectionHint}</p>}
          {selectedObservations.slice(0, visible).map(o => {
            const chosen = reviewedIds.includes(o.id);
            const lines = portraitEvidenceLines(o, record.sources, he);
            const keepsake = o.origin === "keepsakes" ? record.sources.keepsakes?.find(item => `keepsakes:${item.milestoneId}` === o.id) : undefined;
            const photo = logMap.get(o.id)?.photoAttachment ?? keepsake?.photoUrl;
            const place = o.value.type === "moment" && o.value.context && o.value.context in PLACE_LABEL_KEYS ? t(PLACE_LABEL_KEYS[o.value.context as keyof typeof PLACE_LABEL_KEYS]) : "";
            return (
              <article key={o.id} className="moments-evidence-item" data-observation-id={o.id}>
                <div className="moments-evidence-meta"><time dateTime={o.at}>{date(o.at)}</time><span>{sourceLabel(o)}</span></div>
                {photo && <img className="moments-evidence-photo" src={photo} alt={t("companion.portrait.photo")} loading="lazy" />}
                <h3>{copy.original}</h3>
                <p className="moments-quote" dir="auto">{title(o)}</p>
                {lines.length > 0 && <dl className="moments-evidence-details">{lines.map((line, index) => <div key={`${line.label}-${index}`}><dt>{line.label}</dt><dd dir="auto">{line.text}</dd></div>)}</dl>}
                {place && <p className="moments-meta">{t("companion.portrait.contextLabel")}: {place}</p>}
                <p className="moments-meta">{o.domains.length ? o.domains.map(domain => domainName(domain, t)).join(" · ") : copy.unfiled}</p>
                <label className="moments-select">
                  <input type="checkbox" checked={chosen} disabled={!chosen && reviewedIds.length >= 5}
                    onChange={() => setReviewSelection({ childId: childProfile.id, ids: chosen ? reviewedIds.filter(id => id !== o.id) : [...reviewedIds, o.id].slice(0, 5) })} />
                  <span>{copy.select}</span>
                </label>
                <button type="button" className="moments-text-button" data-testid="moments-open-source" disabled={!record.confirmed || record.error} onClick={() => openOriginal(o)}>
                  {o.origin === "behaviorLogs" ? t("companion.portrait.sourceOpen") : noticeMilestoneId(o.origin, o.id) && milestones.some(m => m.id === noticeMilestoneId(o.origin, o.id)) ? noticeCopy.open : copy.library}
                  <Icon name="arrow_forward" size={18} className="rtl:-scale-x-100" />
                </button>
              </article>
            );
          })}
          {selectedObservations.length > visible && <button type="button" className="moments-text-button" onClick={() => setVisible(n => n + 20)}>{t("companion.portrait.more")}</button>}
          <aside className="moments-interpretation"><h3>{t("companion.portrait.interpretation")}</h3><p>{t("companion.portrait.interpretationText")}</p></aside>
          <div className="moments-evidence-actions">
            <button type="button" className="moments-keep" onClick={discuss}>
              <Icon name="chat_bubble" size={20} />{reviewedIds.length ? copy.discuss : copy.none}
            </button>
            <button type="button" className="moments-text-button" onClick={saveQuestion}>
              <Icon name="bookmark" size={18} />{copy.saveQuestion}
            </button>
          </div>
          {reviewedIds.length > 0 && <p className="moments-note">{copy.shortened}</p>}
        </div>
      </Surface>
    </DsRoot>
  );
}
