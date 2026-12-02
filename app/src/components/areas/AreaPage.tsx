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
import { SegmentedAnswers } from "../ui/SegmentedAnswers";
import { DOMAIN_IDS, domainDef, domainName, type DomainId } from "../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../lib/domains/icons";
import { DOMAIN_TINT } from "../../lib/domains/visuals";
import { AREA_DEFINITION, SUB_AREA_NAME } from "../../content/areaContent";
import { areaLanes, areaShelves, type NoticeLane, type PlayLane, type ProgramLane } from "../../lib/areas/lanes";
import { areaPageFromQuery, openAreaPage } from "../../lib/areas/areaRoute";
import { comparisonMonthsOf } from "../../lib/age/forChild";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { milestoneText } from "../../lib/milestoneData";
import { milestoneAgeLine, milestoneSource } from "../../lib/milestoneAgeLine";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { isolate } from "../../lib/bidi";
import { challengePlanHref } from "../../lib/plans/challengeLinks";
import { isPatternId } from "../../lib/library/plans/planVisibility";
import type { ObserveStatus } from "../../lib/milestones/observe";
import type { Milestone } from "../../types";
import type { Observation } from "../../lib/observations";
import { areaCopy, type AreaCopy } from "./areaCopy";
import ActivityFull from "./ActivityFull";
import MomentOfferCard from "./MomentOfferCard";
import "./areaPage.css";

/** The page's ONE stamp: the area's first open Notice answer (surfaceContract development, mode area). */
const AREA_STAMP = { "data-primary-move": "notice-in-area" } as const;

/** Entries on the record filed on the area's shelves (all time): a count, never a comparison. */
export function keptInArea(observations: readonly Pick<Observation, "shelf">[], domain: DomainId): number {
  const shelves = new Set<string>(areaShelves(domain));
  return observations.filter((o) => !!o.shelf && shelves.has(o.shelf)).length;
}

