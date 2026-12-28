import React, { useMemo } from "react";
import { useLanguage } from "../../context/LanguageContext";
import type { Composition } from "../../design/useComposition";
import { DOMAIN_IDS, domainName, domainShortName, type DomainId } from "../../lib/domains/registry";
import { lastMomentByDomain, noticedByDomain } from "../../lib/milestones/domainMap";
import type { Observation } from "../../lib/observations";
import type { Milestone } from "../../types";
import { growingDomains } from "./milestonesModel";
import { milestonesV10Copy } from "./milestonesV10Copy";

/**
 * The index of My child › Milestones, the list (painted home, 28 Dec 2026):
 * eight equal pills, one per area in registry order (DOMAIN_IDS), never
 * reordered by what the record holds. A pill picks its area; the picked one is
 * navy. It carries the Seen-it count when there is one; an area with nothing
 * recorded shows its name alone. Each pill's spoken name adds the count's unit,
 * the day of its newest kept moment, or "No record yet"; the line under the row
 * says what a blank means and dates the open area.
 *
 * Desk: the row wraps. Phone: the same eight in a sideways-scrolling row.
 *
 * Clinical firewall (law 1): the only numbers are Seen-it counts. No
 * denominator, no share, no bar, no not-yet or not-sure number, no ordering by
 * count, no colour that could read as a state. An area with nothing recorded
 * is the same size as the rest, named in one line.
 */
export interface DevelopmentMapProps {
  milestones: readonly Milestone[];
  /** The child's loaded record, already this child's (the newest moment's day). */
  observations: readonly Observation[];
  /** The picked area (lit). */
  openDomain: DomainId | null;
  onToggle: (domain: DomainId) => void;
  composition: Composition;
  /** The clock the growing line reads (tests pin it). */
  nowMs?: number;
  /** Under the tiles: the hint and the growing line (the map), the hint only, or nothing (the list's fold). */
  caption?: "full" | "hint" | "none";
  /** Controls that lead the row (the list's Search and All on a phone). */
  lead?: React.ReactNode;
}

export default function DevelopmentMap({ milestones, observations, openDomain, onToggle, composition, nowMs, caption = "full", lead }: DevelopmentMapProps) {
  const { t, uiLang } = useLanguage();
  const copy = milestonesV10Copy(uiLang);
  const seen = useMemo(() => noticedByDomain(milestones), [milestones]);
  const last = useMemo(() => lastMomentByDomain(observations, milestones), [observations, milestones]);
  const growing = useMemo(() => growingDomains(milestones, nowMs ?? Date.now()), [milestones, nowMs]);
  const day = (at: string) => new Intl.DateTimeFormat(uiLang === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "short" }).format(new Date(at));
  const openLast = openDomain ? last[openDomain] : null;

  return (
    <div className="ms-map" data-testid="dev-map" data-composition={composition}>
      <ul className="msl-areas" role="list" aria-label={copy.indexLabel}>
        {lead && <li className="msl-areas-lead">{lead}</li>}
        {DOMAIN_IDS.map((domain) => {
          const count = seen[domain];
          const moment = last[domain];
          const quiet = count === 0 && !moment;
          const open = openDomain === domain;
          return (
            <li key={domain}>
              <button
                type="button"
                className={`msl-area${open ? " on" : ""}`}
                data-testid="dev-map-tile"
                data-domain={domain}
                data-tone={quiet ? "quiet" : "recorded"}
                aria-pressed={open}
                aria-label={[
                  domainName(domain, t),
                  quiet ? copy.nothingYet : null,
                  count > 0 ? `${count} ${count === 1 ? copy.seenUnitOne : copy.seenUnitMany}` : null,
                  moment ? `${copy.lastShort} ${day(moment.at)}` : null,
                ].filter(Boolean).join(", ")}
                onClick={() => onToggle(domain)}
              >
                {domainShortName(domain, t)}
                {count > 0 && <b className="arbor-num" data-testid="dev-map-seen-area">{count}</b>}
              </button>
            </li>
          );
        })}
      </ul>
      {caption !== "none" && <div className="mcap">
        <p data-testid="dev-map-note">{copy.tilesHint}</p>
        {openLast && <p data-testid="dev-map-last">{copy.lastShort} <time dateTime={openLast.at}>{day(openLast.at)}</time></p>}
        {caption === "full" && growing.length > 0 && (
          <p data-testid="dev-map-growing">
            <strong>{t("companion.milestones.growing")}</strong> {growing.map((domain) => domainName(domain, t)).join(" · ")}
          </p>
        )}
      </div>}
    </div>
  );
}
