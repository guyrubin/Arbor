import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { useAuth } from "../../context/AuthContext";
import { readAttempt } from "../../actionLoop/model";
import { useArbor } from "../../context/ArborContext";
import { useProfileOptional } from "../../context/ProfileContext";
import { goToRoute } from "../../hooks/useHashQuery";
import { whenLabel } from "../familyPlan/format";
import { familyPlanCopy } from "../familyPlan/familyPlanCopy";
import { useWeekDecision, weekReceiptText } from "./useWeekDecision";
import { openWeekDecision, weekReturnRange } from "./weekNavigation";
import { isolate } from "../../lib/bidi";
import { fmtDayTimeV10, fmtDayV10, fmtTimeV10 } from "../../lib/formatDate";
import { appointmentRoleLabel } from "../../lib/appointmentLabel";
import { COMPANION_PLACES, CARE_DOOR, CARE_SHORT } from "../../lib/companionPlaces";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import type { ComingItem, NeedItem, PlaceId, PlaceTile, WeekRange } from "../../lib/week/weekAtGlance";
import type { ActiveTab } from "../../lib/routes";
import { useFamilyWeek, type FamilyWeek } from "./useFamilyWeek";
import { WEEK_COPY, type WeekCopy } from "./weekCopy";
import PlaceScene from "../scene/PlaceScene";
import WeekSevenDays from "./WeekSevenDays";
import "./week.css";

/**
 * H14 (Arbor 2.0) — Now › Week, the family half (board AB-Week-D): the page's
 * h1 "Your week, at a glance", the range (This week · Last 4 weeks), Arbor's
 * summary from the record, "Needs you, across Arbor" (DS-Objects: the one
 * queue of decisions; its count is the badge on the Week tab) beside "Coming
 * up" with the week's coverage line, then the children one line each and
 * every place as a count over six weeks. The active child's week (the v10.1
 * report) follows on the same page (WeeklyTab).
 *
 * Product law: counts, never a grade; one filled button per card (the
 * queue's first row); Take it and Mark done act in place with a receipt and
 * Undo; every other row opens the thing's own home.
 */

type Lang = "en" | "he";

const NEED_ICON: Record<NeedItem["kind"], string> = {
  // polish 2 Dec (AB-Week-D render): the clash is the pickup's house, Arbor's notes the leaf of My child —
  // read from its one source (lib/companionPlaces), never a literal place glyph (iconFamily guard).
  nobody: "person_add", asked: "send", clash: "home", change: "sync", deadline: "description", visit: "diversity_1",
  notes: COMPANION_PLACES.find((x) => x.id === "child")!.icon,
};

const PLACE_ROUTE: Record<PlaceId, ActiveTab> = { child: "timeline", together: "practice", family: "family-plan", care: "consult", foryou: "masterclasses" };
/** Polish 2 Dec: the shell's place glyphs, from their one source (lib/companionPlaces). */
const placeIcon = (id: PlaceId): string => id === "care" ? CARE_DOOR.icon : COMPANION_PLACES.find((x) => x.id === (id === "foryou" ? "learn" : id))!.icon;

/** NOW-06: the child's whole-week report, behind one link from the My child place card. */
const REPORT_LINK = {
  en: (name: string) => `${name}’s week, in full`,
  he: (name: string) => `השבוע של ${name}, במלואו`,
} as const;

function placeName(id: PlaceId, lang: Lang): string {
  if (id === "care") return CARE_SHORT[lang];
  const key = id === "foryou" ? "learn" : id;
  const p = COMPANION_PLACES.find((x) => x.id === key);
  return p ? p[lang] : id;
}

