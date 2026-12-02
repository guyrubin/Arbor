/* ════════════════════════════════════════════════════════════════════════════
   H01 — Arbor's answer: the pure model behind the one reading path.

   An answer reads as at most FOUR coloured headers joined by one rail
   (Explains · To do · To say · Ask someone), then at most THREE buttons with
   only the first one filled. This module decides, from fields the contract
   already carries, which kind of answer it is, which sections it shows in
   which order, and which buttons it offers. No model call, no new prompt:
   everything here is deterministic over the existing CoachContract.

   GATED (spec "answer" › Gated): a model-chosen answer kind, the Play kind,
   question-specific header labels and free-typed Right-now need a prompt bump
   and a pinned eval (G-EVAL) plus clinical review (G-CLIN). Until then:
     · right_now  ONLY when the server stamped governedEscalation (the governed
                  hard-moment seed, safety/seededEscalation.ts);
     · care       no step to try, and questions for a professional or a
                  professional note (a step always leads when there is one);
     · understand nothing to try today, something to notice;
     · try        everything else (Play falls back here).
   Header labels are fixed per role and kind; a slot whose capability is gated
   (Watch for this, Make it a story, the lock-screen items) is omitted, never
   replaced with a substitute.

   REACHABLE (Release 2, 2 Dec 2026; G-CLIN lifted): the hard-moment door on
   the Line and in Talk (HardMomentNowSheet "Talk it through") sends the
   governed seed of a catalogue card as the opening turn of a fresh
   conversation (ArborContext.talkThroughHardMoment), so the server stamps
   governedEscalation and the answer is right_now. See RIGHT_NOW_ENTRY_POINT
   and rightNowReachability.test.ts.

   Counts, never verdicts: the header colours are categorical (what kind of
   line it is), never good/bad about a child. Green means only "a step tried".
   ════════════════════════════════════════════════════════════════════════════ */
import type { CoachContract } from "../../types";
import { icsStamp, type IcsFile } from "../../lib/careTrack";

export type AnswerKind = "right_now" | "try" | "understand" | "care";
export type AnswerRole = "explain" | "do" | "say" | "ask";

/** The four header families: one colour token each, on the header and icon
 *  only (the text stays ink). Tokens live in design/ds.css. */
export const ANSWER_ROLE_TOKEN: Readonly<Record<AnswerRole, { ink: string; wash: string; icon: string }>> = {
  explain: { ink: "var(--arbor-a-explain)", wash: "var(--arbor-a-explain-w)", icon: "lightbulb" },
  do: { ink: "var(--arbor-a-do)", wash: "var(--arbor-a-do-w)", icon: "checklist" },
  say: { ink: "var(--arbor-a-say)", wash: "var(--arbor-a-say-w)", icon: "forum" },
  ask: { ink: "var(--arbor-a-ask)", wash: "var(--arbor-a-ask-w)", icon: "support_agent" },
};

/** At most this many steps lead; the rest stay in the closed details. */
export const ANSWER_MAX_STEPS = 3;
/** At most this many sections: one per header family. */
export const ANSWER_MAX_SECTIONS = 4;
/** At most this many buttons; exactly one is filled. */
export const ANSWER_MAX_BUTTONS = 3;

const nonEmpty = (lines: readonly string[] | undefined): string[] =>
  Array.isArray(lines) ? lines.filter((line) => typeof line === "string" && line.trim().length > 0) : [];

/** The questions for a professional the answer carries (document turns). */
export function careQuestions(contract: Pick<CoachContract, "document" | "fileDeclined">): string[] {
  if (contract.fileDeclined) return [];
  return nonEmpty(contract.document?.questionsForProfessional);
}

/** H01 / D3 reachability, stated once: "governed-seed" since Release 2 (the
 *  hard-moment door sends the governed seed). A guard test fails the moment
 *  this disagrees with the source tree, so the claim cannot drift. */
export const RIGHT_NOW_ENTRY_POINT: "none" | "governed-seed" = "governed-seed";

/** The deterministic answer kind (see the header for the rules). */
export function answerKindOf(contract: CoachContract): AnswerKind {
  if (typeof contract.governedEscalation === "string" && contract.governedEscalation.trim()) return "right_now";
  const steps = nonEmpty(contract.todayPlan);
  // A step Arbor offers always leads: an answer with something to try is a
  // Try answer even on a document turn (its questions stay in the document
  // panel). Care is the answer whose action IS the visit.
  if (steps.length === 0 && careQuestions(contract).length > 0) return "care";
  if (steps.length === 0 && contract.handoffNotes?.professional?.trim()) return "care";
  if (steps.length === 0 && nonEmpty(contract.observe).length > 0) return "understand";
  return "try";
}

