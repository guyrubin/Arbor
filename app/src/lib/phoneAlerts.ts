/**
 * H29 — Phone alerts: family-plan asks and reminders as push.
 *
 * The one decision, kept pure so the server job, the client and the tests
 * share it. Given the open family-plan dates and the adults' alert records it
 * says which alert goes to whom, now, and in what words.
 *
 * What may be sent (boards AB-Family-Phone, AB-FamilyWeek-Phone):
 *  - `ask`             — "can you take this one?" lands on the other adult's phone;
 *  - `answer`          — the asker learns the ask has an answer (yes or not this one);
 *  - `evening`         — one reminder the evening before (19:00, as in the app);
 *  - `ask_unanswered`  — one reminder to the asker at 18:00 the day before when
 *                        nobody answered. "One reminder, then quiet. Never a chase."
 *
 * The rules (product law, B-INF-03, FA-05):
 *  - Quiet hours from Gentle reminders (growth/jitaiPrefs, default 21:00–08:00, local to
 *    the adult's phone): an alert due inside them waits for them to end.
 *  - At most TWO alerts a day per adult (their local day). A third is not sent
 *    later either: it stays in the app, where every reminder already shows.
 *  - NAME-FREE: the text is built from fixed templates and a day and time only.
 *    Never the child's name, the date's title, the message line, the asker's
 *    note or an adult's email: none of those are even passed to `alertText`.
 *  - Stale alerts are dropped: nothing older than 14 hours, nothing once the
 *    date has started.
 *
 * Pure: no Firebase, no DOM, no React.
 */
import type { FamilyPlanDate } from "./familyPlan/model";

export type PhoneAlertKind = "ask" | "answer" | "evening" | "ask_unanswered";
export type PhoneAlertLocale = "en" | "he";

/** B-INF-03: at most two alerts a day per adult. */
export const PHONE_ALERTS_DAILY_CAP = 2;
/** An alert this much past its moment is no longer news. */
export const PHONE_ALERT_FRESH_MS = 14 * 3_600_000;
/** The same moments the in-app reminders use (lib/familyPlan/week.ts REMINDER_HOUR / ASK_REMINDER_HOUR). */
export const EVENING_REMINDER_TIME = "19:00";
export const ASK_REMINDER_TIME = "18:00";
/** FA-05 default quiet hours: the one home is Gentle reminders (growth/jitaiPrefs DEFAULT_PREFS 21–08). */
export const DEFAULT_QUIET_FROM = "21:00";
export const DEFAULT_QUIET_TO = "08:00";
/** How far ahead the job reads the plan (the plan window is 14 days). */
export const PHONE_ALERT_LOOKAHEAD_DAYS = 15;
/** Where a tapped alert opens. */
export const PHONE_ALERT_LINK = "/#/family-plan";

/* ── time zones ──────────────────────────────────────────────────────────── */

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isHhmm = (v: unknown): v is string => typeof v === "string" && HHMM.test(v);

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** The wall clock in `tz` at `ms`: its day (YYYY-MM-DD) and minutes since midnight. */
export function wallClock(ms: number, tz: string): { day: string; minutes: number } {
  const parts: Record<string, string> = {};
  for (const p of fmt(tz).formatToParts(new Date(ms))) parts[p.type] = p.value;
  const hour = Number(parts.hour) % 24;
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: hour * 60 + Number(parts.minute) };
}

/** Calendar arithmetic on a YYYY-MM-DD day (no time zone involved). */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** The instant a wall-clock `day hh:mm` happens in `tz`. */
export function zonedMs(day: string, hhmm: string, tz: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, h, mi);
  const offsetAt = (ms: number) => {
    const w = wallClock(ms, tz);
    const [wy, wm, wd] = w.day.split("-").map(Number);
    return Date.UTC(wy, wm - 1, wd, Math.floor(w.minutes / 60), w.minutes % 60) - Math.floor(ms / 60_000) * 60_000;
  };
  let guess = asUtc - offsetAt(asUtc);
  // One correction pass covers a DST change between the guess and the answer.
  guess = asUtc - offsetAt(guess);
  return guess;
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Same rule as lib/phoneSettings.inQuietHours, on minutes of the adult's local day. */
export function inQuietMinutes(minutes: number, quietFrom: string, quietTo: string): boolean {
  const from = minutesOf(isHhmm(quietFrom) ? quietFrom : DEFAULT_QUIET_FROM);
  const to = minutesOf(isHhmm(quietTo) ? quietTo : DEFAULT_QUIET_TO);
  if (from === to) return false;
  return from < to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}

/* ── the records ─────────────────────────────────────────────────────────── */

/** What the job knows about one adult (server/pushTokens: pushTokenIndex/{uid}). */
export interface PhoneAlertRecipient {
  uid: string;
  timeZone: string;
  locale: PhoneAlertLocale;
  quietFrom: string;
  quietTo: string;
  /** Hashed alert ids already handled (sent or consumed by the cap) → ISO time. */
  sent: Record<string, string>;
  /** Local day → alerts sent that day. */
  sentCount: Record<string, number>;
}

