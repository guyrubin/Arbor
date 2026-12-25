/**
 * FAMILY-06 rehome: the retired "This week" view's requests timeline and its
 * "Where each thing stands" counts now live on the inbox, so every open ask
 * and every queued reminder across all dates is still in one place, with the
 * page-level "Add to my calendar" for every open date. Counts, never a
 * verdict; each line opens its date.
 */
import React from "react";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";
import { standing } from "../../lib/familyPlan/week";
import { PhoneAlertsStatus } from "../phone/PhoneAlertsStatus";
import { Icon } from "../ui/Icon";
import { FoldCard } from "./FamilyHead";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultLabel, momentLabel, type Lang } from "./format";

export interface RequestLine { key: string; at: number; id: string; sent: boolean; line: string }

/** Every open ask (sent) and every queued reminder, soonest first. */
export function requestLines(plan: Pick<FamilyPlanApi, "openRequests" | "reminders" | "me" | "roster">, c: FamilyPlanCopy): RequestLine[] {
  const forWhom = (uid: string | null) => (uid && uid !== plan.me.uid
    ? c.forAdult(adultLabel(plan.roster.adults.find((a) => a.uid === uid) ?? { uid, email: null }, plan.me.uid, c))
    : c.forYou);
  return [
    ...plan.openRequests.filter((d) => d.request).map((d) => ({
      key: `r-${d.id}`, at: Date.parse(d.request!.askedAt), id: d.id, sent: true,
      line: c.alineRequest(adultLabel({ uid: d.request!.toUid, email: d.request!.toEmail }, plan.me.uid, c)),
    })),
    ...plan.reminders.map((r) => ({
      key: r.id, at: r.atMs, id: r.dateId, sent: false,
      line: r.kind === "ask_unanswered" ? c.askReminder(r.item.title) : c.alineReminder(r.item.title, forWhom(r.forUid)),
    })),
  ].sort((x, y) => x.at - y.at);
}

export function RequestsCard({ plan, lang, c, onOpen, onCalendar, fold = false }: {
  /** The phone folds the timeline under its title. */
  fold?: boolean;
  plan: FamilyPlanApi; lang: Lang; c: FamilyPlanCopy; onOpen: (id: string) => void; onCalendar: () => void;
}) {
  const lines = requestLines(plan, c);
  const s = standing(plan.dates);
  const openCount = plan.dates.filter((d) => d.status === "open").length;
  const counts: { key: string; label: string; n: number; icon: string }[] = [
    { key: "asked", label: c.asked, n: s.asked.length, icon: "upload" },
    { key: "accepted", label: c.accepted, n: s.accepted.length, icon: "check" },
    { key: "done", label: c.done, n: s.done.length, icon: "flag" },
  ];
  return (
    <section className="vt fi-rail-card" data-testid="family-plan-requests" aria-labelledby="fi-req-h">
      <FoldCard fold={fold} title={c.requestsReminders} titleId="fi-req-h" sub={lines.length > 0 ? lines.length : undefined}>
      {lines.length === 0 ? <p className="small">{c.noReminders}</p> : (
        <ol className="fi-req">
          {lines.map((it) => (
            <li key={it.key}>
              <button type="button" onClick={() => onOpen(it.id)}>
                <span className={`fi-req-ic${it.sent ? "" : " q"}`} aria-hidden="true"><Icon name="notifications" size={16} /></span>
                <span className="fi-req-t"><b>{momentLabel(it.at, lang)}</b><bdi>{it.line}</bdi></span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {/* The retired "Where each thing stands": three counts, no verdict. */}
      {plan.dates.length > 0 && <dl className="fi-stand" aria-label={c.standingTitle}>
        {counts.map((k) => (
          <div key={k.key} data-standing={k.key}>
            <dt><Icon name={k.icon} size={14} />{k.label}</dt>
            <dd>{k.n}</dd>
          </div>
        ))}
      </dl>}
      <PhoneAlertsStatus lang={lang} />
      <button type="button" className="btn ghost sm" style={{ minHeight: 44, alignSelf: "flex-start" }} disabled={!openCount} onClick={onCalendar} data-testid="family-plan-calendar-all">
        <Icon name="download" size={16} />{c.addToCalendar}
      </button>
      </FoldCard>
    </section>
  );
}
