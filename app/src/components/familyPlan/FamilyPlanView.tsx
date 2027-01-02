import { translate } from "../../lib/i18n";
import { GuideDoor } from "../guided/GuideDoor";
import React, { useEffect, useState } from "react";
import type { FamilyPrimaryMove, FamilyStamps } from "./familyPlanPrimary";
import { useArbor } from "../../context/ArborContext";
import { useProfileOptional } from "../../context/ProfileContext";
import { useLanguage } from "../../context/LanguageContext";
import { useComposition } from "../../design/useComposition";
import { DsRoot } from "../../design/primitives";
import { useFamilyPlan } from "../../hooks/useFamilyPlan";
import { track } from "../../lib/analytics";
import { defaultIcsEgressDeps, saveIcsFile } from "../../lib/careTrack";
import { familyPlanToIcs } from "../../lib/familyPlan/ics";
import type { FamilyPlanDate } from "../../lib/familyPlan/model";
import { Receipt, undoThen } from "../ui/Receipt";
import { familyPlanCopy } from "./familyPlanCopy";
import { AddDateSheet, ReviewSheet } from "./ReviewSheet";
import { AskSheet } from "./AskSheet";
import { DateSheet } from "./DateSheet";
import { FamilyWeek } from "./FamilyWeek";
import { NextTwoWeeksList } from "./NextTwoWeeksList";
import { FamilyInbox, type DraftDay } from "./FamilyInbox";
import { FirstArrival } from "./FirstArrival";
import { FamilyBoard } from "./FamilyBoard";
import { boardCopy } from "./boardCopy";
import { boardGroupingOf } from "../../lib/familyPlan/board";
import type { AdultIdentity } from "./adultTone";
import type { PlanKid } from "./dateChildren";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";
import { backToWeek } from "../week/weekNavigation";
import { WEEK_COPY } from "../week/weekCopy";
import { useVisitPlanSync } from "../care/r2/useVisitPlanSync";
import { KEEP_PLAN_EVENT, takeAdmittedPlan, type KeepInbound } from "../../lib/keepInbound";
import "./familyPlan.css";

/**
 * FAMILY-06 (AB-Family-D / AB-Family-Week): the Family place has two views on
 * one route — Inbox (the default, `#/family-plan` or `?view=inbox`) and Next
 * two weeks (`?view=weeks`). The retired v10.1 "This week" view's address
 * (`?view=overview`) opens the inbox; its held-change review lives on the
 * inbox, as do its requests and reminders timeline, the asked / accepted /
 * done counts and "Add to my calendar" for every open date (Requests.tsx).
 */
const FamilyPractice = React.lazy(() => import("./FamilyPractice"));

export type FamilyPlanViewId = "inbox" | "weeks" | "board";
/** V15 B4: `?view=board` is the coordination board (FamilyBoard.tsx); anything unknown opens the inbox. */
export const familyPlanViewOf = (q: URLSearchParams): FamilyPlanViewId => (q.get("view") === "weeks" ? "weeks" : q.get("view") === "board" ? "board" : "inbox");

/**
 * The view switch: a segmented control inside the page (not a nav pill, so
 * the shell's pills and their one-glyph rule are untouched). Each view is a
 * real address, so Back returns and a link opens it.
 */
