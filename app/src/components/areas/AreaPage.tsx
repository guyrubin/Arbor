import React, { useMemo, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useHashQuery, goToRoute } from "../../hooks/useHashQuery";
import { useObservations } from "../../hooks/useObservations";
import { useChildCollection } from "../../hooks/useChildCollection";
import { useNoticeActions } from "../../hooks/useNoticeActions";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { Icon } from "../ui/Icon";
import { DOMAIN_ART } from "../../lib/parentArt";
import { NOTICE_ANSWER_KEYS, NOTICE_ANSWER_ORDER } from "../loop/NoticeCard";
import { segmentStep } from "../ui/SegmentedAnswers";
import { DOMAIN_IDS, domainDef, domainName, domainShortName, type DomainId } from "../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../lib/domains/icons";
import { DOMAIN_TINT } from "../../lib/domains/visuals";
import { AREA_DEFINITION, SUB_AREA_NAME } from "../../content/areaContent";
import { areaLanes, areaShelves, noReadyIdea, type AreaLanes, type NoticeLane, type PlayLane, type ProgramLane } from "../../lib/areas/lanes";
import { areaPageFromQuery, openAreaPage } from "../../lib/areas/areaRoute";
import { comparisonMonthsOf } from "../../lib/age/forChild";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { milestoneText } from "../../lib/milestoneData";
import { bandLabel, milestoneAgeLine, milestoneSource } from "../../lib/milestoneAgeLine";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { isolate } from "../../lib/bidi";
import { challengePlanHref } from "../../lib/plans/challengeLinks";
import { isPatternId } from "../../lib/library/plans/planVisibility";
import type { ObserveStatus } from "../../lib/milestones/observe";
import type { BehaviorLog, Milestone } from "../../types";
import type { Observation } from "../../lib/observations";
import { ageInWords, areaCopy, type AreaCopy } from "./areaCopy";
import ActivityFull from "./ActivityFull";
import MomentOfferCard from "./MomentOfferCard";
import AreaWheel from "./AreaWheel";
import AreaRecord from "./AreaRecord";
import AreaLandscape from "../records/AreaLandscape";
import RecordsTimeline, { type RecNav } from "../records/RecordsTimeline";
import RecordsCompare from "../records/RecordsCompare";
import { areaHashWith, recState, returnParam, timelineEntries } from "../records/recordsModel";
import { recordsCopy } from "../records/recordsCopy";
import { keptByArea, portraitLeaves, type LeavesByDomain } from "../companion/portrait/portraitRings";
import { WorriedLine } from "../companion/portrait/AreaPanel";
import { fill, portraitRingsCopy } from "../companion/portrait/portraitRingsCopy";
import { portraitDiscussionPrompt } from "../companion/portraitModel";
import { fmtDayMonth } from "../../lib/formatDate";
import "../companion/portrait/portrait.css";
import "./areaPage.css";

/** The page's ONE stamp: the area's first open Notice answer (surfaceContract development, mode area). */
const AREA_STAMP = { "data-primary-move": "notice-in-area" } as const;

/**
 * S5C2-01 — things kept per area: the Portrait's leaves (`portraitLeaves`,
 * filed by `recordAreas`), the one count the Portrait's rings, Moments' chips
 * and this page all show. A count, never a comparison.
 */
export function areaRecord(observations: readonly Observation[], milestones: readonly Milestone[], logs: readonly BehaviorLog[], now: Date): LeavesByDomain {
  return portraitLeaves(observations, milestones, logs, now);
}

/** Entries per sub-area of the registry where the record names one (the area's own leaves). */
export function subAreaCounts(observations: readonly Pick<Observation, "domains" | "subArea">[], domain: DomainId): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of domainDef(domain).subAreas) out[id] = 0;
  for (const o of observations) if (o.subArea && o.subArea in out) out[o.subArea] += 1;
  return out;
}

/**
 * H17 (Arbor 2.0, board CAP-Areas) — My child › an area
 * (`#/development?view=area&area=<domain>`): every one of the eight areas
 * opens the same six lanes in the same order — Notice, Do today, Play it,
 * Program, Arbor's AI here, With others — with Do today in full below (H37:
 * why, you need, change it, source, tried it). An empty lane says so in one
 * line. A moment in the parent's own words is offered to the area (Keep here
 * · Another area · Not this, Undo after).
 *
 * FIREWALL: counts only ("{n} kept", "nothing yet"); the area chips name an
 * area by its fixed tint, never by how much it holds; nothing compares areas.
 */
