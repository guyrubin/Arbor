import React, { useEffect, useMemo, useState } from "react";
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
import MyChildPhone from "./portrait/MyChildPhone";
import { ageParts, milestoneMap, type MapRow } from "./portrait/milestoneMap";
import { areaInk, findLeaf, portraitLeaves, recordSummary, type PortraitLeaf } from "./portrait/portraitRings";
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
  const record = useObservationRecord();
  const observations = useMemo(() => record.observations.filter((o) => o.childId === childProfile.id), [record.observations, childProfile.id]);
  const logs = record.sources.behaviorLogs ?? behaviorLogs ?? [];
  const leaves = useMemo(() => portraitLeaves(observations, milestones, logs, now), [observations, milestones, logs, now]);
  const summary = useMemo(() => recordSummary(leaves), [leaves]);
  const name = (childProfile.name || "").split(/\s+/)[0] || childProfile.name || "";
  const gender = childProfile.gender ?? null;
  const [note, setNote] = useState<(LeafNote & { seq: number }) | null>(null);
  const [row, setRow] = useState<string | null>(() => query.get("mi"));
  useEffect(() => { setNote(null); }, [childProfile.id]);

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
            : summary.first ? fill(copy.kickerSince, { date: fmtDayMonth(summary.first, lang) }) : copy.kickerNew;
          const header = (
            <div className="pr-headwrap">
              <header className="pr-head">
                <div>
                  <p className="kicker">{kicker}</p>
                  <h1 className="title" id="ms-title">{(() => {
                    // B-Portrait-D: "Dylan, so far" — the name upright, the rest in the display italic (English only).
                    const cut = heading.indexOf(", ");
                    return lang === "en" && cut > 0 ? <>{heading.slice(0, cut + 1)} <em className="pr-title-em">{heading.slice(cut + 2)}</em></> : heading;
                  })()}</h1>
                </div>
                {lens === "map" && <div className="pr-head-end"><MilestonesViewSwitch current="milestones" /></div>}
              </header>
            </div>
          );

          if (lens === "map") {
            const model = milestoneMap(milestones, comparisonMonths, pickByDomain);
            const selected = row && model.rows.some((r) => r.milestone.id === row && r.domain === openDomain) ? row : null;
            return (
              <>
                {header}
                <div data-module="child-milestone-map">
                  <MilestoneMapView model={model} open={openDomain} selected={selected} name={name} ageWords={ageWords} copy={copy} leaves={leaves}
                    onArea={(d) => { setRow(null); onOpen(d); }} onRow={(r: MapRow) => { if (r.domain !== openDomain) onOpen(r.domain); setRow(r.milestone.id); }} compact={!desk} />
                  <div className="pr-check">{check}</div>
                </div>
                {detail}
              </>
            );
          }

          const leafId = query.get("leaf");
          const leaf = findLeaf(leaves, leafId, openDomain);
          const shownDomain = leaf ? leaf.domain : openDomain;
          // On a phone the leaf opens below the rings: bring it into view.
          const openLeaf = (l: PortraitLeaf) => { goToRoute("development", { area: l.domain, leaf: l.id }); if (!desk) scrollToSection("ms-area"); };
          const openArea = (d: DomainId) => { onOpen(d); if (leafId) goToRoute("development", { area: d }); };
          const back = () => goToRoute("development", { area: shownDomain });
          const pick = picks.find((p) => p.domain === shownDomain);
          const suggest = pick ? <NoticePickCard pick={pick} gender={gender} suggested onAnswer={answer} onHold={holdPicks} milestones={milestones} /> : null;
          const panel = leaf ? (
            <LeafSource key={leaf.id} leaf={leaf} siblings={leaves[leaf.domain]} name={name} copy={copy}
              onBack={back} onOpen={openLeaf} onDone={(n) => { setNote({ ...n, seq: Date.now() }); back(); }} />
          ) : (
            <AreaPanel domain={shownDomain} leaves={leaves[shownDomain]} name={name} copy={copy} onLeaf={openLeaf} onExplore={() => exploreDomain(shownDomain)} suggest={suggest} since={summary.first} now={now} />
          );
          return (
            <>
              {header}
              <div className="pr-grid">
                <div className="pr-left" data-module="child-portrait-rings">
                  <GrowthRings leaves={leaves} open={shownDomain} leafId={leaf?.id ?? null} name={name} copy={copy} t={t} onArea={openArea} onLeaf={openLeaf} compact={!desk} lang={lang} />
                  <p className="pr-hint" data-testid="dev-map-note">{copy.ringsHint}</p>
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
                <div className="pr-rail" data-module="child-portrait-area" id="ms-area">
                  {note && (
                    <Receipt key={note.seq} testId="leaf-receipt" tone="soft"
                      undo={note.undo ? { label: copy.undo, testId: "leaf-undo", onUndo: undoThen(note.undo, () => setNote(null)) } : null}>
                      {note.text}
                    </Receipt>
                  )}
                  {panel}
                  <div className="pr-check">{check}</div>
                </div>
              </div>
              {!desk && <MyChildPhone leaves={leaves} picks={picks} name={name} copy={copy} now={now} />}
              {detail}
            </>
          );
        }}
      </MilestoneAreas>
    </DsRoot>
  );
}
