/**
 * H27 Live bedtime card + H28 Widgets (Arbor 2.0 Release 3; boards AB-Phone
 * frame 3 "Lock screen · off until turned on", A-Phone frame 2 "Live bedtime
 * card and widget"). Pure: no I/O, no React, no model.
 *
 * Builds the ONE small JSON snapshot the native shells render outside the
 * app: the iOS Live Activity and WidgetKit widgets, the Android "Tonight"
 * ongoing notification and App Widget. The native side only draws it; every
 * word is chosen here, in the parent's language, so EN and HE read the same
 * on the lock screen as in the app.
 *
 * What it carries, each part only when its switch is on (Settings › On your
 * phone, H32; both OFF by default, D2):
 *  - `bedtime` (lock screen, 19:30–21:00): tonight's night of the plan book,
 *    or the started bedtime routine's steps; the minutes to the family's own
 *    bedtime when one is set (never an invented time). Nothing after 21:00.
 *  - `question` (lock screen and widgets): tonight's ONE one-tap question
 *    (the Sunday look-back, else tonight's notice, else the practice), with
 *    its answers as ids the app applies through its own seams when it next
 *    opens. Answering does not open Arbor.
 *  - `leaf` (widgets): the newest moment, in the parent's own words.
 *
 * D2 naming: no child's name on a surface unless the parent chose it for that
 * surface. A free line (the parent's words, a question) that contains the
 * name is not shown on a surface where the name is not chosen: the leaf falls
 * back to a name-free line, the question is left off that surface.
 *
 * Counts, never verdicts: the step bar is a position in tonight's routine or
 * plan (done / now / next), never a grade; nothing here scores a child.
 */
import type { PhoneSettings } from "./phoneSettingsRead";
import { phoneSurfaceName } from "./phoneSettingsRead";

export const PHONE_SNAPSHOT_VERSION = 1;
/** The lock-screen window, local time (boards: "from 19:30 to 21:00"; "Silent after 21:00"). */
export const BEDTIME_WINDOW = { from: "19:30", to: "21:00" } as const;
/** Longest free line on a phone surface (a lock screen is a glance). */
export const PHONE_LINE_MAX = 60;
/** At most this many step marks in the bar (a 30-night plan still reads as a bar). */
export const MAX_BAR_MARKS = 14;

export type PhoneLang = "en" | "he";
export type PhoneQuestionKind = "lookBack" | "notice" | "practice";
export type BarMark = "done" | "now" | "next";

export interface PhoneAnswer { id: string; label: string }

/** Tonight's one-tap question, already in the parent's language (the caller's own copy). */
export interface PhoneQuestionInput {
  kind: PhoneQuestionKind;
  /** What it is about: the look-back week id, the milestone id, the practice id. */
  id: string;
  text: string;
  answers: readonly PhoneAnswer[];
}

export type PhoneBedtimeInput =
  | { kind: "plan"; title: string; night: number; total: number }
  | { kind: "routine"; title: string; steps: readonly string[]; done: readonly number[] };

export interface PhoneSnapshotInput {
  now: Date;
  lang: PhoneLang;
  settings: PhoneSettings;
  /** The child's name as the app shows it (first name); shown only where chosen. */
  childName: string;
  /** The family's bedtime ("HH:MM", Settings › Kid Mode), when set. */
  bedtimeFrom?: string | null;
  bedtime: PhoneBedtimeInput | null;
  question: PhoneQuestionInput | null;
  /** The newest moment in the parent's own words. */
  leaf: { id: string; words: string; at: string } | null;
}

