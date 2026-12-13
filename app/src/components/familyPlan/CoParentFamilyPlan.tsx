import React, { useCallback, useEffect, useRef, useState } from "react";
import { coParentApi, CoParentError } from "../../lib/coParentApi";
import type { CoParentFamilyPlan as Plan, CoParentPlanDate } from "../../lib/familyPlan/coParentView";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import { familyPlanToIcs } from "../../lib/familyPlan/ics";
import { defaultIcsEgressDeps, saveIcsFile } from "../../lib/careTrack";
import { track } from "../../lib/analytics";
import { trackPlanDateCovered } from "../../lib/arborEvents";
import { DsRoot, Token } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import { familyPlanCopy } from "./familyPlanCopy";
import { ThreadLine } from "./ReviewSheet";
import { clockLabel, dayNum, momentLabel, weekdayShort, whenLabel, type Lang } from "./format";
import "./familyPlan.css";

/** A calendar file from the co-parent's view of one date (name and time only). */
const asIcsRow = (d: CoParentPlanDate): FamilyPlanDate => ({
  id: d.id, kind: d.kind, title: d.title, date: d.date, ...(d.time ? { time: d.time } : {}), origin: "manual", version: d.version,
  status: "open", history: [], createdBy: "", createdAt: "", updatedAt: "",
});

/**
 * Family plan v1 — what a co-parent who joined the family sees in their
 * workspace (sharing/CoParentGate): the requests addressed to them, each with
 * the asker's note and the message line, answered yes / not this one for the
 * version asked; the dates they have, which they mark done; and the rest of
 * the week's dates. Everything goes through the server on the live grant.
 */
