/**
 * H05 (ADR 0008): what the on-device reader hands the textarea. Pure.
 *  - bidi control characters are stripped (Hebrew stays in logical order);
 *  - phone numbers and email addresses are masked with a visible marker, so a
 *    teacher's or another parent's contact never travels with the note;
 *  - dates and times are kept (12.03.2026 10:30, 14-05-2026 10-12 and
 *    2026-05-14 are not phones: a phone starts with 0 or +);
 *  - a chat screenshot's message stamps read with a dot ("19.02") are
 *    written as times ("19:02", timeStamps), so they never pass for a date;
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

/** A time closing a line, H:MM or H.MM (hour 0–23, minute 00–59), after other text or alone on its line. */
const TRAILING_TIME = /(?:(?<=\S\s+)|^)([01]?\d|2[0-3])([:.])([0-5]\d)$/u;
const LINE_END_TIME = /(?:^|\s)([01]?\d|2[0-3])[:.][0-5]\d$/u;
const STAMP_NEAR_MINUTES = 10;

/**
 * A chat screenshot prints the message time at the end of each bubble, and
 * the reader puts it at the end of the line or on a line of its own ("Forms
 * due back by 12.03.2026 18.43", "…ליום שלישי 17:00 19.02", "19:05"). An
 * anchor is a line-closing time that cannot be a date (written with a colon,
 * or minutes over 12: "18.43", "19:05"), is off the five-minute grid (a
 * timetable says 17:00, 17:45) and has a second line-closing time within ten
 * minutes. A dotted time within ten minutes of an anchor is written as a time
 * ("19.02" → "19:02"), so a stamp never reaches extract as a date, but a
 * token that may be a date ("19.02") only when it stands alone on its line or
 * right after another time: "School trip on 19.02" keeps its date, and extract
 * or the parent handles a stamp left date-shaped.
 * Nothing is ever labelled a message stamp: a plain note's off-grid times look
 * the same ("Bus 1 departs 07:42", "Bus 2 departs 07:48"), and an event time
 * labelled as a stamp would be lost from the plan. The parent decides.
 * Anything else (a timetable, a dd.mm date such as "עד 20.03", a dotted grid
 * time that may be a date, a lone "Meeting moved to 18:43") is left as read.
 */
const timeStamps = (lines: string[]) => {
  const times = lines.map((line) => {
    const m = line.match(TRAILING_TIME);
    if (!m) return null;
    const minute = Number(m[3]);
    const offGrid = minute % 5 !== 0;
    const notDate = m[2] === ":" || minute > 12;
    // A date-shaped token ("19.02") is a stamp only alone on its line or right after another time ("17:00 19.02"); "Trip on 19.02" stays a date.
    const before = line.slice(0, m.index).trimEnd();
    const stampPlace = before === "" || LINE_END_TIME.test(before);
    return { at: Number(m[1]) * 60 + minute, text: `${m[1]}:${m[3]}`, offGrid, notDate, stampPlace, anchor: notDate && offGrid };
  });
  const found = times.filter((t): t is NonNullable<typeof t> => !!t);
  const near = (a: number, b: number) => Math.abs(a - b) <= STAMP_NEAR_MINUTES;
  const anchors = found.filter((t) => t.anchor && found.some((o) => o !== t && near(o.at, t.at)));
  if (!anchors.length) return lines;
  return lines.map((line, i) => {
    const t = times[i];
    if (!t || !anchors.some((a) => near(a.at, t.at))) return line;
    if (!t.notDate && !t.stampPlace) return line;
    return t.offGrid || t.notDate ? line.replace(TRAILING_TIME, t.text) : line;
  });
};

export function normaliseNoteText(raw: string, lang: "en" | "he" = "en"): { text: string; truncated: boolean } {
  const lines = (raw || "")
    .replace(BIDI, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => maskPhones(line.replace(EMAIL, EMAIL_MARK[lang]), PHONE_MARK[lang]).replace(/[ \t ]+/g, " ").trim())
    .filter((line) => line.length > 0);
  const text = timeStamps(lines).join("\n");
  if (text.length <= NOTE_TEXT_MAX) return { text, truncated: false };
  const cut = text.slice(0, NOTE_TEXT_MAX);
  const lastBreak = cut.lastIndexOf("\n");
  return { text: (lastBreak > NOTE_TEXT_MAX * 0.8 ? cut.slice(0, lastBreak) : cut).trimEnd(), truncated: true };
}