export function FamilyPlanViews({ view, c, boardLabel }: { view: FamilyPlanViewId; c: { views: { label: string; weeks: string; inbox: string } }; boardLabel?: string }) {
  const go = (v: FamilyPlanViewId) => goToRoute("family-plan", v === "inbox" ? {} : { view: v });
  const label = (v: FamilyPlanViewId) => (v === "board" ? boardLabel ?? boardCopy.en.view : c.views[v]);
  return (
    <div className="fp-viewbar">
      <div className="fp-views" role="group" aria-label={c.views.label} data-testid="family-plan-views">
        {(["inbox", "weeks", "board"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => go(v)}>{label(v)}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * Family (route `family-plan`): the family's dates from the child's
 * kindergarten or school (kept from a read message, or added by hand), who
 * has each, asked with no answer yet, or nobody yet. Every action is a real
 * write with one receipt and Undo; reminders are in the app (and the phone
 * once alerts are on).
 */
export default function FamilyPlanView() {
  const arbor = useArbor();
  const [practiceOpen, setPracticeOpen] = useState(false);
  const { childProfile, setActiveTab } = arbor;
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = familyPlanCopy[lang];
  const composition = useComposition();
  const desk = composition === "desk";
  const plan = useFamilyPlan(childProfile.id);
  // A2-03: the household's children; each date names its own (dateChildren), never the child in view.
  const profiles = useProfileOptional()?.profiles;
  const kids: PlanKid[] = profiles?.length ? profiles.map((p) => ({ id: p.id, name: p.name })) : [{ id: childProfile.id, name: childProfile.name }];
  // H20 (Arbor 2.0 R2): Care visits join the plan as dates with who takes the child.
  useVisitPlanSync(childProfile.id, plan);
  const [sheet, setSheet] = useState<null | { at: "message" } | { at: "manual" } | { at: "date"; id: string } | { at: "ask"; id: string; prefer?: string }>(null);
  const [calendar, setCalendar] = useState<null | "download" | "native_share" | "unavailable">(null);
  const [draft, setDraft] = useState<DraftDay[]>([]);
  const query = useHashQuery();
  const view = familyPlanViewOf(query);
  const arrival = view === "weeks" && query.get("arrival") === "family";
  // A Week decision opens this exact date, including on asynchronous loads.
  // The board already owns its own ?date= selection.
  const weekDate = view === "weeks" && query.get("from") === "week" ? query.get("date") : null;
  // H26 / H30: words shared from a chat app (or said to the voice assistant) open the review
  // once KeepInboundGate admits them; Arbor reads them and nothing joins until kept.
  const [inbound, setInbound] = useState<KeepInbound | null>(null);
  useEffect(() => {
    const take = () => {
      const item = takeAdmittedPlan();
      if (!item) return;
      setInbound(item);
      setSheet({ at: "message" });
    };
    take();
    window.addEventListener(KEEP_PLAN_EVENT, take);
    return () => window.removeEventListener(KEEP_PLAN_EVENT, take);
  }, []);

  const byId = (id: string) => plan.all.find((d) => d.id === id) ?? null;
  const openDate = (id: string) => setSheet({ at: "date", id });
  const ask = (id: string, prefer?: string) => setSheet({ at: "ask", id, ...(prefer ? { prefer } : {}) });
  const close = () => { setSheet(null); setInbound(null); setDraft([]); };
  const linkedDate = weekDate ? byId(weekDate) : null;
  const closeDate = () => {
    if (!sheet && weekDate) backToWeek();
    else close();
  };
  // FAMILY-04: on desk a message is read inline on the inbox; from Next two weeks the inbox opens first.
  const inlineReview = desk && view === "inbox";
  const addMsg = () => {
    if (desk && view !== "inbox") goToRoute("family-plan", {});
    setSheet({ at: "message" });
  };
  const identity: AdultIdentity = { meUid: plan.me.uid, roster: plan.roster.adults, selfName: plan.roster.selfName ?? null, selfEmail: plan.me.email ?? null };

  const addToCalendar = async (items: FamilyPlanDate[]) => {
    const file = familyPlanToIcs(items.filter((d) => d.status === "open"), Date.now());
    if (!file) return;
    const channel = await saveIcsFile(file, defaultIcsEgressDeps());
    track("family_plan_calendar", { channel, count: items.length });
    setCalendar(channel);
  };

  const receipt = plan.receipt ? (
    <div className="fp-receipt" key={plan.receipt.id}>
      <Receipt
        testId="family-plan-receipt"
        undo={plan.receipt.undo ? { label: c.undo, onUndo: undoThen(() => plan.receipt?.undo?.(), () => undefined), testId: "family-plan-undo", disabled: plan.busy } : null}
      >
        {c.receipt[plan.receipt.kind](plan.receipt.count)}
      </Receipt>
    </div>
  ) : null;

  const review = (inline: boolean) => (
    <ReviewSheet open={sheet?.at === "message"} inline={inline} onDraft={setDraft} onClose={close} plan={plan} childName={childProfile.name} otherChildNames={kids.filter((k) => k.id !== childProfile.id && k.name).map((k) => k.name as string)} lang={lang} c={c} onSafety={() => setActiveTab("safety")} inbound={inbound ? { text: inbound.text, via: inbound.via, at: inbound.at } : null} />
  );
  const pending = inlineReview && sheet?.at === "message" ? review(true) : null;

  const sheets = (
    <>
      {plan.error && !sheet && (
        <p role="alert" className="fp-err">
          {c.saveError} <button type="button" className="ds-link" onClick={plan.clearError}>{c.retry}</button>
        </p>
      )}
      {calendar && (
        <p role="status" className="small" style={{ fontWeight: 600 }}>
          {calendar === "unavailable" ? c.calendarUnavailable : calendar === "native_share" ? c.calendarShared : c.calendarSaved}
        </p>
      )}
      {receipt}
      {!inlineReview && review(false)}
      <AddDateSheet open={sheet?.at === "manual"} onClose={close} plan={plan} lang={lang} c={c} />
      <DateSheet item={sheet?.at === "date" ? byId(sheet.id) : !sheet ? linkedDate : null} onClose={closeDate} plan={plan} lang={lang} c={c} onAsk={ask} onCalendar={(items) => void addToCalendar(items)}
        onBoard={view === "board" ? undefined : (id) => { close(); goToRoute("family-plan", { view: "board", date: id }); }} boardLabel={boardCopy[lang].seeOnBoard} />
      <AskSheet childName={childProfile.name} childId={childProfile.id} kids={kids} item={sheet?.at === "ask" ? byId(sheet.id) : null} prefer={sheet?.at === "ask" ? sheet.prefer ?? null : null} onClose={close} plan={plan} lang={lang} c={c} onInvite={() => { close(); setActiveTab("sharing"); }} />
    </>
  );

  // Each view has its own h1, ≤4 modules and one primary. The leaf mints the surface-contract stamps; each view places them.
  const stamp: FamilyStamps = {
    module: (id: string) => ({ "data-module": id }),
    primary: (move: FamilyPrimaryMove) => ({ "data-primary-move": move === "who" ? "family-plan-who-takes" : "family-plan-add-message" }),
  };
  // Each view places the switch in its own head (FamilyHead), over the scene's lower edge.
  const tabs = <FamilyPlanViews view={view} c={c} boardLabel={boardCopy[lang].view} />;
  return (
    <DsRoot composition={composition} className="fp" data-testid="family-plan" data-view={view}>
      {weekDate && plan.loaded && !linkedDate && (
        <div className="fp-col" data-testid="week-date-missing">
          <p role="status">{WEEK_COPY[lang].stale}</p>
          <button type="button" className="ds-link touch-target" onClick={backToWeek}>{WEEK_COPY[lang].back}</button>
        </div>
      )}
      <div className={desk ? undefined : "fp-col"}>
        {arrival && <FirstArrival tabs={tabs} plan={plan} lang={lang} c={c} childName={childProfile.name} kids={kids} identity={identity} stamp={stamp} onOpen={openDate} onAsk={ask} onAddMessage={addMsg} onPortrait={() => { window.location.hash = "#/my-child"; }} />}
        {!arrival && view === "weeks" && desk && <FamilyWeek tabs={tabs} plan={plan} lang={lang} c={c} kids={kids} onOpen={openDate} onAsk={ask} onAddMessage={addMsg} identity={identity} stamp={stamp} />}
        {!arrival && view === "weeks" && !desk && <NextTwoWeeksList tabs={tabs} plan={plan} lang={lang} c={c} childName={childProfile.name} childId={childProfile.id} kids={kids} onOpen={openDate} onAsk={ask} onAddMessage={addMsg} onVisit={() => setActiveTab("appointments")} identity={identity} stamp={stamp} />}
        {view === "board" && (
          <FamilyBoard tabs={tabs} plan={plan} lang={lang} c={c} kids={kids} identity={identity} stamp={stamp} desk={desk} by={boardGroupingOf(query)} selectedId={query.get("date")}
            onOpen={openDate} onAsk={(id) => ask(id)} onAddMessage={addMsg} onAddDate={() => setSheet({ at: "manual" })}
            onAskArbor={(prompt) => arbor.seedCoach({ prompt, source: "family-board" })}
            onLearn={(cardId) => arbor.requestLearnRead({ cardId, source: "family-board" })} />
        )}
        {view === "inbox" && <FamilyInbox tabs={tabs} plan={plan} lang={lang} c={c} composition={composition} onOpen={openDate} onAsk={ask} onAddMessage={addMsg} onAddDate={() => setSheet({ at: "manual" })} onCalendar={() => void addToCalendar(plan.dates)} identity={identity} stamp={stamp} pending={pending} draft={draft} />}
      </div>
      {view === "inbox" && !draft.length && !pending && <details key={childProfile.id + lang} data-family-practice=""
        className="mx-auto my-3 w-full max-w-2xl rounded-2xl border border-current/10 px-4"
        onToggle={e => setPracticeOpen(e.currentTarget.open)}>
        <summary className="cursor-pointer py-4 font-semibold">{translate(lang, "familyPractice.FamilyPlanView.what-can-we-practise-together")}</summary>
        {practiceOpen && <React.Suspense fallback={<p role="status">{translate(lang, "familyPractice.FamilyPlanView.loading")}</p>}>
          <FamilyPractice key={childProfile.id + lang} lang={lang} />
        </React.Suspense>}
      </details>}
      {view === "weeks" && <div className="fp-col"><GuideDoor /></div>}
      {sheets}
    </DsRoot>
  );
}