/** The escalation lines (B-AI-14: the governed sentence wins, verbatim). */
export function answerEscalationLines(contract: Pick<CoachContract, "escalateIf" | "governedEscalation">): string[] {
  if (typeof contract.governedEscalation === "string" && contract.governedEscalation.length > 0) return [contract.governedEscalation];
  return Array.isArray(contract.escalateIf) ? contract.escalateIf : [];
}

export type AnswerSection =
  | { role: "explain"; headerKey: string; text: string }
  | { role: "do"; headerKey: string; field: "todayPlan" | "observe" | "questions"; items: string[] }
  | { role: "say"; headerKey: string; text: string }
  | { role: "ask"; headerKey: string; source: "escalation" | "bring"; lines: string[] };

/** What the answer leaves for the closed disclosures, so each supplied line
 *  renders exactly once (EVERY_SUPPLIED_VISIBLE_FIELD_ONCE). */
export interface AnswerRemainder {
  /** The explanation, when the kind does not lead with it (right_now). */
  context: string | null;
  /** Steps after the third. */
  moreSteps: string[];
  /** Observations, when they are not the "What to notice" section. */
  observe: string[];
  /** Whether the document's questions / handoff note moved into a section. */
  documentQuestionsShown: boolean;
  documentNoteShown: boolean;
}

export interface AnswerPlan {
  kind: AnswerKind;
  sections: AnswerSection[];
  remainder: AnswerRemainder;
}

/**
 * The sections in reading order, at most four, empty ones omitted.
 * `prominent`: the urgent tier already shows the escalation lines under the
 * calm safety line at the top, so the Ask-someone section is not repeated.
 * Right now leads with Do now (T-Answer-Phone, polish 2 Dec), then Say this, then If it gets
 * worse; it carries no explanation header (its prose stays in the closed
 * context panel). Every other kind reads explain → do → say → ask.
 */
export function answerPlan(contract: CoachContract, opts: { prominent?: boolean; kind?: AnswerKind } = {}): AnswerPlan {
  const kind = opts.kind ?? answerKindOf(contract);
  const text = contract.text?.trim() ? contract.text : "";
  const steps = nonEmpty(contract.todayPlan);
  const observe = nonEmpty(contract.observe);
  const questions = careQuestions(contract);
  const bring = contract.fileDeclined ? "" : (contract.document?.handoffNote?.trim() ?? "");
  const escalation = answerEscalationLines(contract).filter((line) => typeof line === "string" && line.trim());
  const script = contract.parentScript?.trim() ? contract.parentScript : "";

  const explain: AnswerSection | null = text && kind !== "right_now" ? { role: "explain", headerKey: "answer.h.explain", text } : null;

  let doSection: AnswerSection | null = null;
  let documentQuestionsShown = false;
  if (kind === "understand" && observe.length) {
    doSection = { role: "do", headerKey: "answer.h.notice", field: "observe", items: observe };
  } else if (kind === "care" && questions.length) {
    doSection = { role: "do", headerKey: "answer.h.ask", field: "questions", items: questions };
    documentQuestionsShown = true;
  } else if (steps.length) {
    doSection = {
      role: "do",
      headerKey: kind === "right_now" ? "answer.h.doNow" : "answer.h.try",
      field: "todayPlan",
      items: steps.slice(0, ANSWER_MAX_STEPS),
    };
  }

  const say: AnswerSection | null = script ? { role: "say", headerKey: "coach.cards.sayThis", text: script } : null;

  let ask: AnswerSection | null = null;
  let documentNoteShown = false;
  if (escalation.length && !opts.prominent) {
    ask = {
      role: "ask",
      headerKey: kind === "right_now" ? "answer.h.worse" : "answer.h.whenToAsk",
      source: "escalation",
      lines: escalation,
    };
  } else if (kind === "care" && bring && !escalation.length) {
    ask = { role: "ask", headerKey: "answer.h.bring", source: "bring", lines: [bring] };
    documentNoteShown = true;
  }

  // Polish 2 Dec (T-Answer-Phone): Right now reads Do now → Say this → If it gets worse.
  const ordered = kind === "right_now" ? [doSection, say, ask] : [explain, doSection, say, ask];
  const sections = ordered.filter((s): s is AnswerSection => s !== null).slice(0, ANSWER_MAX_SECTIONS);
  const stepsShown = doSection?.role === "do" && doSection.field === "todayPlan";

  return {
    kind,
    sections,
    remainder: {
      context: kind === "right_now" && text ? text : null,
      moreSteps: stepsShown ? steps.slice(ANSWER_MAX_STEPS) : steps,
      observe: doSection?.role === "do" && doSection.field === "observe" ? [] : observe,
      documentQuestionsShown,
      documentNoteShown,
    },
  };
}

/** Convenience: the sections alone. */
export function answerSections(contract: CoachContract, kind?: AnswerKind, opts: { prominent?: boolean } = {}): AnswerSection[] {
  return answerPlan(contract, { ...opts, kind }).sections;
}

