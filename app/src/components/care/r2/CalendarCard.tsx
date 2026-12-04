import React, { useState } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { defaultIcsEgressDeps, saveIcsFile } from "../../../lib/careTrack";
import { familyPlanToIcs } from "../../../lib/familyPlan/ics";
import { addDays, dayKey, type FamilyPlanAdult, type FamilyPlanDate } from "../../../lib/familyPlan/model";
import { careR2Copy } from "./careR2Copy";
import { usePhoneSettings } from "../../../lib/usePhoneSettings";
import { requestOpenSettings } from "../../layout/settingsBus";

/* H20 — "Visits in your own calendar" (CAP-Device): the family's dates and
   Care visits for the next two weeks as one calendar file for Google, Apple
   or Outlook, each with who takes it. The parent picks the kinds; titles
   carry the child's name only when the parent turns it on. H32: those
   choices live once, in Settings › On your phone; this card reads them. */

export function calendarRows(dates: readonly FamilyPlanDate[], kinds: { plan: boolean; visits: boolean }, nowMs: number): FamilyPlanDate[] {
  const from = dayKey(new Date(nowMs));
  const to = addDays(from, 14);
  return dates.filter((d) => d.status === "open" && d.date >= from && d.date <= to && (d.origin === "visit" ? kinds.visits : kinds.plan));
}

/** CARE-06 (AB-Care-D / AB-Care-Phone): no calendar card on Care. The export is one
 *  link on the next-visit line; what goes in it (kinds, the child's name) stays in
 *  Settings › On your phone, read here as before. */
export function CalendarLink({ childName, dates, adults, meUid, nowMs, className = "c2-link" }: {
  childName: string;
  dates: readonly FamilyPlanDate[];
  adults: readonly FamilyPlanAdult[];
  meUid: string;
  nowMs: number;
  className?: string;
}) {
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang).calendar;
  const p = careR2Copy(uiLang).practice;
  const you = careR2Copy(uiLang).person.you;
  const { calendar: choice } = usePhoneSettings();
  const [state, setState] = useState<"idle" | "saved" | "none">("idle");
  const kinds = { plan: choice.kinds.familyPlan, visits: choice.kinds.care };
  const who = (d: FamilyPlanDate) => {
    const h = d.holder;
    if (!h) return "";
    const adult = adults.find((a) => a.uid === h.uid) ?? h;
    const label = adult.uid === meUid ? you : (adult.email ?? "").split("@")[0];
    return label ? c.takes(label) : "";
  };
  const save = async () => {
    const rows = calendarRows(dates, kinds, nowMs);
    const file = familyPlanToIcs(rows, Date.now(), { whoOf: who, ...(choice.showChildName && childName ? { titlePrefix: childName } : {}) });
    if (!file) { setState("none"); return; }
    await saveIcsFile(file, defaultIcsEgressDeps());
    setState("saved");
  };
  return (
    <>
      <button type="button" className={className} disabled={!kinds.plan && !kinds.visits} onClick={() => void save()} data-testid="care-calendar-link">{p.calendar}</button>
      {state !== "idle" && <span role="status" className="c2-cal-status">{state === "saved" ? p.calendarSaved : p.calendarNone}</span>}
    </>
  );
}

export default function CalendarCard({ childName, dates, adults, meUid, nowMs }: {
  childName: string;
  dates: readonly FamilyPlanDate[];
  adults: readonly FamilyPlanAdult[];
  meUid: string;
  nowMs: number;
}) {
  const { uiLang } = useLanguage();
  const c = careR2Copy(uiLang).calendar;
  const you = careR2Copy(uiLang).person.you;
  // H32: the kinds and the name choice live once, in Settings › On your phone
  // (lib/phoneSettings); this card reads them and links there to change them.
  const { calendar: choice } = usePhoneSettings();
  const plan = choice.kinds.familyPlan;
  const visits = choice.kinds.care;
  const names = choice.showChildName;
  const [state, setState] = useState<"idle" | "saved" | "none">("idle");
  const rows = calendarRows(dates, { plan, visits }, nowMs);
  const who = (d: FamilyPlanDate) => {
    const h = d.holder;
    if (!h) return "";
    const adult = adults.find((a) => a.uid === h.uid) ?? h;
    const label = adult.uid === meUid ? you : (adult.email ?? "").split("@")[0];
    return label ? c.takes(label) : "";
  };
  const save = async () => {
    const file = familyPlanToIcs(rows, Date.now(), { whoOf: who, ...(names && childName ? { titlePrefix: childName } : {}) });
    if (!file) { setState("none"); return; }
    await saveIcsFile(file, defaultIcsEgressDeps());
    setState("saved");
  };
  const going = [plan && c.plan, visits && c.visits, choice.kinds.routines && c.routines].filter(Boolean).join(" · ");
  return (
    <section className="c2-card" aria-labelledby="c2-cal-t" data-testid="care-calendar">
      <h2 id="c2-cal-t" className="c2-hd kicker"><i aria-hidden="true" />{c.title}</h2>
      <p className="c2-small">{c.sub}</p>
      <p className="c2-body" data-testid="care-calendar-kinds">{going || c.nothingChosen}</p>
      <p className="c2-small">{names ? c.namesOn(childName) : c.namesNote(childName)}</p>
      <div className="c2-between">
        <button type="button" className="c2-btn line" disabled={!plan && !visits} onClick={() => void save()} data-testid="care-calendar-save">{c.save}</button>
        <button type="button" className="c2-btn line" onClick={() => requestOpenSettings({ focus: "phone" })} data-testid="care-calendar-settings">{c.change}</button>
      </div>
      {state !== "idle" && <p role="status" className="c2-small">{state === "saved" ? c.saved : c.none}</p>}
    </section>
  );
}
