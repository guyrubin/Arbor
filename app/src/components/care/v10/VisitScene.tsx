import React from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { appointmentRoleLabel } from "../../../lib/appointmentLabel";
import { fmtDayTimeV10 } from "../../../lib/formatDate";
import { appointmentStatus, type Appointment } from "../../../lib/careTrack";
import { modeLabel } from "./VisitTimeline";
import { daysUntil, inDaysLabel } from "../CareVisitHead";
import { careCopy } from "./careV10Copy";

/* Care › Visits: the next visit leads as one navy block (painted home, 28 Dec 2026) — who and
   when, the days to the family's own booking, what is already packed from the record, and the
   builder's one move. Calendar facts and counts of what the parent recorded; never a judgement
   about the child. With no booking, production's own empty line and the way to add one. */

export type PackedCounts = { moments: number; milestones: number; words: number; planSteps?: number };

export default function VisitScene({ visit, packed, build, nowMs = Date.now() }: {
  visit: Appointment | null;
  packed: PackedCounts;
  /** The builder's Build button (the route's primary move). */
  build: React.ReactNode;
  nowMs?: number;
}) {
  const { setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const c = careCopy(uiLang).visits;
  const days = visit ? daysUntil(visit.whenIso, nowMs) : null;
  const badge = days === null ? null : inDaysLabel(days);
  const when = visit ? (visit.whenIso ? fmtDayTimeV10(visit.whenIso, uiLang) : visit.when) : null;
  // "confirmed, in person": the booking's own status and mode, in the reader's words.
  const statusLine = visit ? [t(`elev.learnCare.appt.status.${appointmentStatus(visit)}`), visit.mode ? modeLabel(visit.mode, t) : ""]
    .filter(Boolean).map((x) => (uiLang === "en" ? x.toLowerCase() : x)).join(", ") : "";
  const facts = [
    { n: packed.moments, unit: c.packedMoments(packed.moments) },
    { n: packed.milestones, unit: c.packedMilestones(packed.milestones) },
    { n: packed.words, unit: c.packedWords(packed.words) },
    { n: packed.planSteps ?? 0, unit: c.packedPlan(packed.planSteps ?? 0) },
  ].filter((x) => x.n > 0);

  return (
    <section className="care-lead on-night" aria-labelledby="care-lead-title" data-testid="consult-visit-head" data-visit={visit ? "booked" : "none"}>
      <div className="w">
        <h2 id="care-lead-title"><span data-testid="consult-kicker">{t("elev.consult.visit.kicker")}</span>{statusLine ? ` · ${statusLine}` : null}</h2>
        {visit
          ? <b className="d">{when || appointmentRoleLabel(visit, t)}</b>
          : <p data-testid="consult-visit-none" className="care-lead-none">{t("elev.consult.visit.none")}</p>}
        {days !== null && badge && (
          <p>{days === 0
            ? <span data-testid="consult-visit-in">{t(badge.key, badge.vars)}</span>
            : <><b>{days}</b> <span data-testid="consult-visit-in" aria-label={t(badge.key, badge.vars)}>{c.daysToGo(days)}</span></>}</p>
        )}
        {facts.length > 0 && <p className="care-lead-packed" role="group" aria-label={c.packed}>{facts.map((x) => <span key={x.unit}><b>{x.n}</b> {x.unit}</span>)}</p>}
      </div>
      <div className="go">
        {build}
        {!visit && (
          <button type="button" data-testid="consult-visit-appointments" onClick={() => setActiveTab("appointments")} className="care-lead-link">
            {t("elev.consult.visit.add")}
          </button>
        )}
      </div>
    </section>
  );
}