/* ── The three buttons ──────────────────────────────────────────────────── */

export type AnswerButtonId = "read" | "calm" | "keepMoment" | "routine" | "remind" | "save" | "askVisit" | "visitNotes" | "calendar";
/** Where each button's result lands, named on the button and on its receipt. */
export type AnswerLands = "phone" | "here" | "moments" | "routines" | "calendar" | "playbook" | "visits";

export interface AnswerButton {
  id: AnswerButtonId;
  labelKey: string;
  landsKey: string;
  lands: AnswerLands;
  icon: string;
  primary: boolean;
  /** For telemetry: which slot (never free text). */
  slot: "primary" | "second" | "save";
}

const BUTTON: Readonly<Record<AnswerButtonId, { labelKey: string; lands: AnswerLands; icon: string }>> = {
  read: { labelKey: "answer.btn.read", lands: "phone", icon: "volume_up" },
  calm: { labelKey: "answer.btn.calm", lands: "here", icon: "timer" },
  keepMoment: { labelKey: "answer.btn.keepMoment", lands: "moments", icon: "edit_note" },
  routine: { labelKey: "answer.btn.routine", lands: "routines", icon: "repeat" },
  remind: { labelKey: "answer.btn.remind", lands: "calendar", icon: "notifications" },
  save: { labelKey: "answer.btn.save", lands: "playbook", icon: "bookmark" },
  askVisit: { labelKey: "answer.btn.askVisit", lands: "visits", icon: "stethoscope" },
  visitNotes: { labelKey: "answer.btn.visitNotes", lands: "visits", icon: "stethoscope" },
  calendar: { labelKey: "answer.btn.calendar", lands: "calendar", icon: "event" },
};

/** What the host can do right now. A missing capability omits its slot. */
export interface AnswerCaps {
  /** Read aloud is possible on this device. */
  speech?: boolean;
  /** A dated upcoming appointment exists (Add to calendar). */
  appointment?: boolean;
  /** The capture sheet can open (Keep the moment). */
  keepMoment?: boolean;
}

/** What the answer has to act on. */
export function answerHas(contract: CoachContract) {
  const steps = nonEmpty(contract.todayPlan);
  const observe = nonEmpty(contract.observe);
  const script = contract.parentScript?.trim() ?? "";
  return {
    steps,
    observe,
    script,
    questions: careQuestions(contract),
    saveable: steps.length + observe.length + (script ? 1 : 0) > 0,
  };
}

/**
 * The buttons for one answer, ≤3, the first one filled, Save last where it
 * appears. Right now: Read it to me · Calm timer · Keep the moment (the D
 * board; Save is not offered on an urgent answer). This week: Make it a
 * routine · Remind me · Save. Understand: Ask at the visit · Save (Watch for
 * this is gated: G-CLIN + the portrait). Care: Add to your visit notes · Add
 * to calendar (only with a dated visit) · Save.
 */
export function answerButtons(kind: AnswerKind, contract: CoachContract, caps: AnswerCaps = {}): AnswerButton[] {
  const has = answerHas(contract);
  const ids: AnswerButtonId[] = [];
  if (kind === "right_now") {
    if (caps.speech !== false && (has.script || has.steps.length)) ids.push("read");
    ids.push("calm");
    // Polish 2 Dec (T-Answer-Phone): the third is Save (Arbor's own words, DS-Words);
    // Keep the moment stays the door when nothing in the answer can be saved.
    if (has.saveable) ids.push("save");
    else if (caps.keepMoment !== false) ids.push("keepMoment");
  } else if (kind === "try") {
    if (has.steps.length) ids.push("routine", "remind");
    if (has.saveable) ids.push("save");
  } else if (kind === "understand") {
    if (has.observe.length || has.questions.length) ids.push("askVisit");
    if (has.saveable) ids.push("save");
  } else {
    if (has.questions.length || contract.handoffNotes?.professional?.trim() || contract.document?.handoffNote?.trim()) ids.push("visitNotes");
    if (caps.appointment) ids.push("calendar");
    if (has.saveable) ids.push("save");
  }
  return ids.slice(0, ANSWER_MAX_BUTTONS).map((id, index) => ({
    id,
    labelKey: BUTTON[id].labelKey,
    lands: BUTTON[id].lands,
    landsKey: `answer.lands.${BUTTON[id].lands}`,
    icon: BUTTON[id].icon,
    primary: index === 0,
    slot: id === "save" ? "save" : index === 0 ? "primary" : "second",
  }));
}

/* ── Prefill helpers for the short forms ───────────────────────────────── */

