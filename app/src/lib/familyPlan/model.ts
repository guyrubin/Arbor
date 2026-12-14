/**
 * Family plan v1: the data model.
 *
 * A Family plan date is one dated thing about the child's kindergarten or
 * school day (a deadline, an event, a time a parent is asked to join) and the
 * adult who has it. A2-03: it lives in the household, users/{uid}/householdPlanDates
 * (lib/scopeMigration.ts; read first, the old per-child `familyPlanDates`
 * rows carried forward lazily and still in CHILD_SUBCOLLECTIONS), the
 * owner writes it from the client (hooks/useFamilyPlan.ts) and a co-parent in
 * the same family answers a request through the server on their share grant
 * (server/familyPlanCoParent.ts). Nothing here judges the child: a date is
 * about adults and a calendar, and the only figures are counts of dates.
 *
 * Every transition is a pure function that returns the next row with a
 * history line appended, so the owner's client, the server and the tests all
 * move a date the same way.
 */

export const FAMILY_PLAN_COLLECTION = "familyPlanDates";

/** deadline = something due by a day · event = something happening · join = a parent is asked to come. */
export type FamilyPlanKind = "deadline" | "event" | "join";
export const FAMILY_PLAN_KINDS: readonly FamilyPlanKind[] = ["deadline", "event", "join"];

/** H36 (Release 2): a carer is an adult who is not a parent (uid `carer:<grantId>` in the plan). */
export type FamilyPlanRole = "owner" | "co_parent" | "carer";

/** An adult in the family: the owner, or a co-parent who joined on a grant. */
export interface FamilyPlanAdult {
  uid: string;
  role: FamilyPlanRole;
  /** The adult's sign-in email (what the family already knows them by). */
  email?: string | null;
  /** The share grant a co-parent joined on. */
  grantId?: string;
}

export type FamilyPlanRequestStatus = "asked" | "accepted" | "declined" | "closed";

/** A message from one adult to another: "can you take this one?". */
export interface FamilyPlanRequest {
  toUid: string;
  toEmail?: string | null;
  grantId?: string;
  fromUid: string;
  /** The asker's own words, as sent. */
  note: string;
  askedAt: string;
  /** The version of the date the request is for: a yes counts for that version only. */
  forVersion: number;
  status: FamilyPlanRequestStatus;
  answeredAt?: string;
}

export interface FamilyPlanPrep {
  id: string;
  text: string;
  done: boolean;
}

/** A change read from a newer version of the message, waiting for the parent. */
export interface DateChange {
  title?: string;
  kind?: FamilyPlanKind;
  date: string;
  time?: string;
  /** The new version's line, the parent's own source text. */
  sourceLine?: string;
}

export interface FamilyPlanPendingChange extends DateChange {
  receivedAt: string;
}

/** One earlier version of the date's day and time, kept when a change is applied. */
export interface FamilyPlanVersion {
  version: number;
  date: string;
  time?: string;
  /** The message line it came from, when it came from a message. */
  sourceLine?: string;
  replacedAt: string;
}

export type FamilyPlanHistoryKind =
  | "added"
  | "asked"
  | "took"
  | "accepted"
  | "declined"
  | "changed"
  | "reminder_stopped"
  | "request_closed"
  | "prep_added"
  | "done"
  | "cancelled"
  | "edited"
  /** H05 S3: the adult who had an open date left the family plan; it is open again (no actor). */
  | "left";

/** The role a history line keeps for an adult who left (the owner never leaves). */
export type FormerAdultRole = "co_parent" | "carer";

export interface FamilyPlanHistory {
  at: string;
  kind: FamilyPlanHistoryKind;
  /** Who did it (uid); absent for the system. */
  by?: string;
  /** The version the line is about. */
  version?: number;
  /** The other adult the line names (uid), e.g. who was asked. */
  who?: string;
  /** H05 S3: `by` / `who` was an adult who left the family plan; the line keeps their role only. */
  byRole?: FormerAdultRole;
  whoRole?: FormerAdultRole;
  /** The day/time the line names, e.g. the old time that changed. */
  date?: string;
  time?: string;
}

