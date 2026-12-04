import React, { useCallback, useMemo, useRef, useState } from "react";
import Icon from "../ui/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { useAuth } from "../../context/AuthContext";
import { useArbor } from "../../context/ArborContext";
import { useProfileOptional } from "../../context/ProfileContext";
import { goToRoute } from "../../hooks/useHashQuery";
import { track } from "../../lib/analytics";
import { isolate } from "../../lib/bidi";
import { fmtDayTimeV10, fmtDayV10, fmtTimeV10 } from "../../lib/formatDate";
import { appointmentRoleLabel } from "../../lib/appointmentLabel";
import { COMPANION_PLACES, CARE_DOOR, CARE_SHORT } from "../../lib/companionPlaces";
import { markDone, stateOf, takeIt, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import type { ComingItem, NeedItem, PlaceId, PlaceTile, WeekRange } from "../../lib/week/weekAtGlance";
import type { ActiveTab } from "../../lib/routes";
import { useFamilyWeek, type FamilyWeek } from "./useFamilyWeek";
import { WEEK_COPY, type WeekCopy } from "./weekCopy";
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
const plain = <T,>(row: T): T => JSON.parse(JSON.stringify(row)) as T;

const NEED_ICON: Record<NeedItem["kind"], string> = {
  // polish 2 Dec (AB-Week-D render): the clash is the pickup's house, Arbor's notes the leaf of My child —
  // read from its one source (lib/companionPlaces), never a literal place glyph (iconFamily guard).
  nobody: "person_add", asked: "send", clash: "home", change: "sync", deadline: "description", visit: "diversity_1",
  notes: COMPANION_PLACES.find((x) => x.id === "child")!.icon,
};

const PLACE_ROUTE: Record<PlaceId, ActiveTab> = { child: "timeline", together: "practice", family: "family-plan", care: "consult", foryou: "masterclasses" };
/** Polish 2 Dec: the shell's place glyphs, from their one source (lib/companionPlaces). */
const placeIcon = (id: PlaceId): string => id === "care" ? CARE_DOOR.icon : COMPANION_PLACES.find((x) => x.id === (id === "foryou" ? "learn" : id))!.icon;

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

interface Receipt { key: string; text: string; undo?: () => Promise<void>; failed?: boolean }

export default function WeekAtGlance({ phone = false, week: injected }: { phone?: boolean; week?: FamilyWeek }) {
  const { uiLang, t } = useLanguage();
  const lang: Lang = uiLang === "he" ? "he" : "en";
  const c = WEEK_COPY[lang];
  const [range, setRange] = useState<WeekRange>("week");
  const live = useFamilyWeek({ range });
  const fw = injected ?? live;
  const { model, children, meUid, now } = fw;
  const { childProfile } = useArbor();
  const profileCtx = useProfileOptional();
  const { user } = useAuth();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const busy = useRef(false);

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

  /* Take it / Mark done: write each row the item stands for, keep the rows before for Undo. */
  const act = async (item: NeedItem) => {
    if (busy.current) return;
    busy.current = true;
    const me: FamilyPlanAdult = { uid: meUid, role: "owner", email: user?.email ?? null };
    const nowIso = new Date().toISOString();
    const before: { childId: string; row: FamilyPlanDate }[] = [];
    try {
      for (const r of item.rows) {
        const col = fw.planOf(r.childId);
        const row = col?.items.find((d) => d.id === r.dateId);
        if (!col || !row) continue;
        // Never take a date someone already has, never tick a date that is not mine and open.
        if (item.action === "take" && stateOf(row) === "has") continue;
        if (item.action === "done" && (row.status !== "open" || row.holder?.uid !== meUid)) continue;
        before.push({ childId: r.childId, row });
        await col.upsert(plain(item.action === "take" ? takeIt(row, me, nowIso) : markDone(row, meUid, nowIso)));
      }
      track(item.action === "take" ? "week_need_took" : "week_need_done", { rows: before.length });
      setReceipt({
        key: item.key,
        text: item.action === "take" ? c.took(item.title) : c.ticked(item.title),
        undo: async () => {
          for (const b of before) await fw.planOf(b.childId)?.upsert(plain(b.row));
          track("week_need_undo", { rows: before.length });
          setReceipt({ key: item.key, text: c.undone });
        },
      });
    } catch {
      setReceipt({ key: item.key, text: c.failed, failed: true });
    } finally {
      busy.current = false;
    }
  };

  const onNeed = (item: NeedItem) => {
    const child = item.childIds[0];
    switch (item.action) {
      case "take":
      case "done":
        void act(item);
        return;
      case "plan":
        openFor(child, "family-plan", { view: "weeks" });
        return;
      case "prepare":
        openFor(child, "consult");
        return;
      case "review":
        openFor(child, "profile");
        return;
    }
  };

  const whenOf = (at: number | null, timed: boolean) => (at === null ? "" : timed ? fmtDayTimeV10(at, lang, now) : fmtDayV10(at, lang, now));
  const needTitle = (n: NeedItem) =>
    n.kind === "visit" && n.at !== null ? c.visitTitle(fmtDayV10(n.at, lang, now)) : n.kind === "notes" ? c.notesTitle(n.count ?? 0) : n.title;
  /* polish 2 Dec (AB-Week-D): "Dylan · back by Wed 18, 08:00"; the visit's day is in its title. */
  const needSub = (n: NeedItem) => {
    const when = whenOf(n.at, n.timed);
    if (n.kind === "deadline") return [namesOf(n.childIds), when ? c.sub.deadline(when) : ""].filter(Boolean).join(" · ");
    const kind = n.kind === "asked" ? c.sub.asked(n.askedTo ? adultName(n.askedTo, n.askedTo.includes("@") ? n.askedTo : null, meUid, c) : c.who.coParent) : c.sub[n.kind as Exclude<NeedItem["kind"], "asked" | "deadline">];
    return [namesOf(n.childIds), n.kind === "visit" && n.at !== null ? "" : when, kind].filter(Boolean).join(" · ");
  };

  const comingTitle = (x: ComingItem) => {
    const what = x.appointment ? appointmentRoleLabel(x.appointment, t) : x.title;
    return x.timed ? `${what}, ${fmtTimeV10(x.at, lang)}` : what;
  };
  const comingSub = (x: ComingItem) => [namesOf(x.childIds), x.appointment?.who?.trim() ? isolate(x.appointment.who.trim(), lang) : ""].filter(Boolean).join(" · ");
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

  const familyNames = namesOf(children.map((p) => p.id));
  const firstOpen = model.needs[0]?.key;

  return (
    <div className="wk14" data-testid="week-glance" data-composition={phone ? "phone" : "desk"}>
      <header className="wk14-head">
        <div className="wk14-headtext">
          <span className="wk14-headrow">
            {/* NOW-05 (S1): on the phone the shell header already reads chip · NOW › WEEK, so the
                page draws no second scope chip and its eyebrow keeps only the span. */}
            {children.length > 0 && !phone && (
              <span className="wk14-family" data-testid="week-family">
                <span className="wk14-faces" aria-hidden="true">
                  {children.slice(0, 3).map((p) => <i key={p.id}>{(p.name.trim()[0] ?? "").toLocaleUpperCase()}</i>)}
                </span>
                <bdi>{c.family(familyNames)}</bdi>
              </span>
            )}
            <span className="kicker wk14-eyebrow" data-testid="week-eyebrow">{phone ? span : c.eyebrow(span)}</span>
          </span>
          <h1 id="week-title" className="hero wk14-title" data-testid="week-title">{c.title[range][0]} <i>{c.title[range][1]}</i></h1>
        </div>
        <div className="wk14-range" role="group" aria-label={c.rangeAria}>
          {(["week", "month"] as const).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} className={range === r ? "on" : undefined} data-testid={`week-range-${r}`} onClick={() => setRange(r)}>
              {c.range[r]}
            </button>
          ))}
        </div>
      </header>

      <p className="wk14-brief" data-testid="week-brief">
        <Icon name="auto_awesome" size={20} className="wk14-brief-icon" />
        <span className="wk14-brief-text">{brief}</span>
        <span className="wk14-brief-label">{c.briefLabel}</span>
      </p>

      <div className="wk14-pair">
        <section className="wk14-card" aria-labelledby="week-needs-title" data-testid="week-needs">
          <div className="wk14-cardhead">
            <h2 id="week-needs-title" className="kicker wk14-hd wk14-hd-needs"><i aria-hidden="true" />{c.needsTitle}</h2>
            <span className="wk14-count" data-testid="week-needs-count">{model.needs.length ? c.openN(model.needs.length) : c.allClear}</span>
          </div>
          {receipt && (
            <p className="wk14-receipt" role="status" data-testid="week-receipt">
              <Icon name={receipt.failed ? "error" : "check_circle"} size={18} />
              <bdi className="wk14-receipt-text">{receipt.text}</bdi>
              {receipt.undo && (
                <button type="button" className="ds-link wk14-undo" data-testid="week-undo" onClick={() => { const u = receipt.undo; setReceipt(null); void u?.().catch(() => setReceipt({ key: receipt.key, text: c.failed, failed: true })); }}>
                  {c.undo}
                </button>
              )}
            </p>
          )}
          {model.needs.length === 0 ? (
            <p className="wk14-empty" data-testid="week-needs-empty">{c.needsEmpty}</p>
          ) : (
            <ul className="wk14-rows">
              {model.needs.map((n) => (
                <li key={n.key} className="wk14-q" data-testid="week-need" data-kind={n.kind}>
                  <span className={`wk14-ic${n.kind === "nobody" || n.kind === "clash" ? " warn" : ""}`} aria-hidden="true"><Icon name={NEED_ICON[n.kind]} size={18} /></span>
                  <span className="wk14-qtext">
                    <bdi className="wk14-qt">{needTitle(n)}</bdi>
                    <span className="wk14-qs">{needSub(n)}</span>
                  </span>
                  <button type="button" data-testid="week-need-act" data-action={n.action} className={`btn sm ${n.key === firstOpen ? "primary" : "ghost"} wk14-act`} onClick={() => onNeed(n)}>
                    {c.act[n.action]}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="wk14-card" aria-labelledby="week-coming-title" data-testid="week-coming">
          <div className="wk14-cardhead">
            <h2 id="week-coming-title" className="kicker wk14-hd wk14-hd-coming"><i aria-hidden="true" />{c.comingTitle}</h2>
            <button type="button" className="ds-link wk14-link" data-testid="week-next-two" onClick={() => goToRoute("family-plan", { view: "weeks" })}>
              {c.nextTwoWeeks}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
            </button>
          </div>
          {model.coming.length === 0 ? (
            <p className="wk14-empty" data-testid="week-coming-empty">{c.comingEmpty}</p>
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
      </div>

      <section className="wk14-places" aria-labelledby="week-places-title" data-testid="week-places">
        <div className="wk14-placeshead">
          <h2 id="week-places-title" className="kicker wk14-hd wk14-hd-plain"><i aria-hidden="true" />{c.placesTitle(c.placesWhen[range])}</h2>
          <span className="wk14-count">{c.barsNote}</span>
        </div>
        <div className="wk14-tiles">
          {model.places.map((p) => <Tile key={p.id} p={p} lang={lang} c={c} range={range} fw={fw} nameOf={nameOf} onOpen={() => (p.id === "care" && model.visit ? openFor(model.visit.childId, "consult") : goToRoute(PLACE_ROUTE[p.id], p.id === "family" ? { view: "weeks" } : {}))} />)}
        </div>
      </section>

      {/* polish 2 Dec: AB-Week-D runs from the pair straight into every place; one line per child
          (the H14 row) follows the tiles. */}
      <section className="wk14-children" aria-labelledby="week-children-title" data-testid="week-children">
        <h2 id="week-children-title" className="kicker wk14-hd wk14-hd-plain"><i aria-hidden="true" />{c.childrenTitle}</h2>
        <ul className="wk14-lines">
          {model.lines.map((l) => (
            <li key={l.id} className="wk14-line" data-testid="week-child-line" data-child-id={l.id}>
              <b className="wk14-line-name" dir="auto">{nameOf(l.id)}</b>
              <span className="wk14-line-text">
                <span>{c.moments(l.moments)}</span>
                {l.newest && (
                  <span className="wk14-line-newest">
                    {" · "}{c.newest}{" "}<bdi dir="auto" className="wk14-quote">{t("elev.loop.ms.quoted", { text: l.newest.words })}</bdi>
                  </span>
                )}
                {l.needs > 0 && <span className="wk14-line-needs">{" · "}{c.childNeeds(l.needs)}</span>}
              </span>
              <button type="button" className="wk14-line-open" data-testid="week-child-open" onClick={() => openFor(l.id, "timeline")}>
                {c.openPortrait(nameOf(l.id))}<Icon name="chevron_right" size={18} className="rtl:-scale-x-100" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Tile({ p, lang, c, range, fw, nameOf, onOpen }: { p: PlaceTile; lang: Lang; c: WeekCopy; range: WeekRange; fw: FamilyWeek; nameOf: (id: string) => string; onOpen: () => void }) {
  const { t } = useLanguage();
  const { model, now } = fw;
  const name = placeName(p.id, lang);
  const max = Math.max(1, ...p.bars);
  const warn = p.id === "family" && (p.open ?? 0) > 0;
  const unit = p.id === "family" ? c.unit.family : c.unit[p.id][range];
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
      line = model.visit ? c.line.careVisit(appointmentRoleLabel(model.visit.appointment, t), fmtDayTimeV10(model.visit.at, lang, now)) : c.line.careNone;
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
      <span className="wk14-tile-big"><bdi className="wk14-tile-n" dir="ltr">{n}</bdi><span className="wk14-tile-u">{unit}</span></span>
      <span className="wk14-bars" role="img" aria-label={c.barsAria(name, p.bars.join(", "))}>
        {p.bars.map((v, i) => <i key={i} className={i === p.bars.length - 1 ? "now" : undefined} style={{ blockSize: `${Math.max(8, (v / max) * 100)}%` }} />)}
      </span>
      <bdi className="wk14-tile-line">{line}</bdi>
      <span className="wk14-tile-go">{go}<Icon name="chevron_right" size={15} className="rtl:-scale-x-100" /></span>
    </button>
  );
}
