/* ════════════════════════════════════════════════════════════════════════════
   H33 (Arbor 2.0, AB-ForYou-D › Your playbook) — the journey with one saved
   answer: Understand → Choose → Try → Reflect → Adapt. Pure.

   The suggestions are the answer's own lines (Arbor's "Try this" first, then
   "Say this"), never invented here. Trying starts ONE dated week ending on a Sunday; that Sunday asks
   how it went. "Didn't happen" is kept apart from the three words about the
   approach (Easier / Same / Harder): it never counts as "did not work", never
   sets anything aside, and offers the same week again. Attempts, "Not for us",
   set-asides and the parent's corrections of Arbor's reading all persist on
   the saved-answer row (InsightRecord.journey). Every transition returns a new
   journey, so the caller's Undo writes the previous one back.
   ════════════════════════════════════════════════════════════════════════════ */

import type { InsightRecord, PlaybookAttempt, PlaybookJourney, PlaybookReflection } from "../types";

export const EMPTY_JOURNEY: PlaybookJourney = { attempts: [], declined: [], aside: [], kept: [], corrections: [] };

export function journeyOf(row: Pick<InsightRecord, "journey">): PlaybookJourney {
  const j = row.journey;
  if (!j || typeof j !== "object") return EMPTY_JOURNEY;
  return {
    attempts: Array.isArray(j.attempts) ? j.attempts : [],
    declined: Array.isArray(j.declined) ? j.declined : [],
    aside: Array.isArray(j.aside) ? j.aside : [],
    kept: Array.isArray(j.kept) ? j.kept : [],
    corrections: Array.isArray(j.corrections) ? j.corrections : [],
    ...(typeof j.restored === "string" && j.restored ? { restored: j.restored } : {}),
    ...(j.keptSeen ? { keptSeen: true } : {}),
    ...(typeof j.topic === "string" && j.topic.trim() ? { topic: j.topic.trim().slice(0, TOPIC_MAX) } : {}),
    ...(typeof j.color === "string" && (TOPIC_COLOR_IDS as readonly string[]).includes(j.color) ? { color: j.color } : {}),
  };
}

/** S9 FORYOU-03: the palette ids a page colour may take (CSS in components/foryou/weekFocus). */
export const TOPIC_COLOR_IDS = ["rose", "violet", "indigo", "amber", "blue", "teal"] as const;
export const TOPIC_MAX = 40;

/** The parent names the page (empty → back to the derived name). Their question is never touched. */
export function renameTopic(j: PlaybookJourney, name: string): PlaybookJourney {
  const { topic: _old, ...rest } = j;
  const clean = name.replace(/\s+/g, " ").trim().slice(0, TOPIC_MAX);
  return clean ? { ...rest, topic: clean } : rest;
}

/** The parent picks the page's colour from the palette. */
export function recolorTopic(j: PlaybookJourney, color: NonNullable<PlaybookJourney["color"]>): PlaybookJourney {
  return { ...j, color };
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLocaleLowerCase();

/** The answer's own approaches, in order: its "Try this" lines, then its "Say this" lines. */
export function approaches(row: Pick<InsightRecord, "lines">): string[] {
  const lines = row.lines ?? [];
  const out: string[] = [];
  for (const field of ["todayPlan", "parentScript"] as const) {
    for (const l of lines) if (l.field === field && l.text.trim() && !out.some((x) => norm(x) === norm(l.text))) out.push(l.text.trim());
  }
  return out;
}

/** The try in progress: the newest attempt with no decision and not stopped. */
export function activeAttempt(j: PlaybookJourney): PlaybookAttempt | null {
  const last = j.attempts[j.attempts.length - 1];
  return last && !last.decision && !last.stoppedAt ? last : null;
}

/** What Arbor may still suggest: the restored one first, then the answer's lines not said no to, set aside, kept or being tried. */
export function suggestions(row: Pick<InsightRecord, "lines">, j: PlaybookJourney): string[] {
  const used = new Set([...j.declined.map((d) => d.text), ...j.aside.map((a) => a.text), ...j.kept.map((k) => k.text)].map(norm));
  const active = activeAttempt(j);
  if (active) used.add(norm(active.text));
  const rest = approaches(row).filter((a) => !used.has(norm(a)));
  return j.restored ? [j.restored, ...rest.filter((a) => norm(a) !== norm(j.restored!))] : rest;
}

export type JourneyStage = "choose" | "try" | "reflect-missed" | "adapt" | "done" | "empty";

/** Where the parent is. Understand is always behind them once the page is open. */
export function journeyStage(row: Pick<InsightRecord, "lines">, j: PlaybookJourney): JourneyStage {
  const active = activeAttempt(j);
  if (active) {
    if (active.reflection === "did_not_happen") return "reflect-missed";
    if (active.reflection) return "adapt";
    return "try";
  }
  const last = j.attempts[j.attempts.length - 1];
  if (last?.decision === "keep" && !j.keptSeen) return "done";
  return suggestions(row, j).length > 0 ? "choose" : "empty";
}

/** The five steps and which one is current (0-based): Understand, Choose, Try, Reflect, Adapt. */
export function stepIndex(stage: JourneyStage): number {
  return { choose: 1, empty: 1, try: 2, "reflect-missed": 3, adapt: 4, done: 4 }[stage];
}

export const DAY_MS = 86_400_000;
export const localDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** FORYOU-07 (AB-ForYou-Phone "TRYING · SUN 22 – SUN 29"): a try ends on the
 *  Sunday at least seven days out, so its look-back is the week's Sunday ask. */
export const tryEndsOn = (now: Date): string => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + ((7 - d.getDay()) % 7)));
};
const weekFrom = tryEndsOn;

