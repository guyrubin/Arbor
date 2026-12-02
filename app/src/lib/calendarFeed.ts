/**
 * H32 — the family's own calendar (Settings › On your phone › Calendar;
 * CAP-Device 3 "Visits in your own calendar").
 *
 * ONE pure builder for both ways the dates reach a calendar:
 *  - the read-only subscription link (server/calendarFeed.ts serves it at
 *    /calendar/<token>.ics, so a changed date updates in Google, Apple or
 *    Outlook and an erased child's dates leave the calendar), and
 *  - the one-off calendar file (Settings and Care's "Add to my calendar").
 *
 * What goes is the parent's choice in lib/phoneSettings `calendar`: family-plan
 * and kindergarten dates, Care visits, and routines (bedtime as a daily
 * event, off by default). Titles carry no child's name unless the parent
 * chose it. Times are floating local times (no Z): "10:00" stays 10:00 on the
 * family's own clock wherever the server runs. Nothing else from the record
 * goes: never the message line, notes, prep or history.
 *
 * Pure: no Firebase, no React, no Node built-ins (the server and the client
 * both import it).
 */
import { addDays, type FamilyPlanDate } from "./familyPlan/model.js";
import type { CalendarKind } from "./phoneSettings.js";

export interface CalendarChild {
  id: string;
  /** First name; used only when the parent chose names in titles. */
  name: string;
  /** "HH:MM" — the bedtime set in Settings (B-BOOK-45), for the routines kind. */
  bedtimeFrom?: string;
  dates: readonly FamilyPlanDate[];
}

export interface CalendarChoice {
  kinds: Record<CalendarKind, boolean>;
  showChildName: boolean;
}

type Lang = "en" | "he";

const COPY: Record<Lang, { calName: string; bedtime: string; takes: (who: string) => string }> = {
  en: { calName: "Arbor · family dates", bedtime: "Bedtime", takes: (who) => `${who} takes it` },
  he: { calName: "ארבור · תאריכי המשפחה", bedtime: "שעת שינה", takes: (who) => `${who} לוקח/ת` },
};

const esc = (v: string): string => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const day = (d: string) => d.replace(/-/g, "");
const time = (t: string) => `${t.replace(":", "")}00`;
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
/** RFC 5545 §3.1: fold lines longer than 75 octets (approximated by UTF-16
 *  units, conservative for ASCII and safe for Hebrew, which is 2 bytes). */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  const max = /[^\x00-\x7f]/.test(line) ? 36 : 74;
  while (rest.length > max) {
    out.push(rest.slice(0, max));
    rest = " " + rest.slice(max);
  }
  out.push(rest);
  return out.join("\r\n");
}

/** Which kind a family-plan date belongs to. */
export const kindOfDate = (d: Pick<FamilyPlanDate, "origin">): CalendarKind => (d.origin === "visit" ? "care" : "familyPlan");

/** The dates that go, in date order: open dates of a chosen kind, from two
 *  weeks back to a year ahead. */
export function calendarDates(dates: readonly FamilyPlanDate[], choice: CalendarChoice, today: string): FamilyPlanDate[] {
  const from = addDays(today, -14);
  const to = addDays(today, 365);
  return dates
    .filter((d) => d.status === "open" && d.date >= from && d.date <= to && choice.kinds[kindOfDate(d)])
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
}

export interface BuildOptions {
  nowMs: number;
  /** Today's local day (YYYY-MM-DD) on the family's clock. */
  today: string;
  lang: Lang;
  /** "Maya" for the adult who takes a date; empty leaves it out. */
  whoOf?: (d: FamilyPlanDate) => string;
}

/** The whole calendar (VCALENDAR text). Always a valid calendar, even empty,
 *  so a subscription never errors in the calendar app. */
export function buildFamilyCalendar(children: readonly CalendarChild[], choice: CalendarChoice, opts: BuildOptions): string {
  const c = COPY[opts.lang] ?? COPY.en;
  const named = (child: CalendarChild, title: string) => (choice.showChildName && child.name.trim() ? `${child.name.trim()}: ${title}` : title);
  const lines: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Arbor//Family calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(c.calName)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const child of children) {
    for (const d of calendarDates(child.dates, choice, opts.today)) {
      const who = opts.whoOf?.(d).trim() ?? "";
      const when = d.time
        ? [`DTSTART:${day(d.date)}T${time(d.time)}`, `DURATION:PT1H`]
        : [`DTSTART;VALUE=DATE:${day(d.date)}`, `DTEND;VALUE=DATE:${day(addDays(d.date, 1))}`];
      lines.push(
        "BEGIN:VEVENT",
        // Stable per date, so a moved date (a new version) updates the event.
        `UID:family-plan-${d.id}@arbor`,
        `SEQUENCE:${Math.max(0, (d.version ?? 1) - 1)}`,
        `DTSTAMP:${stamp(opts.nowMs)}`,
        ...when,
        `SUMMARY:${esc(named(child, d.title))}`,
        ...(who ? [`DESCRIPTION:${esc(c.takes(who))}`] : []),
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
    if (choice.kinds.routines && child.bedtimeFrom && /^([01]\d|2[0-3]):[0-5]\d$/.test(child.bedtimeFrom)) {
      // One daily event per child; the uid keeps two children's bedtimes apart.
      lines.push(
        "BEGIN:VEVENT",
        `UID:bedtime-${child.id}@arbor`,
        `DTSTAMP:${stamp(opts.nowMs)}`,
        `DTSTART:${day(opts.today)}T${time(child.bedtimeFrom)}`,
        "DURATION:PT30M",
        "RRULE:FREQ=DAILY",
        `SUMMARY:${esc(named(child, c.bedtime))}`,
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** How many events the calendar holds (Settings' "N dates go" line). */
export function calendarEventCount(children: readonly CalendarChild[], choice: CalendarChoice, today: string): number {
  return children.reduce((n, ch) => n + calendarDates(ch.dates, choice, today).length + (choice.kinds.routines && ch.bedtimeFrom ? 1 : 0), 0);
}
