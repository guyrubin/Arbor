import React, { useMemo } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { DOMAIN_IDS, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayMonth, fmtDayMonthLongV10 } from "../../../lib/formatDate";
import type { BehaviorLog, BehaviorContext } from "../../../types";
import { areaHue, recordSummary, recordWeeks, type LeavesByDomain } from "./portraitRings";
import { journalCopy } from "../../moments/journalCopy";

const PLACE_ORDER: readonly BehaviorContext[] = ["Home", "School", "Transit", "Public"];

/**
 * B-Portrait-D — "Arbor's look-back · week of <Monday>": what was kept this
 * week, area by area as count chips (registry order, never ranked), the
 * record so far, and at most one reading of where an area's moments happened
 * this week, marked a reading and not a finding. Counts and places only:
 * nothing here reads how the child is doing.
 */
export default function LookBack({ leaves, logs, now, since: sinceIso }: { leaves: LeavesByDomain; logs: readonly BehaviorLog[]; now: Date; since?: string | null }) {
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = journalCopy(uiLang);
  const week = useMemo(() => recordWeeks(leaves, now, 1)[0], [leaves, now]);
  const summary = useMemo(() => recordSummary(leaves), [leaves]);
  const byArea = DOMAIN_IDS.map((d) => ({ d, n: week.leaves.filter((l) => l.domain === d).length })).filter((a) => a.n > 0);
  const areaNames = byArea.map((a) => domainShortName(a.d, t));
  // The record's start (shared with both eyebrows); the leaves' first date only when none is given.
  const startIso = sinceIso ?? summary.first;
  const since = startIso ? fmtDayMonthLongV10(startIso, lang, now) : "";
  // One reading: the first area (registry order) whose two or more moments this week all carry a place.
  const reading = useMemo(() => {
    const logById = new Map(logs.map((l) => [`behaviorLogs:${l.id}`, l]));
    for (const d of DOMAIN_IDS) {
      const moments = week.leaves.filter((l) => l.domain === d && l.kind === "moment").map((l) => logById.get(l.id)).filter((l): l is BehaviorLog => !!l);
      if (moments.length < 2 || moments.some((l) => !l.context)) continue;
      const places = PLACE_ORDER.filter((p) => moments.some((l) => l.context === p));
      return { domain: d as DomainId, places, n: moments.length };
    }
    return null;
  }, [logs, week.leaves]);

  if (summary.things === 0) return null;
  return (
    <section className="pr-look" aria-labelledby="pr-look-h" data-testid="portrait-lookback">
      <h2 className="jhd" id="pr-look-h"><span aria-hidden="true">✦</span>{c.lookBack(fmtDayMonth(`${week.start}T12:00:00`, lang))}</h2>
      <p className="pr-look-lede" dir="auto">
        {byArea.length && since
          ? c.lookBackLede(week.leaves.length, c.list(areaNames), summary.things, since)
          : c.lookBackNone(summary.things, since)}
      </p>
      {byArea.length > 0 && (
        <ul className="pr-look-chips" aria-label={c.areaLabel}>
          {byArea.map((a) => (
            <li key={a.d} style={{ ["--c" as string]: areaHue(a.d) }} data-testid="lookback-chip">
              {domainShortName(a.d, t)} · <b className="arbor-num">{a.n}</b>
            </li>
          ))}
        </ul>
      )}
      {reading && (
        <p className="pr-look-read" data-testid="lookback-reading">
          {c.lookBackReading(domainShortName(reading.domain, t), c.list(reading.places.map((p) => c.placesInline[p])), reading.n)}
        </p>
      )}
    </section>
  );
}
