import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { useFamilyAdults, useFamilyPlanDates } from "../../../hooks/useFamilyPlan";
import PlaceScene from "../../scene/PlaceScene";
import { DsRoot } from "../../../design/primitives";
import { useComposition } from "../../../design/useComposition";
import { Icon } from "../../ui/Icon";
import { ReceiptNoteLine, undoThen, useReceiptNote } from "../../ui/Receipt";
import { api } from "../../../lib/api";
import { appointmentRoleLabel, PROFESSION_KEY } from "../../../lib/appointmentLabel";
import { appointmentStartMs, PROFESSION_ROLE_EN, type Appointment } from "../../../lib/careTrack";
import { fmtDayTimeV10, fmtDayV10 } from "../../../lib/formatDate";
import { careSafetyLines } from "../../../safety/safetyLines";
import { CIRCLE_EVENT, circlePeople, editContact, makeContact, readCircle, removeContact, writeCircle, type CircleContact } from "../../../lib/care/circle";
import { betweenStrip, homeProfessionForRole, practiceDays, stepPlacesForRole, visitScreenLines } from "../../../lib/care/visitScreen";
import { listLedger, SHARE_LEDGER_EVENT, type LedgerEntry } from "../../../lib/care/shareLedger";
import { latestOutcome, questionsFor, type OutcomeFollowUp, type OutcomeStep, type VisitOutcome, type VisitQuestion } from "../../../lib/care/visitOutcome";
import { planDateForVisit, visitDateId } from "../../../lib/care/visitPlanSync";
import { placePractice, placeVisitDate, unplacePractice } from "../../../lib/care/stepPlacement";
import { activeHomeEnrolmentFor, exerciseDoneToday, homeEnrolments, startHomeProgram, toggleExerciseDay, type HomeProgramEnrolment } from "../../../content/programs/homeProgram";
import { trackHomeCardTried } from "../../../lib/arborEvents";
import type { FamilyGoal } from "../../../lib/goals";
import type { LangObservation } from "../../../growth/vocabAgg";
import type { SleepLogEntry } from "../../../types";
import HomeProgramEntry, { initialEntryState, type EntryWrites } from "../../program/HomeProgramEntry";
import CircleCard, { ROLE_ICON, personName } from "./CircleCard";
import VisitScreenCard from "./VisitScreenCard";
import QuestionsCard from "./QuestionsCard";
import OutcomeCard, { CARDS_FULL, StepStop, type StepPlacer } from "./OutcomeCard";
import LedgerCard, { type AccessState } from "./LedgerCard";
import { CalendarLink } from "./CalendarCard";
import { useVisitPlanSync } from "./useVisitPlanSync";
import { CardUpdate, HomeCards } from "./speech/HomeCards";
import TalkTogetherPath from "./speech/TalkTogetherPath";
import ClipCoach, { type TalkClipDoc } from "./speech/ClipCoach";
import { careR2Copy } from "./careR2Copy";
import { goToRoute, useHashQuery } from "../../../hooks/useHashQuery";
import ConsultTab from "../../tabs/ConsultTab";
import "./careR2.css";

/* Arbor 2.0 Release 2 — Care (H21, H35, H34, H18, H20). Boards: AB-Care-D,
   AB-Care-Phone, CAP-Speech, CAP-Device. The landing (#/consult): the circle
   with roles and the next touchpoint; for the chosen person one screen —
   who and when (with who takes the child, from Family), the days between
   visits, then Before (the visit screen with its live preview and sharing
   states, what came from their side, your questions, and for the speech
   therapist the home practice, Talk Together and the clip coach) or After
   (the visit outcome in the parent's words, its next steps, and the
   therapist's changes to the cards). One ledger of everything shared.
   The visit summary builder keeps its own addresses (#/handoff,
   #/school-brief, #/consult?appointment=, ?intake=, ?notice=). */

const DAY = 86_400_000;

/** H21 (Arbor 2.0 R2): #/consult — Care's landing — is the circle and its one
 *  visit screen. Every address the landing used to answer keeps its home: a
 *  visit-anchored summary (?appointment=), the professional view's intake
 *  packet (?intake=), a notice's care target (?notice=) and a pending
 *  "prepare a visit" prefill (requestConsultPrefill) open the existing
 *  builder (ConsultTab), as do #/handoff and #/school-brief. */
export default function CareRoute() {
  const query = useHashQuery();
  const { pendingConsultPrefill } = useArbor();
  // A "prepare a visit" hand-off (Safety's signs, a screening result, a teacher
  // note, Appointments' Prepare, Reports) sets a prefill and opens #/consult: it
  // goes to the builder, which consumes it. Stay on the builder after it does.
  const [prefilled, setPrefilled] = useState(() => pendingConsultPrefill != null);
  if (pendingConsultPrefill != null && !prefilled) setPrefilled(true);
  if (prefilled || query.has("appointment") || query.has("intake") || query.has("notice")) return <ConsultTab />;
  return <CareHome />;
}