export interface PhoneSnapshot {
  v: typeof PHONE_SNAPSHOT_VERSION;
  builtAt: number;
  /** Local day key (YYYY-MM-DD) the snapshot belongs to; a stale day shows nothing of tonight. */
  day: string;
  lang: PhoneLang;
  dir: "ltr" | "rtl";
  lockScreenOn: boolean;
  widgetsOn: boolean;
  /** Tonight's window as epoch ms (19:30 and 21:00 local). */
  windowFrom: number;
  windowTo: number;
  bedtime: null | {
    eyebrow: string;
    title: string;
    /** A line under the title ("Night 9 of 14"), or "". */
    sub: string;
    /** The family's bedtime tonight as epoch ms, for a native countdown; null when none is set or it has passed. */
    bedtimeAt: number | null;
    /** Minutes to bedtime when built (the native countdown keeps it live). */
    minutes: number | null;
    marks: BarMark[];
    /** Labels under the bar (routine steps), or empty. */
    labels: string[];
    /** Title and sub as one line, for screen readers and the Android notification text. */
    spoken: string;
  };
  question: null | {
    kind: PhoneQuestionKind;
    id: string;
    eyebrow: string;
    text: string;
    answers: PhoneAnswer[];
    /** Which surfaces may show it (D2: a line with an unchosen name stays off that surface). */
    lockScreen: boolean;
    widgets: boolean;
  };
  leaf: null | { id: string; eyebrow: string; text: string };
  labels: {
    /** After a tap in place: the answer is queued on the phone until Arbor opens. */
    kept: string;
    minutesUnit: string;
    /** After the countdown ("12:04 to bedtime"). */
    toBedtime: string;
    open: string;
    /** The widget when its switch is off. */
    off: string;
    /** The widget with nothing to ask and no leaf yet. */
    empty: string;
    widgetName: string;
    channelName: string;
    channelDescription: string;
  };
}

export const PHONE_COPY = {
  en: {
    tonight: "Arbor · Tonight",
    tonightOf: (name: string) => `Arbor · Tonight · ${name}`,
    plan: "Arbor · Bedtime plan",
    planOf: (name: string) => `Arbor · ${name}’s bedtime plan`,
    nightOf: (n: number, total: number) => `Night ${n} of ${total}`,
    next: (step: string) => `${step} next`,
    allDone: "Every step done tonight",
    doneMark: (step: string) => `${step} · done`,
    asks: "Arbor asks",
    newest: "Newest leaf",
    leafFallback: "A new moment kept",
    minutesUnit: "min",
    toBedtime: "to bedtime",
    kept: "Kept. Arbor adds it when you next open it.",
    open: "Open Arbor",
    off: "Turn on in Arbor › Settings › On your phone.",
    empty: "Nothing to ask tonight. Kept moments show here.",
    widgetName: "Arbor tonight",
    channelName: "Tonight",
    channelDescription: "Tonight’s bedtime plan or routine on the lock screen, 19:30 to 21:00. Off until you turn it on.",
  },
  he: {
    tonight: "Arbor · הערב",
    tonightOf: (name: string) => `Arbor · הערב · ${name}`,
    plan: "Arbor · תוכנית השינה",
    planOf: (name: string) => `Arbor · תוכנית השינה של ${name}`,
    nightOf: (n: number, total: number) => `לילה ${n} מתוך ${total}`,
    next: (step: string) => `הבא: ${step}`,
    allDone: "כל הצעדים נעשו הערב",
    doneMark: (step: string) => `${step} · נעשה`,
    asks: "Arbor שואל",
    newest: "העלה החדש",
    leafFallback: "רגע חדש נשמר",
    minutesUnit: "דק׳",
    toBedtime: "עד השינה",
    kept: "נשמר. Arbor יוסיף את זה כשתפתחו אותו.",
    open: "פתיחת Arbor",
    off: "אפשר להפעיל ב־Arbor › הגדרות › בטלפון.",
    empty: "אין שאלה להערב. רגעים שנשמרו יופיעו כאן.",
    widgetName: "Arbor הערב",
    channelName: "הערב",
    channelDescription: "תוכנית השינה או שגרת הערב במסך הנעילה, 19:30 עד 21:00. כבוי עד שתפעילו.",
  },
} as const;

const pad = (n: number) => String(n).padStart(2, "0");
export const localDayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "HH:MM" on `now`'s local day as epoch ms, or null when it is not a valid time. */
export function atLocal(now: Date, hhmm: string | null | undefined): number | null {
  const m = typeof hhmm === "string" ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim()) : null;
  if (!m) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(m[1]), Number(m[2]), 0, 0).getTime();
}