/** One family-plan date as the job reads it: where it lives and the row. */
export interface PlanDateRef {
  ownerUid: string;
  childId: string;
  item: FamilyPlanDate;
}

export interface PhoneAlertCandidate {
  /** Stable id: the same alert never goes twice. Keyed by the household (owner + date id, A2-03),
   *  so a date moving from its old per-child row to the household copy keeps its id. */
  id: string;
  /** The ids this same alert had under the per-child key (owner/child/date) before A2-03: an alert
   *  already sent under one of them is not sent again. */
  priorIds?: string[];
  kind: PhoneAlertKind;
  toUid: string;
  /** The moment it becomes due. */
  atMs: number;
  /** After this it is no longer worth sending (the date has started). */
  untilMs: number;
  /** The date's own day and time: the ONLY facts the text may carry. */
  date: string;
  time?: string;
  /** evening only: the adult has it (true) or nobody does yet (false). */
  holds?: boolean;
}

/** Carers (`carer:<grantId>`) have no account and so no phone to reach. */
const reachable = (uid: string | null | undefined): uid is string => !!uid && !uid.startsWith("carer:");

/**
 * Every alert the plan implies for these dates, due or not. `tzOf` gives each
 * adult's time zone (the moment "19:00 the evening before" is theirs).
 */
export function alertCandidates(dates: readonly PlanDateRef[], tzOf: (uid: string) => string): PhoneAlertCandidate[] {
  const out: PhoneAlertCandidate[] = [];
  for (const { ownerUid, childId, item } of dates) {
    if (!item || item.status !== "open" || typeof item.date !== "string") continue;
    // A2-03: one date is one date whichever home it is read from, so its alerts are keyed by the
    // household (owner + date id), never by the child row it was read from.
    const ref = `${ownerUid}/${item.id}`;
    const named = Array.isArray(item.childIds) ? item.childIds.filter((c): c is string => typeof c === "string" && !!c) : [];
    const priorRefs = [...new Set([childId, ...named].filter(Boolean))].map((c) => `${ownerUid}/${c}/${item.id}`);
    const prior = (key: (r: string) => string) => priorRefs.map(key);
    const timed = isHhmm(item.time);
    const until = (tz: string) => (timed ? zonedMs(item.date, item.time!, tz) : zonedMs(shiftDay(item.date, 1), "00:00", tz));
    const base = { date: item.date, ...(timed ? { time: item.time } : {}) };

    // The evening before, to the adult who has it (or the owner for the family).
    const holder = item.holder?.uid ?? null;
    const evTo = holder ?? ownerUid;
    if (reachable(evTo)) {
      const tz = tzOf(evTo);
      out.push({ id: `ev:${ref}@v${item.version}`, priorIds: prior((r) => `ev:${r}@v${item.version}`), kind: "evening", toUid: evTo, atMs: zonedMs(shiftDay(item.date, -1), EVENING_REMINDER_TIME, tz), untilMs: until(tz), holds: !!holder, ...base });
    }

    const req = item.request;
    if (!req) continue;
    if (req.status === "asked") {
      if (reachable(req.toUid)) {
        const tz = tzOf(req.toUid);
        out.push({ id: `ask:${ref}@v${req.forVersion}@${req.askedAt}`, priorIds: prior((r) => `ask:${r}@v${req.forVersion}@${req.askedAt}`), kind: "ask", toUid: req.toUid, atMs: Date.parse(req.askedAt), untilMs: until(tz), ...base });
      }
      if (reachable(req.fromUid)) {
        const tz = tzOf(req.fromUid);
        const at = zonedMs(shiftDay(item.date, -1), ASK_REMINDER_TIME, tz);
        // As in the app: no reminder when the ask came after that moment.
        if (Date.parse(req.askedAt) < at) {
          out.push({ id: `unans:${ref}@v${req.forVersion}@${req.askedAt}`, priorIds: prior((r) => `unans:${r}@v${req.forVersion}@${req.askedAt}`), kind: "ask_unanswered", toUid: req.fromUid, atMs: at, untilMs: until(tz), ...base });
        }
      }
    } else if ((req.status === "accepted" || req.status === "declined") && req.answeredAt && reachable(req.fromUid)) {
      const tz = tzOf(req.fromUid);
      out.push({ id: `ans:${ref}@v${req.forVersion}@${req.answeredAt}`, priorIds: prior((r) => `ans:${r}@v${req.forVersion}@${req.answeredAt}`), kind: "answer", toUid: req.fromUid, atMs: Date.parse(req.answeredAt), untilMs: until(tz), ...base });
    }
  }
  return out.filter((c) => Number.isFinite(c.atMs) && Number.isFinite(c.untilMs));
}

export type AlertDecision = "send" | "not_due" | "stale" | "already" | "quiet" | "capped";

