/**
 * H05 (ADR 0008): what the on-device reader hands the textarea. Pure.
 *  - bidi control characters are stripped (Hebrew stays in logical order);
 *  - phone numbers and email addresses are masked with a visible marker, so a
 *    teacher's or another parent's contact never travels with the note;
 *  - dates and times are kept (12.03.2026 10:30, 14-05-2026 10-12 and
 *    2026-05-14 are not phones: a phone starts with 0 or +);
 *  - times and dates are never rewritten: a chat screenshot's message
 *    stamps stay as read, and the parent checks the text before extract;
 *  - spaces are collapsed per line, empty lines dropped;
 *  - the text is capped at the textarea's 4000 characters (`truncated`).
 */
export const NOTE_TEXT_MAX = 4000;
export const PHONE_MARK = { en: "[phone removed]", he: "[טלפון הוסר]" } as const;
export const EMAIL_MARK = { en: "[email removed]", he: "[מייל הוסר]" } as const;

const BIDI = /[‎‏‪-‮⁦-⁩؜﻿]/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// A phone candidate starts with 0 or + (05x-xxxxxxx, 03-xxxxxxx, +972…, +44…),
// not after a digit or a digit plus . : / -, and runs in digit groups joined by
// single spaces or hyphens. isPhone then keeps only the phone-shaped start of
// the run, so a date, an hour range or a list of small numbers never becomes a
// marker ("14-05-2026 10-12", "Grades 1-2 3-4", "Room 101 102 103").
const PHONE_RUN = /(?<![\p{N}+]|\p{N}[.:/-])(?:\+|(?=0))\p{N}+(?:[ -]\p{N}+)*(?!\p{N}|[.:/]\p{N})/gu;
const NATIONAL_DIGITS = [9, 11] as const;
const INTERNATIONAL_DIGITS = [10, 15] as const;

/** How many leading groups of a run are a phone (0 = none): 9–11 digits from a 0, in at most 3 groups (4 for a 3-digit 05x prefix), or 10–15 from a +, in at most 5 (country code included); every group after the first has 2+ digits and the last 3+. */
const phoneGroups = (run: string): number => {
  const international = run.startsWith("+");
  const groups = (international ? run.slice(1) : run).split(/[ -]/);
  if (!international && groups[0].length < 2 && groups.length > 1) return 0;
  const maxGroups = international ? 5 : groups[0].length === 3 ? 4 : 3;
  const [min, max] = international ? INTERNATIONAL_DIGITS : NATIONAL_DIGITS;
  for (let k = Math.min(groups.length, maxGroups); k >= 1; k--) {
    const taken = groups.slice(0, k);
    const digits = taken.join("").length;
    if (digits < min || digits > max) continue;
    if (k > 1 && (taken.slice(1).some((g) => g.length < 2) || taken[k - 1].length < 3)) continue;
    return k;
  }
  return 0;
};

/** Masks only phone-shaped runs (from a 0 or +), keeping dates, times and small numbers (device only; the server's extract redaction is main's `createRedaction`). */
export const maskPhones = (line: string, mark: string) =>
  line.replace(PHONE_RUN, (run) => {
    const k = phoneGroups(run);
    if (!k) return run;
    const parts = run.split(/([ -])/);
    // parts alternates group, separator, group…; the first k groups are the phone.
    return mark + parts.slice(2 * k - 1).join("");
  });

export function normaliseNoteText(raw: string, lang: "en" | "he" = "en"): { text: string; truncated: boolean } {
  const lines = (raw || "")
    .replace(BIDI, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => maskPhones(line.replace(EMAIL, EMAIL_MARK[lang]), PHONE_MARK[lang]).replace(/[ \t ]+/g, " ").trim())
    .filter((line) => line.length > 0);
  const text = lines.join("\n");
  if (text.length <= NOTE_TEXT_MAX) return { text, truncated: false };
  const cut = text.slice(0, NOTE_TEXT_MAX);
  const lastBreak = cut.lastIndexOf("\n");
  return { text: (lastBreak > NOTE_TEXT_MAX * 0.8 ? cut.slice(0, lastBreak) : cut).trimEnd(), truncated: true };
}