/** Cut at a word boundary, never mid-word, with no trailing punctuation. */
export function cutAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean.replace(/[\s.,;:!?·-]+$/u, "");
  const slice = clean.slice(0, max + 1);
  const at = slice.lastIndexOf(" ");
  const cut = at > max * 0.4 ? slice.slice(0, at) : clean.slice(0, max);
  return cut.replace(/[\s.,;:!?·-]+$/u, "");
}

/** A routine's prefilled name: its first step, cut at a word to 32 characters. */
export function routineNameFrom(steps: readonly string[]): string {
  return cutAtWord(steps.find((s) => s.trim()) ?? "", 32);
}

/** The default routine days: Sun–Thu in Hebrew, Mon–Fri in English (0 = Sunday). */
export function defaultRoutineDays(lang: "en" | "he"): number[] {
  return lang === "he" ? [0, 1, 2, 3, 4] : [1, 2, 3, 4, 5];
}

/** The answer routine's plan id: routineIdOfPlan reads it as "answer". */
export const ANSWER_ROUTINE_PREFIX = "plan-routine-answer-";
export const answerRoutineId = (nowMs: number): string => `${ANSWER_ROUTINE_PREFIX}${nowMs}`;

/** "07:30" → minutes after midnight, or null. */
export function clockMinutes(value: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((value ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** "HH:MM" from minutes after midnight (wraps within the day). */
export function clockOfMinutes(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Remind me: the next routine day at its time minus 5 minutes; otherwise
 *  tomorrow at 07:25. Local time; returns the Date to prefill. */
export function nextReminderAt(nowMs: number, schedule?: { days: number[]; time?: string } | null): Date {
  const now = new Date(nowMs);
  const at = clockMinutes(schedule?.time);
  if (schedule && at !== null && schedule.days.length) {
    const remindAt = Math.max(0, at - 5);
    for (let offset = 0; offset < 8; offset += 1) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, Math.floor(remindAt / 60), remindAt % 60);
      if (schedule.days.includes(day.getDay()) && day.getTime() > nowMs) return day;
    }
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 7, 25);
}

/** The saved answer's prefilled title: the parent's question, cut at 80. */
export function saveTitleFrom(question: string, fallback: string): string {
  const clean = question.replace(/[#*]/g, "").replace(/\s+/g, " ").trim();
  return clean ? cutAtWord(clean, 80) : cutAtWord(fallback, 80);
}

/* ── Remind me: a calendar file on the device (the lock-screen reminder is
   gated: H27/H28, G-PRIV). The parent's calendar app does the reminding. ── */

const icsText = (v: string): string =>
  v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** H01 (critic r1): the visit form's lines as Care questions — one per line,
 *  the "- " bullet the form prefills dropped, blanks out, at most
 *  ANSWER_MAX_VISIT_QUESTIONS (each one durable `apptQuestions` row). */
export const ANSWER_MAX_VISIT_QUESTIONS = 6;
export function visitQuestionLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").replace(/\s+/g, " ").trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, ANSWER_MAX_VISIT_QUESTIONS);
}

/** One reminder event with an alert at its start. `what` is the line the
 *  parent confirmed in the form (prefilled from step 1, editable). */
export function reminderToIcs(input: { what: string; atMs: number; nowMs: number; id: string }): IcsFile {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Arbor//Answer//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${input.id}@arbor`,
    `DTSTAMP:${icsStamp(input.nowMs)}`,
    `DTSTART:${icsStamp(input.atMs)}`,
    `DTEND:${icsStamp(input.atMs + 10 * 60 * 1000)}`,
    `SUMMARY:${icsText(input.what.replace(/\s+/g, " ").trim().slice(0, 120) || "Arbor")}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(input.what.replace(/\s+/g, " ").trim().slice(0, 120) || "Arbor")}`,
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return { filename: `arbor-reminder-${input.id}.ics`, mime: "text/calendar;charset=utf-8", content: lines.join("\r\n") + "\r\n" };
}

/** "YYYY-MM-DDTHH:MM" (a datetime-local value) for a local Date. */
export function localInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The routine's days as the receipt says them: "Mon to Fri", "Every day",
 *  else a list in week order starting from the locale's first day. */
export function daysLabel(days: readonly number[], lang: "en" | "he", t: (key: string, vars?: Record<string, string | number>) => string): string {
  const set = Array.from(new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d < 7)));
  if (set.length === 7) return t("answer.days.every");
  const order = lang === "he" ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  const sorted = order.filter((d) => set.includes(d));
  if (sorted.length === 0) return "";
  const positions = sorted.map((d) => order.indexOf(d));
  const contiguous = positions.every((p, i) => i === 0 || p === positions[i - 1] + 1);
  const name = (d: number) => t(`answer.dayName.${d}`);
  if (contiguous && sorted.length >= 3) return t("answer.days.range", { from: name(sorted[0]), to: name(sorted[sorted.length - 1]) });
  return sorted.map(name).join(", ");
}
