/**
 * FAMILY-09 (AB-Family-Week / AB-FamilyWeek-Phone): each adult has one stable
 * avatar colour, reused on lanes, rows and chips, so "You" and "Yoav" never
 * read as the same "Y". This is identity, not state: the date's state is its
 * own colour with a shape and a word (weekParts StateMark), and nothing here
 * is about a child. FAMILY-08: `bar` fills the adult's "who's carrying" bar.
 * The reader's initial comes from their own name (or the part of their
 * sign-in email before the @), never from the word "You".
 */
import React from "react";
import type { FamilyPlanAdult } from "../../lib/familyPlan/model";
import type { FamilyPlanCopy } from "./familyPlanCopy";
import { adultInitial, adultLabel } from "./format";

/** The board's adult palette: Maya violet, Yoav blue, Savta Ruth teal, then two more. */
export const ADULT_TONES: readonly { bg: string; fg: string; bar: string }[] = [1, 2, 3, 4, 5].map((n) => ({ bg: `var(--fp-adult-${n}-bg)`, fg: `var(--fp-adult-${n}-fg)`, bar: `var(--fp-adult-${n}-bar)` }));

const hash = (s: string) => [...s].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** One stable tone per adult: the roster order first (the reader is 0), else a hash of the uid. */
export function adultTone(uid: string, roster: readonly Pick<FamilyPlanAdult, "uid">[]): { bg: string; fg: string; bar: string } {
  const i = roster.findIndex((a) => a.uid === uid);
  if (i >= 0) return ADULT_TONES[i % ADULT_TONES.length];
  // An adult not (yet) in the roster (an asked adult who left, a carer) takes a tone the roster isn't using.
  const free = Math.max(1, ADULT_TONES.length - roster.length);
  return ADULT_TONES[(Math.min(roster.length, ADULT_TONES.length - 1) + (hash(uid) % free)) % ADULT_TONES.length];
}

/** The reader's own initial: their name, else their email's local part, else the "You" word. */
export function selfInitial(selfName: string | null | undefined, email: string | null | undefined, c: FamilyPlanCopy): string {
  const name = (selfName ?? "").trim() || (email ?? "").split("@")[0];
  return adultInitial(name || c.you);
}

export interface AdultIdentity {
  meUid: string;
  roster: readonly FamilyPlanAdult[];
  /** The reader's display name, when the account has one. */
  selfName?: string | null;
  selfEmail?: string | null;
}

/** An adult's avatar: their initial in their tone. */
export function AdultAvatar({ adult, id, c, size = "sm" }: { adult: Pick<FamilyPlanAdult, "uid" | "email">; id: AdultIdentity; c: FamilyPlanCopy; size?: "sm" | "xs" }) {
  const tone = adultTone(adult.uid, id.roster);
  const initial = adult.uid === id.meUid ? selfInitial(id.selfName, id.selfEmail ?? adult.email, c) : adultInitial(adultLabel(adult, id.meUid, c));
  return <span className={`av ${size} fp-av`} aria-hidden="true" data-adult-tone={ADULT_TONES.indexOf(tone)} style={{ background: tone.bg, color: tone.fg }}>{initial}</span>;
}
