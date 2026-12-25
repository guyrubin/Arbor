import React, { useMemo, useState } from "react";
import type { FamilyStamps } from "./familyPlanPrimary";
import { PhoneAlertsStatus } from "../phone/PhoneAlertsStatus";
import { useChildCollection } from "../../hooks/useChildCollection";
import { useLanguage } from "../../context/LanguageContext";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { appointmentRoleLabel } from "../../lib/appointmentLabel";
import type { Appointment } from "../../lib/careTrack";
import { dayKey } from "../../lib/familyPlan/model";
import type { FortnightRow } from "../../lib/familyPlan/week";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { fortnightCover } from "./FamilyWeek";
import { adultLabel, dayNum, rangeLabel, weekdayShort, type Lang } from "./format";
import { StateMark, coveredLine, reasonLine, rowBelongsTo, stateWord } from "./weekParts";
import { UsualWeek } from "./UsualWeek";
import { FamilyHead } from "./FamilyHead";
import { AdultAvatar, type AdultIdentity } from "./adultTone";
import { dateChildNames, type PlanKid } from "./dateChildren";

const pad = (n: number) => String(n).padStart(2, "0");

interface VisitRow { id: string; date: string; time: string; title: string }

/** The child's visits inside the fortnight, as plain rows (they need no adult from the plan). */
export function visitsInFortnight(appts: readonly Appointment[], days: readonly string[], roleOf: (a: Appointment) => string): VisitRow[] {
  const first = days[0];
  const last = days[days.length - 1];
  return appts
    .filter((a) => a.whenIso && a.status !== "done")
    .map((a) => {
      const at = new Date(a.whenIso!);
      return Number.isFinite(at.getTime()) ? { id: `visit-${a.id}`, date: dayKey(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, title: roleOf(a) } : null;
    })
    .filter((v): v is VisitRow => !!v && v.date >= first && v.date <= last)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/**
 * The fortnight at a glance: two rows of seven days, each day wearing the state marks of its dates
 * (the same shapes as the rows below, which hold the words and the way in). It is a picture of the
 * list, so it has no controls; each day says its dates to a screen reader.
 */
function FortnightDays({ days, today, rows, visits, lang, c, label }: { days: readonly string[]; today: string; rows: readonly FortnightRow[]; visits: readonly VisitRow[]; lang: Lang; c: FamilyPlanCopy; label: string }) {
  return (
    <ol className="nw-days" aria-label={label}>
      {days.map((d) => {
        const on = rows.filter((r) => r.item.date === d);
        const seen = visits.filter((v) => v.date === d);
        const words = [...on.map((r) => `${r.item.title}, ${stateWord(r.state, c)}`), ...seen.map((v) => c.visitLine(v.title))].join("; ");
        return (
          <li key={d} data-on={on.length + seen.length > 0 ? "true" : undefined} aria-current={d === today ? "date" : undefined}>
            <small aria-hidden="true">{weekdayShort(d, lang)}</small>
            <b aria-hidden="true">{dayNum(d)}</b>
            <span className="m" aria-hidden="true">{on.slice(0, 3).map((r) => <StateMark key={r.item.id} state={r.state} />)}{seen.slice(0, 1).map((v) => <i key={v.id} className="v" />)}</span>
            <span className="fp-visually-hidden">{weekdayShort(d, lang)} {dayNum(d)}{words ? `: ${words}` : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * H08 — Next two weeks on the phone (AB-FamilyWeek-Phone): what needs
 * someone first, then what is coming, for the fourteen days from today.
 * Plan dates and the child's visits merge into one list; a plan date kept
 * for the same visit (the same day and time) is drawn once, as the plan date
 * (the B-DESIGN-09 R4 one-home rule). Plan steps stay on Now. One chip per
 * adult filters the list to the dates that adult has or was asked, with that
 * adult's usual week where a parent entered it (D5); every row
 * opens the date. The one primary: "Who takes this?" for the first date that
 * needs someone. Reminders are in the app only.
 */
export function NextTwoWeeksList({ plan, lang, c, childName, childId, kids, onOpen, onAsk, onAddMessage, onVisit, identity, stamp, tabs }: {
  /** The view switch, placed in the head. */
  tabs?: React.ReactNode;
  plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; childName: string; childId: string;
  /** The household's children: each date names its own (dateChildren), never the child in view. */
  kids?: readonly PlanKid[];
  onOpen: (id: string) => void; onAsk: (id: string) => void; onAddMessage: () => void; onVisit: () => void; identity: AdultIdentity; stamp: FamilyStamps;
}) {
  const { t } = useLanguage();
  const appts = useChildCollection<Appointment>(childId, "appointments");
  const household = kids?.length ? kids : [{ id: childId, name: childName }];
  const [who, setWho] = useState<string | null>(null);
  const f = plan.fortnight;
  const all = [...f.needs, ...f.covered];
  const visits = useMemo(() => {
    const planned = new Set(all.filter((r) => r.item.time).map((r) => `${r.item.date} ${r.item.time}`));
    // A visit already synced into the plan (visitPlanSync: id `visit-<apptId>`) is the plan date; drawn once, even when its time moved.
    const ids = new Set(all.map((r) => r.item.id));
    return visitsInFortnight(appts.items, f.days, (a) => appointmentRoleLabel(a, t)).filter((v) => !planned.has(`${v.date} ${v.time}`) && !ids.has(v.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appts.items, f, t]);
  const mine = (r: FortnightRow) => !who || rowBelongsTo(r.item, who);
  const needs = f.needs.filter(mine);
  const coming = f.covered.filter(mine);
  const showVisits = !who;
  const first = needs.find((r) => r.state === "none" || r.state === "clash") ?? needs[0] ?? null;
  const whoName = who ? adultLabel(plan.roster.adults.find((a) => a.uid === who) ?? { uid: who, email: null }, plan.me.uid, c) : "";
  const empty = all.length === 0 && visits.length === 0;
  const cover = fortnightCover(plan);

  const dateCell = (date: string) => <span className="d">{weekdayShort(date, lang)}<br /><b style={{ fontSize: "var(--fs-body)", color: "var(--ink)" }}>{dayNum(date)}</b></span>;
  const row = (r: FortnightRow) => {
    const sub = r.state === "covered" || r.state === "done" ? coveredLine(r.item, plan, c) : reasonLine(r, plan, c);
    const bring = r.item.prep?.find((p) => !p.done)?.text;
    const forWho = dateChildNames(r.item, household, lang);
    return (
      <li key={r.item.id}>
        <button type="button" className="fw-row" onClick={() => onOpen(r.item.id)} data-state={r.state} data-testid="family-week-row"
          aria-label={c.tokenLabel(r.item.title, `${weekdayShort(r.item.date, lang)} ${dayNum(r.item.date)}${r.item.time ? ` ${r.item.time}` : ""}, ${stateWord(r.state, c)}`)}>
          {dateCell(r.item.date)}
          <span className="t">
            <b dir="auto">{r.item.time ? `${r.item.title}, ${r.item.time}` : r.item.title}</b>
            <bdi>{forWho ? `${forWho} · ` : ""}{sub}{bring ? ` · ${bring}` : ""}</bdi>
          </span>
          <span className="s">{r.item.holder && (r.state === "covered" || r.state === "done") ? <AdultAvatar adult={r.item.holder} id={identity} c={c} size="xs" /> : <StateMark state={r.state} />}{stateWord(r.state, c)}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="fp-col" style={{ gap: 16 }}>
      <section className="fp-col" style={{ gap: 10 }} {...stamp.module("family-week-list-head")} aria-labelledby="nw-title">
        {/* FAMILY-08 (AB-FamilyWeek-Phone 1 and 3): the title is the fortnight's coverage, "6 of 9 covered";
            with one adult chosen it is "Only Yoav's". Each row below carries its own state. */}
        <div><FamilyHead kicker={c.famCrumb(c.views.weeks)} titleId="nw-title" tabs={tabs}
          title={who ? (who === plan.me.uid ? c.onlyYours : c.onlyWhose(whoName)) : cover.total > 0 ? c.coverOf(cover.covered, cover.total) : c.phoneWeekTitle} /></div>
        {!empty && <FortnightDays days={f.days} today={plan.window.today} lang={lang} c={c} label={rangeLabel(f.days[0], f.days[f.days.length - 1], lang, c, true)}
          rows={[...needs, ...coming]} visits={showVisits ? visits : []} />}
        {plan.roster.adults.length > 1 && (
          <div className="fw-chips" role="group" aria-label={c.everyone}>
            <button type="button" aria-pressed={!who} onClick={() => setWho(null)}>{c.everyone}</button>
            {plan.roster.adults.map((a) => (
              <button key={a.uid} type="button" aria-pressed={who === a.uid} onClick={() => setWho(a.uid)}><bdi>{adultLabel(a, plan.me.uid, c)}</bdi></button>
            ))}
          </div>
        )}
      </section>

      <section className="fp-col" style={{ gap: 10 }} {...stamp.module("family-week-list")} aria-labelledby={needs.length > 0 ? "nw-needs" : undefined}>
        {/* D5 (Release 2): one person's view shows their usual week as a parent entered it (AB-FamilyWeek-Phone 3). */}
        {who && <UsualWeek plan={plan} adult={plan.roster.adults.find((a) => a.uid === who) ?? { uid: who, role: "co_parent" }} c={c} />}
        {empty ? <p className="small">{c.fortnightEmpty}</p> : who && needs.length + coming.length === 0 ? <p className="small">{c.filterEmpty}</p> : null}
        {needs.length > 0 && (
          <>
            <h2 className="kicker fw-sec" id="nw-needs" data-tone={who ? undefined : "needs"}>{who ? c.adultHas(whoName, needs.length + coming.length) : c.needsYou(needs.length)}</h2>
            <ol className="fw-list">{needs.map(row)}</ol>
          </>
        )}
        {first ? (
          <button type="button" className="btn primary block" style={{ minHeight: 48 }} onClick={() => onAsk(first.item.id)} {...stamp.primary("who")}
            aria-label={`${c.whoTakes} ${c.tokenLabel(first.item.title, `${weekdayShort(first.item.date, lang)} ${dayNum(first.item.date)}`)}`}>{c.whoTakes}</button>
        ) : (
          <button type="button" className="btn primary block" style={{ minHeight: 48 }} onClick={onAddMessage} {...stamp.primary("add")}>{c.addMessage}</button>
        )}
        {(coming.length > 0 || (showVisits && visits.length > 0)) && (
          <>
            <h2 className="kicker fw-sec">{c.comingUp}</h2>
            <ol className="fw-list">
              {[
                ...coming.map((r) => ({ key: r.item.id, sort: `${r.item.date} ${r.item.time ?? ""}`, node: row(r) })),
                ...(showVisits ? visits : []).map((v) => ({
                  key: v.id, sort: `${v.date} ${v.time}`,
                  node: (
                    <li key={v.id}>
                      <button type="button" className="fw-row visit" onClick={onVisit} data-testid="family-week-visit">
                        {dateCell(v.date)}
                        <span className="t"><b dir="auto">{c.visitLine(v.title)}, {v.time}</b><bdi>{childName}</bdi></span>
                        <span className="s" />
                      </button>
                    </li>
                  ),
                })),
              ].sort((a, b) => a.sort.localeCompare(b.sort)).map((x) => <React.Fragment key={x.key}>{x.node}</React.Fragment>)}
            </ol>
          </>
        )}
        {/* H29: the honest phone-alert line (Settings › On your phone holds the switch). */}
        <PhoneAlertsStatus lang={lang} />
      </section>
    </div>
  );
}
