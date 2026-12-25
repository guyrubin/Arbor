import React, { useEffect, useMemo, useState } from "react";
import { areaReturnHash } from "../records/recordsModel";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { DsRoot, scrollToSection } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { useObservationRecord } from "../../hooks/useObservationRecord";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import { domainShortName, type DomainId } from "../../lib/domains/registry";
import { fmtDayMonth } from "../../lib/formatDate";
import { bandForAgeMonths, milestoneBandLabel, milestoneText } from "../../lib/milestoneData";
import { routeHash } from "../../lib/routes";
import { trackCompanionPlaceOpen } from "../../lib/kpiEvents";
import { trackPortraitOpen } from "../../lib/arborEvents";
import { Receipt, undoThen } from "../ui/Receipt";
import MilestoneAreas from "./MilestoneAreas";
import MilestonesViewSwitch from "./MilestonesViewSwitch";
import { NoticePickCard } from "./NoticeNext";
import { portraitDiscussionPrompt } from "./portraitModel";
import { domainName } from "../../lib/domains/registry";
import { useNowClock } from "./useNowClock";
import AreaPanel from "./portrait/AreaPanel";
import GrowthRings from "./portrait/GrowthRings";
import LeafSource, { type LeafNote } from "./portrait/LeafSource";
import MilestoneMapView from "./portrait/MilestoneMapView";
import MyChildPhone, { parsePhoneScreen } from "./portrait/MyChildPhone";
import LookBack from "./portrait/LookBack";
import { recordSinceIso } from "../moments/momentsModel";
import WaitingQueue from "../moments/WaitingQueue";
import { journalCopy } from "../moments/journalCopy";
import { PORTRAIT_COPY } from "./portraitCopy";
import { Sheet } from "../ui/Sheet";
import { Icon } from "../ui/Icon";
import PlaceScene from "../scene/PlaceScene";
import { DOMAIN_ART } from "../../lib/parentArt";
import { fmtDayV10 } from "../../lib/formatDate";
import type { BehaviorLog } from "../../types";
import { parentWords } from "../../lib/recordCounts";
import { ageParts, milestoneMap, type MapRow } from "./portrait/milestoneMap";
import { areaInk, findLeaf, placePattern, portraitLeaves, recordSummary, unfiledAt, type LeavesByDomain, type PortraitLeaf } from "./portrait/portraitRings";
import { fill, portraitRingsCopy } from "./portrait/portraitRingsCopy";
import "./childPortrait.css";
import "./milestonesV10.css";
import "./portrait/portrait.css";

/**
 * Arbor 2.0 H15 / H16 / H25 — My child › Portrait (#/development) and
 * My child › Milestones (#/milestones), one page in two lenses.
 *
 *  · Portrait (lens "rings", B-Portrait-D): the growth rings — eight areas,
 *    always the same size and ink, leaves inside out by date, "nothing yet"
 *    in words, labels on the ring that open an area — beside the open area
 *    (AreaPanel) or one leaf traced to the parent's own words (LeafSource,
 *    H16: Back returns to the rings; edit, move, remove with Undo). On a phone
 *    the record week by week, a pattern read apart from what was recorded and
 *    one next step follow (MyChildPhone, H25).
 *  · Milestones (lens "map"): the CDC 2022 map at the child's age with a
 *    today line, the record drawn on top, numbered rows that match the map
 *    (MilestoneMapView). The list stays at #/milestones?view=list.
 *
 * The Time, Places and People lenses are not built (H15): Moments covers time.
 * MilestoneAreas still owns the open area, the answers and the notice picks.
 * CLINICAL FIREWALL: counts of what was recorded and the parent's own words.
 */
export interface ChildPortraitProps {
  onDiscuss?: (prompt: string, childId: string) => void;
  lens?: "rings" | "map";
}