export default function AreaPage() {
  const { childProfile, milestones, behaviorLogs, actionLoop, openCaptureSheet } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = areaCopy(lang);
  const composition = useComposition();
  const query = useHashQuery();
  const domain: DomainId = areaPageFromQuery(query) ?? "talking";
  const observations = useObservations();
  const programRows = useChildCollection<{ id: string }>(childProfile.id, "programs");
  const planRows = useChildCollection<{ id: string }>(childProfile.id, "books");
  const firstName = (childProfile.name || "").split(" ")[0] || t("learn.yourChild");
  const name = isolate(firstName, lang);
  const gender = childProfile.gender ?? null;
  const now = useMemo(() => new Date(), [childProfile.id, domain]);
  const lanes = useMemo(() => areaLanes({
    domain, lang, childId: childProfile.id, childName: firstName, gender,
    comparisonMonths: comparisonMonthsOf(childProfile, now), ageMonths: ageMonthsFromProfile(childProfile, now),
    milestones, actionLoops: actionLoop, programRows: programRows.items, planRows: planRows.items, now,
  }), [domain, lang, childProfile, firstName, gender, milestones, actionLoop, programRows.items, planRows.items, now]);

  const area = domainName(domain, t);
  // Filed against the current time whenever the record changes: `now` above is fixed per child and
  // area, so a thing kept on this page (dated a moment later) would read as "future" and stay hidden.
  const leaves = useMemo(() => areaRecord(observations, milestones, behaviorLogs ?? [], new Date()), [observations, milestones, behaviorLogs]);
  const counts = useMemo(() => keptByArea(leaves), [leaves]);
  const subs = useMemo(() => subAreaCounts(leaves[domain].map((l) => l.observation), domain), [leaves, domain]);
  const count = counts[domain];
  const def = resolveHebrewSlash(AREA_DEFINITION[domain][lang], gender);

  const days = useMemo(() => leaves[domain].map((l) => Date.parse(l.at)).filter(Number.isFinite).sort((a, b) => a - b), [leaves, domain]);
  const ageWord = ageInWords(lang, comparisonMonthsOf(childProfile, now));
  const others = lanes.others;
  const openOthers = () => {
    if (others.door.kind === "pro") goToRoute("journal", { view: "pro", for: others.door.for });
    else if (others.door.kind === "school") goToRoute("school-brief");
    else goToRoute("sharing");
  };

  const phone = composition === "phone";
  // V15 Lane B1: the record objects' state lives in this page's own address (no new route).
  const rs = useMemo(() => recState(query, domain), [query, domain]);
  const recNav: RecNav = (patch, opts) => {
    const next = `#${areaHashWith(domain, { ...rs, ...patch })}`;
    try { if (opts?.replace) window.location.replace(next); else window.location.hash = next; } catch { /* SSR / tests */ }
  };
  const entries = useMemo(() => (rs.mode ? timelineEntries(leaves, actionLoop ?? [], new Date()) : []), [rs.mode, leaves, actionLoop]);
  const rcCopy = recordsCopy(lang);
  const showSubRecords = () => {
    const el = document.getElementById("ar-record-list");
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  };
  const timelineDoor = (
    <button type="button" className="rc-door" onClick={() => recNav({ mode: "timeline", ta: domain, tt: "all", picks: [], open: null })} data-testid="area-timeline-door">
      <Icon name="timeline" size={18} aria-hidden />
      <span className="rc-door-b"><span className="rc-door-t">{rcCopy.timeline.open}</span><span className="rc-door-s">{rcCopy.timeline.openLine}</span></span>
      <Icon name="chevron_right" size={18} aria-hidden className="rtl:-scale-x-100" />
    </button>
  );
  const subLine = domainDef(domain).subAreas.filter((id) => subs[id]).map((id) => `${SUB_AREA_NAME[id]?.[lang] ?? id} ${subs[id]}`).join(" · ");
  const noMatch = noReadyIdea(lanes) ? <NoMatch domain={domain} copy={copy} area={area} name={name} /> : null;
  const notice = <NoticeSection lane={lanes.notice} domain={domain} copy={copy} name={name} area={area} count={count} ageWord={ageWord} phone={phone} onKeepWords={() => openCaptureSheet({ mode: "text" })} />;

  return (
    <DsRoot composition={composition} className="ar" dir={lang === "he" ? "rtl" : "ltr"} data-area={domain} data-tint={DOMAIN_TINT[domain]} data-testid="area-page">
      <nav className="ar-top" aria-label={copy.areasNav}>
        <button type="button" className="ar-back" onClick={() => goToRoute("development")} data-testid="area-back">
          <Icon name="arrow_back" size={18} className="rtl:-scale-x-100" aria-hidden />
          <span>{copy.back(name)}</span>
        </button>
        {!phone && (
          <div className="ar-wheel" data-testid="area-wheel">
            {/* ANSWER-12 · S5C2-01 (CAP-Areas desk): the wheel draws the Portrait's own counts (the list's too), this area open. */}
            <AreaWheel counts={counts} open={domain} name={firstName} nothingYet={copy.nothingYet} t={t} onArea={(d) => { if (d !== domain) openAreaPage(d); }} />
          </div>
        )}
        {!phone && (
          <ul className="ar-areas" role="list">
            {DOMAIN_IDS.map((d) => (
              <li key={d}>
                <button type="button" className="ar-area-btn" data-tint={DOMAIN_TINT[d]} aria-pressed={d === domain} onClick={() => openAreaPage(d)} data-testid={`area-tab-${d}`}>
                  <span className="ar-area-ic" aria-hidden="true"><Icon name={DOMAIN_ICONS[d]} size={20} /></span>
                  <span className="ar-area-text">
                    <span className="ar-area-name">{domainName(d, t)}</span>
                    {counts[d]
                      ? <span className="ar-area-leaves" aria-hidden="true">{Array.from({ length: Math.min(counts[d], RAIL_LEAVES) }, (_, i) => <Leaf key={i} />)}</span>
                      : <span className="ar-area-none">{copy.nothingYet}</span>}
                  </span>
                  {counts[d] > 0 && <span className="ar-area-count" aria-hidden="true">{counts[d]}</span>}
                  {counts[d] > 0 && <span className="ar-sr">{copy.kept(String(counts[d]))}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </nav>

      {phone ? (
        <header className="ar-head ar-head-phone">
          <img className="ar-form" src={DOMAIN_ART[domain].src} srcSet={DOMAIN_ART[domain].srcSet} width={DOMAIN_ART[domain].width} height={DOMAIN_ART[domain].height} alt="" decoding="async" />
          <h1 className="ar-title">{area}</h1>
          <p className="ar-count" data-testid="area-count">
            {count ? <><span className="ar-count-n">{count}</span> <span>{copy.phone.kept(subLine)}</span></> : <span>{copy.phone.nothingYet}</span>}
          </p>
        </header>
      ) : (
        <header className="ar-head">
          <div className="ar-head-main">
            <img className="ar-form" src={DOMAIN_ART[domain].src} srcSet={DOMAIN_ART[domain].srcSet} width={DOMAIN_ART[domain].width} height={DOMAIN_ART[domain].height} alt="" decoding="async" />
            <div className="ar-title-text">
              <h1 className="ar-title">{area}</h1>
              <p className="ar-def">{def}</p>
              <ul className="ar-subs" role="list" aria-label={copy.subAreas}>
                {domainDef(domain).subAreas.map((id) => (
                  <li key={id} className={subs[id] ? "has" : undefined}>{SUB_AREA_NAME[id]?.[lang] ?? id}{subs[id] ? ` · ${subs[id]}` : ""}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="ar-head-count" data-testid="area-count">
            {count ? <p className="ar-count"><span className="ar-count-n">{count}</span> {copy.keptIn(domainShortName(domain, t))}</p> : <p className="ar-count">{copy.nothingHere}</p>}
            {days.length > 0 && <KeptLine days={days} now={now} lang={lang} copy={copy} area={area} />}
          </div>
        </header>
      )}

      {rs.mode === "timeline" ? (
        <RecordsTimeline key={`${childProfile.id}:timeline`} domain={domain} state={rs} nav={recNav} entries={entries} areaName={area} />
      ) : rs.mode === "compare" ? (
        <RecordsCompare key={`${childProfile.id}:compare`} domain={domain} state={rs} nav={recNav} entries={entries} name={firstName} />
      ) : (
        <>
      {/* V15 Lane B1: the area's parts as a landscape; the selected part filters the record below. */}
      <AreaLandscape key={`${childProfile.id}:${domain}:land`} domain={domain} leaves={leaves[domain]} sub={rs.sub}
        onSelect={(sub) => recNav({ sub })} onShowRecords={showSubRecords} areaName={area} lang={lang} phone={phone} />

      {/* Arbor 3.0 V15 slice A: the child's own dated record comes before any help or offer. */}
      <AreaRecord key={`${childProfile.id}:${domain}:record`} domain={domain} leaves={leaves[domain]} copy={copy} name={name}
        sub={rs.sub} onSub={(sub) => recNav({ sub }, { replace: true })} ret={returnParam(domain, { sub: rs.sub })} aside={timelineDoor} listId="ar-record-list" />

      <MomentOfferCard key={`${childProfile.id}:${domain}`} domain={domain} copy={copy} />

      {phone ? (
        <>
          {notice}
          <HelpList lanes={lanes} copy={copy} area={area} name={name} onOthers={openOthers} />
          {noMatch}
        </>
      ) : (
        <>
      <div className="ar-lanes">
        {notice}

        <section className="ar-lane" aria-labelledby="ar-lane-do" data-lane="do">
          <h2 id="ar-lane-do" className="ar-lane-h"><Icon name="check" size={16} aria-hidden />{copy.lane.doToday}</h2>
          {lanes.doToday ? (
            <>
              <p className="ar-item-title" dir="auto">{lanes.doToday.title}</p>
              <p className="ar-item-line" dir="auto">{lanes.doToday.line}</p>
              <p className="ar-meta chip ar-push">{copy.full.needLine(copy.doToday.minutes(String(lanes.doToday.minutes)), lanes.doToday.things ?? copy.full.needNothing)}</p>
              <a className="ar-link ar-link-sm" href="#ar-full" onClick={(e) => { e.preventDefault(); document.getElementById("ar-full")?.scrollIntoView({ block: "start" }); }}>{copy.doToday.below}</a>
            </>
          ) : <p className="ar-empty" data-testid="area-empty-do">{copy.doToday.empty}</p>}
        </section>

        <PlaySection lane={lanes.play} domain={domain} copy={copy} name={name} />

        <ProgramSection lane={lanes.program} domain={domain} copy={copy} lang={lang} />

        <section className="ar-lane" aria-labelledby="ar-lane-ai" data-lane="ai">
          <h2 id="ar-lane-ai" className="ar-lane-h"><Icon name="auto_awesome" size={16} aria-hidden />{copy.lane.ai}</h2>
          <ul className="ar-ai" role="list">
            {lanes.ai.map((line, i) => <li key={i}><Icon name="arrow_forward" size={18} aria-hidden className="rtl:-scale-x-100" /><span>{resolveHebrewSlash(line.text[lang], gender)}</span></li>)}
          </ul>
          <p className="ar-foot ar-push">{copy.ai.foot(name)}</p>
        </section>
      </div>

      {noMatch}

      {lanes.doToday && <ActivityFull key={lanes.doToday.id} activity={lanes.doToday} copy={copy} id="ar-full" />}

      <section className="ar-lane ar-others" aria-labelledby="ar-lane-others" data-lane="others">
        <h2 id="ar-lane-others" className="ar-lane-h"><Icon name="groups" size={16} aria-hidden />{copy.lane.others}</h2>
        <div className="ar-others-row">
          <div>
            <p className="ar-others-who">{resolveHebrewSlash(others.who[lang], gender)}</p>
            <p className="ar-others-what">{resolveHebrewSlash(others.what[lang], gender)}</p>
          </div>
          <button type="button" className="ar-btn ar-btn-others" onClick={openOthers} data-testid="area-others">{others.button[lang]}</button>
        </div>
      </section>
        </>
      )}
        </>
      )}
    </DsRoot>
  );
}

/** The rail draws one leaf per kept entry, up to this many (a count, never a measure). */
const RAIL_LEAVES = 6;
function Leaf() {
  return <svg width="9" height="13" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2 C19 7 19 17 12 22 C5 17 5 7 12 2Z" fill="currentColor" /></svg>;
}
/** A notice item's leaf: dashed until kept (CAP-Areas). */
function NoticeLeaf({ kept }: { kept: boolean }) {
  return <svg className="ar-notice-leaf" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3 C17 7 17 17 12 21 C7 17 7 7 12 3Z" fill={kept ? "currentColor" : "var(--card)"} stroke="currentColor" strokeWidth={1.6} strokeDasharray={kept ? undefined : "3 2"} /></svg>;
}

/** The kept dates on the area's shelves (a dot each on a line to today): presence, never a measure. */

function KeptLine({ days, now, lang, copy, area }: { days: number[]; now: Date; lang: "en" | "he"; copy: AreaCopy; area: string }) {
  const from = days[0];
  const span = Math.max(1, now.getTime() - from);
  const first = new Date(from).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "short" });
  return (
    <div className="ar-kept-line">
      <div className="ar-kept-track" role="img" aria-label={copy.keptBetween(area, String(days.length), first)}>
        {days.map((d, i) => <i key={i} style={{ insetInlineStart: `${Math.min(100, ((d - from) / span) * 100)}%` }} />)}
      </div>
      <p className="ar-kept-ends" aria-hidden="true"><span>{first}</span><span>{copy.today}</span></p>
    </div>
  );
}

/* ── 1 · Notice ─────────────────────────────────────────────────────────── */

function NoticeSection({ lane, domain, copy, name, area, count, ageWord, phone = false, onKeepWords }: { lane: NoticeLane; domain: DomainId; copy: AreaCopy; name: string; area: string; count: number; ageWord: string | null; phone?: boolean; onKeepWords: () => void }) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const { childProfile, milestones } = useArbor();
  const notices = useNoticeActions();
  const gender = childProfile.gender ?? null;
  // The items stay in place once the parent answers one (no reshuffle under the finger).
  const [held, setHeld] = useState<string[] | null>(null);
  const items: Milestone[] = lane.kind === "catalogue"
    ? (held ? held.map((id) => milestones.find((m) => m.id === id)).filter((m): m is Milestone => !!m) : lane.items)
    : [];
  const [justKept, setJustKept] = useState(false);
  const routine = domain === "body" || domain === "family";
  const head = lane.kind === "listen" ? copy.notice.headListen(lane.band === "6-8" ? "6–8" : "9–12")
    : count > 0 ? (ageWord ? copy.notice.headAt(ageWord) : copy.notice.head) : copy.notice.headNothing;
  const phoneHead = lane.kind === "catalogue" ? `${ageWord ? copy.phone.noticeAt(ageWord) : head} · ${copy.phone.noticeHint}` : lane.kind === "listen" ? head : copy.lane.notice;
  return (
    <section className={`ar-lane ar-notice${phone ? " ar-notice-phone" : ""}`} aria-labelledby="ar-lane-notice" data-lane="notice">
      {phone ? (
        <h2 id="ar-lane-notice" className="ar-lane-h ar-phone-h">{phoneHead}</h2>
      ) : (
        <div className="ar-notice-head">
          <h2 id="ar-lane-notice" className="ar-lane-h"><Icon name="visibility" size={16} aria-hidden />{copy.lane.notice}</h2>
          {lane.kind !== "empty" && <p className="ar-item-title">{head}</p>}
          {lane.kind !== "empty" && <p className="ar-note ar-notice-note">{lane.kind === "listen" ? copy.notice.listenNote : routine ? copy.notice.routineNote : copy.notice.ageNote}</p>}
        </div>
      )}
      {lane.kind === "catalogue" && (
        <>
          <ul className="ar-notice-list" role="list">
            {items.map((m, i) => {
              const actions = notices.forMilestone(m);
              const title = milestoneText(m, "title", t, { gender });
              const ageLine = milestoneAgeLine(m, t);
              const src = milestoneSource(m);
              const selected = m.observationStatus ?? (m.checked ? "yes" : null);
              const answer = (status: ObserveStatus) => {
                if (!held && lane.kind === "catalogue") setHeld(lane.items.map((x) => x.id));
                void actions.onAnswer(status).then(() => { if (status === "yes") setJustKept(true); }, () => undefined);
              };
              return (
                <li key={m.id} className={`ar-notice-item${selected === "yes" ? " kept" : ""}`} data-milestone={m.id}>
                  <div className="ar-notice-main">
                    <NoticeLeaf kept={selected === "yes"} />
                    <div className="ar-notice-words">
                      <p className="ar-notice-title" dir="auto">{title}</p>
                      {src && (() => {
                        const by = src.ageSemantics === "most_children_by" ? bandLabel(m.ageMonths, t) : null;
                        const age = by ? copy.notice.mostBy(by) : ageLine;
                        const label = `${src.org} ${src.year}${age ? ` · ${age}` : ""}`;
                        return src.url
                          ? <a href={src.url} target="_blank" rel="noopener noreferrer" className="ar-src" aria-label={`${copy.notice.source}: ${label}`}>{label}</a>
                          : <span className="ar-src">{label}</span>;
                      })()}
                    </div>
                  </div>
                  {selected && actions.onUndo ? (
                    <button type="button" className="ar-undo" onClick={() => { void actions.onUndo!(); setJustKept(false); }}>
                      {selected === "yes" ? `${copy.notice.keptToday} · ${copy.notice.undo}` : `${t(NOTICE_ANSWER_KEYS[selected])} · ${copy.notice.undo}`}
                    </button>
                  ) : (
                    <AnswerRow label={title} selected={selected} onAnswer={answer} rtl={lang === "he"} attrs={i === 0 ? AREA_STAMP : undefined} />
                  )}
                </li>
              );
            })}
          </ul>
          {justKept && <p className="ar-after" role="status">{copy.notice.after(area)}</p>}
        </>
      )}
      {lane.kind === "listen" && (
        <>
          <ul className="ar-listen" role="list">
            {lane.items.map((x, i) => <li key={i}>{resolveHebrewSlash(x[lang], childProfile.gender ?? null)}</li>)}
          </ul>
          <button type="button" className="ar-btn" onClick={onKeepWords} {...AREA_STAMP}>{copy.notice.keepWords}</button>
        </>
      )}
      {lane.kind === "empty" && (
        <>
          <p className="ar-empty" data-testid="area-empty-notice">
            {lane.reason === "no-age" ? copy.notice.emptyNoAge(name) : domain === "family" ? copy.notice.emptyFamily(name) : copy.notice.emptyNone}
          </p>
          <button type="button" className="ar-btn" onClick={onKeepWords} {...AREA_STAMP}>{copy.notice.keepWords}</button>
        </>
      )}
    </section>
  );
}


/**
 * CAP-Areas: Seen it is the item card's one filled pill; Not yet and Not sure
 * are quiet text buttons beside it. One group, arrow keys move along it
 * (mirrored in Hebrew), every target 44 px.
 */
function AnswerRow({ label, selected, onAnswer, rtl, attrs }: { label: string; selected: ObserveStatus | null; onAnswer: (s: ObserveStatus) => void; rtl: boolean; attrs?: Record<string, string> }) {
  const { t } = useLanguage();
  const cells = React.useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div role="group" aria-label={label} className="ar-answers" data-testid="area-answers" {...(attrs ?? {})}>
      {NOTICE_ANSWER_ORDER.map((status, i) => (
        <button key={status} ref={(el) => { cells.current[i] = el; }} type="button" className={status === "yes" ? "ar-seen" : "ar-later"} aria-pressed={selected === status}
          onClick={() => onAnswer(status)}
          onKeyDown={(e) => { const n = segmentStep(i, e.key, rtl, NOTICE_ANSWER_ORDER.length); if (n === null) return; e.preventDefault(); cells.current[n]?.focus(); }}>
          {t(NOTICE_ANSWER_KEYS[status])}
        </button>
      ))}
    </div>
  );
}

/* ── 3 · Play it ────────────────────────────────────────────────────────── */

function PlaySection({ lane, domain, copy, name }: { lane: PlayLane; domain: DomainId; copy: AreaCopy; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="ar-lane" aria-labelledby="ar-lane-play" data-lane="play">
      <h2 id="ar-lane-play" className="ar-lane-h"><Icon name="extension" size={16} aria-hidden />{copy.lane.play}</h2>
      {lane.kind === "activity" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.activity.title}</p>
          <p className="ar-item-line" dir="auto">{lane.activity.line}</p>
          <p className="ar-meta chip ar-push">{copy.doToday.minutes(String(lane.activity.minutes))} · {copy.play.where}</p>
          <div className="ar-row">
            <button type="button" className="ar-link-btn ar-link-sm" onClick={() => goToRoute("daily-play")}>{copy.play.open}</button>
            <button type="button" className="ar-link-btn ar-link-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {copy.play.details}<Icon name="expand_more" size={18} aria-hidden className={open ? "ar-rot" : undefined} />
            </button>
          </div>
          {open && <ActivityFull activity={lane.activity} copy={copy} compact />}
        </>
      )}
      {lane.kind === "stories" && (
        <>
          <p className="ar-item-title">{copy.play.storiesTitle}</p>
          <p className="ar-item-line">{copy.play.storiesLine}</p>
          <p className="ar-meta chip ar-push">{copy.play.storiesWhere}</p>
          <button type="button" className="ar-link-btn ar-link-sm" onClick={() => goToRoute("bedtime-stories")}>{copy.play.storiesOpen}</button>
        </>
      )}
      {lane.kind === "empty" && <p className="ar-empty" data-testid="area-empty-play">{domain === "family" ? copy.play.emptyFamily(name) : copy.play.empty}</p>}
    </section>
  );
}

/* ── 4 · Program ────────────────────────────────────────────────────────── */

function ProgramSection({ lane, domain, copy, lang }: { lane: ProgramLane; domain: DomainId; copy: AreaCopy; lang: "en" | "he" }) {
  const openProgram = () => { try { window.location.hash = "#/development?view=program"; } catch { /* SSR */ } };
  return (
    <section className={`ar-lane${lane.kind === "none" || lane.kind === "older" ? " ar-lane-quiet" : ""}`} aria-labelledby="ar-lane-program" data-lane="program">
      <h2 id="ar-lane-program" className="ar-lane-h"><Icon name="route" size={16} aria-hidden />{copy.lane.program}</h2>
      {lane.kind === "running" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.name}</p>
          <p className="ar-item-line" dir="auto">{lane.skill}</p>
          {/* The week and dots come from the real enrolment (programWeekAt); a paused one says so in its label too. */}
          <div className="ar-dots" role="img" aria-label={lane.paused ? copy.program.paused(String(lane.week), String(lane.weeks)) : copy.program.week(String(lane.week), String(lane.weeks))} data-testid="area-program-dots">
            {Array.from({ length: lane.weeks }, (_, i) => <i key={i} className={i < lane.week - 1 ? "past" : i === lane.week - 1 ? "here" : undefined} />)}
          </div>
          <p className="ar-meta">{lane.paused ? copy.program.paused(String(lane.week), String(lane.weeks)) : copy.program.week(String(lane.week), String(lane.weeks))}</p>
          <button type="button" className="ar-link-btn ar-link-sm ar-push" onClick={openProgram}>{copy.program.open}</button>
        </>
      )}
      {lane.kind === "plan" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.title}</p>
          <p className="ar-meta">{copy.program.planDay(String(lane.day), String(lane.days))}</p>
          <button type="button" className="ar-link-btn ar-link-sm ar-push" onClick={() => { try { window.location.hash = challengePlanHref(isPatternId(lane.patternId) ? lane.patternId : null); } catch { /* SSR */ } }}>{copy.program.planOpen}</button>
        </>
      )}
      {lane.kind === "start" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.name}</p>
          <p className="ar-item-line" dir="auto">{lane.describedAs}</p>
          <p className="ar-meta">{copy.program.startWeeks(String(lane.weeks))}</p>
          {lane.finishedAt && <p className="ar-meta" data-testid="area-program-finished">{copy.program.finished(fmtDayMonth(lane.finishedAt, lang))}</p>}
          <button type="button" className="ar-link-btn ar-link-sm ar-push" onClick={openProgram}>{copy.program.startOpen}</button>
        </>
      )}
      {lane.kind === "older" && (
        <>
          <p className="ar-item-title">{copy.program.olderTitle(lane.band === "6-8" ? "6–8" : "9–12")}</p>
          <p className="ar-empty">{copy.program.olderLine}</p>
        </>
      )}
      {lane.kind === "none" && (
        <>
          <p className="ar-item-title">{domain === "family" ? copy.program.noneFamilyTitle : copy.program.noneTitle}</p>
          <p className="ar-empty" data-testid="area-empty-program">{domain === "family" ? copy.program.noneFamilyLine : copy.program.noneLine(String(lane.practices))}</p>
        </>
      )}
    </section>
  );
}