/** One line, collapsed whitespace, at most PHONE_LINE_MAX characters (an ellipsis when cut). */
export function phoneLine(text: string, max = PHONE_LINE_MAX): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** Whether a free line names the child (whole word, any case; Hebrew prefixes like ו/ל/ש attached count). */
export function namesChild(text: string, childName: string): boolean {
  const name = childName.trim();
  if (!name) return false;
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])[והלבשמכ]?${esc}($|[^\\p{L}\\p{N}])`, "iu").test(text);
}

function bedtimePart(input: PhoneSnapshotInput, copy: (typeof PHONE_COPY)[PhoneLang], windowTo: number): PhoneSnapshot["bedtime"] {
  const { now, settings, bedtime } = input;
  if (!settings.lockScreen.on || !bedtime || now.getTime() >= windowTo) return null;
  const name = phoneSurfaceName("lockScreen", input.childName, "", settings);
  const at = atLocal(now, input.bedtimeFrom);
  const bedtimeAt = at !== null && at > now.getTime() ? at : null;
  const minutes = bedtimeAt === null ? null : Math.max(1, Math.ceil((bedtimeAt - now.getTime()) / 60_000));
  let eyebrow: string;
  let title: string;
  let sub = "";
  let marks: BarMark[];
  let labels: string[] = [];
  if (bedtime.kind === "plan") {
    const total = Math.max(1, Math.floor(bedtime.total));
    const night = Math.min(total, Math.max(1, Math.floor(bedtime.night)));
    eyebrow = name ? copy.planOf(name) : copy.plan;
    title = phoneLine(bedtime.title);
    sub = copy.nightOf(night, total);
    // Nights as a bar: the nights before tonight, tonight, the nights to come (compressed past MAX_BAR_MARKS).
    const scale = total > MAX_BAR_MARKS ? MAX_BAR_MARKS / total : 1;
    const len = Math.max(1, Math.round(total * scale));
    const nowAt = Math.min(len - 1, Math.floor((night - 1) * scale));
    marks = Array.from({ length: len }, (_, i) => (i < nowAt ? "done" : i === nowAt ? "now" : "next"));
  } else {
    const steps = bedtime.steps.slice(0, MAX_BAR_MARKS).map((s) => phoneLine(s, 24));
    const done = new Set(bedtime.done);
    const nowAt = steps.findIndex((_, i) => !done.has(i));
    eyebrow = name ? copy.tonightOf(name) : copy.tonight;
    title = nowAt < 0 ? copy.allDone : phoneLine(copy.next(steps[nowAt]));
    marks = steps.map((_, i) => (done.has(i) ? "done" : i === nowAt ? "now" : "next"));
    labels = steps.map((s, i) => (done.has(i) ? copy.doneMark(s) : s));
  }
  // A plan or step title that happens to carry the name (a family's own routine) stays off an unnamed lock screen.
  if (!input.settings.lockScreen.showChildName && namesChild(title, input.childName)) title = bedtime.kind === "plan" ? copy.plan : copy.tonight;
  if (!input.settings.lockScreen.showChildName && labels.some((l) => namesChild(l, input.childName))) labels = [];
  // The minutes stay out of the line: the native countdown (bedtimeAt) keeps them live.
  const spoken = [title, sub].filter(Boolean).join(". ");
  return { eyebrow, title, sub, bedtimeAt, minutes, marks, labels, spoken };
}

/** H27/H28: the snapshot the phone surfaces draw. Pure. */
export function buildPhoneSnapshot(input: PhoneSnapshotInput): PhoneSnapshot {
  const { now, lang, settings } = input;
  const copy = PHONE_COPY[lang];
  const windowFrom = atLocal(now, BEDTIME_WINDOW.from)!;
  const windowTo = atLocal(now, BEDTIME_WINDOW.to)!;
  const lockScreenOn = settings.lockScreen.on;
  const widgetsOn = settings.widgets.on;

  let question: PhoneSnapshot["question"] = null;
  const q = input.question;
  if (q && q.text.trim() && q.answers.length > 0 && (lockScreenOn || widgetsOn)) {
    const named = namesChild(q.text, input.childName);
    const onLock = lockScreenOn && (!named || settings.lockScreen.showChildName);
    const onWidget = widgetsOn && (!named || settings.widgets.showChildName);
    if (onLock || onWidget) {
      question = {
        kind: q.kind,
        id: q.id,
        eyebrow: copy.asks,
        text: phoneLine(q.text, 80),
        answers: q.answers.slice(0, 3).map((a) => ({ id: a.id, label: phoneLine(a.label, 18) })),
        lockScreen: onLock,
        widgets: onWidget,
      };
    }
  }

  let leaf: PhoneSnapshot["leaf"] = null;
  if (widgetsOn && input.leaf) {
    const words = input.leaf.words.trim();
    const hidden = !words || (namesChild(words, input.childName) && !settings.widgets.showChildName);
    leaf = { id: input.leaf.id, eyebrow: copy.newest, text: hidden ? copy.leafFallback : phoneLine(words) };
  }

  return {
    v: PHONE_SNAPSHOT_VERSION,
    builtAt: now.getTime(),
    day: localDayKey(now),
    lang,
    dir: lang === "he" ? "rtl" : "ltr",
    lockScreenOn,
    widgetsOn,
    windowFrom,
    windowTo,
    bedtime: bedtimePart(input, copy, windowTo),
    question,
    leaf,
    labels: {
      kept: copy.kept,
      minutesUnit: copy.minutesUnit,
      toBedtime: copy.toBedtime,
      open: copy.open,
      off: copy.off,
      empty: copy.empty,
      widgetName: copy.widgetName,
      channelName: copy.channelName,
      channelDescription: copy.channelDescription,
    },
  };
}

/** The snapshot's content without its build time: two snapshots with the same key need no native write. */
export function phoneSnapshotKey(s: PhoneSnapshot): string {
  const { builtAt: _builtAt, bedtime, ...rest } = s;
  return JSON.stringify({ ...rest, bedtime: bedtime ? { ...bedtime, minutes: null } : null });
}

/** Whether anything is switched on (else the native store is cleared, not written). */
export function phoneSurfacesOn(settings: PhoneSettings): boolean {
  return settings.lockScreen.on || settings.widgets.on;
}

/* ── Answers given outside the app ──────────────────────────────────────── */

/** One tap on the lock screen or a widget, queued on the phone until Arbor opens. */
export interface QueuedPhoneAnswer {
  kind: PhoneQuestionKind;
  /** The question's id at the time of the tap. */
  questionId: string;
  answer: string;
  /** The snapshot's day key (a tap answers that day's question). */
  day: string;
  at: number;
}

const ANSWER_IDS: Readonly<Record<PhoneQuestionKind, readonly string[]>> = {
  lookBack: ["easier", "same", "harder"],
  notice: ["yes", "not_yet", "not_sure"],
  practice: ["did", "not_today"],
};

/** Coerce what the native queue returned into valid answers (anything malformed is dropped). */
export function parseQueuedAnswers(raw: unknown): QueuedPhoneAnswer[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: QueuedPhoneAnswer[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const kind = r.kind as PhoneQuestionKind;
    // Own keys only: a forged kind like "constructor" must not reach ANSWER_IDS[kind].includes and throw away the whole queue.
    if (typeof kind !== "string" || !Object.prototype.hasOwnProperty.call(ANSWER_IDS, kind)) continue;
    if (typeof r.questionId !== "string" || !r.questionId) continue;
    if (typeof r.answer !== "string" || !ANSWER_IDS[kind].includes(r.answer)) continue;
    if (typeof r.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) continue;
    const at = typeof r.at === "number" && Number.isFinite(r.at) ? r.at : 0;
    out.push({ kind, questionId: r.questionId, answer: r.answer, day: r.day, at });
  }
  return out;
}

/**
 * Which queued answers still answer the question the app holds NOW: same
 * kind, same question, same day. The newest tap per question wins (a parent
 * who tapped twice meant the last one). An answer to a question that is no
 * longer current is not applied to a different one.
 */
export function applicableAnswers(queued: readonly QueuedPhoneAnswer[], current: Pick<PhoneQuestionInput, "kind" | "id"> | null, now: Date): QueuedPhoneAnswer | null {
  if (!current) return null;
  const today = localDayKey(now);
  const match = queued.filter((a) => a.kind === current.kind && a.questionId === current.id && a.day === today);
  if (!match.length) return null;
  return match.reduce((a, b) => (b.at >= a.at ? b : a));
}