/** Entries per sub-area of the registry where the record names one. */
export function subAreaCounts(observations: readonly Pick<Observation, "domains" | "subArea">[], domain: DomainId): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of domainDef(domain).subAreas) out[id] = 0;
  for (const o of observations) if (o.subArea && o.domains.includes(domain) && o.subArea in out) out[o.subArea] += 1;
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
  const counts = useMemo(() => Object.fromEntries(DOMAIN_IDS.map((d) => [d, keptInArea(observations, d)])) as Record<DomainId, number>, [observations]);
  const subs = useMemo(() => subAreaCounts(observations, domain), [observations, domain]);
  const count = counts[domain];
  const def = resolveHebrewSlash(AREA_DEFINITION[domain][lang], gender);

  const days = useMemo(() => keptDays(observations, domain), [observations, domain]);
  const others = lanes.others;
  const openOthers = () => {
    if (others.door.kind === "pro") goToRoute("journal", { view: "pro", for: others.door.for });
    else if (others.door.kind === "school") goToRoute("school-brief");
    else goToRoute("sharing");
  };

  return (
    <DsRoot composition={composition} className="ar" dir={lang === "he" ? "rtl" : "ltr"} data-area={domain} data-tint={DOMAIN_TINT[domain]} data-testid="area-page">
      <nav className="ar-top" aria-label={copy.areasNav}>
        <button type="button" className="ar-back" onClick={() => goToRoute("development")} data-testid="area-back">
          <Icon name="arrow_back" size={18} className="rtl:-scale-x-100" aria-hidden />
          <span>{copy.back(name)}</span>
        </button>
        <ul className="ar-areas" role="list">
          {DOMAIN_IDS.map((d) => (
            <li key={d}>
              <button type="button" className="ar-area-btn" data-tint={DOMAIN_TINT[d]} aria-pressed={d === domain} onClick={() => openAreaPage(d)} data-testid={`area-tab-${d}`}>
                <span className="ar-area-ic" aria-hidden="true"><Icon name={DOMAIN_ICONS[d]} size={16} /></span>
                <span className="ar-area-name">{domainName(d, t)}</span>
                <span className="ar-area-count">{counts[d] ? copy.kept(String(counts[d])) : copy.nothingYet}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <header className="ar-head">
        <div className="ar-head-main">
          <span className="ar-glyph" aria-hidden="true"><Icon name={DOMAIN_ICONS[domain]} size={26} /></span>
          <div className="ar-title-text">
            <p className="ar-kicker">{copy.kicker}</p>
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
          {count ? <p className="ar-count"><span className="ar-count-n">{count}</span> {copy.keptWord}</p> : <p className="ar-count">{copy.nothingHere}</p>}
          {days.length > 0 && <KeptLine days={days} now={now} lang={lang} copy={copy} area={area} />}
        </div>
      </header>

      <MomentOfferCard key={`${childProfile.id}:${domain}`} domain={domain} copy={copy} />

      <div className="ar-lanes">
        <NoticeSection lane={lanes.notice} domain={domain} copy={copy} name={name} area={area} count={count} onKeepWords={() => openCaptureSheet({ mode: "text" })} />

        <section className="ar-lane" aria-labelledby="ar-lane-do" data-lane="do">
          <h2 id="ar-lane-do" className="ar-lane-h"><Icon name="check" size={16} aria-hidden />{copy.lane.doToday}</h2>
          {lanes.doToday ? (
            <>
              <p className="ar-item-title" dir="auto">{lanes.doToday.title}</p>
              <p className="ar-item-line" dir="auto">{lanes.doToday.line}</p>
              <p className="ar-meta chip">{copy.doToday.minutes(String(lanes.doToday.minutes))}{lanes.doToday.things ? ` · ${lanes.doToday.things}` : ""}</p>
              <a className="ar-link" href="#ar-full" onClick={(e) => { e.preventDefault(); document.getElementById("ar-full")?.scrollIntoView({ block: "start" }); }}>{copy.doToday.below}</a>
            </>
          ) : <p className="ar-empty" data-testid="area-empty-do">{copy.doToday.empty}</p>}
        </section>

        <PlaySection lane={lanes.play} domain={domain} copy={copy} name={name} />

        <ProgramSection lane={lanes.program} domain={domain} copy={copy} />

        <section className="ar-lane" aria-labelledby="ar-lane-ai" data-lane="ai">
          <h2 id="ar-lane-ai" className="ar-lane-h"><Icon name="auto_awesome" size={16} aria-hidden />{copy.lane.ai}</h2>
          <ul className="ar-ai" role="list">
            {lanes.ai.map((line, i) => <li key={i}>{resolveHebrewSlash(line[lang], gender)}</li>)}
          </ul>
          <p className="ar-foot">{copy.ai.foot(name)}</p>
        </section>
      </div>

      {lanes.doToday && <ActivityFull key={lanes.doToday.id} activity={lanes.doToday} copy={copy} id="ar-full" />}

      <section className="ar-lane ar-others" aria-labelledby="ar-lane-others" data-lane="others">
        <h2 id="ar-lane-others" className="ar-lane-h"><Icon name="groups" size={16} aria-hidden />{copy.lane.others}</h2>
        <div className="ar-others-row">
          <div>
            <p className="ar-item-title">{resolveHebrewSlash(others.who[lang], gender)}</p>
            <p className="ar-item-line">{resolveHebrewSlash(others.what[lang], gender)}</p>
          </div>
          <button type="button" className="ar-btn" onClick={openOthers} data-testid="area-others">{others.button[lang]}</button>
        </div>
      </section>
    </DsRoot>
  );
}

/** The kept dates on the area's shelves (a dot each on a line to today): presence, never a measure. */
export function keptDays(observations: readonly Pick<Observation, "shelf" | "at">[], domain: DomainId): number[] {
  const shelves = new Set<string>(areaShelves(domain));
  return observations.filter((o) => !!o.shelf && shelves.has(o.shelf)).map((o) => Date.parse(o.at)).filter(Number.isFinite).sort((a, b) => a - b);
}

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

function NoticeSection({ lane, domain, copy, name, area, count, onKeepWords }: { lane: NoticeLane; domain: DomainId; copy: AreaCopy; name: string; area: string; count: number; onKeepWords: () => void }) {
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
    : count > 0 ? copy.notice.head : copy.notice.headNothing;
  return (
    <section className="ar-lane ar-notice" aria-labelledby="ar-lane-notice" data-lane="notice">
      <div className="ar-notice-head">
        <h2 id="ar-lane-notice" className="ar-lane-h"><Icon name="visibility" size={16} aria-hidden />{copy.lane.notice}</h2>
        {lane.kind !== "empty" && <p className="ar-item-title">{head}</p>}
        {lane.kind !== "empty" && <p className="ar-note ar-notice-note">{lane.kind === "listen" ? copy.notice.listenNote : routine ? copy.notice.routineNote : copy.notice.ageNote}</p>}
      </div>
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
                  <p className="ar-notice-title" dir="auto">{title}</p>
                  <p className="ar-notice-src">
                    {ageLine && <span>{ageLine}</span>}
                    {src && (src.url
                      ? <a href={src.url} target="_blank" rel="noopener noreferrer" className="ar-src">{copy.notice.source}: {src.org} {src.year}</a>
                      : <span className="ar-src">{copy.notice.source}: {src.org} {src.year}</span>)}
                  </p>
                  <SegmentedAnswers className="ar-answers" ariaLabel={title} selected={selected} onAnswer={answer} attrs={i === 0 ? AREA_STAMP : undefined} />
                  {selected && actions.onUndo && (
                    <button type="button" className="ar-undo" onClick={() => { void actions.onUndo!(); setJustKept(false); }}>
                      {selected === "yes" ? `${copy.notice.keptToday} · ${copy.notice.undo}` : copy.notice.undo}
                    </button>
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
          <p className="ar-meta chip">{copy.doToday.minutes(String(lane.activity.minutes))} · {copy.play.where}</p>
          <div className="ar-row">
            <button type="button" className="ar-btn" onClick={() => goToRoute("daily-play")}>{copy.play.open}</button>
            <button type="button" className="ar-link-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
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
          <p className="ar-meta">{copy.play.storiesWhere}</p>
          <button type="button" className="ar-btn" onClick={() => goToRoute("bedtime-stories")}>{copy.play.storiesOpen}</button>
        </>
      )}
      {lane.kind === "empty" && <p className="ar-empty" data-testid="area-empty-play">{domain === "family" ? copy.play.emptyFamily(name) : copy.play.empty}</p>}
    </section>
  );
}

/* ── 4 · Program ────────────────────────────────────────────────────────── */

function ProgramSection({ lane, domain, copy }: { lane: ProgramLane; domain: DomainId; copy: AreaCopy }) {
  const openProgram = () => { try { window.location.hash = "#/development?view=program"; } catch { /* SSR */ } };
  return (
    <section className={`ar-lane${lane.kind === "none" || lane.kind === "older" ? " ar-lane-quiet" : ""}`} aria-labelledby="ar-lane-program" data-lane="program">
      <h2 id="ar-lane-program" className="ar-lane-h"><Icon name="route" size={16} aria-hidden />{copy.lane.program}</h2>
      {lane.kind === "running" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.name}</p>
          <p className="ar-item-line" dir="auto">{lane.skill}</p>
          <div className="ar-dots" role="img" aria-label={copy.program.week(String(lane.week), String(lane.weeks))}>
            {Array.from({ length: lane.weeks }, (_, i) => <i key={i} className={i < lane.week - 1 ? "past" : i === lane.week - 1 ? "here" : undefined} />)}
          </div>
          <p className="ar-meta">{lane.paused ? copy.program.paused(String(lane.week), String(lane.weeks)) : copy.program.week(String(lane.week), String(lane.weeks))}</p>
          <button type="button" className="ar-btn" onClick={openProgram}>{copy.program.open}</button>
        </>
      )}
      {lane.kind === "plan" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.title}</p>
          <p className="ar-meta">{copy.program.planDay(String(lane.day), String(lane.days))}</p>
          <button type="button" className="ar-btn" onClick={() => { try { window.location.hash = challengePlanHref(isPatternId(lane.patternId) ? lane.patternId : null); } catch { /* SSR */ } }}>{copy.program.planOpen}</button>
        </>
      )}
      {lane.kind === "start" && (
        <>
          <p className="ar-item-title" dir="auto">{lane.name}</p>
          <p className="ar-item-line" dir="auto">{lane.describedAs}</p>
          <p className="ar-meta">{copy.program.startWeeks(String(lane.weeks))}</p>
          <button type="button" className="ar-btn" onClick={openProgram}>{copy.program.startOpen}</button>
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
