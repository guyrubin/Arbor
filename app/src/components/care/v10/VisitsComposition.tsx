import React from "react";
import type { Composition } from "../../../design/useComposition";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { Icon } from "../../ui/Icon";
import { sortAppointments, type Appointment } from "../../../lib/careTrack";
import { useChildCollection } from "../../../hooks/useChildCollection";
import type { AskSpecialistParts } from "../../sections/AskSpecialist";
import CareStage from "./CareStage";
import VisitScene, { type PackedCounts } from "./VisitScene";
import { openAddAppointment } from "./VisitTimeline";
import { careCopy, CARE_WORTH_TOPIC } from "./careV10Copy";
import NowWorthKnowing from "../../companion/now10/NowWorthKnowing";
import { NOW_COPY } from "../../companion/nowViewCopy";
import { milestonesV10Copy } from "../../companion/milestonesV10Copy";
import { ageYearsFromProfile } from "../../../lib/childAge";
import { useShellRowEnd } from "../../../lib/shellSlots";
import { appointmentRoleLabel } from "../../../lib/appointmentLabel";
import { fmtDayV10 } from "../../../lib/formatDate";
import "./care.css";

/* Care › Visits (painted home, 28 Dec 2026): the builder's parts in one reading order. The page's
   h1 on Care's painting; on the landing the next visit as a navy block with the one move; who it is
   for and your one line; what to bring, its preview and, beside them on desktop, what leaves; then
   the appointments and what is shared. The Visit summary (#/handoff) and the Teacher brief are the
   same screen without the visit block. One tree renders (useComposition), so every control exists once. */

const SECTION = { visit: "care-visit", ready: "care-ready", summary: "care-summary", appointments: "care-appointments", note: "care-note" } as const;

export default function VisitsComposition({ composition, parts, visit, heading, sublines, packed, landing, followUp, homeDoor = null, timeline, aside, shared, nowMs }: {
  composition: Composition;
  parts: AskSpecialistParts;
  visit: Appointment | null;
  heading: React.ReactNode;
  sublines: React.ReactNode;
  packed: PackedCounts;
  landing: boolean;
  followUp: React.ReactNode;
  /** "I have recommendations for home" (the landing's home-program door). */
  homeDoor?: React.ReactNode;
  timeline: React.ReactNode;
  aside: React.ReactNode;
  shared: React.ReactNode;
  nowMs: number;
}) {
  const { childProfile, setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const copy = careCopy(uiLang);
  const c = copy.visits;
  const desk = composition === "desk";
  const teacher = parts.isTeacher;
  const apptsCol = useChildCollection<Appointment>(childProfile.id, "appointments");
  const sorted = sortAppointments(apptsCol.items, nowMs);
  const lead = landing && !teacher;

  const bring = !teacher && (
    <section className="care-card care-bring" aria-labelledby="care-bring-title">
      <h3 id="care-bring-title" className="care-t">{t("elev.consult.step.bring")}</h3>
      {parts.bring}
      {parts.packet}
    </section>
  );
  const preview = !teacher && parts.preview && (
    <section className="care-card care-preview" aria-labelledby="care-preview-title">
      <h3 id="care-preview-title" className="care-t">{c.previewHead}</h3>
      {parts.preview}
    </section>
  );
  const share = !teacher && parts.share && (
    <section className="care-card care-share">
      {parts.share}
      {desk && landing && homeDoor}
    </section>
  );

  // V77 (N-Care-D, N-Brief-D): the shell's pill row ends with the day and time, then "Add appointment"
  // (the same action as section 4's head, which the board also draws). Not on #/handoff.
  useShellRowEnd(landing || teacher ? {
    action: { label: t("elev.careNet.appt.add"), onClick: () => openAddAppointment(setActiveTab), icon: "add", testId: "care-row-add-appointment" },
  } : null);

  // V77 (N-Care-D/M): "Worth knowing at {age}" — the shared card bound to today's reviewed
  // Learn pick, leaned toward preparing for a visit; no new developmental sentence. Nothing
  // renders until the catalogue has loaded.
  const msCopy = milestonesV10Copy(uiLang);
  const years = Math.floor(ageYearsFromProfile(childProfile) ?? 0);
  const worthKicker = years >= 1 && years < msCopy.ageWords.length ? msCopy.worthKnowingAt.replace("{age}", msCopy.ageWords[years]) : msCopy.worthKnowing;
  const worth = landing ? (
    <div className="care-know" data-testid="care-worth-knowing">
      <NowWorthKnowing lang={uiLang === "he" ? "he" : "en"} kicker={worthKicker} readMinutes={NOW_COPY[uiLang === "he" ? "he" : "en"].readMinutes}
        topicText={CARE_WORTH_TOPIC} composition="phone" now={new Date(nowMs)} source="care-worth-knowing" />
    </div>
  ) : null;

  const addAppointment = (
    <button type="button" className="ds-link care-add" onClick={() => openAddAppointment(setActiveTab)}>
      <Icon name="add" size={18} /> {t("elev.careNet.appt.add")}
    </button>
  );

  return (
    <div className="care-visits">
      <CareStage composition={composition} heading={heading} lead={sublines} />
      <div className="care-visit-top" id={SECTION.visit} data-testid={landing ? "consult-visit-card" : undefined}>
        {lead && <VisitScene visit={visit} packed={packed} build={parts.build} nowMs={nowMs} />}
        <section id={SECTION.ready} className="care-card care-ready">
          {teacher && visit?.whenIso && desk && (
            <p className="small">{copy.brief.nextVisit(uiLang === "en" ? appointmentRoleLabel(visit, t).toLowerCase() : appointmentRoleLabel(visit, t), fmtDayV10(visit.whenIso, uiLang))}</p>
          )}
          <div className="care-who">{parts.audience}</div>
          {!teacher && parts.reason && <div className="care-reason">{parts.reason}</div>}
          {!teacher && parts.visionNote}
          {!lead && parts.build}
          {!desk && landing && !teacher && homeDoor}
        </section>
      </div>

      <section id={SECTION.summary} className="care-sec" aria-labelledby="care-summary-title">
        <h2 id="care-summary-title" className="care-h2">{teacher ? (desk ? copy.brief.stopShare : copy.brief.pageHead) : c.summaryHead}</h2>
        {teacher ? <div className="care-teacher">{parts.teacher}</div> : (
          <div className="care-cols">
            <div className="care-main">{bring}{preview}</div>
            {share && <div className="care-side care-side-stick">{share}</div>}
          </div>
        )}
        {!landing && followUp}
      </section>

      {landing && (
        <section id={SECTION.appointments} className="care-sec" aria-labelledby="care-appointments-title">
          <div className="care-sec-head">
            <h2 id="care-appointments-title" className="care-h2">{c.stopAppointments}</h2>
            <span className="small">{c.appointmentsSub(sorted.upcoming.length, sorted.past.length)}</span>
            {addAppointment}
          </div>
          <div className="care-cols">
            <div className="care-main">
              {timeline}
              {!desk && parts.home}
              {followUp}
            </div>
            <div className="care-side">
              {parts.home && desk && <div className="care-card care-home-practice">{parts.home}</div>}
              {aside}
              <div id={SECTION.note}>{worth}</div>
            </div>
          </div>
          {shared}
        </section>
      )}
    </div>
  );
}