const withAttempt = (j: PlaybookJourney, a: PlaybookAttempt): PlaybookJourney => ({ ...j, attempts: [...j.attempts, a] });
const patchActive = (j: PlaybookJourney, patch: Partial<PlaybookAttempt>): PlaybookJourney => {
  const active = activeAttempt(j);
  if (!active) return j;
  return { ...j, attempts: j.attempts.map((a) => (a.id === active.id ? { ...a, ...patch } : a)) };
};
const attemptId = (now: Date) => `try-${now.getTime()}`;

/** "Try it this week": one dated attempt. Nothing else changes (no routine is written). */
export function tryIt(j: PlaybookJourney, text: string, now: Date): PlaybookJourney {
  if (activeAttempt(j)) return j;
  const rest: PlaybookJourney = { attempts: j.attempts, declined: j.declined, aside: j.aside, kept: j.kept, corrections: j.corrections, ...(j.topic ? { topic: j.topic } : {}), ...(j.color ? { color: j.color } : {}) };
  return withAttempt(rest, { id: attemptId(now), text, startedAt: now.toISOString(), endsOn: weekFrom(now) });
}

/** "Not for us": never suggested again; listed so the parent can restore it. */
export function notForUs(j: PlaybookJourney, text: string, now: Date): PlaybookJourney {
  const { restored, ...rest } = j;
  return { ...rest, ...(restored && norm(restored) !== norm(text) ? { restored } : {}), declined: [...j.declined.filter((d) => norm(d.text) !== norm(text)), { text, at: now.toISOString() }] };
}

/** "Stop trying": the attempt ends with no decision and no verdict. */
export function stopTrying(j: PlaybookJourney, now: Date): PlaybookJourney {
  return patchActive(j, { stoppedAt: now.toISOString() });
}

/** Sunday's answer, in the parent's word. */
export function reflect(j: PlaybookJourney, reflection: PlaybookReflection, now: Date): PlaybookJourney {
  return patchActive(j, { reflection, reflectedAt: now.toISOString() });
}

/** What Arbor proposes after a reflection (the parent decides). */
export function proposal(reflection: PlaybookReflection | undefined): "keep" | "adjusted" | "aside" | "again" | null {
  switch (reflection) {
    case "easier": return "keep";
    case "same": return "adjusted";
    case "harder": return "aside";
    case "did_not_happen": return "again";
    default: return null;
  }
}

/**
 * The parent's decision. keep → one of their tools; adjust → one more dated
 * week ("adjusted"); aside → set aside with their word, never suggested again;
 * again (after "Didn't happen") → the same approach for another week, with the
 * missed week kept on the record as missed, NOT as not working.
 */
export function decide(j: PlaybookJourney, decision: "keep" | "adjusted" | "aside" | "again", now: Date): PlaybookJourney {
  const active = activeAttempt(j);
  if (!active) return j;
  const at = now.toISOString();
  const closed = patchActive(j, { decision, decidedAt: at });
  if (decision === "keep") {
    const out: PlaybookJourney = { ...closed, kept: [...closed.kept, { text: active.text, at }] };
    delete out.keptSeen; // a fresh keep shows its "Kept" page once
    return out;
  }
  if (decision === "aside") return { ...closed, aside: [...closed.aside, { text: active.text, at, ...(active.reflection ? { why: active.reflection } : {}) }] };
  return withAttempt(closed, { id: attemptId(now), text: active.text, startedAt: at, endsOn: weekFrom(now), ...(decision === "adjusted" ? { adjusted: true } : {}) });
}

/** "Restore": a set-aside or declined approach comes back as a suggestion; nothing is active until tried. */
export function restore(j: PlaybookJourney, text: string): PlaybookJourney {
  return { ...j, restored: text, aside: j.aside.filter((a) => norm(a.text) !== norm(text)), declined: j.declined.filter((d) => norm(d.text) !== norm(text)), keptSeen: true };
}

/** After a keep: "See the next suggestion". */
export function nextAfterKeep(j: PlaybookJourney): PlaybookJourney {
  return { ...j, keptSeen: true };
}

export type CorrectionKind = PlaybookJourney["corrections"][number]["kind"];

/** "Not quite right?": Arbor's reading is set aside; the parent's words are unchanged. */
export function correct(j: PlaybookJourney, kind: CorrectionKind, now: Date): PlaybookJourney {
  return { ...j, corrections: [...j.corrections, { at: now.toISOString(), kind }] };
}

/** Undo of the latest correction (kept on the record as undone). */
export function undoCorrection(j: PlaybookJourney): PlaybookJourney {
  const i = j.corrections.map((c) => !c.undone).lastIndexOf(true);
  if (i < 0) return j;
  return { ...j, corrections: j.corrections.map((c, k) => (k === i ? { ...c, undone: true } : c)) };
}

export function activeCorrection(j: PlaybookJourney): CorrectionKind | null {
  const live = j.corrections.filter((c) => !c.undone);
  return live.length ? live[live.length - 1].kind : null;
}

/** Counts for Arbor's reading — about the approaches the parent tried, never about the child. */
export function journeyCounts(j: PlaybookJourney): { tried: number; kept: number; aside: number; missed: number; easier: number } {
  const finished = j.attempts.filter((a) => a.reflection || a.decision || a.stoppedAt);
  return {
    tried: new Set(j.attempts.map((a) => norm(a.text))).size,
    kept: j.kept.length,
    aside: j.aside.length,
    missed: finished.filter((a) => a.reflection === "did_not_happen").length,
    easier: finished.filter((a) => a.reflection === "easier").length,
  };
}