export default function ChildPortrait({ onDiscuss, lens = "rings" }: ChildPortraitProps) {
  const { childProfile, milestones, behaviorLogs, seedCoach } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const composition = useComposition();
  const desk = composition === "desk";
  const copy = portraitRingsCopy(uiLang);
  const query = useHashQuery();
  const now = useNowClock();
  useEffect(() => { trackCompanionPlaceOpen("child"); }, [childProfile.id]);
  // A2-01: the portrait opened (view ids only; never the child).
  useEffect(() => { trackPortraitOpen({ lens, layout: desk ? "desk" : "phone" }); }, [childProfile.id]); // eslint-disable-line react-hooks/exhaustive-deps -- once per child opened
  const record = useObservationRecord();
  const observations = useMemo(() => record.observations.filter((o) => o.childId === childProfile.id), [record.observations, childProfile.id]);
  const logs = record.sources.behaviorLogs ?? behaviorLogs ?? [];
  const leaves = useMemo(() => portraitLeaves(observations, milestones, logs, now), [observations, milestones, logs, now]);
  const summary = useMemo(() => recordSummary(leaves), [leaves]);
  // S5C2-02: the phone's weeks line adds the entries not filed yet, so it sums to Moments' "All".
  const unfiled = useMemo(() => unfiledAt(observations, milestones), [observations, milestones]);
  // S5C1-05: the record's one start date, shared with Moments' eyebrow and the look-back.
  const since = useMemo(() => recordSinceIso(observations), [observations]);
  // S5C1-04: the phone's "Where things happen" door only when there is a place pattern to read.
  const hasPattern = useMemo(() => !desk && !!placePattern(leaves, logs, now), [desk, leaves, logs, now]);
  const name = (childProfile.name || "").split(/\s+/)[0] || childProfile.name || "";
  const gender = childProfile.gender ?? null;
  const [note, setNote] = useState<(LeafNote & { seq: number }) | null>(null);
  const [row, setRow] = useState<string | null>(() => query.get("mi"));
  useEffect(() => { setNote(null); }, [childProfile.id]);
  // AB-Phone: on a phone the open area (or one leaf) is a sheet over the rings, opened by a tap.
  const [areaSheet, setAreaSheet] = useState(false);
  const phoneScreen = desk ? null : parsePhoneScreen(query.get("screen"));
  const j = journalCopy(uiLang);
  // DS-Spec › System states: while the record is still arriving the rings must not read as
  // "nothing yet", and a failed read says so, keeps what was written and offers one retry.
  const rc = PORTRAIT_COPY[lang];
  const recordState = record.error ? (
    <p className="pr-state" role="status" data-testid="portrait-record-failed">
      <Icon name="info" size={18} />{rc.failed}
      <button type="button" className="pr-link" onClick={record.reload}>{rc.retry}</button>
    </p>
  ) : record.loading && observations.length === 0 ? (
    <p className="pr-state" role="status" data-testid="portrait-record-loading"><Icon name="history" size={18} />{rc.loading}</p>
  ) : null;

  const exploreDomain = (domain: DomainId) => {
    const prompt = portraitDiscussionPrompt([domain], (area) => domainName(area, t), uiLang === "he");
    if (onDiscuss) onDiscuss(prompt, childProfile.id);
    else seedCoach({ prompt, source: "child-portrait" });
  };


  return (
    <DsRoot composition={composition} className={`ms-v10 pr-page${desk ? "" : " pr-phone-page"}`} dir={lang === "he" ? "rtl" : "ltr"} data-testid="child-portrait" data-lens={lens}>
      <MilestoneAreas key={childProfile.id} observations={observations} momentText={() => ""} primaryMoveProps={{ "data-primary-move": "start-development-check" }}
        onExplore={exploreDomain} composition={composition}>
        {({ check, openDomain, onOpen, detail, picks, answer, holdPicks, comparisonMonths }) => {
          const ageWords = (() => {
            const p = ageParts(comparisonMonths);
            return p.months ? fill(copy.ageYearsMonths, { y: p.years, m: p.months }) : fill(copy.ageYears, { y: p.years });
          })();
          const pickByDomain: Partial<Record<DomainId, string>> = {};
          for (const p of picks) if (!pickByDomain[p.domain]) pickByDomain[p.domain] = p.milestone.id;
          const heading = lens === "map"
            ? fill(copy.mapTitle, { name, age: milestoneBandLabel(bandForAgeMonths(Math.max(0, comparisonMonths)).months, t) })
            : fill(copy.titleSoFar, { name });
          const kicker = lens === "map" ? fill(copy.mapKicker, { age: ageWords })
            : since ? fill(copy.kickerSince, { date: fmtDayMonth(since, lang) }) : copy.kickerNew;
          const header = (
            <PlaceScene scene="child" className="pr-scene" aside={lens === "map" && desk ? <MilestonesViewSwitch current="milestones" /> : undefined}>
                  <p className="eyebrow">{kicker}</p>
                  <h1 className="display-title" id="ms-title">{(() => {
                    // B-Portrait-D: "Dylan, so far" — the name upright, the rest in the display italic (English only).
                    const cut = heading.indexOf(", ");
                    return lang === "en" && cut > 0 ? <>{heading.slice(0, cut + 1)} <i>{heading.slice(cut + 2)}</i></> : heading;
                  })()}</h1>
            </PlaceScene>
          );

          if (lens === "map") {
            const model = milestoneMap(milestones, comparisonMonths, pickByDomain);
            const selected = row && model.rows.some((r) => r.milestone.id === row && r.domain === openDomain) ? row : null;
            return (
              <>
                {header}
                {/* On a phone the switch sits under the scene, so the picture keeps its own height beside the title. */}
                {!desk && <MilestonesViewSwitch current="milestones" />}
                {recordState}
                <div data-module="child-milestone-map">
                  <MilestoneMapView model={model} open={openDomain} selected={selected} name={name} ageWords={ageWords} copy={copy} leaves={leaves}
                    onArea={(d) => { setRow(null); onOpen(d); }} onRow={(r: MapRow) => { if (r.domain !== openDomain) onOpen(r.domain); setRow(r.milestone.id); }} compact={!desk} />
                  <div className="pr-check">{check}</div>
                </div>
                {detail}
              </>
            );
          }

          if (phoneScreen) {
            return (
              <>
                {/* S5C2-04 (AB-MyChild-Phone): the way back and the screen's eyebrow share the top row. */}
                <MyChildPhone leaves={leaves} picks={picks} name={name} copy={copy} now={now} screen={phoneScreen} since={since} unfiled={unfiled}
                  back={<a className="pr-back-link" href={`#${routeHash("development")}`} data-testid="phone-screen-back">
                    <Icon name="arrow_back" size={18} className="rtl:-scale-x-100" />{j.phone.back}
                  </a>} />
                {detail}
              </>
            );
          }
          const leafId = query.get("leaf");
          const leaf = findLeaf(leaves, leafId, openDomain);
          const shownDomain = leaf ? leaf.domain : openDomain;
          // On a phone the leaf opens below the rings: bring it into view.
          const openLeaf = (l: PortraitLeaf) => { goToRoute("development", { area: l.domain, leaf: l.id }); if (!desk) setAreaSheet(true); };
          const openArea = (d: DomainId) => { onOpen(d); if (leafId) goToRoute("development", { area: d }); if (!desk) setAreaSheet(true); };
          // Arbor 3.0 V15 slice A: a record opened from an area page goes Back to that page by
          // address (never history.back(), which can leave the app), replacing the record's entry.
          const fromArea = query.get("from") === "area";
          // V15 Lane B1: `ret` restores the page's selection (part, timeline filters, picks) and the area it was opened from.
          const toArea = () => { try { window.location.replace(`#${areaReturnHash(query.get("ret"), shownDomain)}`); } catch { /* SSR / tests */ } };
          const portraitBack = () => goToRoute("development", { area: shownDomain });
          const back = () => (fromArea ? toArea() : portraitBack());
          const pick = picks.find((p) => p.domain === shownDomain);
          const suggest = pick ? <NoticePickCard pick={pick} gender={gender} suggested onAnswer={answer} onHold={holdPicks} milestones={milestones} /> : null;
          const panel = leaf ? (
            <LeafSource key={leaf.id} leaf={leaf} siblings={leaves[leaf.domain]} name={name} copy={copy}
              onBack={back} onOpen={openLeaf}
              onAsk={desk ? undefined : (open) => { setAreaSheet(false); if (fromArea) toArea(); else portraitBack(); open(); }}
              onDone={(n) => { setNote({ ...n, seq: Date.now() }); if (!desk) setAreaSheet(true); portraitBack(); }} />
          ) : (
            <AreaPanel domain={shownDomain} leaves={leaves[shownDomain]} name={name} copy={copy} onLeaf={openLeaf} onExplore={() => exploreDomain(shownDomain)} suggest={suggest} since={summary.first} now={now} />
          );
          // A removed or moved record keeps its receipt and Undo here, on the portrait (onDone above).
          const closeSheet = () => { setAreaSheet(false); if (leafId) { if (fromArea) toArea(); else portraitBack(); } };
          // AB-Phone (My child › Portrait): the rings, then the newest thing kept in the parent's words, then what to notice next.
          const newest = !desk ? newestQuote(leaves, logs) : null;
          const nextPick = picks.find((p) => p.domain === shownDomain) ?? picks[0];
          const phoneCards = !desk && (
            <div className="pr-phone-cards" data-testid="portrait-phone-cards">
              {newest && (
                <a className="pr-newest" href={`#${routeHash("development", { area: newest.leaf.domain, leaf: newest.leaf.id })}`}
                  onClick={(e) => { e.preventDefault(); openLeaf(newest.leaf); }} data-testid="portrait-newest">
                  <img className="pr-newest-art" src={DOMAIN_ART[newest.leaf.domain].src} srcSet={DOMAIN_ART[newest.leaf.domain].srcSet} width={DOMAIN_ART[newest.leaf.domain].width} height={DOMAIN_ART[newest.leaf.domain].height} alt="" decoding="async" />
                  <span className="pr-newest-b">
                    <span className="pr-eyebrow">{j.phone.newest(domainShortName(newest.leaf.domain, t), fmtDayV10(newest.leaf.at, lang, now))}</span>
                    <span className="pr-newest-q" dir="auto">{t("elev.loop.ms.quoted", { text: newest.text })}</span>
                  </span>
                </a>
              )}
              {nextPick && <NoticePickCard pick={nextPick} gender={gender} suggested onAnswer={answer} onHold={holdPicks} milestones={milestones} />}
              <nav className="pr-doors" aria-label={j.phone.portrait}>
                {hasPattern && <a className="pr-door" href={`#${routeHash("development", { screen: "pattern" })}`} data-testid="portrait-door-pattern">{j.phone.patternDoor}<Icon name="chevron_right" size={18} className="rtl:-scale-x-100" /></a>}
                <a className="pr-door" href={`#${routeHash("development", { screen: "next" })}`} data-testid="portrait-door-next">{j.phone.nextDoor}<Icon name="chevron_right" size={18} className="rtl:-scale-x-100" /></a>
              </nav>
              <div className="pr-check">{check}</div>
            </div>
          );
          const left = (
            <div className="pr-left" data-module="child-portrait-rings">
              <GrowthRings leaves={leaves} open={shownDomain} leafId={leaf?.id ?? null} name={name} copy={copy} t={t} onArea={openArea} onLeaf={openLeaf} compact={!desk} lang={lang} />
              {phoneCards}
              <p className="pr-hint" data-testid="dev-map-note">{copy.ringsHint}</p>
              {/* B-Portrait-D: the look-back and the shared filing queue, two up, before what is being learned now. */}
              {desk && <div className="pr-two" data-testid="portrait-two-up">
                <LookBack leaves={leaves} logs={logs} now={now} since={since} />
                <WaitingQueue key={childProfile.id} variant="portrait" limit={2} now={now} />
              </div>}
              {desk && picks.length > 0 && (
                <section className="pr-learn" aria-labelledby="pr-learn-title">
                  <div className="pr-learn-head">
                    <h2 className="pr-sub" id="pr-learn-title">{fill(copy.learnTitle, { name }, gender)}</h2>
                    <span className="pr-learn-s">{fill(copy.learnSub, { name })}</span>
                    <a className="pr-link" href={`#${routeHash("milestones")}`}>{copy.allMilestones}</a>
                  </div>
                  <ul>
                    {picks.map((p) => (
                      <li key={p.milestone.id}>
                        <a className="pr-learn-row" href={`#${routeHash("milestones", { area: p.domain, mi: p.milestone.id })}`} data-testid="portrait-learn" style={{ borderInlineStartColor: areaInk(p.domain) }}>
                          <span className="pr-learn-k" style={{ color: areaInk(p.domain) }}>{domainShortName(p.domain, t)}</span>
                          <span className="pr-learn-t" dir="auto">{milestoneText(p.milestone, "title", t, { gender })}</span>
                          <span className="pr-learn-go" style={{ color: areaInk(p.domain) }}>{copy.inMilestones}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          );
          const rail = (
            <div className="pr-rail" data-module="child-portrait-area" id="ms-area">
              {note && (
                <Receipt key={note.seq} testId="leaf-receipt" tone="soft"
                  undo={note.undo ? { label: copy.undo, testId: "leaf-undo", onUndo: undoThen(note.undo, () => setNote(null)) } : null}>
                  {note.text}
                </Receipt>
              )}
              {panel}
              {desk && <div className="pr-check">{check}</div>}
            </div>
          );
          return (
            <>
              {header}
              {recordState}
              <div className="pr-grid" aria-busy={record.loading && observations.length === 0 ? true : undefined}>
                {left}
                {desk && rail}
              </div>
              {/* The sheet mounts only while open: it portals to document.body. */}
              {!desk && (areaSheet || !!leafId) && (
                <Sheet open onClose={closeSheet} title={domainName(shownDomain, t)}>
                  {rail}
                </Sheet>
              )}
              {detail}
            </>
          );
        }}
      </MilestoneAreas>
    </DsRoot>
  );
}

/** The newest thing kept in the parent's own words (a moment's words, a word, a kept first's note), for the phone's Newest card. */
function newestQuote(leaves: LeavesByDomain, logs: readonly BehaviorLog[]): { leaf: PortraitLeaf; text: string } | null {
  const byId = new Map(logs.map((l) => [`behaviorLogs:${l.id}`, l]));
  let best: { leaf: PortraitLeaf; text: string } | null = null;
  for (const list of Object.values(leaves)) {
    for (const leaf of list) {
      if (leaf.kind === "hard") continue;
      const v = leaf.observation.value;
      const log = byId.get(leaf.id);
      const text = (log ? parentWords(log) : "") || leaf.words || (v.type === "word" ? v.phrase : v.type === "keepsake" ? v.note : "");
      if (!text) continue;
      if (!best || Date.parse(leaf.at) > Date.parse(best.leaf.at)) best = { leaf, text };
    }
  }
  return best;
}
