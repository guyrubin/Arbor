/**
 * H05 (ADR 0008): what the on-device reader hands the textarea. Pure.
 *  - bidi control characters are stripped (Hebrew stays in logical order);
 *  - phone numbers and email addresses are masked with a visible marker, so a
 *    teacher's or another parent's contact never travels with the note;
 *  - dates and times are kept (a date like 12.03.2026 10:30 is not a phone);
 *  - spaces are collapsed per line, empty lines dropped;
 *  - the text is capped at the textarea's 4000 characters (`truncated`).
 */
export const NOTE_TEXT_MAX = 4000;
export const PHONE_MARK = { en: "[phone removed]", he: "[טלפון הוסר]" } as const;
export const EMAIL_MARK = { en: "[email removed]", he: "[מייל הוסר]" } as const;

const BIDI = /[‎‏‪-‮⁦-⁩؜﻿]/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 9–15 digits, optionally a leading +, separated by single spaces, hyphens or
// parentheses only. Dots, colons and slashes never join a phone, and a run that
// touches one is not a phone: dates and times survive.
const PHONE = /(?<![\d.:/])\+?\(?\d(?:[ -]?\(?\)?\d){8,14}(?![\d:/]|[.:]\d)/g;

export function normaliseNoteText(raw: string, lang: "en" | "he" = "en"): { text: string; truncated: boolean } {
  const lines = (raw || "")
    .replace(BIDI, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(EMAIL, EMAIL_MARK[lang]).replace(PHONE, PHONE_MARK[lang]).replace(/[ \t ]+/g, " ").trim())
    .filter((line) => line.length > 0);
  const text = lines.join("\n");
  if (text.length <= NOTE_TEXT_MAX) return { text, truncated: false };
  const cut = text.slice(0, NOTE_TEXT_MAX);
  const lastBreak = cut.lastIndexOf("\n");
  return { text: (lastBreak > NOTE_TEXT_MAX * 0.8 ? cut.slice(0, lastBreak) : cut).trimEnd(), truncated: true };
}