export function CareHome() {
  const { childProfile, behaviorLogs, milestones, setActiveTab } = useArbor();
  const { user } = useAuth();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const c = careR2Copy(uiLang);
  const composition = useComposition();
  const phone = composition !== "desk";
  const childId = childProfile.id;
  const name = (childProfile.name || "").split(" ")[0];
  const receipt = useReceiptNote();
  const [nowMs] = useState(() => Date.now());
  // CARE-04 (CAP-Speech): Care › <person> › Home practice is its own screen
  // (#/consult?view=practice&who=slp), so Speech Coach and the Before view link to it.
  const query = useHashQuery();
  const view = query.get("view") === "practice" ? "practice" : "care";
  const whoQ = query.get("who");

  const apptsCol = useChildCollection<Appointment>(childId, "appointments");
  const followCol = useChildCollection<OutcomeFollowUp>(childId, "apptFollowUps");
  const programsCol = useChildCollection<HomeProgramEnrolment>(childId, "programs");
  const goalsCol = useChildCollection<FamilyGoal>(childId, "familyGoals");
  const questionsCol = useChildCollection<VisitQuestion>(childId, "apptQuestions");
  const langObsCol = useChildCollection<LangObservation>(childId, "langObs", { orderByField: "timestamp", orderDir: "desc", max: 200 });
  const clipsCol = useChildCollection<TalkClipDoc>(childId, "talkClips");
  const sleepCol = useChildCollection<SleepLogEntry & { id: string }>(childId, "sleepLogs");
  const plan = useFamilyPlanDates(childId);
  const roster = useFamilyAdults(childId);

  // The circle (this phone).
  const [contacts, setContacts] = useState<CircleContact[]>(() => readCircle(childId));
  useEffect(() => {
    setContacts(readCircle(childId));
    const on = () => setContacts(readCircle(childId));
    window.addEventListener(CIRCLE_EVENT, on);
    return () => window.removeEventListener(CIRCLE_EVENT, on);
  }, [childId]);
  const people = useMemo(() => circlePeople(contacts, apptsCol.items, nowMs), [contacts, apptsCol.items, nowMs]);
  const [selKey, setSelKey] = useState<string | null>(null);
  const person = people.find((p) => p.key === selKey) ?? (whoQ ? people.find((p) => p.role === whoQ) : undefined) ?? people[0] ?? null;

  // The ledger (this phone) and ongoing access (the server's grants).
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => listLedger(childId));
  useEffect(() => {
    setLedger(listLedger(childId));
    const on = () => setLedger(listLedger(childId));
    window.addEventListener(SHARE_LEDGER_EVENT, on);
    return () => window.removeEventListener(SHARE_LEDGER_EVENT, on);
  }, [childId]);
  const signedIn = !!user && user.uid !== "local-sandbox";
  const [access, setAccess] = useState<AccessState>({ state: signedIn ? "loading" : "signed-out" });
  const [accessTry, setAccessTry] = useState(0);
  useEffect(() => {
    if (!signedIn) { setAccess({ state: "signed-out" }); return; }
    let live = true;
    setAccess({ state: "loading" });
    api.listShares(childId).then((r) => { if (live) setAccess({ state: "ready", grants: r.shares || [] }); }).catch(() => { if (live) setAccess({ state: "failed" }); });
    return () => { live = false; };
  }, [childId, signedIn, accessTry]);

  // H20: every upcoming visit is a Family plan date (who takes the child lives there).
  useVisitPlanSync(childId, { loaded: plan.loaded, all: plan.all, collection: plan.collection, me: roster.me });

  const role = person?.role ?? null;
  const prof = role ? homeProfessionForRole(role) : null;
  const enrolments = useMemo(() => homeEnrolments(programsCol.items), [programsCol.items]);
  const active = prof ? activeHomeEnrolmentFor(programsCol.items, prof) : null;
  const practice = useMemo(() => (role ? practiceDays(enrolments, role) : new Set<string>()), [enrolments, role]);
  const strip = useMemo(() => betweenStrip({ last: person?.last ?? null, next: person?.next ?? null, practice, nowMs }), [person, practice, nowMs]);
  const lastMs = person?.last ? appointmentStartMs(person.last) : null;
  const sinceMs = lastMs != null && nowMs - lastMs <= 60 * DAY ? lastMs : null;
  const sinceIso = sinceMs != null ? new Date(sinceMs).toISOString() : null;
  const roleApptIds = useMemo(() => new Set(apptsCol.items.filter((a) => (a.profession ?? "other") === role).map((a) => a.id)), [apptsCol.items, role]);
  const lastFollow = person?.last ? followCol.items.find((f) => f.apptId === person.last!.id) ?? null : null;
  const prevOutcome = latestOutcome(followCol.items, roleApptIds);
  const roleQuestions = role ? questionsFor(questionsCol.items, role) : [];
  const stepsKept = prevOutcome?.outcome?.steps.filter((s) => s.state === "approved").length ?? 0;
  const lines = role ? visitScreenLines({
    role, sinceMs, nowMs, programs: enrolments, langObs: langObsCol.items, questionsOpen: roleQuestions.filter((q) => !q.answeredAt).length,
    clips: clipsCol.items.filter((x) => sinceMs == null || Date.parse(x.at) >= sinceMs).length, milestones: milestones ?? [], logs: behaviorLogs ?? [], sleep: sleepCol.items, stepsKept,
  }) : [];
  const [switches, setSwitches] = useState<Record<string, Record<string, boolean>>>({});
  const roleSwitches = (role && switches[role]) || {};

  // Before / after: a visit that just happened with no outcome yet opens After.
  const [phaseBy, setPhaseBy] = useState<Record<string, "before" | "after">>({});
  const recent = !!person?.last && lastMs != null && nowMs - lastMs <= 14 * DAY;
  // …and so does one whose next steps still wait for a yes.
  const awaiting = recent && (!lastFollow || !!lastFollow.outcome?.steps.some((s) => s.state === "open"));
  const phase = (person && phaseBy[person.key]) || (awaiting ? "after" : "before");
  const setPhase = (p: "before" | "after") => person && setPhaseBy({ ...phaseBy, [person.key]: p });
  // polish 2 Dec — AB-Care-Phone: on the phone, Before is two steps: prepare (who and when, the
  // fortnight, their sheet and your questions), then the visit screen on its own.
  const [step, setStep] = useState<"prep" | "screen">("prep");
  const stepKey = `${person?.key ?? ""}|${phase}`;
  const [stepFor, setStepFor] = useState(stepKey);
  if (stepFor !== stepKey) { setStepFor(stepKey); setStep("prep"); }
  const onScreen = phone && phase === "before" && step === "screen";
  // A step change starts at its top (the phone keeps the scroll otherwise). Only a real step
  // change scrolls: the composition settling to the phone after mount must not move the page
  // (the Care head opens at the top, AB-Care-Phone).
  const lastStep = React.useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    if (!phone) return;
    const el = document.getElementById(step === "screen" ? "c2-screen-t" : "consult-h1");
    el?.scrollIntoView?.({ block: "start" });
  }, [step, phone]);

  const roleLabel = role ? t(PROFESSION_KEY[role]) : "";
  const fmtD = (ms: number) => fmtDayV10(new Date(ms).toISOString(), lang, new Date(nowMs));
  const fromLabel = fmtD(Date.parse(`${strip.fromKey}T12:00:00`));
  const toLabel = fmtD(Date.parse(`${strip.toKey}T12:00:00`));
  const sinceLabel = sinceMs != null ? fmtD(sinceMs) : "";
  const nextIso = person?.next?.whenIso ?? null;
  const nextLabel = nextIso ? fmtDayV10(nextIso, lang, new Date(nowMs)) : "";

  // Who takes the child to the next visit (H20).
  const planDate = planDateForVisit(plan.all, person?.next?.id);
  const ownerLine = (() => {
    if (!person?.next) return null;
    if (!planDate) return c.person.nobody;
    const adultName = (uid: string, email?: string | null) => (uid === roster.me.uid ? c.person.you : (email ?? "").split("@")[0] || c.person.otherAdult);
    if (planDate.holder) return c.person.has(adultName(planDate.holder.uid, planDate.holder.email));
    if (planDate.request?.status === "asked") return c.person.asked(adultName(planDate.request.toUid, planDate.request.toEmail));
    return c.person.nobody;
  })();

  /* ── writes ───────────────────────────────────────────────────────────── */
  const saveCircle = (list: CircleContact[]) => { writeCircle(childId, list); setContacts(readCircle(childId)); };
  const addContact = (d: { role: string; name: string; phone: string }) => {
    const made = makeContact(d, `cc-${Date.now().toString(36)}`, new Date().toISOString());
    if (!made) return;
    saveCircle([...contacts, made]);
    setSelKey(`c:${made.id}`);
  };

  const writeQuestions = async (rows: VisitQuestion[]) => { for (const r of rows) await questionsCol.upsert(r); };
  const saveFollowUp = async (f: OutcomeFollowUp) => { await followCol.upsert(f, { requireAcknowledgement: false }); };

  const writeEnrolments = async (rows: HomeProgramEnrolment[]) => { for (const r of rows) await programsCol.upsert(r); };
  const placer: StepPlacer = {
    place: async (step: OutcomeStep, outcome: VisitOutcome) => {
      if (step.place === "practice" && prof) {
        const made = placePractice(programsCol.items, prof, step.text, nextIso ? nextIso.slice(0, 10) : null);
        if ("reason" in made) {
          // Never retire a full program for a one-card one: the parent takes a card off first.
          if (made.reason === "full") throw new StepStop(CARDS_FULL);
          return undefined;
        }
        await writeEnrolments(made.writes);
        return made.placed;
      }
      if (step.place === "plan" && outcome.nextVisit && role) {
        const id = `ap-${Date.now().toString(36)}`;
        const whenIso = new Date(outcome.nextVisit).toISOString();
        await apptsCol.upsert({ id, who: person?.contact?.name ?? "", role: PROFESSION_ROLE_EN[role], profession: role, when: "", whenIso, mode: "In person", status: "confirmed" });
        // The plan date mirrors it at once, however far away, and asks the other adult or is yours.
        const { date, planned } = placeVisitDate({ apptId: id, whenIso, title: roleLabel, me: roster.me, adults: roster.adults, nowIso: new Date().toISOString(), childId });
        await plan.collection.upsert(date);
        return { placedId: id, planned };
      }
      return undefined;
    },
    unplace: async (step: OutcomeStep) => {
      if (!step.placedId) return;
      if (step.place === "practice") {
        const undo = unplacePractice(programsCol.items, step);
        if (undo.remove) await programsCol.remove(undo.remove);
        await writeEnrolments(undo.upserts);
      } else if (step.place === "plan") {
        await apptsCol.remove(step.placedId);
        await plan.collection.remove(visitDateId(step.placedId));
      }
    },
  };

  // The add-sheet flow (CARE-05): "add" opens it empty, "fix" opens it on the cards kept.
  const [homeOpenState, setHomeOpen] = useState<false | "add" | "fix">(false);
  const homeOpen = homeOpenState || (view === "practice" && query.get("sheet") === "add" ? "add" : false);
  const openPractice = (add?: boolean) => goToRoute("consult", { view: "practice", who: role, sheet: add ? "add" : null });
  const closeSheet = () => { setHomeOpen(false); if (query.get("sheet")) goToRoute("consult", { view: "practice", who: role }); };
  const [qsOpen, setQsOpen] = useState(false);
  const saveHomeProgram = async (w: Extract<EntryWrites, { ok: true }>) => {
    const before = w.superseded.map((old) => programsCol.items.find((p) => p.id === old.id)).filter((p): p is HomeProgramEnrolment => !!p);
    await writeEnrolments([...w.superseded, w.enrolment]);
    for (const g of w.goals) await goalsCol.upsert(g);
    closeSheet();
    receipt.show({
      text: c.home.saved,
      undo: { label: c.outcome.undo, testId: "care-home-undo", onUndo: undoThen(async () => {
        await programsCol.remove(w.enrolment.id);
        for (const p of before) await programsCol.upsert(p);
        for (const g of w.goals) await goalsCol.remove(g.id);
      }, receipt.clear) },
    });
  };
  const keepCardChanges = async (next: string[]) => {
    if (!active || !prof) return;
    const started = startHomeProgram(programsCol.items, { profession: prof, exercises: next.map((text) => ({ text })), nextVisit: active.home.nextVisit });
    if (!("enrolment" in started)) return;
    const enrolment = active.home.source ? { ...started.enrolment, home: { ...started.enrolment.home, source: active.home.source } } : started.enrolment;
    await writeEnrolments([...started.superseded, enrolment]);
    receipt.show({
      text: c.update.kept,
      undo: { label: c.update.undo, testId: "care-cards-undo", onUndo: undoThen(async () => {
        await programsCol.remove(enrolment.id);
        await programsCol.upsert(active);
      }, receipt.clear) },
    });
  };

  const lines0 = careSafetyLines(uiLang);
  const emergency = lines0.emergency ?? lines0.talk;

  /* ── render ───────────────────────────────────────────────────────────── */
  const circle = (
    <CircleCard childName={name} people={people} selected={person?.key ?? null} onSelect={setSelKey} phone={phone} nowMs={nowMs}
      onAdd={addContact} onEdit={(id, d) => saveCircle(editContact(contacts, id, d))}
      onRemove={(id) => { saveCircle(removeContact(contacts, id)); setSelKey(null); }} />
  );
  const worried = (
    <section className="c2-card" aria-labelledby="c2-worried-t" data-testid="care-worried">
      <h2 id="c2-worried-t" className="c2-hd kicker"><i aria-hidden="true" />{c.worried.title(name)}</h2>
      <p className="c2-body">{c.worried.body}</p>
      <button type="button" className="c2-btn line" style={{ alignSelf: "flex-start" }} onClick={() => setActiveTab("handoff")} data-testid="care-gather">{c.worried.cta}</button>
    </section>
  );
  const safety = (
    <section className="c2-card c2-safe" aria-labelledby="c2-safety-t" data-testid="care-safety-now">
      <h2 id="c2-safety-t" className="c2-hd kicker"><i aria-hidden="true" />{c.safety.title}</h2>
      {emergency && <p className="c2-body">{c.safety.body(`${emergency.number} (${t(`elev.safety.helpline.${emergency.id}`)})`)}</p>}
      <div className="c2-row">
        <button type="button" className="c2-btn safe" onClick={() => setActiveTab("safety")} data-testid="care-safety-open">{c.safety.open}</button>
        {emergency && <a className="c2-link call" style={{ color: "var(--arbor-peach-ink)" }} href={`tel:${emergency.tel}`} data-testid="care-safety-call"><Icon name="call" size={16} />&nbsp;{emergency.number}</a>}
      </div>
    </section>
  );

  /* CARE-06: no calendar card; one link on the next-visit line. */
  const calendarLink = person?.next ? <CalendarLink childName={name} dates={plan.all} adults={roster.adults} meUid={roster.me.uid} nowMs={nowMs} className="c2-cal" /> : null;
  /* CARE-04: the Before view ends at From their side; home practice is one compact
     row that opens Care › <person> › Home practice (CAP-Speech). */
  const hasPractice = !!(person && prof && (role === "slp" || active));
  const chev = <Icon name={lang === "he" ? "chevron_left" : "chevron_right"} size={18} />;
  const practiceRow = hasPractice && (
    <button type="button" className="c2-prow" onClick={() => openPractice(!active)} data-testid="care-practice-row" data-state={active ? "set" : "none"}>
      <span className="min-w-0">
        <b>{active ? c.practice.row(nextLabel, strip.practiced) : c.practice.add}</b>
        {!active && <span className="c2-small">{c.practice.addSub}</span>}
      </span>
      {chev}
    </button>
  );
  /* AB-Care-D: the person is a navy band (who, their role line; the next visit and who takes the child at the end). */
  const head = person && (
    <section className="c2-band" aria-labelledby="c2-person-t" data-testid="care-person" data-role={person.role}>
      <span className="av" aria-hidden="true"><Icon name={ROLE_ICON[person.role]} size={24} /></span>
      <div className="min-w-0">
        <h2 id="c2-person-t" dir="auto">{personName(person, t)}</h2>
        <p>{c.circle.access}{person.last?.whenIso ? ` · ${c.person.since(fmtDayV10(person.last.whenIso, lang, new Date(nowMs)))}` : ""}</p>
      </div>
      <div className="nx" data-testid="care-person-next">
        <span className="k">{c.person.next}</span>
        <b>{nextIso ? fmtDayTimeV10(nextIso, lang, new Date(nowMs)) : c.circle.noVisit}</b>
        {ownerLine
          ? <button type="button" onClick={() => setActiveTab("family-plan")} data-testid="care-person-owner">{ownerLine}</button>
          : <button type="button" onClick={() => setActiveTab("appointments")}>{c.person.addVisit}</button>}
        {calendarLink}
      </div>
    </section>
  );
  const stripCard = person && (
    <section className="c2-card" aria-labelledby="c2-strip-t" data-testid="care-strip">
      <div className="c2-between">
        {phone
          ? <h3 id="c2-strip-t" className="c2-strip-t" aria-label={c.strip.title(fromLabel, toLabel)}>{c.phone.between}</h3>
          : <h3 id="c2-strip-t" className="c2-hd kicker"><i aria-hidden="true" />{c.strip.title(fromLabel, toLabel)}</h3>}
        <span className="c2-small" data-testid="care-strip-note">{c.strip.note(strip.practiced, strip.toGo)}</span>
      </div>
      <ol className="c2-strip" aria-label={c.strip.label}>
        {strip.days.map((d) => {
          const what = d.mark === "practice" ? c.strip.practice : d.mark === "visit" ? c.strip.visit : d.mark === "next" ? c.strip.next : "";
          const label = c.strip.day(fmtDayV10(`${d.key}T12:00:00`, lang, new Date(nowMs)), [what, d.today ? c.strip.today : ""].filter(Boolean).join(" · "));
          return (
            <li key={d.key} className="c2-day" aria-label={label} aria-current={d.today ? "date" : undefined}>
              <span className={`l${d.today ? " today" : ""}`} aria-hidden="true">{d.today ? c.strip.today : new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { weekday: "narrow" }).format(new Date(`${d.key}T12:00:00`))}</span>
              <span className={`c ${d.mark ?? ""}${d.future && !d.mark ? " future" : ""}${d.today ? " today" : ""}`} aria-hidden="true">{d.n}</span>
            </li>
          );
        })}
      </ol>
      <div className="c2-legend">
        {person.role === "slp" || strip.practiced > 0 ? <span><i className="practice" />{c.strip.practice}</span> : null}
        {strip.hasLast && <span><i className="visit" />{c.strip.visit}</span>}
        {person.next && <span><i className="next" />{c.strip.next}</span>}
        {phone && strip.days.some((d) => d.today) && <span><i className="today" />{c.strip.today}</span>}
      </div>
      {/* AB-Care-Phone step 3: the visit outcome is reached from the last visit. */}
      {phone && person.last?.whenIso && (
        <button type="button" className="c2-link c2-lastv" onClick={() => setPhase("after")} data-testid="care-open-outcome">
          {c.practice.lastVisit(fmtDayV10(person.last.whenIso, lang, new Date(nowMs)))}<Icon name={lang === "he" ? "chevron_left" : "chevron_right"} size={16} />
        </button>
      )}
    </section>
  );
  /* The one primary-move stamp of this leaf (surfaceContract "consult"). It sits
     on a single control, never the page: Show in the room (or the teacher's
     PDF) on the visit screen, and the Before tab back to it while After is open. */
  const moveStamp = { "data-primary-move": "show-visit-screen" } as const;

  const phaseRow = person && (
    <div className="c2-phase">
      <div className="c2-seg" role="group" aria-label={c.phase.label}>
        <button type="button" aria-pressed={phase === "before"} onClick={() => setPhase("before")} data-testid="care-phase-before" {...(phase === "after" ? moveStamp : {})}>{c.phase.before}</button>
        <button type="button" aria-pressed={phase === "after"} onClick={() => setPhase("after")} data-testid="care-phase-after">{c.phase.after}</button>
      </div>
      <span className="c2-small">{phase === "before" ? c.phase.noteBefore : person.last ? c.phase.noteAfter : c.phase.noteAfterNone}</span>
    </div>
  );

  /* AB-Care-D: "From their side" and "Your questions for them" share one card; its foot asks what changed. */
  const fromSide = person && role && (
    <section className="c2-card" aria-labelledby="c2-from-t" data-testid="care-from">
      <div className="c2-two tight">
        <div className="flex flex-col gap-2 min-w-0">
          <h3 id="c2-from-t" className="c2-hd kicker"><i aria-hidden="true" style={{ background: "var(--arbor-lav-ink)" }} />{c.from.title}</h3>
          {active?.home.source && (
            <div className="c2-from pro">
              <span className="c2-row" style={{ gap: 6 }}><span className="c2-chip pro">{c.from.pro}</span><span className="c2-small"><b>{c.from.sheet(fmtDayV10(active.home.source.confirmedAt, lang, new Date(nowMs)))}</b></span></span>
              <p dir="auto">{active.home.exercises.map((e) => e.text).join(" · ")}</p>
            </div>
          )}
          {prevOutcome && (
            <div className="c2-from">
              <span className="c2-row" style={{ gap: 6 }}><span className="c2-chip you">{c.from.you}</span><span className="c2-small"><b>{fmtDayV10(prevOutcome.createdAt, lang, new Date(nowMs))}</b></span></span>
              <p dir="auto">{prevOutcome.note}</p>
            </div>
          )}
          {!active?.home.source && !prevOutcome && <p className="c2-small">{c.from.none}</p>}
          {practiceRow}
        </div>
        <QuestionsCard role={role} all={questionsCol.items} onWrite={writeQuestions} bare />
      </div>
      <div className="c2-foot">
        <button type="button" className="c2-btn line lav" onClick={() => setPhase("after")} data-testid="care-from-cta">{c.from.cta}</button>
        <span className="c2-small">{person.role === "slp" ? c.from.ctaNoteSlp : c.from.ctaNote}</span>
      </div>
    </section>
  );

  const before = person && role && (
    <>
      <VisitScreenCard childId={childId} childName={name} who={role} roleLabel={roleLabel} dateLabel={nextLabel}
        kind={role === "teacher" ? "sent" : "shown"} lines={lines} switches={roleSwitches}
        onSwitch={(id, on) => setSwitches({ ...switches, [role]: { ...roleSwitches, [id]: on } })}
        ledger={ledger} sinceIso={sinceIso} fromLabel={fromLabel} toLabel={toLabel} sinceLabel={sinceLabel} hasClips={lines.some((l) => l.id === "clips")} primaryMoveStamp={moveStamp} />
      {fromSide}
    </>
  );

  const after = person && role && (
    <>
      <OutcomeCard roleLabel={roleLabel} last={person.last} followUp={lastFollow} questions={roleQuestions} nextVisit={person.next}
        onSaveFollowUp={saveFollowUp} onSaveQuestions={writeQuestions} placer={placer} places={stepPlacesForRole(role)} />
      {role === "slp" && active && <CardUpdate enrolment={active} fromLabel={fmtDayV10(new Date(nowMs + DAY).toISOString(), lang, new Date(nowMs))} onKeep={keepCardChanges} />}
    </>
  );

  const approved = prevOutcome?.outcome?.steps.filter((s) => s.state === "approved") ?? [];
  const since = person?.last && (
    <section className="c2-card" aria-labelledby="c2-since-t" data-testid="care-since-last">
      <h2 id="c2-since-t" className="c2-hd kicker"><i aria-hidden="true" style={{ background: "var(--arbor-green-ink)" }} />{c.sinceLast.title(fmtDayV10(person.last.whenIso ?? new Date(nowMs).toISOString(), lang, new Date(nowMs)))}</h2>
      <p className="c2-small">{c.sinceLast.sub}</p>
      {approved.length === 0 ? <p className="c2-body">{c.sinceLast.none}</p> : (
        <ul className="flex flex-col gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {approved.map((s) => (
            <li key={s.id} className="c2-from">
              <b className="text-sm" dir="auto">{s.text}</b>
              <span className="c2-small">{c.outcome.place[s.place]}{s.place === "practice" ? ` · ${c.sinceLast.practiceDays(strip.practiced)}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="c2-small">{c.sinceLast.foot}</p>
    </section>
  );

  const ledgerCard = (
    <LedgerCard childName={name} rows={ledger} access={access} onPeople={() => setActiveTab("sharing")} onRetry={() => setAccessTry((n) => n + 1)}
      onStop={async (g) => {
        await api.revokeShare(g.id);
        setAccess((a) => (a.state === "ready" ? { state: "ready", grants: a.grants.map((x) => (x.id === g.id ? { ...x, revokedAt: new Date().toISOString() } : x)) } : a));
      }} />
  );


  /* Care's place scene heads the visit; the phone's later steps (the visit screen, the outcome) keep
     a plain title so their own work stays at the top. */
  const h1 = <h1 className="display-title" id="consult-h1" tabIndex={-1} data-testid="care-h1">{c.title}</h1>;
  const header = phone && (phase === "after" || step === "screen")
    ? <header className="c2-head">{h1}</header>
    : <PlaceScene scene="care" className="c2-scene">{h1}<p className="c2-lede">{c.lede}</p></PlaceScene>;
  /* polish 2 Dec — AB-Care-Phone step 1 (Before): the next visit as a navy card, the fortnight,
     their sheet and your questions in short, then one filled move to the visit screen. */
  const phoneHead = person && (
    <section className="c2-band c2-band-phone" aria-labelledby="c2-person-t" data-testid="care-person" data-role={person.role}>
      <h2 id="c2-person-t" className="sr-only" dir="auto">{personName(person, t)}</h2>
      <span className="k">{c.phone.nextVisit}</span>
      <b className="d" data-testid="care-person-next">{nextIso ? fmtDayTimeV10(nextIso, lang, new Date(nowMs)) : c.circle.noVisit}</b>
      {ownerLine
        ? <button type="button" onClick={() => setActiveTab("family-plan")} data-testid="care-person-owner">{ownerLine}</button>
        : <button type="button" onClick={() => setActiveTab("appointments")}>{c.person.addVisit}</button>}
      <p>{c.circle.access}</p>
      {calendarLink}
    </section>
  );
  const openQs = roleQuestions.filter((q) => !q.answeredAt);
  const phoneSummary = person && role && (
    <>
      {active?.home.source ? (
        <button type="button" className="c2-card c2-from pro c2-from-btn" aria-label={`${c.from.pro}: ${c.practice.row(nextLabel, strip.practiced)}`} onClick={() => openPractice()} data-testid="care-from">
          <span className="c2-chip pro" style={{ alignSelf: "flex-start" }}>{c.from.pro}</span>
          <p dir="auto"><b>{fmtDayV10(active.home.source.confirmedAt, lang, new Date(nowMs))}</b> · {active.home.exercises.map((e) => e.text).join(" · ")}</p>
        </button>
      ) : practiceRow}
      <button type="button" className="c2-card c2-qsum" onClick={() => setQsOpen(!qsOpen)} aria-expanded={qsOpen} data-testid="care-questions-summary">
        <b>{c.phone.questions(openQs.length)}</b>
        <span className="c2-small" dir="auto">{openQs.length ? openQs.map((q) => q.text).join(" · ") : c.questions.empty}</span>
      </button>
      {qsOpen && <section className="c2-card"><QuestionsCard role={role} all={questionsCol.items} onWrite={writeQuestions} bare /></section>}
    </>
  );
  const phoneBefore = person && role && (step === "screen" ? (
    <VisitScreenCard childId={childId} childName={name} who={role} roleLabel={roleLabel} dateLabel={nextLabel}
      kind={role === "teacher" ? "sent" : "shown"} lines={lines} switches={roleSwitches}
      onSwitch={(id, on) => setSwitches({ ...switches, [role]: { ...roleSwitches, [id]: on } })}
      ledger={ledger} sinceIso={sinceIso} fromLabel={fromLabel} toLabel={toLabel} sinceLabel={sinceLabel} hasClips={lines.some((l) => l.id === "clips")} primaryMoveStamp={moveStamp}
      phone onBack={() => setStep("prep")} />
  ) : (
    <>
      {phoneHead}
      {stripCard}
      {phoneSummary}
      <button type="button" className="c2-btn fill wide c2-prep" onClick={() => setStep("screen")} data-testid="care-prepare-screen" {...moveStamp}>{c.phone.prepare}</button>
    </>
  ));

  const main = (
    <>
      {head}
      {stripCard}
      {phaseRow}
      {phase === "before" ? before : after}
      {!person && <section className="c2-card"><p className="c2-body">{c.circle.empty(name)}</p></section>}
    </>
  );

  /* CARE-04 / CARE-05 (CAP-Speech phone): Care › <person> › Home practice — what the
     therapist set as three daily cards (or the add-sheet flow), Talk Together, and the
     clip coach with its consent. Counts only; it never assesses speech. */
  const sheetEntry = prof && homeOpen && (
    <section className="c2-card" data-testid="care-sheet-flow">
      <HomeProgramEntry key={`${childId}:${homeOpen}`} childId={childId} profession={prof} variant="care" care={{ lede: c.practice.sheetLede, steps: c.practice.steps, stepsLabel: c.practice.stepsLabel, keep: c.practice.keep, cardsHead: c.home.cards, photo: c.practice.photo, photoAlt: c.practice.photoAlt, d4Note: c.practice.d4Note }} nextVisit={nextIso ? nextIso.slice(0, 10) : null} rows={programsCol.items} existingGoals={goalsCol.items}
        initialState={homeOpen === "fix" && active ? { ...initialEntryState(prof), exercises: active.home.exercises.map((e) => ({ text: e.text, shelf: e.shelf })) } : undefined}
        onConfirm={saveHomeProgram} onCancel={closeSheet} />
    </section>
  );
  const practiceView = (
    <div className="c2-practice" data-testid="care-practice">
      <button type="button" className="c2-crumb" onClick={() => goToRoute("consult")} data-testid="care-practice-back">
        <Icon name={lang === "he" ? "chevron_right" : "chevron_left"} size={18} />
        <span>{[c.practice.back(roleLabel || c.title), sinceLabel ? c.person.since(sinceLabel) : ""].filter(Boolean).join(" · ")}</span>
      </button>
      <h1 className="hero c2-practice-h1" id="consult-h1" tabIndex={-1} data-testid="care-h1">{homeOpen ? c.practice.sheetTitle : c.home.title(nextLabel)}</h1>
      {hasPractice ? (
        <div className={phone ? "c2-practice-col" : "c2-practice-grid"}>
          <div className="c2-main">
            {sheetEntry || (
              <HomeCards enrolment={active} roleLabel={roleLabel} nextLabel={nextLabel} sinceLabel={sinceLabel} practiced={strip.practiced} toGo={strip.toGo} hideHead
                words={langObsCol.items.filter((o) => sinceMs == null || Date.parse(o.timestamp) >= sinceMs).length}
                onTried={(exId) => {
                  if (!active) return;
                  const was = exerciseDoneToday(active, exId), next = toggleExerciseDay(active, exId);
                  // A2-01: off → on for today, after the write landed (an un-tick is not a try).
                  void programsCol.upsert(next).then(() => { if (!was && exerciseDoneToday(next, exId)) trackHomeCardTried(); });
                }} onAdd={() => setHomeOpen("add")} onFix={() => setHomeOpen("fix")}
                onFeeds={() => goToRoute("consult")} />
            )}
            {role === "slp" && <TalkTogetherPath programs={programsCol.items} />}
          </div>
          <div className="c2-side">
            {role === "slp" && <ClipCoach />}
            <section className="c2-card c2-note" aria-labelledby="c2-nt-t" data-testid="care-not-therapy">
              <h2 id="c2-nt-t" className="c2-hd kicker">{c.practice.notTherapyTitle}</h2>
              <p className="c2-body">{c.practice.notTherapy}</p>
            </section>
          </div>
        </div>
      ) : <section className="c2-card"><p className="c2-body">{c.practice.none}</p></section>}
    </div>
  );

  /* AB-Care-Phone step 3: the visit outcome on its own, back to Before. */
  const phoneAfter = person && role && (
    <>
      <button type="button" className="c2-crumb" onClick={() => setPhase("before")} data-testid="care-outcome-back">
        <Icon name={lang === "he" ? "chevron_right" : "chevron_left"} size={18} /><span>{c.phone.back}</span>
      </button>
      {after}
    </>
  );

  return (
    <DsRoot composition={composition} className="c2" data-testid="care-home" data-module="care-home" data-view={view} dir={lang === "he" ? "rtl" : "ltr"}>
      <ReceiptNoteLine note={receipt.note} testId="care-receipt" />
      {view === "practice" ? practiceView : phone ? (
        <>
          {/* AB-Care-Phone: one path in three steps — Before, the visit screen, the outcome.
              No safety card, ledger, calendar card, Worried or practice parts on them:
              the emergency route is the shell's Safety entry. */}
          {header}
          {phase === "before" && !onScreen ? circle : null}
          {phase === "before" ? phoneBefore : phoneAfter}
          {!person && <section className="c2-card"><p className="c2-body">{c.circle.empty(name)}</p></section>}
        </>
      ) : (
        <>
          {header}
          {/* The visit has the width; safety, the people and the record stand beside it. */}
          <div className="c2-grid">
            <div className="c2-main">{main}</div>
            <div className="c2-side">
              {safety}
              {circle}
              {ledgerCard}
              {since}
              {worried}
            </div>
          </div>
        </>
      )}
    </DsRoot>
  );
}
