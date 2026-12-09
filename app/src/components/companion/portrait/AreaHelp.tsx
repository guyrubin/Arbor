import React, { useMemo } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { comparisonMonthsOf } from "../../../lib/age/forChild";
import { ageMonthsFromProfile } from "../../../lib/childAge";
import { areaPageHash } from "../../../lib/areas/areaRoute";
import { areaLanes } from "../../../lib/areas/lanes";
import { domainShortName, type DomainId } from "../../../lib/domains/registry";
import { resolveHebrewSlash } from "../../../lib/hebrewSlashGender";
import { areaCopy } from "../../areas/areaCopy";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/**
 * Polish 2 Dec (B-Portrait-D): "Help in {area}" beside the open area and the
 * picked milestone — four of the area page's six ways (Do today, Program,
 * Play, With others), each a tile into the area's own page
 * (lib/areas/areaRoute), and "All about {area}" to the same page. The lanes come
 * from the area page's pure model, so the tiles say what that page says.
 */
export default function AreaHelp({ domain, copy }: { domain: DomainId; copy: PortraitRingsCopy }) {
  const { childProfile, milestones, actionLoop } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const ac = areaCopy(lang);
  const gender = childProfile.gender ?? null;
  const programRows = useChildCollection<{ id: string }>(childProfile.id, "programs");
  const planRows = useChildCollection<{ id: string }>(childProfile.id, "books");
  const firstName = (childProfile.name || "").split(" ")[0] || "";
  const lanes = useMemo(() => {
    const now = new Date();
    return areaLanes({
      domain, lang, childId: childProfile.id, childName: firstName, gender,
      comparisonMonths: comparisonMonthsOf(childProfile, now), ageMonths: ageMonthsFromProfile(childProfile, now),
      milestones, actionLoops: actionLoop, programRows: programRows.items, planRows: planRows.items, now,
    });
  }, [domain, lang, childProfile, firstName, gender, milestones, actionLoop, programRows.items, planRows.items]);

  const label = (s: string) => s.replace(/^\d · /, "");
  const d = lanes.doToday;
  const p = lanes.program;
  const pl = lanes.play;
  const tiles: { key: string; k: string; title: string; ink: string }[] = [
    { key: "do", k: label(ac.lane.doToday), title: d ? `${d.title} · ${ac.doToday.minutes(String(d.minutes))}` : ac.doToday.empty, ink: "var(--arbor-lav-ink)" },
    {
      key: "program", k: label(ac.lane.program), ink: "var(--arbor-green-ink)",
      title: p.kind === "running" ? `${p.name} · ${ac.program.week(String(p.week), String(p.weeks))}`
        : p.kind === "plan" ? `${p.title} · ${ac.program.planDay(String(p.day), String(p.days))}`
        : p.kind === "start" ? p.name
        : p.kind === "older" ? ac.program.olderTitle(p.band === "6-8" ? "6–8" : "9–12")
        : domain === "family" ? ac.program.noneFamilyTitle : ac.program.noneTitle,
    },
    { key: "play", k: label(ac.lane.play), ink: "var(--arbor-green-ink)", title: pl.kind === "activity" ? pl.activity.title : pl.kind === "stories" ? ac.play.storiesTitle : ac.play.empty },
    { key: "others", k: label(ac.lane.others), ink: "var(--arbor-sky-ink)", title: resolveHebrewSlash(lanes.others.who[lang], gender) },
  ];
  const href = `#${areaPageHash(domain)}`;
  const area = domainShortName(domain, t);
  return (
    <section className="pr-help" data-testid="portrait-area-help" aria-labelledby={`pr-help-${domain}`}>
      <div className="pr-help-head">
        <h3 className="pr-eyebrow" id={`pr-help-${domain}`}>{fill(copy.helpIn, { area })}</h3>
        <a className="pr-link pr-help-all" href={href} data-testid="portrait-area-page" aria-label={fill(copy.helpInAria, { area })}>{fill(copy.allSixWays, { area })}</a>
      </div>
      <ul className="pr-help-grid" role="list">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <a className="pr-help-tile" href={href} data-lane={tile.key}>
              <span className="pr-help-k" style={{ color: tile.ink }}>{tile.k}</span>
              <b dir="auto">{tile.title}</b>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
