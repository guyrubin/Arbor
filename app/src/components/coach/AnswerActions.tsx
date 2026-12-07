import React, { useEffect, useRef, useState } from "react";
import Icon from "../ui/Icon";
import { Receipt, undoThen } from "../ui/Receipt";
import { translate, type UiLang } from "../../lib/i18n";
import { keepableLines, TYPED_TURN_PROMPT } from "../../lib/captureProposals";
import { speakText, stopVoice, voiceSupported } from "../../lib/voice";
import { appointmentToIcs, defaultIcsEgressDeps, saveIcsFile, type Appointment, type IcsEgressDeps, type IcsFile } from "../../lib/careTrack";
import { fmtDayTimeV10, fmtDayV10 } from "../../lib/formatDate";
import { trackAnswerButtonTap } from "../../lib/kpiEvents";
import { noteAnswerShown, noteKept, trackAnswerPrimaryTap } from "../../lib/arborEvents";
import { routeHash } from "../../lib/routes";
import type { ActionPlan, CoachContract } from "../../types";
import { AnswerForm } from "./AnswerParts";
import { CalmTimer } from "./CalmTimer";
import {
  answerButtons, answerHas, answerRoutineId, clockMinutes, daysLabel, defaultRoutineDays, localInputValue,
  nextReminderAt, reminderToIcs, routineNameFrom, saveTitleFrom, visitQuestionLines, ANSWER_MAX_STEPS,
  type AnswerButton, type AnswerButtonId, type AnswerKind,
} from "./answerModel";

/* ════════════════════════════════════════════════════════════════════════════
   H01 / H02 — the three buttons under Arbor's answer, their short forms and
   the ONE receipt line.

   Every button opens a short form filled in from the answer; nothing is
   written, sent or scheduled until the parent confirms. Every write answers
   with ONE <Receipt> at the foot of the answer: what changed, where it went
   (a real link), and Undo when the write can be reversed (B-STATUS-01). No
   toast is raised for any of these (lib/toastRatchet.guard).

   Nothing here navigates. "Make it a routine" starts the routine in place
   (Together › Routines lists it); the visit buttons add each confirmed line
   to the durable Care list (Care › Visits › Questions for the next visit, the
   `apptQuestions` collection), so the receipt stays true across a reload and
   a second hand-off, and Undo removes only its own rows.

   Save is the H02 keep offer under the answer: Arbor's own words, saved for
   the parent (DS-Words: "Save" is for Arbor's answers, "Keep" for things
   about the child). Only the keepable contract fields can be chosen
   (lib/captureProposals KEEPABLE_CONTRACT_FIELDS).
   ════════════════════════════════════════════════════════════════════════════ */

export interface AnswerHost {
  surface: "coach" | "council";
  /** The parent's own question (prefills Save's title and Keep the moment). */
  question: string;
  /** H02: one `insights` row of kind "saved-answer" (ArborContext.saveAnswer). */
  saveAnswer: (input: { title: string; lines: { field: string; text: string }[]; answerKind?: AnswerKind; promptKey?: string; promptVersion?: string }) => { id: string; write: Promise<unknown> } | null;
  unsaveAnswer: (id: string) => unknown;
  /** ArborContext.startRoutinePlan (awaits the server). */
  startRoutine: (plan: ActionPlan) => unknown;
  /** ArborContext.deletePlan (the routine's Undo). */
  deleteRoutine: (id: string) => unknown;
  /** Care › Visits › Questions for the next visit: one durable `apptQuestions`
   *  row per confirmed line (no navigation). Resolves to the new row ids. */
  addVisitQuestions: (lines: string[]) => Promise<string[]>;
  /** Undo for the visit questions: removes ONLY the rows this hand-off wrote. */
  removeVisitQuestions: (ids: string[]) => unknown;
  /** Keep the moment: opens the capture sheet with the parent's own words. */
  keepMoment?: (text: string) => void;
  /** The next dated visit, when one exists (Add to calendar). */
  appointment?: Appointment | null;
  /** Seams for tests. */
  icsDeps?: IcsEgressDeps;
  now?: () => number;
}

