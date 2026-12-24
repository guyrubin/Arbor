/**
 * B-NEXT-01 — hearing first: a parent worried about words is asked when the
 * child's hearing was last checked, the first thing a speech therapist asks.
 *
 * The answer is ONE bounded choice kept on the child's profile with the day it
 * was given (a dated fact, like `factsAsOf`), read back on the Words shelf and
 * printed in the speech therapist's intake packet. "Not sure" points to a
 * nurse or the paediatrician; nothing here is a verdict, a score or a risk.
 * Never sent to a model (`promptProfile` reads an allow-list without it).
 *
 * The clinical window governs both the question and the packet line.
 * An opt-out can narrow that window. No device preference can extend it.
 */
import { pilotFlagOn } from "../content/pilotWindow";

export const HEARING_QUESTION_FLAG_KEY = "arbor.flags.hearingQuestion";

export const HEARING_CHECK_ANSWERS = ["recent", "year", "older", "notSince", "notSure"] as const;
export type HearingCheckAnswer = (typeof HEARING_CHECK_ANSWERS)[number];

/** `ChildProfile.hearingCheck`: the parent's answer and the day it was given. */
export interface HearingCheck {
  answer: HearingCheckAnswer;
  /** ISO timestamp of the answer (the fact's date). */
  answeredAt: string;
}

type StorageLike = Pick<Storage, "getItem"> | null | undefined;
const deviceStorage = (): StorageLike => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** Is the hearing question on for this device? Requires a current clinical window. */
/** Bounded editorial permission (content/pilotWindow.ts): device opt-in cannot extend the deadline. */
export function hearingQuestionOn(storage?: StorageLike, now: Date = new Date()): boolean {
  const store = storage === undefined ? deviceStorage() : storage;
  try {
    return pilotFlagOn(store?.getItem(HEARING_QUESTION_FLAG_KEY), now);
  } catch {
    return false;
  }
}

export const isHearingCheckAnswer = (v: unknown): v is HearingCheckAnswer =>
  typeof v === "string" && (HEARING_CHECK_ANSWERS as readonly string[]).includes(v);

/** The stored answer, validated (a malformed record reads as unanswered). */
export function hearingCheckOf(profile: unknown): HearingCheck | null {
  const raw = (profile as { hearingCheck?: unknown } | null | undefined)?.hearingCheck as Partial<HearingCheck> | undefined;
  if (!raw || !isHearingCheckAnswer(raw.answer) || typeof raw.answeredAt !== "string" || !Number.isFinite(Date.parse(raw.answeredAt))) return null;
  return { answer: raw.answer, answeredAt: raw.answeredAt };
}

/** The profile patch an answer writes: the choice and today's date. */
export function hearingCheckPatch(answer: HearingCheckAnswer, now: Date = new Date()): { hearingCheck: HearingCheck } {
  return { hearingCheck: { answer, answeredAt: now.toISOString() } };
}

/** i18n key of an answer's words. */
export const hearingAnswerKey = (answer: HearingCheckAnswer): string => `elev.hearing.answer.${answer}`;