/** "Thu 19" / "יום ה׳, 19": the coming-up day without the month (the week is in the eyebrow). */
function shortDay(ms: number, lang: Lang): string {
  return isolate(new Date(ms).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB", { weekday: "short", day: "numeric" }), lang);
}

function adultName(uid: string, email: string | null, meUid: string, c: WeekCopy): string {
  if (uid === meUid) return c.who.you;
  const local = (email ?? "").split("@")[0];
  return local ? local.charAt(0).toLocaleUpperCase() + local.slice(1) : c.who.coParent;
}

export default function WeekAtGlance({ phone = false, week: injected }: { phone?: boolean; week?: FamilyWeek }) {
  const { childProfile } = useArbor();
  const [range, setRange] = useState<WeekRange>(() => weekReturnRange() ?? "week");
  const live = useFamilyWeek({ range });
  const fw = injected ?? live;
  return <WeekPage key={JSON.stringify([fw.meUid, childProfile.id])} fw={fw} phone={phone} range={range} setRange={setRange} />;
}

function WeekPage({ fw, phone, range, setRange }: { fw: FamilyWeek; phone: boolean; range: WeekRange; setRange: (r: WeekRange) => void }) {
  const { uiLang, t } = useLanguage();
  const lang: Lang = uiLang === "he" ? "he" : "en";
  const c = WEEK_COPY[lang];
  const { model, children, meUid, now } = fw;
  const { childProfile, actionLoop, actionLoopConfirmed } = useArbor();
  const from = new Date(model.weekStartMs);
  if (range === "month") from.setDate(from.getDate() - 21);
  // Only the current child's confirmed ledger. No sibling rollup or inferred benefit.
  const reports = actionLoopConfirmed ? (actionLoop ?? []).filter(row => {
    const time = Date.parse(row.outcomeAt ?? row.acceptedAt);
    return row.status === "completed" && (row.held || row.adultAction || row.familyImpact || row.childResponse || row.triedIt)
      && time >= from.getTime() && time <= now.getTime();
  }) : [];
  const profileCtx = useProfileOptional();
  const { user } = useAuth();
  const page = useRef<HTMLDivElement>(null);
  const pair = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const focusOnReturn = useRef(!!weekReturnRange());
  const [narrow, setNarrow] = useState(false);
  const stacked = phone || narrow;
  const [selected, setSelected] = useState<string | null>(null);
  const selectedNeed = model.needs.find(n => n.key === selected && n.kind === "change");
  const ref = selectedNeed?.rows[0];
  const date = ref && fw.planOf(ref.childId)?.items.find(d => d.id === ref.dateId);
  const review = date?.pendingChange ? date : null;
  const focusDecision = () => {
    const target = page.current?.querySelector<HTMLElement>(".wk14-act") ?? page.current?.querySelector<HTMLElement>("#week-title");
    target?.focus();
  };
  const settle = (done: boolean) => {
    if (done) setSelected(null);
    requestAnimationFrame(() => {
      const control = page.current?.querySelector<HTMLElement>(".wk14-receipt button");
      if (control) control.focus();
      else focusDecision();
    });
  };
  const { receipt, busy, undo, retry, act } = useWeekDecision(fw, { uid: meUid, role: "owner", email: user?.email ?? null }, settle);
  useEffect(() => {
    const node = pair.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 704));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!focusOnReturn.current || (fw.planLoaded === false && !fw.planError)) return;
    const id = requestAnimationFrame(() => {
      focusOnReturn.current = false;
      const { weekReturn: _range, ...rest } = window.history.state ?? {};
      window.history.replaceState(rest, "");
      focusDecision();
    });
    return () => cancelAnimationFrame(id);
  }, [fw.planLoaded, fw.planError]);

  const closeReview = () => {
    if (busy) return;
    setSelected(null);
    if (opener.current?.isConnected) opener.current.focus();
    else focusDecision();
  };

  useEffect(() => {
    if (!selected) return;
    if (!review && !busy) {
      setSelected(null);
      focusDecision();
    }
  }, [selected, review, busy]);

  const nameOf = useCallback((id: string) => isolate(children.find((p) => p.id === id)?.name.trim().split(/\s+/)[0] ?? "", lang), [children, lang]);
  const namesOf = useCallback((ids: readonly string[]) => {
    const names = ids.map(nameOf).filter(Boolean);
    return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")}${c.and}${names[names.length - 1]}`;
  }, [nameOf, c.and]);

  /* Open a home for one child: the active child moves first when it is a sibling's. */
  const openFor = (childId: string | undefined, route: ActiveTab, params: Record<string, string> = {}) => {
    if (childId && childId !== childProfile.id) profileCtx?.setActiveChild(childId);
    goToRoute(route, params);
  };

  const onNeed = (item: NeedItem, button: HTMLButtonElement) => {
    if (busy) return;
    switch (item.action) {
      case "take":
      case "done":
        act(item);
        return;
      case "plan":
        if (item.kind === "change") {
          if (selected === item.key) closeReview();
          else {
            opener.current = button;
            setSelected(item.key);
          }
        } else if (item.rows[0]) openWeekDecision(range, item.rows[0].dateId);
        return;
      case "prepare":
        openFor(item.childIds[0], "consult");
        return;
      case "review":
        if (item.childIds[0] === childProfile.id) openWeekDecision(range);
    }
  };

  const whenOf = (at: number | null, timed: boolean) => (at === null ? "" : timed ? fmtDayTimeV10(at, lang, now) : fmtDayV10(at, lang, now));
  const needTitle = (n: NeedItem) =>
    n.kind === "visit" && n.at !== null ? c.visitTitle(fmtDayV10(n.at, lang, now)) : n.kind === "notes" ? c.notesTitle(n.count ?? 0) : n.title;
  /* polish 2 Dec (AB-Week-D): "Dylan · back by Wed 18, 08:00"; the visit's day is in its title. */
  const needSub = (n: NeedItem) => {
    const when = whenOf(n.at, n.timed);
    // A2-03: a family date (it names no child) is not put on any child's name.
    const who = n.family ? "" : namesOf(n.childIds);
    if (n.kind === "deadline") return [who, when ? c.sub.deadline(when) : ""].filter(Boolean).join(" · ");
    const kind = n.kind === "asked" ? c.sub.asked(n.askedTo ? adultName(n.askedTo, n.askedTo.includes("@") ? n.askedTo : null, meUid, c) : c.who.coParent) : c.sub[n.kind as Exclude<NeedItem["kind"], "asked" | "deadline">];
    return [who, n.kind === "visit" && n.at !== null ? "" : when, kind].filter(Boolean).join(" · ");
  };

  const comingTitle = (x: ComingItem) => {
    const what = x.appointment ? appointmentRoleLabel(x.appointment, t) : x.title;
    return x.timed ? `${what}, ${fmtTimeV10(x.at, lang)}` : what;
  };
  const comingSub = (x: ComingItem) => [x.family ? "" : namesOf(x.childIds), x.appointment?.who?.trim() ? isolate(x.appointment.who.trim(), lang) : ""].filter(Boolean).join(" · ");
  const whoText = (x: ComingItem) =>
    x.done ? c.who.done
      : x.who.kind === "adult" ? adultName(x.who.uid, x.who.email, meUid, c)
      : x.who.kind === "asked" ? c.who.asked(adultName(x.who.uid, x.who.email, meUid, c))
      : x.who.kind === "visit" ? c.who.visit : c.who.nobody;

  /* The eyebrow's span: this week's seven days, or the four weeks to today. */
  const span = useMemo(() => {
    const locale = lang === "he" ? "he-IL" : "en-GB";
    const start = new Date(model.weekStartMs);
    if (range === "month") start.setDate(start.getDate() - 21);
    const end = new Date(model.weekStartMs);
    end.setDate(end.getDate() + 6);
    const last = range === "month" ? now : end;
    const a = start.toLocaleDateString(locale, { weekday: range === "week" ? "short" : undefined, day: "numeric", ...(start.getMonth() !== last.getMonth() || range === "month" ? { month: "short" } : {}) });
    const b = last.toLocaleDateString(locale, { weekday: range === "week" ? "short" : undefined, day: "numeric", month: "short" });
    return isolate(`${a}${lang === "he" ? " עד " : " to "}${b}`.replace(/\bSept\b/g, "Sep"), lang);
  }, [model.weekStartMs, range, lang, now]);

  /* Arbor's summary: sentences built from the counts above, never a reading of a child. */
  const brief = useMemo(() => {
    const out: string[] = [];
    const f = model.fortnight;
    out.push(f.dates === 0 ? c.briefNoDates : f.nobody > 0 ? c.briefNobody(f.nobody) : c.briefCovered);
    if (model.visit) out.push(c.briefVisit(nameOf(model.visit.childId), appointmentRoleLabel(model.visit.appointment, t), fmtDayTimeV10(model.visit.at, lang, now)));
    if (children.length > 1) for (const l of model.lines) if (l.needs === 0) out.push(c.briefQuiet(nameOf(l.id)));
    if (model.needs.length === 0 && children.length <= 1) out.push(c.briefClear);
    return out.join(" ");
  }, [model, c, nameOf, t, lang, now, children.length]);

  const firstOpen = model.needs[0]?.key;
  const detail = selectedNeed && review && (
    <ChangeDetail key={selectedNeed.key} item={review} lang={lang} c={c} meUid={meUid} busy={busy}
      onClose={closeReview} onApply={note => act(selectedNeed, note)} />
  );
  const pending = fw.planError ? c.unavailable : fw.planLoaded === false ? c.loading : "";
  const receiptError = receipt && !receipt.saving && (receipt.stale > 0 || receipt.writes.length > 0);

  return (
    <div ref={page} className="wk14" data-testid="week-glance" data-composition={phone ? "phone" : "desk"}
      onKeyDown={e => { if (selected && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeReview(); } }}>
      <PlaceScene scene="week" lap className="wk14-head" aside={
        <div className="wk14-range" role="group" aria-label={c.rangeAria}>
          {(["week", "month"] as const).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} className={range === r ? "on" : undefined} data-testid={`week-range-${r}`} onClick={() => setRange(r)}>
              {c.range[r]}
            </button>
          ))}
        </div>
      }>
        <div className="wk14-headtext">
          <span className="wk14-headrow">
            {/* NOW-05 / A2-03: the shell's scope chip is the screen's one marker (the child in view on
                Now, whose Arbor Line asks about that one child), so the page draws no chip of its own.
                On the phone the shell header already reads chip · NOW › WEEK, so the eyebrow keeps
                only the span. */}
            <span className="kicker wk14-eyebrow" data-testid="week-eyebrow">{phone ? span : c.eyebrow(span)}</span>
          </span>
          <h1 tabIndex={-1} id="week-title" className="hero wk14-title display-title" data-testid="week-title">{c.title[range][0]} <i>{c.title[range][1]}</i></h1>
        </div>
      </PlaceScene>

      {/* The week as a picture: seven days, today first, each with what the family has on it. */}
      <WeekSevenDays coming={model.seven} now={now} lang={lang} c={c} titleOf={comingTitle} pending={!!pending} />

      <div ref={pair} className="wk14-pair" data-stacked={stacked}>
        <section className="wk14-card" aria-labelledby="week-needs-title" data-testid="week-needs">
          <div className="wk14-cardhead">
            <h2 id="week-needs-title" className="kicker wk14-hd wk14-hd-needs"><i aria-hidden="true" />{c.needsTitle}</h2>
            <span className="wk14-count" data-testid="week-needs-count">{model.needs.length ? c.openN(model.needs.length) : !pending && c.allClear}</span>
          </div>
          <div role="status" aria-atomic="true" className="wk14-status">
            {receipt && (
              <div className="wk14-receipt" data-testid="week-receipt" data-saving={receipt.saving}>
                {!receipt.saving && <Icon name={receiptError ? "error" : "check_circle"} size={18} />}
                <bdi className="wk14-receipt-text">{weekReceiptText(receipt, c)}</bdi>
                {retry && <button type="button" className="ds-link wk14-undo" data-testid="week-retry" onClick={retry}>{c.retry}</button>}
                {undo && <button type="button" className="ds-link wk14-undo" data-testid="week-undo" onClick={undo}>{c.undo}</button>}
              </div>
            )}
          </div>
          {model.needs.length === 0 ? (
            <p className="wk14-empty" data-testid="week-needs-empty">{pending || c.needsEmpty}</p>
          ) : (
            <ul className="wk14-rows">
              {model.needs.map((n, i) => (
                <li key={n.key} className="wk14-q" data-testid="week-need" data-kind={n.kind} data-selected={n.key === selected}>
                  <span className={`wk14-ic${n.kind === "nobody" || n.kind === "clash" ? " warn" : ""}`} aria-hidden="true"><Icon name={NEED_ICON[n.kind]} size={18} /></span>
                  <span id={`week-need-${i}`} className="wk14-qtext">
                    <bdi className="wk14-qt">{needTitle(n)}</bdi>
                    <span className="wk14-qs">{needSub(n)}</span>
                  </span>
                  <button type="button" data-testid="week-need-act" data-action={n.action}
                    aria-describedby={`week-need-${i}`} aria-disabled={busy || undefined}
                    aria-expanded={n.kind === "change" ? selected === n.key : undefined}
                    aria-controls={n.key === selected && detail ? "week-change" : undefined}
                    className={`btn sm ${!detail && n.key === firstOpen ? "primary" : "ghost"} wk14-act`}
                    onClick={e => onNeed(n, e.currentTarget)}>
                    {n.kind === "change" ? c.reviewChange : n.kind === "notes" ? c.reviewNotes(n.count ?? 0) : c.act[n.action]}
                  </button>
                  {stacked && n.key === selected && detail}
                </li>
              ))}
            </ul>
          )}
        </section>

        {!stacked && detail ? detail : (
        <section className="wk14-card" aria-labelledby="week-coming-title" data-testid="week-coming">
          <div className="wk14-cardhead">
            <h2 id="week-coming-title" className="kicker wk14-hd wk14-hd-coming"><i aria-hidden="true" />{c.comingTitle}</h2>
            <button type="button" className="ds-link wk14-link" data-testid="week-next-two" onClick={() => goToRoute("family-plan", { view: "weeks" })}>
              {c.nextTwoWeeks}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
            </button>
          </div>
          {model.coming.length === 0 ? (
            <p className="wk14-empty" data-testid="week-coming-empty">{pending || c.comingEmpty}</p>
          ) : (
            <ul className="wk14-rows">
              {model.coming.map((x) => (
                <li key={x.key} className="wk14-q wk14-c" data-testid="week-coming-row">
                  <b className="wk14-day">{shortDay(x.at, lang)}</b>
                  <span className="wk14-qtext">
                    <bdi className="wk14-qt">{comingTitle(x)}</bdi>
                    <span className="wk14-qs">{comingSub(x)}</span>
                  </span>
                  <span className={`wk14-who${x.who.kind === "nobody" && !x.done ? " nobody" : ""}`} data-who={x.done ? "done" : x.who.kind}>{whoText(x)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="wk14-cover" data-testid="week-coverage">
            {model.coverage.dates > 0 ? (
              <>
                <b className="wk14-cover-n">{model.coverage.missed}</b>
                <span>{c.coverageLine(model.coverage.dates)} {model.coverage.missed === 0 ? c.coverageHeld : c.coverageMissed} {c.coverageHonest}</span>
              </>
            ) : (
              <span>{c.coverageNone} {c.coverageHonest}</span>
            )}
          </p>
        </section>
        )}
      </div>

      <p className="wk14-brief" data-testid="week-brief">
        <Icon name="auto_awesome" size={20} className="wk14-brief-icon" />
        <span className="wk14-brief-text">{pending || brief}</span>
        <span className="wk14-brief-label">{c.briefLabel}</span>
      </p>

      {reports.length > 0 && <details className="wk14-card" data-testid="week-attempts">
        <summary>{lang === "he" ? "מה ניסיתם ומה קרה" : "What you tried and what happened"} · <bdi>{childProfile.name}</bdi></summary>
        {reports.map(row => {
          const { adult, child, impact } = readAttempt(row);
          const he = lang === "he";
          return <div key={row.id} className="mt-3">
            <b>{shortDay(Date.parse(row.outcomeAt ?? row.acceptedAt), lang)}</b> · <bdi>{row.recommendation}</bdi>
            {adult === "unknown" && row.triedIt === "did" && <p>{he ? "ניסיתם את הפעילות." : "You tried the activity."}</p>}
            {adult !== "unknown" && <p>{(he ? { followed: "פעלתם לפי התוכנית", adapted: "שיניתם את הצעד", skipped: "דילגתם" } :
              { followed: "You followed the plan.", adapted: "You adapted it.", skipped: "You skipped it." })[adult]}</p>}
            {child !== "unknown" && <p>{(he ? { calmer: "התגובה הייתה רגועה יותר", same: "התגובה לא השתנתה", harder: "היה קשה יותר לילד או לילדה" } :
              { calmer: "Your child seemed calmer.", same: "Your child responded the same way.", harder: "It seemed harder for your child." })[child]}</p>}
            {impact && <p>{(he ? { easier: "למשפחה היה קל יותר", same: "למשפחה לא היה שינוי", harder: "למשפחה היה קשה יותר", unsure: "לא בטוחים איך היה למשפחה" } :
              { easier: "Easier for your family.", same: "No change for your family.", harder: "Harder for your family.", unsure: "Unsure how it went for your family." })[impact]}</p>}
          </div>;
        })}
      </details>}
      <section className="wk14-places" aria-labelledby="week-places-title" data-testid="week-places">
        <div className="wk14-placeshead">
          <h2 id="week-places-title" className="kicker wk14-hd wk14-hd-plain"><i aria-hidden="true" />{c.placesTitle(c.placesWhen[range])}</h2>
          <span className="wk14-count">{c.barsNote}</span>
        </div>
        <div className="wk14-tiles">
          {model.places.map((p) => (
            <Tile key={p.id} p={p} lang={lang} c={c} range={range} fw={fw} nameOf={nameOf} onOpen={() => (p.id === "care" && model.visit ? openFor(model.visit.childId, "consult") : goToRoute(PLACE_ROUTE[p.id], p.id === "family" ? { view: "weeks" } : {}))} />
          ))}
        </div>
        {/* AB-Week-D: the five place cards stand level (one row, one height). The child's full report
            closes the section under the cards, at the My child end, instead of stretching that card's column. */}
        <p className="wk14-report-row">
          <button type="button" className="ds-link wk14-report" data-testid="week-report-link" onClick={() => goToRoute("weekly", { view: "childweek" })}>
            <bdi>{REPORT_LINK[lang](isolate(childProfile.name.trim().split(/\s+/)[0] ?? "", lang))}</bdi><Icon name="chevron_right" size={15} className="rtl:-scale-x-100" />
          </button>
        </p>
      </section>

      {/* NOW-06 (AB-Week-D): the week ends at the place cards. Each child's line lives on My child
          (the tile opens it); the whole-week report is linked from that tile's page (WeeklyTab). */}
    </div>
  );
}

function Tile({ p, lang, c, range, fw, nameOf, onOpen }: { p: PlaceTile; lang: Lang; c: WeekCopy; range: WeekRange; fw: FamilyWeek; nameOf: (id: string) => string; onOpen: () => void }) {
  const { t } = useLanguage();
  const { model, now } = fw;
  const name = placeName(p.id, lang);
  const max = Math.max(1, ...p.bars);
  const warn = p.id === "family" && (p.open ?? 0) > 0;
  const unknown = p.id === "care" && fw.practicesConfirmed === false;
  const unit = p.id === "family" ? c.unit.family : p.id === "care" && p.n === 1 ? c.practiceOne[range] : c.unit[p.id][range];
  // polish 2 Dec (AB-Week-D): the family tile reads "6/9 dates covered" — adults' dates, never a child's.
  const n = p.id === "family" && (p.of ?? 0) > 0 ? `${p.n}/${p.of}` : String(p.n);
  let line = "";
  let go = "";
  switch (p.id) {
    case "child": {
      const newest = model.lines.filter((l) => l.newest).slice(0, 2).map((l) => c.line.childNewest(nameOf(l.id), t("elev.loop.ms.quoted", { text: l.newest!.words })));
      line = newest.length ? newest.join(" · ") : c.line.childNone;
      go = c.go.child;
      break;
    }
    case "together":
      line = c.line.together;
      go = c.go.together;
      break;
    case "family":
      line = (p.of ?? 0) === 0 ? c.line.familyEmpty : [warn ? c.line.familyOpen(p.open ?? 0) : c.line.familyCovered, model.fortnight.clash > 0 ? c.line.familyClash(model.fortnight.clash) : ""].filter(Boolean).join(" ");
      go = warn ? c.go.familyOpen(p.open ?? 0) : c.go.family;
      break;
    case "care":
      line = model.visit ? c.line.careVisit(appointmentRoleLabel(model.visit.appointment, t), fmtDayTimeV10(model.visit.at, lang, now)) : c.practiceScope;
      go = model.visit ? c.go.carePrepare : c.go.care;
      break;
    case "foryou":
      line = c.line.foryou;
      go = c.go.foryou;
      break;
  }
  return (
    <button type="button" className={`wk14-tile t-${p.id}${warn ? " warn" : ""}`} data-testid="week-place" data-place={p.id} onClick={onOpen}>
      <span className="wk14-tile-top"><span className="wk14-tile-ic" aria-hidden="true"><Icon name={placeIcon(p.id)} size={19} /></span><b>{name}</b></span>
      {unknown ? <span className="wk14-tile-u">{c.practiceUnknown}</span> : <>
      <span className="wk14-tile-big"><bdi className="wk14-tile-n" dir="ltr">{n}</bdi><span className="wk14-tile-u">{unit}</span></span>
      <span className="wk14-bars" role="img" aria-label={c.barsAria(name, p.bars.join(", "))}>
        {p.bars.map((v, i) => <i key={i} className={i === p.bars.length - 1 ? "now" : undefined} style={{ blockSize: `${v ? Math.max(8, (v / max) * 100) : 0}%` }} />)}
      </span>
      </>}
      <bdi className="wk14-tile-line">{line}</bdi>
      <span className="wk14-tile-go">{go}<Icon name="chevron_right" size={15} className="rtl:-scale-x-100" /></span>
    </button>
  );
}

/** One proposal, shown beside the queue on desktop or directly after its opener.
 * An ordinary dismissal never changes the date or sends a request. */
function ChangeDetail({ item, lang, c, meUid, busy, onClose, onApply }: {
  item: FamilyPlanDate; lang: Lang; c: WeekCopy; meUid: string; busy: boolean;
  onClose: () => void; onApply: (note: string) => void;
}) {
  const proposed = item.pendingChange!;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const node = heading.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    const panel = node.parentElement;
    if (panel && (panel.getBoundingClientRect().bottom > window.innerHeight - 144 || panel.getBoundingClientRect().top < 76)) {
      panel.scrollIntoView({ block: "start" });
    }
  }, []);
  const request = item.request;
  const other = item.holder?.uid && item.holder.uid !== meUid
    ? item.holder
    : request?.toUid && request.toUid !== meUid && (request.status === "asked" || request.status === "accepted")
      ? { uid: request.toUid, email: request.toEmail ?? null } : null;
  const consequence = other ? c.consequence.reask(isolate(adultName(other.uid, other.email, meUid, c), lang))
    : item.holder?.uid === meUid ? c.consequence.mine : c.consequence.open;
  const note = other ? familyPlanCopy[lang].notePrefill(proposed.title ?? item.title, whenLabel(proposed, lang)) : "";
  return (
    <section id="week-change" className="wk14-card wk14-change" aria-labelledby="week-change-title" data-testid="week-change-detail">
      <h2 id="week-change-title" ref={heading} tabIndex={-1}>{c.reviewChange} · <bdi>{item.title}</bdi></h2>
      <dl>
        <div><dt>{c.current}</dt><dd><bdi>{whenLabel(item, lang)}</bdi></dd></div>
        <div><dt>{c.proposed}</dt><dd>{proposed.title && <bdi>{proposed.title} · </bdi>}<bdi>{whenLabel(proposed, lang)}</bdi></dd></div>
      </dl>
      {proposed.sourceLine && <q dir="auto" className="ds-said">{proposed.sourceLine}</q>}
      <p>{consequence}</p>
      <div className="wk14-change-actions">
        <button type="button" className="btn primary wk14-act" data-testid="week-apply-change" aria-disabled={busy || undefined} onClick={() => !busy && onApply(note)}>{other ? c.applyAsk : c.apply}</button>
        <button type="button" className="ds-link wk14-link" data-testid="week-close-change" aria-disabled={busy || undefined} onClick={onClose}>{c.close}</button>
      </div>
    </section>
  );
}