/** The buttons a settled answer shows for this host (the same list the side
 *  column's "What each button makes" names, so the two never disagree). */
export function answerButtonsFor(contract: CoachContract, kind: AnswerKind, host: AnswerHost): AnswerButton[] {
  const now = host.now ?? Date.now;
  return answerButtons(kind, contract, {
    speech: voiceSupported(),
    appointment: Boolean(host.appointment && appointmentToIcs(host.appointment, now())),
    keepMoment: Boolean(host.keepMoment),
  });
}

type Note = { seq: number; text: string; testId: string; link?: { where: string; href: string } | null; undo?: { label: string; onUndo: () => unknown } | null; after?: string | null };

export default function AnswerActions({ contract, kind, lang, host }: {
  contract: CoachContract;
  kind: AnswerKind;
  lang: UiLang;
  host: AnswerHost;
}) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const he = lang === "he";
  const now = host.now ?? Date.now;
  const buttons = answerButtonsFor(contract, kind, host);
  const has = answerHas(contract);
  const [open, setOpen] = useState<AnswerButtonId | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calm, setCalm] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // A2-01: a settled answer reached the parent (first_answer_shown, once per device).
  useEffect(() => { try { noteAnswerShown({ kind, surface: host.surface }); } catch { /* telemetry never breaks an answer */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per answer

  const show = (n: Omit<Note, "seq">) => setNote((prev) => ({ ...n, seq: (prev?.seq ?? 0) + 1 }));
  const clear = () => { if (mounted.current) setNote(null); };
  const close = () => { setOpen(null); setError(null); setBusy(false); };
  const where = (b: AnswerButton["lands"]) => t(`answer.lands.${b}`);

  /* ── the form state, prefilled from the answer when a form opens ── */
  const [saveTitle, setSaveTitle] = useState("");
  const lines = keepableLines(contract);
  const [chosen, setChosen] = useState<boolean[]>([]);
  const [routineName, setRoutineName] = useState("");
  const [routineDays, setRoutineDays] = useState<number[]>([]);
  const [routineTime, setRoutineTime] = useState("");
  const [routineSteps, setRoutineSteps] = useState<string[]>([]);
  const [remindWhat, setRemindWhat] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [visitNote, setVisitNote] = useState("");

  const visitLines = kind === "care"
    ? [...has.questions, ...(contract.document?.handoffNote?.trim() ? [contract.document.handoffNote.trim()] : []), ...(!has.questions.length && contract.handoffNotes?.professional?.trim() ? [contract.handoffNotes.professional.trim()] : [])]
    : [...has.observe, ...has.questions];

  const tap = (button: AnswerButton) => {
    try {
      trackAnswerButtonTap({ kind, slot: button.slot, surface: host.surface });
      if (button.slot === "primary") trackAnswerPrimaryTap({ kind, surface: host.surface });
    } catch { /* telemetry never breaks an answer */ }
    setError(null);
    switch (button.id) {
      case "read": return readAloud();
      case "calm": setCalm(true); show({ text: t("answer.receipt.timer", { time: "1:00" }), testId: "answer-receipt", undo: { label: t("answer.receipt.stop"), onUndo: undoThen(() => setCalm(false), clear) } }); return;
      case "keepMoment": host.keepMoment?.(host.question.trim()); return;
      case "save":
        setSaveTitle(saveTitleFrom(host.question, lines[0]?.text ?? ""));
        setChosen(lines.map(() => true));
        break;
      case "routine": {
        const steps = has.steps.slice(0, ANSWER_MAX_STEPS);
        setRoutineName(routineNameFrom(steps));
        setRoutineDays(defaultRoutineDays(he ? "he" : "en"));
        setRoutineTime("");
        setRoutineSteps(steps);
        break;
      }
      case "remind":
        setRemindWhat(routineNameFrom(has.steps.length ? has.steps : [has.script]));
        setRemindAt(localInputValue(nextReminderAt(now(), null)));
        break;
      case "askVisit":
      case "visitNotes":
        setVisitNote(visitLines.map((l) => `- ${l}`).join("\n"));
        break;
      default:
        break;
    }
    setOpen(button.id);
  };

  const readAloud = () => {
    const words = [has.script, ...has.steps.slice(0, ANSWER_MAX_STEPS)].filter(Boolean).join(". ");
    const id = speakText(words, {
      onEnd: () => clear(),
      onError: () => { if (mounted.current) show({ text: t("answer.receipt.readFailed"), testId: "answer-receipt" }); },
    }, he ? "he" : "en");
    if (!id) return;
    show({ text: t("answer.receipt.reading"), testId: "answer-receipt", undo: { label: t("answer.receipt.stop"), onUndo: undoThen(() => stopVoice(), clear) } });
  };

  const run = async (write: () => Promise<Omit<Note, "seq"> | null>) => {
    setBusy(true);
    setError(null);
    try {
      const done = await write();
      if (!mounted.current) return;
      if (done) { show(done); close(); }
      else setBusy(false);
    } catch {
      if (!mounted.current) return;
      setBusy(false);
      setError(t("answer.receipt.saveFailed"));
    }
  };

  const confirmSave = () => run(async () => {
    const picked = lines.filter((_, i) => chosen[i]).map(({ field, text }) => ({ field, text }));
    const saved = host.saveAnswer({ title: saveTitle, lines: picked, answerKind: kind, promptKey: TYPED_TURN_PROMPT.key, promptVersion: TYPED_TURN_PROMPT.version });
    if (!saved) throw new Error("nothing to save");
    await saved.write;
    try { noteKept("keep_answer"); } catch { /* telemetry never breaks an answer */ }
    return {
      text: t("answer.receipt.saved"), testId: "answer-receipt",
      link: { where: where("playbook"), href: "#/masterclasses?view=playbook" },
      undo: { label: t("coach.tryIt.undo"), onUndo: undoThen(() => host.unsaveAnswer(saved.id), clear) },
    };
  });

  const confirmRoutine = () => run(async () => {
    const steps = routineSteps.map((s) => s.trim()).filter(Boolean).slice(0, ANSWER_MAX_STEPS);
    const name = routineName.trim() || routineNameFrom(steps);
    if (!steps.length || !name || routineDays.length === 0) throw new Error("incomplete");
    const time = clockMinutes(routineTime) !== null ? routineTime.trim() : undefined;
    const plan: ActionPlan = {
      id: answerRoutineId(now()),
      title: name,
      issue: "",
      phases: [{ name, description: "", steps: steps.map((text) => ({ text, completed: false })) }],
      scripts: has.script ? [{ scenario: name, say: has.script, avoid: "" }] : [],
      successIndicators: [],
      routineSchedule: { days: [...routineDays].sort((a, b) => a - b), ...(time ? { time } : {}) },
    };
    await host.startRoutine(plan);
    const days = daysLabel(routineDays, he ? "he" : "en", t);
    return {
      text: time ? t("answer.receipt.routineAt", { name, days, time }) : t("answer.receipt.routine", { name, days }),
      testId: "answer-receipt",
      link: { where: where("routines"), href: "#/practice" },
      undo: { label: t("coach.tryIt.undo"), onUndo: undoThen(() => host.deleteRoutine(plan.id), clear) },
    };
  });

  const egress = async (file: IcsFile, when: string) => {
    const channel = await saveIcsFile(file, host.icsDeps ?? defaultIcsEgressDeps());
    if (channel === "unavailable") throw new Error("no egress");
    // An .ics on the device has no in-app Undo: the receipt says so plainly.
    return { text: t("answer.receipt.calendar", { when }), testId: "answer-receipt", link: null, undo: null, after: t("answer.receipt.calendarNote") };
  };

  const confirmRemind = () => run(async () => {
    const at = new Date(remindAt);
    if (Number.isNaN(at.getTime())) throw new Error("bad date");
    const when = fmtDayTimeV10(at, he ? "he" : "en");
    return egress(reminderToIcs({ what: remindWhat, atMs: at.getTime(), nowMs: now(), id: `answer-${now()}` }), when);
  });

  const confirmCalendar = () => run(async () => {
    const file = host.appointment ? appointmentToIcs(host.appointment, now()) : null;
    if (!file) throw new Error("no visit");
    return egress(file, host.appointment?.whenIso ? fmtDayV10(host.appointment.whenIso, he ? "he" : "en") : where("calendar"));
  });

  const confirmVisit = () => run(async () => {
    const questions = visitQuestionLines(visitNote);
    if (!questions.length) throw new Error("empty");
    const ids = await host.addVisitQuestions(questions);
    return {
      text: t("answer.receipt.visit"), testId: "answer-receipt",
      link: { where: where("visits"), href: `#${routeHash("appointments")}` },
      undo: { label: t("coach.tryIt.undo"), onUndo: undoThen(() => host.removeVisitQuestions(ids), clear) },
    };
  });

  if (buttons.length === 0) return null;
  const formFor = (id: AnswerButtonId) => buttons.find((b) => b.id === id);
  const dayOrder = he ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="answer-actions" data-testid="answer-actions">
      <div className="answer-buttons" data-testid="coach-answer-buttons" role="group" aria-label={t("answer.buttons.aria")} data-count={buttons.length}>
        {buttons.map((button) => (
          <button
            key={button.id}
            type="button"
            className={button.primary ? "answer-btn is-primary" : "answer-btn"}
            data-testid={`answer-btn-${button.id}`}
            data-answer-button={button.id}
            data-primary={button.primary ? "true" : "false"}
            aria-haspopup={["save", "routine", "remind", "askVisit", "visitNotes", "calendar"].includes(button.id) ? "dialog" : undefined}
            aria-describedby={`answer-lands-${button.id}`}
            onClick={() => tap(button)}
          >
            <Icon name={button.icon} size={18} />
            <span className="answer-btn__label">{t(button.labelKey)}</span>
            <span className="sr-only" id={`answer-lands-${button.id}`}>{t("answer.form.lands", { where: t(button.landsKey) })}</span>
          </button>
        ))}
      </div>

      {calm && <CalmTimer lang={lang} onDone={() => { setCalm(false); clear(); }} />}

      {note && (
        <div className="answer-receipt" data-testid="answer-receipt-slot">
          <Receipt key={note.seq} testId={note.testId} tone="ink" link={note.link ?? null} undo={note.undo ? { ...note.undo, testId: "answer-receipt-undo" } : null}>
            {/* ANSWER-09 (T-Answer-System part 8): the line itself is the way to where it landed;
                the shared row's trailing Open is not drawn on the ink bar (coachReport.css). */}
            {note.link ? <a className="answer-receipt__link" href={note.link.href}>{note.text}</a> : note.text}
          </Receipt>
          {note.after && <p className="answer-receipt__after">{note.after}</p>}
        </div>
      )}

      {open === "save" && formFor("save") && (
        <AnswerForm open title={t("answer.form.saveTitle")} lang={lang} lands={where("playbook")} confirmLabel={t("answer.form.save")}
          onConfirm={() => void confirmSave()} onClose={close} busy={busy || !chosen.some(Boolean) || !saveTitle.trim()} error={error} testId="answer-save-sheet" form="save">
          <label className="answer-field">
            <span>{t("answer.form.title")}</span>
            <input type="text" value={saveTitle} maxLength={120} dir="auto" onChange={(e) => setSaveTitle(e.target.value)} />
          </label>
          <fieldset className="answer-field">
            <legend>{t("answer.form.lines")}</legend>
            {lines.map((line, i) => (
              <label key={`${line.field}-${i}`} className="answer-check">
                <input type="checkbox" checked={Boolean(chosen[i])} onChange={(e) => setChosen((c) => c.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span dir="auto">{line.text}</span>
              </label>
            ))}
          </fieldset>
        </AnswerForm>
      )}

      {open === "routine" && formFor("routine") && (
        <AnswerForm open title={t("answer.form.routineTitle")} lang={lang} lands={where("routines")} confirmLabel={t("answer.form.start")}
          onConfirm={() => void confirmRoutine()} onClose={close} busy={busy || routineDays.length === 0 || !routineSteps.some((s) => s.trim())} error={error} testId="answer-routine-sheet" form="routine" tone="do">
          <label className="answer-field answer-field--name">
            <span className="sr-only">{t("answer.form.name")}</span>
            <input type="text" value={routineName} maxLength={60} dir="auto" onChange={(e) => setRoutineName(e.target.value)} />
          </label>
          <fieldset className="answer-field">
            <legend className="sr-only">{t("answer.form.days")}</legend>
            <div className="answer-days">
              {dayOrder.map((d) => (
                <button key={d} type="button" className="answer-day" aria-pressed={routineDays.includes(d)} aria-label={t(`answer.dayName.${d}`)}
                  onClick={() => setRoutineDays((days) => (days.includes(d) ? days.filter((x) => x !== d) : [...days, d]))}>
                  {t(`answer.day.${d}`)}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="answer-field answer-field--time">
            <span>{t("answer.form.startsAt")}</span>
            <input type="time" value={routineTime} onChange={(e) => setRoutineTime(e.target.value)} />
          </label>
          <fieldset className="answer-field answer-field--steps">
            <legend className="sr-only">{t("answer.form.steps")}</legend>
            {routineSteps.map((step, i) => (
              <span key={i} className="answer-step-edit">
                <i aria-hidden="true">{i + 1}</i>
                <input type="text" value={step} dir="auto" maxLength={200} aria-label={t("answer.form.step", { n: i + 1 })}
                  onChange={(e) => setRoutineSteps((s) => s.map((v, j) => (j === i ? e.target.value : v)))} />
              </span>
            ))}
          </fieldset>
        </AnswerForm>
      )}

      {open === "remind" && formFor("remind") && (
        <AnswerForm open title={t("answer.form.remindTitle")} lang={lang} lands={where("calendar")} confirmLabel={t("answer.form.makeFile")}
          onConfirm={() => void confirmRemind()} onClose={close} busy={busy || !remindAt} error={error} testId="answer-remind-sheet" form="remind">
          <label className="answer-field">
            <span>{t("answer.form.what")}</span>
            <input type="text" value={remindWhat} maxLength={120} dir="auto" onChange={(e) => setRemindWhat(e.target.value)} />
          </label>
          <label className="answer-field">
            <span>{t("answer.form.when")}</span>
            <input type="datetime-local" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
          </label>
          <p className="answer-form__hint">{t("answer.form.remindNote")}</p>
        </AnswerForm>
      )}

      {(open === "askVisit" || open === "visitNotes") && (formFor("askVisit") || formFor("visitNotes")) && (
        <AnswerForm open title={t(open === "askVisit" ? "answer.btn.askVisit" : "answer.form.visitTitle")} lang={lang} lands={where("visits")} confirmLabel={t("answer.form.visitAdd")}
          onConfirm={() => void confirmVisit()} onClose={close} busy={busy || visitQuestionLines(visitNote).length === 0} error={error} testId="answer-visit-sheet" form="visit">
          <label className="answer-field">
            <span>{t("answer.form.visitLines")}</span>
            <textarea value={visitNote} rows={5} dir="auto" onChange={(e) => setVisitNote(e.target.value)} />
          </label>
        </AnswerForm>
      )}

      {open === "calendar" && formFor("calendar") && host.appointment && (
        <AnswerForm open title={t("answer.form.calendarTitle")} lang={lang} lands={where("calendar")} confirmLabel={t("answer.form.makeFile")}
          onConfirm={() => void confirmCalendar()} onClose={close} busy={busy} error={error} testId="answer-calendar-sheet" form="calendar">
          <p className="answer-form__hint" dir="auto">{[host.appointment.who, host.appointment.whenIso ? fmtDayTimeV10(host.appointment.whenIso, he ? "he" : "en") : host.appointment.when].filter(Boolean).join(" · ")}</p>
          <p className="answer-form__hint">{t("answer.form.remindNote")}</p>
        </AnswerForm>
      )}
    </div>
  );
}