export interface FamilyPlanDate {
  id: string;
  kind: FamilyPlanKind;
  /** The parent-kept name of the date, at most 120 characters. */
  title: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Local time HH:MM, when the date has one. */
  time?: string;
  /** The line of the school message this came from (the parent's own source text). */
  sourceLine?: string;
  /** That line's number in the message (1-based), when it came from a message. */
  sourceLineNo?: number;
  /**
   * A newer version of the message moved this date and the parent has not
   * decided yet ("One change to review"). Nothing about the date changes
   * until they apply it (applyChange) or keep both dates.
   */
  pendingChange?: FamilyPlanPendingChange | null;
  /** Groups the dates kept from one pasted message. */
  messageId?: string;
  /** "message" when kept from a reviewed school message, "manual" when typed,
   *  "visit" when it mirrors a Care visit (H20: lib/care/visitPlanSync). */
  origin: "message" | "manual" | "visit";
  /** H20: the appointment a "visit" date mirrors. */
  apptId?: string;
  version: number;
  previous?: FamilyPlanVersion[];
  holder?: FamilyPlanAdult | null;
  request?: FamilyPlanRequest | null;
  prep?: FamilyPlanPrep[];
  status: "open" | "done" | "cancelled";
  doneAt?: string;
  history: FamilyPlanHistory[];
  /** A2-03 (household scope): the children the date concerns, when it names them. A date
   *  carried forward from one child's old plan names that child; a date naming none is the
   *  family's. A child's erase removes the child here (and a date that named only them). */
  childIds?: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/* ── validation ──────────────────────────────────────────────────────────── */

export const TITLE_MAX = 120;
export const NOTE_MAX = 400;
export const SOURCE_LINE_MAX = 400;
export const PREP_MAX = 12;
export const HISTORY_MAX = 60;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A real calendar day in YYYY-MM-DD (rejects 2026-02-31). */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !DAY_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isTime(value: unknown): value is string {
  return typeof value === "string" && TIME_RE.test(value);
}

export const isKind = (value: unknown): value is FamilyPlanKind =>
  typeof value === "string" && (FAMILY_PLAN_KINDS as readonly string[]).includes(value);

export const clean = (value: unknown, max: number): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

/* ── day arithmetic (local calendar days) ─────────────────────────────────── */

export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Local start time of a date (its time, or the start of the day). */
export function startMs(item: Pick<FamilyPlanDate, "date" | "time">): number {
  const d = parseDay(item.date);
  if (item.time && isTime(item.time)) {
    const [h, m] = item.time.split(":").map(Number);
    d.setHours(h, m, 0, 0);
  }
  return d.getTime();
}

/** Soonest first; a date without a time sorts before a timed one on the same day. */
export const bySoonest = (a: FamilyPlanDate, b: FamilyPlanDate): number =>
  a.date === b.date ? (a.time ?? "").localeCompare(b.time ?? "") : a.date.localeCompare(b.date);

/* ── the date's state for a reader ────────────────────────────────────────── */

/** has = an adult has it · asked = asked, no answer yet · none = nobody yet. */
export type FamilyPlanState = "has" | "asked" | "none";

/** A holder whose yes was for an older version of the date (H06: never counted as cover). */
function staleHolder(item: FamilyPlanDate): boolean {
  const req = item.request;
  return !!item.holder && !!req && req.status === "accepted" && req.toUid === item.holder.uid && req.forVersion !== item.version;
}

export function stateOf(item: FamilyPlanDate): FamilyPlanState {
  if (item.holder && !staleHolder(item)) return "has";
  if (item.request?.status === "asked") return "asked";
  return "none";
}

/**
 * H06 — the one rule for "covered": an adult HAS the open date. Asked,
 * declined, withdrawn, handed back or re-asked after a change is not
 * covered, and neither is a done or cancelled date (it needs nobody now).
 * A holder whose yes was for an older version than the date's (a stale
 * accept) is not covered either; applyChange already clears such a holder,
 * this guards rows written any other way.
 */
export function isCovered(item: FamilyPlanDate): boolean {
  return item.status === "open" && !!item.holder && !staleHolder(item);
}

/* ── transitions ──────────────────────────────────────────────────────────── */

const withHistory = (item: FamilyPlanDate, line: FamilyPlanHistory, patch: Partial<FamilyPlanDate>): FamilyPlanDate => ({
  ...item,
  ...patch,
  history: [...item.history, line].slice(-HISTORY_MAX),
  updatedAt: line.at,
});

/** H05 / H26: the message ID identifies the source without a schema change. */
export const EMAIL_MESSAGE_PREFIX = "email";
export const isEmailMessageId = (id: string | undefined): boolean => !!id && id.startsWith(EMAIL_MESSAGE_PREFIX + "-");
export const VOICE_MESSAGE_PREFIX = "voice";
export const isVoiceMessageId = (id: string | undefined): boolean => !!id && id.startsWith(`${VOICE_MESSAGE_PREFIX}-`);
export const SHARED_MESSAGE_PREFIX = "shared";
export const isSharedMessageId = (id: string | undefined): boolean => !!id && id.startsWith(`${SHARED_MESSAGE_PREFIX}-`);

export interface NewDateInput {
  id: string;
  kind: FamilyPlanKind;
  title: string;
  date: string;
  time?: string;
  sourceLine?: string;
  sourceLineNo?: number;
  messageId?: string;
  origin: "message" | "manual" | "visit";
  /** H20: the appointment a "visit" date mirrors. */
  apptId?: string;
  prep?: string[];
  /** A2-03: the children the date concerns ([] = the family's). Omitted on rows that predate
   *  household scope; every creation path in the app passes it. */
  childIds?: readonly string[];
}

/** A new date nobody has yet. Throws on an invalid title, day or time. */
export function createDate(input: NewDateInput, byUid: string, nowIso: string): FamilyPlanDate {
  const title = clean(input.title, TITLE_MAX);
  if (!title) throw new Error("invalid_title");
  if (!isDay(input.date)) throw new Error("invalid_date");
  if (input.time && !isTime(input.time)) throw new Error("invalid_time");
  if (!isKind(input.kind)) throw new Error("invalid_kind");
  const sourceLine = clean(input.sourceLine, SOURCE_LINE_MAX);
  const prep = (input.prep ?? []).map((text, i) => ({ id: `${input.id}-p${i}`, text: clean(text, TITLE_MAX), done: false })).filter((p) => p.text).slice(0, PREP_MAX);
  return {
    id: input.id,
    kind: input.kind,
    title,
    date: input.date,
    ...(input.time ? { time: input.time } : {}),
    ...(sourceLine ? { sourceLine } : {}),
    ...(sourceLine && input.sourceLineNo && input.sourceLineNo > 0 ? { sourceLineNo: Math.trunc(input.sourceLineNo) } : {}),
    ...(input.messageId ? { messageId: input.messageId } : {}),
    ...(input.apptId ? { apptId: input.apptId } : {}),
    ...(input.childIds ? { childIds: [...new Set(input.childIds.filter((c) => typeof c === "string" && c))] } : {}),
    origin: input.origin,
    version: 1,
    holder: null,
    request: null,
    prep,
    status: "open",
    history: [{ at: nowIso, kind: "added", by: byUid, version: 1 }],
    createdBy: byUid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/** The asker takes the date themself. Closes an open request to someone else. */
/**
 * A2-03: the children a new date concerns. In a one-child household every date is that
 * child's. Otherwise the children whose first name the title says as a name ("Return
 * Dylan's visit form" → Dylan); a title naming none is the family's ([]). Nothing is
 * guessed beyond the words the parent or the message used, and an ordinary word is never
 * read as a name: a wrong name shows a sibling's date to an adult whose consent covers
 * only the named child (coParentSeesDate), so a doubtful match names no one.
 */
export function childrenNamedIn(title: string, children: readonly { id: string; name?: string | null }[]): string[] {
  const kids = children.filter((c) => c && typeof c.id === "string" && c.id);
  if (kids.length === 1) return [kids[0].id];
  const words = titleWords(title);
  return kids.filter((c) => wordsName(words, c.name)).map((c) => c.id);
}

/**
 * Hebrew attaches its one-letter prepositions and conjunctions to the word they govern;
 * the ones that come before a given name are ו and, ל to/for, ש that, כ as/when and מ from,
 * up to four deep ("וכשלדילן": and when Dylan; "ולדילן": and for Dylan; "ללני" → לני).
 * Not ה (the article never comes before a name) and not ב (in: "בגיל", "באביב" are words).
 */
const HE_NAME_PREFIX = /^[ולשכמ]{1,4}$/u;
const HEBREW = /^\p{Script=Hebrew}/u;
const UPPER = /^\p{Lu}/u;
/** A Hebrew name shorter than this is an everyday word too often (לי, ים, טל, גל, חן): never read from a title. */
const HE_MIN_NAME = 3;
/**
 * Given names that are also everyday words ("טיול אביב", "חיסון לגיל 3", "Will you bring…",
 * "May 3 dentist"): never read from a title. A date the parent means for that child still
 * shows to them; it is filed as the family's, which no co-parent sees on a partial grant.
 */
const WORD_NAMES: ReadonlySet<string> = new Set([
  "אביב", "גיל", "אור", "שקד", "נועם", "הדר", "שחר", "יער", "רון", "דור", "אגם", "ענבר", "דקל", "ברק", "אלון", "ארז",
  "אילן", "רותם", "אורן", "תמר", "שירה", "רינה", "נגה", "גפן", "זיו", "עמית", "אושר", "נוי", "חיים", "יונה", "אדם", "אלה",
  "שמחה", "תהילה", "מעיין", "שגיא", "עוז", "אמת", "שלום", "שני", "שלי",
  "may", "will", "june", "april", "august", "mark", "grace", "hope", "joy", "rose", "faith", "summer", "autumn", "art",
  "bill", "sky", "river", "dawn",
]);

/** The title's words, original case kept (an English name is a capitalised word). */
const titleWords = (title: string): string[] => String(title ?? "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

function wordsName(words: readonly string[], name: string | null | undefined): boolean {
  const first = String(name ?? "").trim().toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)[0];
  if (!first || WORD_NAMES.has(first)) return false;
  if (HEBREW.test(first)) {
    if ([...first].length < HE_MIN_NAME) return false;
    return words.some((w) => w === first || (w.length > first.length && w.endsWith(first) && HE_NAME_PREFIX.test(w.slice(0, w.length - first.length))));
  }
  // Other scripts: the whole word, written as a name (capitalised where the script has case).
  return words.some((w) => w.toLocaleLowerCase() === first && (UPPER.test(w) || w.toLocaleLowerCase() === w.toLocaleUpperCase()));
}

export function takeIt(item: FamilyPlanDate, me: FamilyPlanAdult, nowIso: string): FamilyPlanDate {
  const request = item.request && item.request.status === "asked" ? { ...item.request, status: "closed" as const, answeredAt: nowIso } : item.request ?? null;
  return withHistory(item, { at: nowIso, kind: "took", by: me.uid, version: item.version }, { holder: me, request });
}

/** Ask one adult in the family to take it. A previous holder is released: "sent is not accepted". */
export function askAdult(item: FamilyPlanDate, from: string, to: FamilyPlanAdult, note: string, nowIso: string): FamilyPlanDate {
  const request: FamilyPlanRequest = {
    toUid: to.uid,
    toEmail: to.email ?? null,
    ...(to.grantId ? { grantId: to.grantId } : {}),
    fromUid: from,
    note: clean(note, NOTE_MAX),
    askedAt: nowIso,
    forVersion: item.version,
    status: "asked",
  };
  return withHistory(item, { at: nowIso, kind: "asked", by: from, who: to.uid, version: item.version }, { request, holder: null });
}

/**
 * H06 — the asker withdraws an unanswered request. The request closes, nobody
 * has the date (it was never theirs: asked is not accepted), and the history
 * says who withdrew it from whom. A no-op unless the request is still asked.
 */
export function withdrawAsk(item: FamilyPlanDate, byUid: string, nowIso: string): FamilyPlanDate {
  const req = item.request;
  if (!req || req.status !== "asked") return item;
  return withHistory(
    item,
    { at: nowIso, kind: "request_closed", by: byUid, who: req.toUid, version: item.version },
    { request: { ...req, status: "closed", answeredAt: nowIso }, holder: null },
  );
}

export type AnswerError = "not_asked" | "not_for_you" | "date_changed";

/**
 * The asked adult answers. A yes counts for the version it was asked for only:
 * if the date changed after the request, the answer is refused (`date_changed`)
 * and the adult sees the new version. Answering twice the same way is a no-op.
 */
export function answerRequest(
  item: FamilyPlanDate,
  actor: FamilyPlanAdult,
  answer: "yes" | "no",
  version: number,
  nowIso: string,
): { ok: true; item: FamilyPlanDate; changed: boolean } | { ok: false; error: AnswerError } {
  const req = item.request;
  if (!req) return { ok: false, error: "not_asked" };
  if (req.toUid !== actor.uid) return { ok: false, error: "not_for_you" };
  if (req.forVersion !== item.version || version !== item.version) return { ok: false, error: "date_changed" };
  const target = answer === "yes" ? "accepted" : "declined";
  if (req.status === target) return { ok: true, item, changed: false };
  if (req.status !== "asked") return { ok: false, error: "not_asked" };
  const next = withHistory(
    item,
    { at: nowIso, kind: answer === "yes" ? "accepted" : "declined", by: actor.uid, version: item.version },
    { request: { ...req, status: target, answeredAt: nowIso }, holder: answer === "yes" ? actor : item.holder ?? null },
  );
  return { ok: true, item: next, changed: true };
}

/**
 * A newer version of the message moved the date. The old day/time is kept in
 * `previous`, the version goes up, the queued reminder for the old time stops,
 * and whoever had it or was asked is asked again for the new version (their
 * earlier yes does not carry over). Returns the row and whom it re-asks.
 */
export function applyChange(
  item: FamilyPlanDate,
  change: DateChange,
  byUid: string,
  nowIso: string,
  reaskNote: string,
): FamilyPlanDate {
  if (!isDay(change.date)) throw new Error("invalid_date");
  if (change.time && !isTime(change.time)) throw new Error("invalid_time");
  const prior: FamilyPlanVersion = {
    version: item.version,
    date: item.date,
    ...(item.time ? { time: item.time } : {}),
    ...(item.sourceLine ? { sourceLine: item.sourceLine } : {}),
    replacedAt: nowIso,
  };
  const version = item.version + 1;
  const lines: FamilyPlanHistory[] = [
    { at: nowIso, kind: "changed", by: byUid, version, date: item.date, ...(item.time ? { time: item.time } : {}) },
    { at: nowIso, kind: "reminder_stopped", version: item.version, date: item.date, ...(item.time ? { time: item.time } : {}) },
  ];
  // Who to ask again: the adult who had it (unless that is the one applying
  // the change), else the adult with an open request.
  const holder = item.holder ?? null;
  const asked = item.request && (item.request.status === "asked" || item.request.status === "accepted") ? item.request : null;
  const reaskTo: FamilyPlanAdult | null =
    // H05 S3: an adult who left the family (uid emptied, householdWithoutAdult) is never asked again.
    holder && holder.uid && holder.uid !== byUid ? holder : asked && asked.toUid && asked.toUid !== byUid ? { uid: asked.toUid, role: asked.toUid.startsWith("carer:") ? "carer" : "co_parent", email: asked.toEmail ?? null, ...(asked.grantId ? { grantId: asked.grantId } : {}) } : null;
  if (item.request && item.request.status === "asked") lines.push({ at: nowIso, kind: "request_closed", version: item.version, who: item.request.toUid });
  const sourceLine = clean(change.sourceLine, SOURCE_LINE_MAX);
  let next: FamilyPlanDate = {
    ...item,
    date: change.date,
    time: change.time || undefined,
    ...(sourceLine ? { sourceLine } : {}),
    version,
    previous: [...(item.previous ?? []), prior].slice(-10),
    pendingChange: null,
    // The applier keeps it when it was theirs; anyone else is asked again.
    holder: holder && holder.uid === byUid ? holder : null,
    request: item.request ? { ...item.request, status: "closed", answeredAt: item.request.answeredAt ?? nowIso } : null,
    history: [...item.history, ...lines].slice(-HISTORY_MAX),
    updatedAt: nowIso,
  };
  // A corrected name may contain the new pickup location. Keep the date's original child scope.
  const title = clean(change.title, TITLE_MAX) || item.title;
  const kind = isKind(change.kind) ? change.kind : item.kind;
  if (title !== item.title || kind !== item.kind) {
    next = withHistory(next, { at: nowIso, kind: "edited", by: byUid, version }, { title, kind });
  }
  if (next.time === undefined) delete next.time;
  if (reaskTo) next = askAdult(next, byUid, reaskTo, reaskNote, nowIso);
  return next;
}

/** Hold a change read from a newer message until the parent decides (nothing else moves). */
export function holdChange(item: FamilyPlanDate, change: DateChange, nowIso: string): FamilyPlanDate {
  if (!isDay(change.date)) throw new Error("invalid_date");
  if (change.time && !isTime(change.time)) throw new Error("invalid_time");
  const sourceLine = clean(change.sourceLine, SOURCE_LINE_MAX);
  const title = clean(change.title, TITLE_MAX);
  const pendingChange = {
    date: change.date, ...(change.time ? { time: change.time } : {}),
    ...(title && title !== item.title ? { title } : {}),
    ...(isKind(change.kind) && change.kind !== item.kind ? { kind: change.kind } : {}),
    ...(sourceLine ? { sourceLine } : {}), receivedAt: nowIso,
  };
  return { ...item, pendingChange, updatedAt: nowIso };
}

/** The parent keeps the date as it is: the held change is let go. */
export function dropPendingChange(item: FamilyPlanDate, nowIso: string): FamilyPlanDate {
  return { ...item, pendingChange: null, updatedAt: nowIso };
}

export function addPrep(item: FamilyPlanDate, text: string, id: string, byUid: string, nowIso: string): FamilyPlanDate {
  const t = clean(text, TITLE_MAX);
  if (!t || (item.prep ?? []).length >= PREP_MAX) return item;
  return withHistory(item, { at: nowIso, kind: "prep_added", by: byUid, version: item.version }, { prep: [...(item.prep ?? []), { id, text: t, done: false }] });
}

/** Ticking prep is not a history event: it is the adult's own checklist. */
export function togglePrep(item: FamilyPlanDate, prepId: string, nowIso: string): FamilyPlanDate {
  return { ...item, prep: (item.prep ?? []).map((p) => (p.id === prepId ? { ...p, done: !p.done } : p)), updatedAt: nowIso };
}

export function markDone(item: FamilyPlanDate, byUid: string, nowIso: string): FamilyPlanDate {
  if (item.status === "done") return item;
  return withHistory(item, { at: nowIso, kind: "done", by: byUid, version: item.version }, { status: "done", doneAt: nowIso });
}

export function cancelDate(item: FamilyPlanDate, byUid: string, nowIso: string): FamilyPlanDate {
  if (item.status === "cancelled") return item;
  const request = item.request && item.request.status === "asked" ? { ...item.request, status: "closed" as const, answeredAt: nowIso } : item.request ?? null;
  return withHistory(item, { at: nowIso, kind: "cancelled", by: byUid, version: item.version }, { status: "cancelled", request });
}

/** Edit the name, kind, day or time by hand. A day/time edit is a change: it bumps the version like applyChange. */
export function editDate(
  item: FamilyPlanDate,
  patch: { title?: string; kind?: FamilyPlanKind; date?: string; time?: string },
  byUid: string,
  nowIso: string,
  reaskNote: string,
): FamilyPlanDate {
  const title = patch.title !== undefined ? clean(patch.title, TITLE_MAX) : item.title;
  if (!title) throw new Error("invalid_title");
  const kind = patch.kind && isKind(patch.kind) ? patch.kind : item.kind;
  const moved = (patch.date !== undefined && patch.date !== item.date) || (patch.time !== undefined && (patch.time || undefined) !== item.time);
  // Another adult's yes (or unanswered request) only covers the details they saw.
  const revised = (title !== item.title || kind !== item.kind) &&
    ((item.holder && item.holder.uid !== byUid) || item.request?.status === "asked");
  let next = item;
  if (moved || revised) next = applyChange(item, { date: patch.date ?? item.date, time: patch.time !== undefined ? patch.time : item.time }, byUid, nowIso, reaskNote);
  if (title !== item.title || kind !== item.kind) {
    next = withHistory(next, { at: nowIso, kind: "edited", by: byUid, version: next.version }, { title, kind });
  }
  return next;
}

/* ── A2-03 review (A): two writes of one date made one ─────────────────────
   During the household rollout an older client may still write a date on the
   old per-child path after the household changed it. Neither copy replaces the
   other wholesale: the newer write is the base, every child either names is
   kept, the histories are joined, and each group of fields comes from the copy
   whose own history line for that group is the later one (a cancel, a move, an
   answer or a hand-over the household recorded after the old copy's last
   change of the same fields stays). Field times are the history lines' times;
   a group neither copy's history names keeps the newer write. */
const FIELD_GROUPS: ReadonlyArray<{ kinds: readonly FamilyPlanHistoryKind[]; fields: readonly (keyof FamilyPlanDate)[] }> = [
  { kinds: ["done", "cancelled"], fields: ["status", "doneAt"] },
  { kinds: ["changed"], fields: ["date", "time", "version", "previous", "pendingChange", "sourceLine", "sourceLineNo"] },
  { kinds: ["asked", "took", "accepted", "declined", "request_closed"], fields: ["request", "holder"] },
  { kinds: ["edited"], fields: ["title", "kind"] },
  { kinds: ["prep_added"], fields: ["prep"] },
];

const lastLineAt = (item: FamilyPlanDate, kinds: readonly FamilyPlanHistoryKind[]): string =>
  (Array.isArray(item.history) ? item.history : []).reduce((m, l) => (l && kinds.includes(l.kind) && typeof l.at === "string" && l.at > m ? l.at : m), "");

const lineKey = (l: FamilyPlanHistory) => `${l.at}|${l.kind}|${l.by ?? ""}|${l.version ?? ""}|${l.who ?? ""}`;

// A title correction can now reissue an ask. It is not a change of time.
// Two devices can independently create version N+1 from the same N. Preserve
// the actual move or revised source alongside the other device's edit.
function parallelRename(edit: FamilyPlanDate, move: FamilyPlanDate): boolean {
  const prior = edit.previous?.at(-1);
  const other = move.previous?.at(-1);
  if (!prior || !other || edit.version !== move.version || prior.version !== other.version) return false;
  const same = (v: FamilyPlanVersion | FamilyPlanDate) =>
    v.date === prior.date && v.time === prior.time && v.sourceLine === prior.sourceLine;
  return same(other) && same(edit) && !same(move) && lastLineAt(edit, ["edited"]) === prior.replacedAt;
}

export function mergeDateWrites(a: FamilyPlanDate, b: FamilyPlanDate): FamilyPlanDate {
  const [older, newer] = (a.updatedAt ?? "") > (b.updatedAt ?? "") ? [b, a] : [a, b];
  const out: FamilyPlanDate = { ...newer };
  const patch = out as unknown as Record<string, unknown>;
  const move = parallelRename(newer, older) ? older : parallelRename(older, newer) ? newer : null;
  for (const g of FIELD_GROUPS) {
    if (move && g.kinds.includes("changed")) {
      if (move === newer) continue;
    } else if (lastLineAt(older, g.kinds) <= lastLineAt(newer, g.kinds)) continue;
    for (const f of g.fields) {
      if (Object.prototype.hasOwnProperty.call(older, f)) patch[f] = (older as unknown as Record<string, unknown>)[f];
      else delete patch[f];
    }
  }
  const lines = new Map<string, FamilyPlanHistory>();
  for (const l of [...(older.history ?? []), ...(newer.history ?? [])]) if (l && typeof l.at === "string") lines.set(lineKey(l), l);
  out.history = [...lines.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)).slice(-HISTORY_MAX);
  const ids = [...(Array.isArray(older.childIds) ? older.childIds : []), ...(Array.isArray(newer.childIds) ? newer.childIds : [])].filter((c): c is string => typeof c === "string" && !!c);
  if (Array.isArray(older.childIds) || Array.isArray(newer.childIds)) out.childIds = [...new Set(ids)];
  if (move && out.status === "open") {
    const edit = move === older ? newer : older;
    // Keep the ask about the correct time, without overriding an explicit
    // withdrawal, reassignment, or a later handoff.
    if (edit.request?.status === "asked" && edit.request.askedAt === edit.previous?.at(-1)?.replacedAt &&
        move.request?.status === "asked" && move.request.toUid === edit.request.toUid && out.request === edit.request) {
      out.request = move.request;
    }
    // A yes for only one of the conflicting copies cannot cover the combined pickup.
    if (out.holder && out.request?.status === "accepted" && out.holder.uid === out.request.toUid) {
      return applyChange(out, { date: out.date, time: out.time }, out.request.fromUid, out.updatedAt, "");
    }
  }
  return out;
}

/* ── D5 (Arbor 2.0 Release 2, H05/H06/H08): each adult's usual week ───────────
   The optional usual-availability line for each adult ("free Thursday
   mornings"), typed by a parent and NEVER inferred: no calendar is read and
   nothing is guessed from who took which date. It is held on ONE record of the
   existing per-child plan collection (`familyPlanDates/usual-week`, kind
   "usual"), so it is exported and erased with the plan and needs no migration.
   Every date reader filters it out (isPlanDate); the co-parent server reads
   dates by `date`, which this record does not have. */
export const USUAL_WEEK_ID = "usual-week";
export const USUAL_MAX = 120;

export interface FamilyUsualWeek {
  id: typeof USUAL_WEEK_ID;
  kind: "usual";
  /** uid → the adult's usual week, as a parent typed it. */
  usual: Record<string, string>;
  updatedAt: string;
  updatedBy: string;
}

/** A dated plan row (every row of the collection but the usual-week record). */
export function isPlanDate(row: unknown): row is FamilyPlanDate {
  const r = row as Partial<FamilyPlanDate> | null;
  return !!r && typeof r === "object" && FAMILY_PLAN_KINDS.includes(r.kind as FamilyPlanKind) && typeof r.date === "string";
}

export function isUsualWeek(row: unknown): row is FamilyUsualWeek {
  const r = row as Partial<FamilyUsualWeek> | null;
  return !!r && typeof r === "object" && r.id === USUAL_WEEK_ID && r.kind === "usual" && !!r.usual && typeof r.usual === "object";
}

/**
 * A2-03: two children's usual-week records (each child once held its own) made one:
 * every adult's line is kept; where both hold a line for the same adult, the newer
 * record's line wins. Nothing a parent typed is dropped by the move.
 */
export function mergeUsualWeeks(a: FamilyUsualWeek, b: FamilyUsualWeek): FamilyUsualWeek {
  const [older, newer] = (a.updatedAt ?? "") > (b.updatedAt ?? "") ? [b, a] : [a, b];
  const usual: Record<string, string> = {};
  for (const [uid, line] of Object.entries(older.usual ?? {})) if (typeof line === "string" && line) usual[uid] = line;
  for (const [uid, line] of Object.entries(newer.usual ?? {})) if (typeof line === "string" && line) usual[uid] = line;
  return { ...newer, usual };
}

/**
 * A2-03 review (A): two writes of one plan row made one (the household's merge): a date's
 * writes by mergeDateWrites, two usual-week records by mergeUsualWeeks (every adult's line,
 * the newer line per adult); anything else, the newer row.
 */
export function mergePlanWrites(a: FamilyPlanDate, b: FamilyPlanDate): FamilyPlanDate {
  if (isPlanDate(a) && isPlanDate(b)) return mergeDateWrites(a, b);
  const ua: unknown = a, ub: unknown = b;
  if (isUsualWeek(ua) && isUsualWeek(ub)) return mergeUsualWeeks(ua, ub) as unknown as FamilyPlanDate;
  return (a.updatedAt ?? "") > (b.updatedAt ?? "") ? a : b;
}

/** Set (or, with blank text, clear) one adult's usual week. Pure. */
export function setUsualWeek(prev: FamilyUsualWeek | null, uid: string, text: string, by: string, at: string): FamilyUsualWeek {
  const usual = { ...(prev?.usual ?? {}) };
  const line = text.replace(/\s+/g, " ").trim().slice(0, USUAL_MAX);
  if (line) usual[uid] = line; else delete usual[uid];
  return { id: USUAL_WEEK_ID, kind: "usual", usual, updatedAt: at, updatedBy: by };
}

/* ── H05 S3: an adult who leaves the household ────────────────────────────────
   Guy, 8 Dec 2026 ("Remove it"): when a co-parent or carer loses their last
   grant from the owner, deletes their own account, or the child their grant
   named is erased, the household plan forgets who they were. Their uid, email
   and grantId go from holder and request, their uid from the history lines,
   and their line from the usual week. A date keeps only the ROLE ("a
   co-parent had it"): `uid: ""` is an adult no longer in the family, matched by
   no reader, alerted by no job and asked again by no change (applyChange). */

/** The adult who leaves: every uid the plan may hold for them (a carer is `carer:<grantId>`),
 *  and every grant they joined on (a request or holder names it). */
export interface DepartingAdult {
  uids: readonly string[];
  grantIds?: readonly string[];
}

/** The plan's mark for an adult who left: the role only. */
export const FORMER_ADULT_UID = "";

const departs = (adult: DepartingAdult, uid: unknown, grantId: unknown): boolean =>
  (typeof uid === "string" && uid !== FORMER_ADULT_UID && adult.uids.includes(uid))
  || (typeof grantId === "string" && !!grantId && (adult.grantIds ?? []).includes(grantId));

/** The role an adult who left kept: a carer's plan uid is `carer:<grantId>`, anyone else a co-parent. */
const formerRoleOf = (uid: string): FormerAdultRole => (uid.startsWith("carer:") ? "carer" : "co_parent");

/**
 * One plan row without the departing adult: holder and request keep only the role, history
 * lines lose the uid (`by`, `who`) and keep the role (`byRole`, `whoRole`), the usual week loses the adult's line. An open request to
 * them is closed (nobody is left to answer it). The same object when the row never named them,
 * so running it twice is a no-op. Pure.
 */
export function withoutAdult<T extends { id: string }>(row: T, adult: DepartingAdult, opts: { keepStatus?: boolean; today?: string; nowIso?: string } = {}): T {
  if (!row || typeof row !== "object" || adult.uids.length + (adult.grantIds?.length ?? 0) === 0) return row;
  if (isUsualWeek(row)) {
    const usual = { ...row.usual };
    let changed = false;
    for (const uid of adult.uids) if (Object.prototype.hasOwnProperty.call(usual, uid)) { delete usual[uid]; changed = true; }
    if (row.updatedBy && adult.uids.includes(row.updatedBy)) { changed = true; }
    if (!changed) return row;
    return { ...row, usual, ...(row.updatedBy && adult.uids.includes(row.updatedBy) ? { updatedBy: FORMER_ADULT_UID } : {}) } as T;
  }
  if (!isPlanDate(row)) return row;
  const item = row as unknown as FamilyPlanDate;
  let changed = false;
  const patch: Partial<FamilyPlanDate> = {};
  const h = item.holder;
  const lines: FamilyPlanHistory[] = [];
  if (h && departs(adult, h.uid, h.grantId)) {
    // Past dates keep only the role ("a co-parent had it"). An open date from YESTERDAY on is open
    // again (nobody yet), so the owner is asked to find cover: a holder who left covers nothing.
    // Yesterday, not today: the server's day is UTC and a device's is local, so a date later
    // today in a family west of UTC is never read as past (reopening yesterday is harmless).
    // The export (keepStatus) describes the row as it was and clears nothing.
    const from = addDays(opts.today ?? dayKey(new Date()), -1);
    if (!opts.keepStatus && item.status === "open" && item.date >= from) {
      patch.holder = null;
      lines.push({ at: opts.nowIso ?? new Date().toISOString(), kind: "left", version: item.version });
    } else {
      patch.holder = { uid: FORMER_ADULT_UID, role: h.role };
    }
    changed = true;
  }
  const r = item.request;
  if (r) {
    const to = departs(adult, r.toUid, r.grantId);
    const from = departs(adult, r.fromUid, undefined);
    if (to || from) {
      const next: FamilyPlanRequest = { ...r };
      if (to) { delete next.toEmail; delete next.grantId; }
      patch.request = {
        ...next,
        ...(to ? { toUid: FORMER_ADULT_UID } : {}),
        ...(from ? { fromUid: FORMER_ADULT_UID } : {}),
        ...(r.status === "asked" && !opts.keepStatus ? { status: "closed" as const } : {}),
      };
      changed = true;
    }
  }
  if (Array.isArray(item.history) && item.history.some((l) => l && (departs(adult, l.by, undefined) || departs(adult, l.who, undefined)))) {
    patch.history = item.history.map((l) => {
      if (!l) return l;
      const by = departs(adult, l.by, undefined);
      const who = departs(adult, l.who, undefined);
      if (!by && !who) return l;
      const next = { ...l };
      if (by) { next.byRole = formerRoleOf(l.by as string); delete next.by; }
      if (who) { next.whoRole = formerRoleOf(l.who as string); delete next.who; }
      return next;
    });
    changed = true;
  }
  if (typeof item.createdBy === "string" && departs(adult, item.createdBy, undefined)) {
    patch.createdBy = FORMER_ADULT_UID;
    changed = true;
  }
  if (lines.length) patch.history = [...(patch.history ?? item.history ?? []), ...lines].slice(-HISTORY_MAX);
  return changed ? ({ ...row, ...patch } as T) : row;
}

/** The household's rows that change when `adult` leaves (each rewritten by withoutAdult). Pure. */
export function householdWithoutAdult<T extends { id: string }>(rows: readonly T[], adult: DepartingAdult): T[] {
  const out: T[] = [];
  for (const row of rows) {
    const next = withoutAdult(row, adult);
    if (next !== row) out.push(next);
  }
  return out;
}

/* ── H05 S3: the departed-adults record ──────────────────────────────────────
   A removal rewrites the rows the server reads, but an owner's device writes a
   household row WHOLE from its own copy (an offline edit, an Undo, an Ask sheet
   showing an old roster, a carry or merge of an older copy) and would put the
   adult back. So the removal first records the adult in
   users/{owner}/scopeMigrations/departed, as the erase record does for a child:
   every signed-in household write passes it (householdRowForWrite), a carry reads
   it in its transaction, and a reader holding it heals a row that names a departed
   adult again. The record stores hashed identifiers, not the ids: each uid and
   grant id is a one-way 53-bit key (departedKey), matched against the ids a row
   names. The keys are pseudonymous, not anonymous (anyone holding a uid can
   compute its key); entries go after DEPARTED_KEEP_DAYS. A co-parent who accepts a
   new grant is taken off the record again (their uid is live). */

export const DEPARTED_ADULTS_DOC = "departed";
/** Entries older than this are dropped at the next write (an offline device is back well before). */
export const DEPARTED_KEEP_DAYS = 180;

/** Departed key → when the adult left (ISO). */
export type DepartedAdults = Record<string, string>;

/** cyrb53: a small synchronous one-way hash (53 bits), so client and server key ids alike. */
function hash53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** The record's key for a uid (`u`) or a grant id (`g`). */
export const departedKey = (kind: "u" | "g", id: string): string => `${kind}${hash53(`${kind}:${id}`)}`;

/** The keys an adult leaves in the record. */
export function departedKeysOf(adult: DepartingAdult): string[] {
  return [
    ...adult.uids.filter((u) => !!u).map((u) => departedKey("u", u)),
    ...(adult.grantIds ?? []).filter((g) => !!g).map((g) => departedKey("g", g)),
  ];
}

/** Parse the stored record `{ adults: { key: iso }, at }`; anything else reads as empty. */
export function parseDeparted(data: unknown): DepartedAdults {
  const obj = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const raw = obj && obj.adults && typeof obj.adults === "object" && !Array.isArray(obj.adults) ? (obj.adults as Record<string, unknown>) : null;
  const out: DepartedAdults = {};
  if (!raw) return out;
  for (const [k, at] of Object.entries(raw)) if (k && typeof at === "string") out[k] = at;
  return out;
}

/** The record with `adult` added and entries older than DEPARTED_KEEP_DAYS dropped. Pure. */
export function addDeparted(stored: Readonly<DepartedAdults>, adult: DepartingAdult, nowIso: string): DepartedAdults {
  const floor = Date.parse(nowIso) - DEPARTED_KEEP_DAYS * 86_400_000;
  const out: DepartedAdults = {};
  for (const [k, at] of Object.entries(stored)) if (!(Date.parse(at) < floor)) out[k] = at;
  for (const k of departedKeysOf(adult)) out[k] = nowIso;
  return out;
}

/** The record without a uid that is live again (a co-parent who accepted a new grant). Pure. */
export function readmitDeparted(stored: Readonly<DepartedAdults>, uid: string): DepartedAdults {
  const key = departedKey("u", uid);
  if (!(key in stored)) return stored as DepartedAdults;
  const { [key]: _gone, ...rest } = stored;
  return rest;
}

/** Every uid and grant id a row names (any adult; the empty former-adult mark excluded). */
function adultsNamedIn(row: unknown): DepartingAdult {
  const uids = new Set<string>();
  const grantIds = new Set<string>();
  const add = (u: unknown) => { if (typeof u === "string" && u) uids.add(u); };
  const grant = (g: unknown) => { if (typeof g === "string" && g) grantIds.add(g); };
  if (isUsualWeek(row)) {
    for (const u of Object.keys(row.usual)) add(u);
    add(row.updatedBy);
  } else if (isPlanDate(row)) {
    add(row.holder?.uid);
    grant(row.holder?.grantId);
    add(row.request?.toUid);
    add(row.request?.fromUid);
    grant(row.request?.grantId);
    for (const l of row.history ?? []) { add(l?.by); add(l?.who); }
    add(row.createdBy);
  }
  return { uids: [...uids], grantIds: [...grantIds] };
}

/**
 * One row as a writer may store it once the record's adults are gone (withoutAdult for each
 * departed id the row names). The same object when it names none, so a heal never loops. Pure.
 */
export function withoutDeparted<T extends { id: string }>(row: T, record: Readonly<DepartedAdults> | undefined, opts: { today?: string; nowIso?: string } = {}): T {
  if (!row || typeof row !== "object" || !record || Object.keys(record).length === 0) return row;
  const named = adultsNamedIn(row);
  const gone: DepartingAdult = {
    uids: named.uids.filter((u) => departedKey("u", u) in record),
    grantIds: (named.grantIds ?? []).filter((g) => departedKey("g", g) in record),
  };
  if (gone.uids.length + (gone.grantIds?.length ?? 0) === 0) return row;
  return withoutAdult(row, gone, opts);
}

/* ── H05 S4 (B-GA-09): one child's export of the household plan ───────────── */

/** Every adult a row names other than `ownerUid` (uids and grant ids). */
function othersIn(row: unknown, ownerUid: string): DepartingAdult {
  const uids = new Set<string>();
  const grantIds = new Set<string>();
  const add = (u: unknown) => { if (typeof u === "string" && u && u !== ownerUid) uids.add(u); };
  if (isUsualWeek(row)) {
    for (const u of Object.keys(row.usual)) add(u);
    add(row.updatedBy);
  } else if (isPlanDate(row)) {
    add(row.holder?.uid);
    if (row.holder?.grantId && row.holder.uid !== ownerUid) grantIds.add(row.holder.grantId);
    add(row.request?.toUid);
    add(row.request?.fromUid);
    if (row.request?.grantId && row.request.toUid !== ownerUid) grantIds.add(row.request.grantId);
    for (const l of row.history ?? []) { add(l?.by); add(l?.who); }
    add(row.createdBy);
  }
  return { uids: [...uids], grantIds: [...grantIds] };
}

/**
 * One plan row as a child's export carries it: the owner's own entries as stored, every
 * other adult as their role only (no uid, email or grant id; a request's status as it was).
 * Another adult's own free text is left out: their usual-week line, and the note of a request
 * they sent. The date's own fields (title, time, source line, prep lines) stay as stored. Pure.
 */
export function exportPlanRow<T extends { id: string }>(row: T, ownerUid: string): T {
  const others = othersIn(row, ownerUid);
  if (isUsualWeek(row)) {
    if (others.uids.length === 0) return row;
    const usual: Record<string, string> = {};
    if (Object.prototype.hasOwnProperty.call(row.usual, ownerUid)) usual[ownerUid] = row.usual[ownerUid];
    return { ...row, usual, ...(row.updatedBy && row.updatedBy !== ownerUid ? { updatedBy: FORMER_ADULT_UID } : {}) } as T;
  }
  const out = withoutAdult(row, others, { keepStatus: true });
  const req = isPlanDate(row) ? row.request : null;
  if (req && req.fromUid !== ownerUid && req.note) {
    const r = (out as unknown as FamilyPlanDate).request;
    return { ...out, request: r ? { ...r, note: "" } : r } as T;
  }
  return out;
}

/**
 * The household plan in ONE child's export: the dates naming the child, the family's dates
 * (naming no child; they appear in every child's export), the usual week, and the child's old
 * per-child rows not yet carried (the household copy wins by id). Erased children are taken
 * off (`withoutErased`), siblings' own dates are left out, and every other adult is a role
 * only (exportPlanRow). Pure.
 */
export function householdExportForChild<T extends { id: string; childIds?: unknown }>(
  household: readonly T[],
  legacy: readonly T[],
  childId: string,
  ownerUid: string,
  withoutErasedRow: (row: T) => T | null = (r) => r,
): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  const take = (raw: T, fromLegacy: boolean) => {
    if (!raw || typeof raw.id !== "string" || seen.has(raw.id)) return;
    const row = withoutErasedRow(raw);
    if (!row) return;
    if (!isUsualWeek(row)) {
      const ids = Array.isArray(row.childIds) ? (row.childIds as unknown[]).filter((c): c is string => typeof c === "string") : [];
      if (!fromLegacy && ids.length > 0 && !ids.includes(childId)) return;
    }
    seen.add(raw.id);
    out.push(exportPlanRow(row, ownerUid));
  };
  for (const r of household) take(r, false);
  for (const r of legacy) take(r, true);
  return out;
}