export default function CoParentFamilyPlan({ grantId, lang, initial = null }: { grantId: string; lang: Lang; /** A plan already read (the static render tests); it is re-read on mount. */ initial?: Plan | null }) {
  const c = familyPlanCopy[lang];
  const [plan, setPlan] = useState<Plan | null>(initial);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">(initial ? "ready" : "loading");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; text: string; error?: boolean } | null>(null);
  const [calendar, setCalendar] = useState(true);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  const load = useCallback(async () => {
    try {
      const next = await coParentApi.familyPlan(grantId);
      if (live.current) { setPlan(next); setState("ready"); }
    } catch {
      if (live.current) setState("unavailable");
    }
  }, [grantId]);
  useEffect(() => { void load(); }, [load]);

  // A name from a sign-in email starts with a capital, as the boards draw it ("Maya").
  const nameOf = (email?: string | null) => { const n = email ? email.split("@")[0] : ""; return n ? n.charAt(0).toUpperCase() + n.slice(1) : c.coParent; };
  const replace = (row: CoParentPlanDate) => setPlan((p) => p && { ...p, dates: p.dates.map((d) => (d.id === row.id ? row : d)) });

  const answer = async (d: CoParentPlanDate, a: "yes" | "no") => {
    setBusy(d.id); setNotice(null);
    try {
      const row = await coParentApi.answerFamilyPlan(grantId, d.id, a, d.version);
      replace(row);
      track("family_plan_answered", { answer: a });
      // A2-01: the co-parent's yes landed, so the date is covered.
      if (a === "yes" && d.state !== "has" && row.state === "has") trackPlanDateCovered("co_parent");
      setNotice({ id: d.id, text: a === "yes" ? c.coYouHaveIt : c.coCant });
      if (a === "yes" && calendar) {
        const file = familyPlanToIcs([asIcsRow(row)], Date.now());
        if (file) await saveIcsFile(file, defaultIcsEgressDeps());
      }
    } catch (e) {
      if (e instanceof CoParentError && e.code === "date_changed") { setNotice({ id: d.id, text: c.coChanged }); await load(); }
      else setNotice({ id: d.id, text: c.coError, error: true });
    } finally { setBusy(null); }
  };

  const done = async (d: CoParentPlanDate) => {
    setBusy(d.id); setNotice(null);
    try {
      replace(await coParentApi.doneFamilyPlan(grantId, d.id));
      track("family_plan_done", { by_role: "co_parent" });
      setNotice({ id: d.id, text: c.coDoneSaved });
    } catch { setNotice({ id: d.id, text: c.coError, error: true }); }
    finally { setBusy(null); }
  };

  /** H36: hand back a date you have; it returns to Nobody yet for the owner (no message is sent outside Arbor). */
  const handBack = async (d: CoParentPlanDate) => {
    setBusy(d.id); setNotice(null);
    try {
      replace(await coParentApi.handBackFamilyPlan(grantId, d.id));
      track("family_plan_handed_back", {});
      setNotice({ id: d.id, text: c.coHandedBack(nameOf(plan?.ownerEmail)) });
    } catch { setNotice({ id: d.id, text: c.coError, error: true }); }
    finally { setBusy(null); }
  };

  if (state === "loading") return <p role="status" className="text-sm">{c.loading}</p>;
  if (state === "unavailable" || !plan) return <p className="text-sm" style={{ color: "var(--arbor-muted)" }}>{c.coUnavailable}</p>;
  const forYou = plan.dates.filter((d) => d.status === "open" && d.request?.forYou && d.request.status === "asked");
  const yours = plan.dates.filter((d) => d.holderIsYou && d.status !== "cancelled");
  // H36: a date you have and have not done yet is a task card of its own.
  const tasks = yours.filter((d) => d.status === "open");
  const others = plan.dates.filter((d) => !forYou.includes(d) && !tasks.includes(d));
  const child = plan.childName || c.coParent;
  const who = nameOf(plan.ownerEmail);

  return (
    <DsRoot className="fp" data-testid="coparent-family-plan">
      <section className="fp-col" style={{ gap: 12 }} aria-labelledby="cp-fp-h">
        <h2 className="title" id="cp-fp-h">{c.coTitle}</h2>
        {forYou.length === 0 && <p className="small">{c.coNoRequests}</p>}
        {forYou.map((d) => (
          <article key={d.id} className="scene plan" style={{ padding: 16, gap: 12 }} aria-labelledby={`cp-${d.id}`}>
            <span className="kicker"><bdi>{c.coAsksYou(who)}</bdi></span>
            <h3 className="title" style={{ fontSize: "var(--fs-h3)", lineHeight: 1.15 }}>{c.coCanYou}</h3>
            <div className="line" style={{ gap: 14, alignItems: "center" }}>
              <div className="fp-big" aria-hidden="true"><small>{weekdayShort(d.date, lang)}</small><b>{dayNum(d.date)}</b>{d.time && <span>{d.time}</span>}</div>
              <div className="fp-col" style={{ gap: 4, minWidth: 0 }}>
                <b id={`cp-${d.id}`} dir="auto" style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: "var(--fs-lede)", lineHeight: 1.2 }}>{d.title}</b>
                <span className="small">{c.kinds[d.kind]} · {whenLabel(d, lang)}</span>
                {d.previous.length > 0 && <span className="small">{c.wasTime(whenLabel(d.previous[d.previous.length - 1], lang))}</span>}
              </div>
            </div>
            {d.request?.note && (
              <div className="fp-thread" style={{ boxShadow: "inset 0 0 0 2px var(--ink)" }}>
                <span className="av sm" aria-hidden="true">{who[0]?.toUpperCase()}</span>
                <span><span className="small"><bdi>{who}</bdi> · {momentLabel(d.request.askedAt, lang)}</span><q dir="auto" style={{ display: "block" }}>{d.request.note}</q></span>
              </div>
            )}
            {/* H36 (AB-FamilyWeek-Phone, the caregiver card): after yes, only what this date needs. */}
            <OnlyWhatYouNeed d={d} c={c} />
            {/* FA-Accept: the answers stacked, the yes first. */}
            <div className="fp-col" style={{ gap: 8 }}>
              <button type="button" className="btn primary block" style={{ minHeight: 52 }} disabled={busy === d.id} onClick={() => void answer(d, "yes")}><Icon name="check" size={18} />{c.coTakeIt}</button>
              <button type="button" className="btn ghost block" style={{ minHeight: 52, background: "var(--card)" }} disabled={busy === d.id} onClick={() => void answer(d, "no")}>{c.coCant}</button>
            </div>
            <label className="fp-check"><input type="checkbox" checked={calendar} onChange={(e) => setCalendar(e.target.checked)} />{c.coAddCalendar}</label>
            {/* FA-Accept: what the yes means — asked, accepted, done — then the version it is for. */}
            <section className="fp-col" style={{ gap: 8 }} aria-labelledby={`cp-yes-${d.id}`}>
              <h4 className="h3" id={`cp-yes-${d.id}`}>{c.coYesTitle}</h4>
              <div className="nx-yes s0" role="list" aria-label={`${c.asked}, ${c.accepted}, ${c.done}`}>
                <div className="stp" role="listitem"><span className="nd on" aria-hidden="true"><Icon name="upload" size={22} /></span><b>{c.asked}</b><span>{c.coStepAsked}</span></div>
                <div className="stp" role="listitem"><span className="nd off" aria-hidden="true"><Icon name="check" size={22} /></span><b>{c.accepted}</b><span>{c.coStepAccepted}</span></div>
                <div className="stp" role="listitem"><span className="nd off" aria-hidden="true"><Icon name="flag" size={22} /></span><b>{c.done}</b><span>{c.coStepDone}</span></div>
              </div>
              <p className="small">{c.coYesFor(d.request?.forVersion ?? d.version)} {c.coYesMeans}</p>
            </section>
            <p className="small"><bdi>{c.coOnlyThis(child)}</bdi></p>
            {notice?.id === d.id && <p role={notice.error ? "alert" : "status"} className={notice.error ? "fp-err" : "small"}>{notice.text}</p>}
          </article>
        ))}
        {tasks.map((d) => (
          <article key={d.id} className="scene plan" style={{ padding: 16, gap: 12 }} aria-labelledby={`cp-t-${d.id}`} data-testid="coparent-task">
            <span className="kicker">{c.coYouHaveIt}</span>
            <div className="line" style={{ gap: 14, alignItems: "center" }}>
              <div className="fp-big has" aria-hidden="true"><small>{weekdayShort(d.date, lang)}</small><b>{dayNum(d.date)}</b>{d.time && <span>{d.time}</span>}</div>
              <div className="fp-col" style={{ gap: 4, minWidth: 0 }}>
                <b id={`cp-t-${d.id}`} dir="auto" style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: "var(--fs-lede)", lineHeight: 1.2 }}>{d.title}</b>
                <span className="small">{c.kinds[d.kind]} · {whenLabel(d, lang)}</span>
              </div>
            </div>
            <OnlyWhatYouNeed d={d} c={c} />
            <button type="button" className="btn primary block" style={{ minHeight: 52 }} disabled={busy === d.id} onClick={() => void done(d)}><Icon name="check" size={18} />{c.coMarkDone}</button>
            <section className="fp-col" style={{ gap: 6 }} aria-labelledby={`cp-chg-${d.id}`}>
              <h4 className="h3" id={`cp-chg-${d.id}`} style={{ fontSize: "var(--fs-body)" }}>{c.coIfChanges}</h4>
              <button type="button" className="btn ghost block" style={{ minHeight: 48, background: "var(--card)" }} disabled={busy === d.id} onClick={() => void handBack(d)} data-testid="coparent-handback">{c.coHandBack}</button>
              <p className="small"><bdi>{c.coHandBackNote(who)}</bdi></p>
            </section>
            <p className="small"><bdi>{c.coOnlyThis(child)}</bdi></p>
            {notice?.id === d.id && <p role={notice.error ? "alert" : "status"} className={notice.error ? "fp-err" : "small"}>{notice.text}</p>}
          </article>
        ))}
        {others.length > 0 && <h3 className="h3">{c.coPlanTitle}</h3>}
        {others.map((d) => (
          <div key={d.id} className="nx-co" style={{ cursor: "default" }}>
            <span className="cp"><Token kind="date" state={d.state === "has" ? "solid" : d.state === "asked" ? "open" : "none"} size="lg" label={`${d.title}, ${whenLabel(d, lang)}`}>{dayNum(d.date)}</Token></span>
            <span className="ct">
              <b dir="auto">{d.title}</b>
              <span>{whenLabel(d, lang)} · {d.status === "done" ? (d.doneAt ? c.coDoneAt(clockLabel(d.doneAt, lang)) : c.done) : d.holderIsYou ? c.coYouHaveIt : d.state === "has" ? c.stateHas(nameOf(d.holderEmail)) : c.stateNone}</span>
              {notice?.id === d.id && <span role={notice.error ? "alert" : "status"} className={notice.error ? "fp-err" : "small"}>{notice.text}</span>}
            </span>
            <span />
          </div>
        ))}
      </section>
    </DsRoot>
  );
}

/** H36: "After yes, only what you need" — the date's own prep and the message line, nothing of the child's record. */
function OnlyWhatYouNeed({ d, c }: { d: CoParentPlanDate; c: ReturnType<typeof copyOf> }) {
  if (!d.prep.length && !d.sourceLine) return null;
  return (
    <section className="fp-col" style={{ gap: 6 }} aria-label={c.coOnlyWhatYouNeed}>
      <span className="small" style={{ fontWeight: 600 }}>{c.coOnlyWhatYouNeed}</span>
      {d.prep.length > 0 && (
        <ul className="cp-need">
          {d.prep.map((p, i) => <li key={i} dir="auto">{p.text}</li>)}
        </ul>
      )}
      {d.sourceLine && (
        <div className="fp-col" style={{ gap: 4 }}>
          <span className="small">{c.coFromMessage(d.request?.forVersion ?? d.version)}</span>
          <ThreadLine line={d.sourceLine} quote={d.sourceLine} />
        </div>
      )}
    </section>
  );
}

const copyOf = (lang: Lang) => familyPlanCopy[lang];