/* ── No approved match (V15 slice A) ─────────────────────────────────────── */

/**
 * "If no approved match: state that and provide existing safe exploration or
 * Care entry." Shown only when Do today, Play it and Program are all empty: one
 * plain line, the portrait's own "Ask about {area}" door (the same prompt it
 * seeds), and the portrait's fixed Worried line to Care. Quiet links only: the
 * page's one primary stays the Notice answer.
 */
function NoMatch({ domain, copy, area, name }: { domain: DomainId; copy: AreaCopy; area: string; name: string }) {
  const { t, uiLang } = useLanguage();
  const { childProfile, seedCoach } = useArbor();
  const pr = portraitRingsCopy(uiLang);
  const gender = childProfile.gender ?? null;
  const explore = () => {
    const prompt = portraitDiscussionPrompt([domain], (d) => domainName(d, t), uiLang === "he");
    seedCoach?.({ prompt, source: "area-page" });
  };
  return (
    <section className="ar-nomatch" aria-labelledby="ar-nomatch-h" data-testid="area-no-match">
      <h2 id="ar-nomatch-h" className="ar-item-title">{copy.noMatch.title(area)}</h2>
      <p className="ar-item-line">{copy.noMatch.line}</p>
      <button type="button" className="ar-link-btn" onClick={explore} data-testid="area-no-match-explore">{fill(pr.askAbout, { area: domainShortName(domain, t) })}</button>
      <WorriedLine name={name} copy={pr} gender={gender} />
    </section>
  );
}