export interface RecipientPlan {
  send: PhoneAlertCandidate[];
  /** Ids the cap consumed: marked handled so they never go later. */
  consumed: PhoneAlertCandidate[];
  counts: Record<AlertDecision, number>;
  /** The adult's local day now (where sentCount grows). */
  day: string;
}

/**
 * What to do now for one adult. `hash` turns an alert id into the key the
 * record stores (the server hashes, so no path to a child sits in the log).
 */
export function planRecipient(
  candidates: readonly PhoneAlertCandidate[],
  rec: PhoneAlertRecipient,
  nowMs: number,
  hash: (id: string) => string = (id) => id,
): RecipientPlan {
  const { day, minutes } = wallClock(nowMs, rec.timeZone);
  const counts: Record<AlertDecision, number> = { send: 0, not_due: 0, stale: 0, already: 0, quiet: 0, capped: 0 };
  const send: PhoneAlertCandidate[] = [];
  const consumed: PhoneAlertCandidate[] = [];
  let used = Math.max(0, Number(rec.sentCount[day]) || 0);
  const quiet = inQuietMinutes(minutes, rec.quietFrom, rec.quietTo);
  const seen = new Set<string>();
  for (const c of [...candidates].sort((a, b) => a.atMs - b.atMs)) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    let d: AlertDecision;
    if (nowMs < c.atMs) d = "not_due";
    else if (nowMs - c.atMs > PHONE_ALERT_FRESH_MS || nowMs >= c.untilMs) d = "stale";
    else if (rec.sent[hash(c.id)] || (c.priorIds ?? []).some((p) => rec.sent[hash(p)])) d = "already";
    else if (quiet) d = "quiet";
    else if (used >= PHONE_ALERTS_DAILY_CAP) d = "capped";
    else d = "send";
    counts[d] += 1;
    if (d === "send") {
      send.push(c);
      used += 1;
    } else if (d === "capped") {
      consumed.push(c);
    }
  }
  return { send, consumed, counts, day };
}

/* ── the words (name-free by construction) ──────────────────────────────── */

export interface PhoneAlertText {
  title: string;
  body: string;
}

/** The only inputs the text may use: a kind, a language, a day/time, now and the zone. */
export interface AlertTextInput {
  kind: PhoneAlertKind;
  locale: PhoneAlertLocale;
  date: string;
  time?: string;
  holds?: boolean;
  nowMs: number;
  timeZone: string;
}

const EN_DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const EN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "today at 10:00" · "tomorrow" · "on Thu 19 Nov at 10:00" (EN); the same in HE. */
export function whenWords(locale: PhoneAlertLocale, date: string, time: string | undefined, nowMs: number, timeZone: string): string {
  const today = wallClock(nowMs, timeZone).day;
  const [y, m, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const rel = date === today ? "today" : date === shiftDay(today, 1) ? "tomorrow" : null;
  if (locale === "he") {
    const dayWords = rel === "today" ? "היום" : rel === "tomorrow" ? "מחר" : `ב-${d}.${m}`;
    return time ? `${dayWords} בשעה ${time}` : dayWords;
  }
  const dayWords = rel ?? `on ${EN_DOW[dow]} ${d} ${EN_MON[m - 1]}`;
  return time ? `${dayWords} at ${time}` : dayWords;
}

export const ALERT_TITLE: Record<PhoneAlertLocale, string> = {
  en: "Arbor · Family plan",
  he: "ארבור · התוכנית המשפחתית",
};

export function alertText(input: AlertTextInput): PhoneAlertText {
  const when = whenWords(input.locale, input.date, input.time, input.nowMs, input.timeZone);
  const he = input.locale === "he";
  let body: string;
  switch (input.kind) {
    case "ask":
      body = he ? `ביקשו ממך לקחת משהו ${when}. אפשר לענות בארבור.` : `You’ve been asked to take something ${when}. Open Arbor to answer.`;
      break;
    case "answer":
      body = he ? `יש תשובה לבקשה שלך (${when}). אפשר לראות אותה בארבור.` : `Your ask has an answer (${when}). Open Arbor to see it.`;
      break;
    case "ask_unanswered":
      body = he ? `לבקשה שלך (${when}) עוד אין תשובה. אפשר לראות בארבור.` : `Your ask (${when}) has no answer yet. Open Arbor to see it.`;
      break;
    case "evening":
    default:
      body = input.holds
        ? he ? `יש לך משהו בתוכנית המשפחתית ${when}.` : `You have something in the family plan ${when}.`
        : he ? `למשהו בתוכנית המשפחתית ${when} עוד אין אף אחד.` : `Something in the family plan ${when} has nobody yet.`;
  }
  return { title: ALERT_TITLE[input.locale], body };
}

/** The one generic test alert (POST /push/test-send). */
export const TEST_ALERT_TEXT: Record<PhoneAlertLocale, PhoneAlertText> = {
  en: { title: ALERT_TITLE.en, body: "Phone alerts work on this phone. Asks and reminders will arrive like this." },
  he: { title: ALERT_TITLE.he, body: "התראות לטלפון עובדות בטלפון הזה. בקשות ותזכורות יגיעו כך." },
};
