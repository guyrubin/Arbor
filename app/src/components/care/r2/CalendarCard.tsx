import React, { useState } from "react";
import { useLanguage } from "../../../context/LanguageContext";
import { defaultIcsEgressDeps, saveIcsFile } from "../../../lib/careTrack";
import { familyPlanToIcs } from "../../../lib/familyPlan/ics";
import { addDays, dayKey, type FamilyPlanAdult, type FamilyPlanDate } from "../../../lib/familyPlan/model";
import { careR2Copy } from "./careR2Copy";

/* H20 — "Visits in your own calendar" (CAP-Device): the family's dates and
   Care visits for the next two weeks as one calendar file for Google, Apple
   or Outlook, each with who takes it. The parent picks the kinds; titles
   carry the child's name only when the parent turns it on. */

export function calendarRows(dates: readonly FamilyPlanDate[], kinds: { plan: boolean; visits: boolean }, nowMs: number): FamilyPlanDate[] {
  const from = dayKey(new Date(nowMs));
  const to = addDays(from, 14);
  return dates.filter((d) => d.status === "open" && d.date >= from && d.date <= to && (d.origin === "visit" ? kinds.visits : kinds.plan));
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
  const [plan, setPlan] = useState(true);
  const [visits, setVisits] = useState(true);
  const [names, setNames] = useState(false);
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
  const toggle = (id: string, label: string, on: boolean, set: (v: boolean) => void, note?: string) => (
    <div className="c2-between" style={{ flexWrap: "nowrap" }}>
      <span className="min-w-0"><span className="c2-body">{label}</span>{note && <><br /><span className="c2-small">{note}</span></>}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className="c2-tg" id={id} onClick={() => { set(!on); setState("idle"); }}><i aria-hidden="true" /></button>
    </div>
  );
  return (
    <section className="c2-card" aria-labelledby="c2-cal-t" data-testid="care-calendar">
      <h2 id="c2-cal-t" className="c2-hd kicker"><i aria-hidden="true" />{c.title}</h2>
      <p className="c2-small">{c.sub}</p>
      {toggle("c2-cal-plan", c.plan, plan, setPlan)}
      {toggle("c2-cal-visits", c.visits, visits, setVisits)}
      {toggle("c2-cal-names", c.names(childName), names, setNames, c.namesNote(childName))}
      <button type="button" className="c2-btn line" style={{ alignSelf: "flex-start" }} disabled={!plan && !visits} onClick={() => void save()} data-testid="care-calendar-save">{c.save}</button>
      {state !== "idle" && <p role="status" className="c2-small">{state === "saved" ? c.saved : c.none}</p>}
    </section>
  );
}