/* ── Phone (board CAP-Phone): "Help in {area}" as one list in the answer colours ── */

type HelpRow = { key: "do" | "program" | "play" | "others"; label: string; title: string; sub?: string; onOpen?: () => void; expanded?: boolean };

/**
 * CAP-Phone "An area: one list, the answer colours. Arbor's AI sits inside each
 * item, not as its own block": Do today · Program · Play · With others, one row
 * each, with that row's AI line inside it. Do today opens the activity in full
 * in place (H37); an empty lane's row says so in its one line and opens nothing.
 */
function HelpList({ lanes, copy, area, name, onOthers }: { lanes: AreaLanes; copy: AreaCopy; area: string; name: string; onOthers: () => void }) {
  const { uiLang } = useLanguage();
  const { childProfile } = useArbor();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const [open, setOpen] = useState(false);
  const d = lanes.doToday;
  const p = lanes.program;
  const pl = lanes.play;
  const openProgram = () => { try { window.location.hash = "#/development?view=program"; } catch { /* SSR */ } };
  const rows: HelpRow[] = [
    d ? { key: "do", label: copy.lane.doToday.replace(/^\d · /, ""), title: copy.phone.doTitle(d.title, copy.doToday.minutes(String(d.minutes))), onOpen: () => setOpen((v) => !v), expanded: open }
      : { key: "do", label: copy.lane.doToday.replace(/^\d · /, ""), title: copy.doToday.empty },
    p.kind === "running" ? { key: "program", label: copy.lane.program.replace(/^\d · /, ""), title: `${p.name} · ${p.paused ? copy.program.paused(String(p.week), String(p.weeks)) : copy.program.week(String(p.week), String(p.weeks))}`, onOpen: openProgram }
      : p.kind === "plan" ? { key: "program", label: copy.lane.program.replace(/^\d · /, ""), title: `${p.title} · ${copy.program.planDay(String(p.day), String(p.days))}`, onOpen: () => { try { window.location.hash = challengePlanHref(isPatternId(p.patternId) ? p.patternId : null); } catch { /* SSR */ } } }
      : p.kind === "start" ? { key: "program", label: copy.lane.program.replace(/^\d · /, ""), title: p.name, sub: p.finishedAt ? copy.program.finished(fmtDayMonth(p.finishedAt, lang)) : copy.program.startWeeks(String(p.weeks)), onOpen: openProgram }
      : p.kind === "older" ? { key: "program", label: copy.lane.program.replace(/^\d · /, ""), title: copy.program.olderTitle(p.band === "6-8" ? "6–8" : "9–12") }
      : { key: "program", label: copy.lane.program.replace(/^\d · /, ""), title: lanes.domain === "family" ? copy.program.noneFamilyTitle : copy.program.noneTitle, sub: lanes.domain === "family" ? copy.program.noneFamilyLine : copy.program.noneLine(String(p.practices)) },
    pl.kind === "activity" ? { key: "play", label: copy.lane.play.replace(/^\d · /, ""), title: copy.phone.doTitle(pl.activity.title, copy.doToday.minutes(String(pl.activity.minutes))), onOpen: () => goToRoute("daily-play") }
      : pl.kind === "stories" ? { key: "play", label: copy.lane.play.replace(/^\d · /, ""), title: copy.play.storiesTitle, onOpen: () => goToRoute("bedtime-stories") }
      : { key: "play", label: copy.lane.play.replace(/^\d · /, ""), title: lanes.domain === "family" ? copy.play.emptyFamily(name) : copy.play.empty },
    { key: "others", label: copy.lane.others.replace(/^\d · /, ""), title: resolveHebrewSlash(lanes.others.who[lang], gender), sub: lanes.others.button[lang], onOpen: onOthers },
  ];
  const ICON: Record<HelpRow["key"], string> = { do: "check", program: "route", play: "extension", others: "groups" };
  return (
    <section className="ar-help" aria-labelledby="ar-help-h" data-testid="area-help">
      <h2 id="ar-help-h" className="ar-lane-h ar-phone-h ar-help-h">{copy.phone.helpIn(area)}</h2>
      <ul className="ar-help-list" role="list">
        {rows.map((r) => {
          const ai = lanes.ai.filter((x) => x.lane === r.key);
          const body = (
            <>
              <span className="ar-help-ic" aria-hidden="true"><Icon name={ICON[r.key]} size={18} /></span>
              <span className="ar-help-text">
                <span className="ar-help-k">{r.label}</span>
                <b dir="auto">{r.title}</b>
                {r.sub && <span className="ar-help-sub" dir="auto">{r.sub}</span>}
                {ai.map((x, i) => <span key={i} className="ar-help-ai"><Icon name="auto_awesome" size={13} aria-hidden />{resolveHebrewSlash(x.text[lang], gender)}</span>)}
              </span>
              {r.onOpen && <Icon name={r.key === "do" ? "expand_more" : "chevron_right"} size={20} aria-hidden className={r.key === "do" ? (open ? "ar-rot" : undefined) : "rtl:-scale-x-100"} />}
            </>
          );
          return (
            <li key={r.key} className="ar-help-row" data-row={r.key}>
              {r.onOpen
                ? <button type="button" className="ar-help-btn" onClick={r.onOpen} {...(r.key === "do" ? { "aria-expanded": open, "aria-label": `${r.title} · ${open ? copy.phone.close : copy.phone.open}` } : {})} data-testid={`area-help-${r.key}`}>{body}</button>
                : <div className="ar-help-btn static" data-testid={`area-help-${r.key}`}>{body}</div>}
              {r.key === "do" && open && d && <ActivityFull activity={d} copy={copy} compact id="ar-full" />}
            </li>
          );
        })}
      </ul>
      <p className="ar-foot">{copy.ai.foot(name)}</p>
    </section>
  );
}
