/** Deterministic validation of a mission pack (schema in ./missionPackSchema). Pure: no I/O, no
 *  clock, no network, no model. Takes untrusted JSON (a human draft or an offline AI draft) and the
 *  real registries, returns every problem found (never throws on bad input).
 *
 *  What it proves (spec §5 "checks" + §6 negative controls): unique ids; every room / activity /
 *  chapter / creation kind / cast / art key exists in shipped source; every `next` resolves; every
 *  stage is reachable and has an immediate safe exit; an authored ending exists; EN/HE parity, text
 *  limits, gender-free kid Hebrew (the shared kid-mode pattern), no score/pressure words; active age
 *  profiles within 5–8 and every 9+ profile held; no age-5 entry into a non-young room; the pack is
 *  never a runtime import and only an "approved" pack with human editorial, native-Hebrew and rights
 *  sign-offs may be releaseReady; a reading proof with the three reader modes (bedtime included)
 *  and a book whose true ending comes before any optional play. */
import { kidHebrewGendersChild } from "../../../../../lib/kidHebrewGenderFree";
import {
  ACTIVITY_STAGE_TYPES, DRAFTERS, TERMINAL, LIMITS, MISSION_PACK_SCHEMA, PACK_STATUSES, PROFILE_REVIEWS, REVIEW_KINDS, STAGE_TYPES,
  type MissionRegistries, type StageType,
} from "./missionPackSchema";

export type IssueCode =
  | "shape" | "schema" | "pack-id" | "status" | "runtime-exposure" | "release-not-approved" | "approval-incomplete" | "approval-stale" | "provenance" | "ai-signoff" | "date"
  | "dup-id" | "bad-id" | "en-missing" | "he-missing" | "text-length" | "he-gendered" | "he-not-hebrew" | "he-digit" | "pressure-word"
  | "unknown-room" | "unknown-cast" | "unknown-activity" | "activity-room" | "unknown-creation-kind" | "unknown-chapter" | "unknown-asset" | "minutes"
  | "stage-type" | "stage-room" | "dangling-edge" | "missing-exit" | "terminal-next" | "no-terminal" | "unreachable" | "no-finish" | "activity-missing" | "kind-missing"
  | "profile-ages" | "older-not-held" | "active-out-of-band" | "young-room" | "profile-review" | "seed"
  | "reading-missing" | "reading-mode-unknown" | "bedtime-missing" | "reading-mode-missing" | "book-ending-missing" | "play-before-ending" | "book-ref";

export interface Issue { code: IssueCode; path: string; message: string }
export interface ValidationResult { ok: boolean; errors: Issue[]; notes: string[] }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const strArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A sign-off or author that names a model, not a person: no AI can approve or publish. */
const AI_NAME = /\b(?:ai|gpt|chatgpt|gemini|claude|codex|grok|llm|model|bot|copilot|agent)\b/i;
/** Score / pressure / praise-as-grade words (EN), and the same set the mission copy test bans (HE). */
const PRESSURE_EN = /\b(?:score|points?|leaderboard|streak|rank(?:ed|ing)?|level up|hurry|time'?s up|you win|you lose|wrong answer)\b/i;
const PRESSURE_HE = /כל הכבוד|ניקוד|נקודות|שלב|ציון/;
/** The book beat ids that carry the true ending and the optional play hand-off. */
const BOOK_ENDING_ID = "ending";
const isOptionalPlayBeat = (id: string) => id === "optional-play" || id.startsWith("optional-play-");

export interface ValidateOptions {
  /** The pack's content hash (missionPackHash). Needed to verify an approved pack's sign-offs. */
  contentHash?: string;
}

export function validateMissionPack(input: unknown, reg: MissionRegistries, opts: ValidateOptions = {}): ValidationResult {
  const errors: Issue[] = [];
  const notes: string[] = [];
  const err = (code: IssueCode, path: string, message: string) => errors.push({ code, path, message });

  if (!isObj(input)) {
    err("shape", "$", "The pack must be a JSON object.");
    return { ok: false, errors, notes };
  }
  const pack = input;

  // ── Pack header: schema, status, runtime exposure, provenance, review ──────────────────────
  if (pack.schema !== MISSION_PACK_SCHEMA) err("schema", "schema", `Expected "${MISSION_PACK_SCHEMA}".`);
  if (!isStr(pack.packId) || !ID.test(pack.packId)) err("pack-id", "packId", "packId must be a kebab-case id.");
  if (!isStr(pack.date) || !ISO_DATE.test(pack.date)) err("date", "date", "date must be YYYY-MM-DD.");
  const status = pack.status;
  if (!isStr(status) || !(PACK_STATUSES as readonly string[]).includes(status)) err("status", "status", `status must be one of ${PACK_STATUSES.join(", ")}.`);
  if (pack.runtimeImport !== false) err("runtime-exposure", "runtimeImport", "runtimeImport must be false: the runtime reads a typed TS transcription, never the pack.");
  if (typeof pack.releaseReady !== "boolean") err("shape", "releaseReady", "releaseReady must be a boolean.");
  else if (pack.releaseReady && status !== "approved") err("release-not-approved", "releaseReady", `releaseReady is true but status is "${String(status)}": only an approved pack may be release-ready.`);

  checkProvenance(pack.provenance, status, err);
  const pending = checkReview(pack.review, status, opts.contentHash, err);
  if (status !== "approved") notes.push(`Status "${String(status)}": not release-ready. Pending sign-offs: ${pending.length ? pending.join(", ") : "none"}.`);

  // ── Missions ───────────────────────────────────────────────────────────────────────────────
  const missionIds = new Set<string>();
  if (!Array.isArray(pack.missions) || pack.missions.length === 0) err("shape", "missions", "missions must be a non-empty array.");
  else pack.missions.forEach((m, i) => checkMission(m, `missions[${i}]`, reg, missionIds, err, notes));

  // ── Held experiments (held by definition; ids must still be real) ───────────────────────────
  if (pack.heldExperiments !== undefined) {
    if (!Array.isArray(pack.heldExperiments)) err("shape", "heldExperiments", "heldExperiments must be an array.");
    else pack.heldExperiments.forEach((h, i) => {
      const at = `heldExperiments[${i}]`;
      if (!isObj(h)) return err("shape", at, "Each held experiment must be an object.");
      if (!strArr(h.reuse)) err("shape", `${at}.reuse`, "reuse must be a string array.");
      else h.reuse.forEach((a) => { if (!reg.activities.has(a)) err("unknown-activity", `${at}.reuse`, `Unknown activity "${a}".`); });
      if (h.confirmedKinds !== undefined) {
        if (!strArr(h.confirmedKinds)) err("shape", `${at}.confirmedKinds`, "confirmedKinds must be a string array.");
        else h.confirmedKinds.forEach((k) => { if (!reg.creationKinds.has(k)) err("unknown-creation-kind", `${at}.confirmedKinds`, `Unknown creation kind "${k}".`); });
      }
    });
  }

  // ── Reading proof (the book journey) ────────────────────────────────────────────────────────
  checkReadingProof(pack.readingProof, reg, missionIds, err);

  return { ok: errors.length === 0, errors, notes };
}

type Err = (code: IssueCode, path: string, message: string) => void;

function checkProvenance(p: unknown, status: unknown, err: Err, at = "provenance"): void {
  const needed = status === "in-review" || status === "approved";
  if (p === undefined) {
    if (needed) err("provenance", at, `A pack ${String(status)} needs provenance (drafter, author, date).`);
    return;
  }
  if (!isObj(p)) return err("provenance", at, "provenance must be an object.");
  if (!isStr(p.drafter) || !(DRAFTERS as readonly string[]).includes(p.drafter)) err("provenance", `${at}.drafter`, `drafter must be one of ${DRAFTERS.join(", ")}.`);
  if (!isStr(p.author) || !p.author.trim()) err("provenance", `${at}.author`, "author names the accountable human author/editor.");
  else if (AI_NAME.test(p.author)) err("ai-signoff", `${at}.author`, "The accountable author must be a person or role, not a model.");
  if (!isStr(p.date) || !ISO_DATE.test(p.date)) err("date", `${at}.date`, "provenance.date must be YYYY-MM-DD.");
  if (isStr(p.drafter) && p.drafter !== "human" && (!isStr(p.tool) || !p.tool.trim())) err("provenance", `${at}.tool`, "An AI draft records the offline tool/model that drafted it.");
}

/** Returns the review kinds still missing. Approved needs all of them, signed by people. */
function checkReview(r: unknown, status: unknown, contentHash: string | undefined, err: Err): string[] {
  const pending: string[] = [];
  if (r !== undefined && !isObj(r)) { err("approval-incomplete", "review", "review must be an object."); return [...REVIEW_KINDS]; }
  for (const kind of REVIEW_KINDS) {
    const s = isObj(r) ? r[kind] : undefined;
    if (s === undefined || s === null) { pending.push(kind); continue; }
    const at = `review.${kind}`;
    if (!isObj(s) || !isStr(s.by) || !s.by.trim()) { err("approval-incomplete", at, "A sign-off needs `by` (a person or role) and `date`."); pending.push(kind); continue; }
    if (AI_NAME.test(s.by)) { err("ai-signoff", `${at}.by`, `"${s.by}" is not a human reviewer: no AI can approve or publish.`); pending.push(kind); continue; }
    if (!isStr(s.date) || !ISO_DATE.test(s.date)) { err("date", `${at}.date`, "Sign-off date must be YYYY-MM-DD."); pending.push(kind); continue; }
    if (status === "approved") {
      if (!contentHash) { err("approval-incomplete", `${at}.packHash`, "Cannot verify the sign-off without the pack's content hash."); pending.push(kind); }
      else if (s.packHash !== contentHash) { err("approval-stale", `${at}.packHash`, `Signed ${String(s.packHash)}, but the pack now hashes to ${contentHash}: the content changed after review.`); pending.push(kind); }
    }
  }
  if (status === "approved" && pending.length) err("approval-incomplete", "review", `An approved pack needs every sign-off; missing: ${pending.join(", ")}.`);
  return pending;
}

function checkBilingual(v: unknown, at: string, max: number, err: Err): void {
  if (!isObj(v)) return err("en-missing", at, "Needs { en, he }.");
  if (!isStr(v.en) || !v.en.trim()) err("en-missing", `${at}.en`, "English line is missing.");
  else {
    if (v.en.length > max) err("text-length", `${at}.en`, `English line is ${v.en.length} chars (max ${max}).`);
    if (PRESSURE_EN.test(v.en)) err("pressure-word", `${at}.en`, `Score/pressure word in "${v.en}".`);
  }
  if (!isStr(v.he) || !v.he.trim()) return err("he-missing", `${at}.he`, "Hebrew line is missing.");
  checkHebrew(v.he, `${at}.he`, max, err);
}

function checkHebrew(he: string, at: string, max: number, err: Err): void {
  if (!/[א-ת]/.test(he)) err("he-not-hebrew", at, `"${he}" has no Hebrew letters.`);
  if (he.length > max) err("text-length", at, `Hebrew line is ${he.length} chars (max ${max}).`);
  if (/\d/.test(he)) err("he-digit", at, "Kid Hebrew lines carry no digits.");
  if (kidHebrewGendersChild(he)) err("he-gendered", at, `"${he}" addresses the child in a gendered singular form; use plural/we (שלנו, נבחר, ננסה).`);
  if (PRESSURE_HE.test(he)) err("pressure-word", at, `Score/pressure word in "${he}".`);
}

function checkAssets(v: unknown, at: string, reg: MissionRegistries, err: Err): void {
  if (v === undefined) return;
  if (!strArr(v)) return err("shape", at, "assets must be a string array of art keys.");
  for (const key of v) if (!reg.assets.has(key)) err("unknown-asset", at, `"${key}" is not a cleared Studio 3 art key (lib/studio3Art). New art is an ASSET REQUEST, not a pack edit.`);
}

function checkAges(ages: unknown, held: boolean, at: string, rooms: readonly string[], reg: MissionRegistries, err: Err): void {
  if (!Array.isArray(ages) || ages.length === 0 || !ages.every((a) => Number.isInteger(a) && a >= 3 && a <= 12)) {
    return err("profile-ages", `${at}.ages`, "ages must be a non-empty list of whole years.");
  }
  if (held) return;
  const older = ages.filter((a) => a > LIMITS.activeMaxAge);
  if (older.length) err("older-not-held", `${at}.ages`, `Active profile includes age ${older.join(", ")}: anything 9+ must be "held-age-review".`);
  const young = ages.filter((a) => a < LIMITS.activeMinAge);
  if (young.length) err("active-out-of-band", `${at}.ages`, `Active profile includes age ${young.join(", ")}: active content is 5–8.`);
  if (ages.some((a) => a < 6)) {
    const closed = rooms.filter((r) => reg.rooms.has(r) && !reg.youngRooms.has(r));
    if (closed.length) err("young-room", `${at}.ages`, `Age 5 offered in ${closed.join(", ")}, which the young-room rule closes (open: ${[...reg.youngRooms].join(", ")}).`);
  }
}

function checkMission(m: unknown, at: string, reg: MissionRegistries, missionIds: Set<string>, err: Err, notes: string[]): void {
  if (!isObj(m)) return err("shape", at, "Each mission must be an object.");
  const id = m.id;
  if (!isStr(id) || !ID.test(id)) err("bad-id", `${at}.id`, "Mission id must be kebab-case.");
  else if (missionIds.has(id)) err("dup-id", `${at}.id`, `Duplicate mission id "${id}".`);
  else missionIds.add(id);
  checkBilingual(m.title, `${at}.title`, LIMITS.titleChars, err);
  // A mission's own provenance is optional (the pack's covers it), but checked when present.
  if (m.provenance !== undefined) checkProvenance(m.provenance, undefined, err, `${at}.provenance`);

  const tm = m.targetMinutes;
  if (!Array.isArray(tm) || tm.length !== 2 || !tm.every((n) => typeof n === "number" && n >= 1) || tm[0] > tm[1] || tm[1] > LIMITS.maxMinutes) {
    err("minutes", `${at}.targetMinutes`, `targetMinutes must be [min, max] within 1–${LIMITS.maxMinutes}.`);
  }

  const rooms = strArr(m.rooms) ? m.rooms : [];
  if (!strArr(m.rooms) || rooms.length === 0) err("shape", `${at}.rooms`, "rooms must be a non-empty string array.");
  for (const r of rooms) if (!reg.rooms.has(r)) err("unknown-room", `${at}.rooms`, `Unknown room "${r}".`);
  if (!strArr(m.cast)) err("shape", `${at}.cast`, "cast must be a string array.");
  else for (const c of m.cast) if (!reg.cast.has(c)) err("unknown-cast", `${at}.cast`, `"${c}" is not an approved Studio 3 cast member.`);

  const activities = strArr(m.existingActivities) ? m.existingActivities : [];
  if (!strArr(m.existingActivities)) err("shape", `${at}.existingActivities`, "existingActivities must be a string array.");
  for (const a of activities) {
    if (!reg.activities.has(a)) err("unknown-activity", `${at}.existingActivities`, `Unknown catalogue activity "${a}".`);
    else { const home = reg.activities.get(a); if (home && !rooms.includes(home)) err("activity-room", `${at}.existingActivities`, `"${a}" lives in the ${home} room, not in this mission's rooms (${rooms.join(", ")}).`); }
  }
  const kinds = strArr(m.existingCreationKinds) ? m.existingCreationKinds : [];
  if (!strArr(m.existingCreationKinds)) err("shape", `${at}.existingCreationKinds`, "existingCreationKinds must be a string array.");
  for (const k of kinds) if (!reg.creationKinds.has(k)) err("unknown-creation-kind", `${at}.existingCreationKinds`, `Unknown creation kind "${k}".`);
  checkAssets(m.assets, `${at}.assets`, reg, err);

  // Stages: ids, types, rooms, edges, exits, reachability, an authored ending.
  if (!Array.isArray(m.stages) || m.stages.length === 0) return err("shape", `${at}.stages`, "stages must be a non-empty array.");
  const stages = m.stages.filter(isObj);
  if (stages.length !== m.stages.length) err("shape", `${at}.stages`, "Every stage must be an object.");
  const byId = new Map<string, Obj>();
  stages.forEach((s, i) => {
    const sAt = `${at}.stages[${i}]`;
    if (!isStr(s.id) || !ID.test(s.id)) return err("bad-id", `${sAt}.id`, "Stage id must be kebab-case.");
    if (byId.has(s.id)) err("dup-id", `${sAt}.id`, `Duplicate stage id "${s.id}".`);
    byId.set(s.id, s);
  });
  const terminals = new Set(stages.filter((s) => s.type === TERMINAL && isStr(s.id)).map((s) => s.id as string));
  if (terminals.size === 0) err("no-terminal", `${at}.stages`, "No terminal (safe exit) stage.");
  stages.forEach((s, i) => {
    const sAt = `${at}.stages[${i}]${isStr(s.id) ? ` (${s.id})` : ""}`;
    const type = s.type as StageType;
    if (!isStr(s.type) || !(STAGE_TYPES as readonly string[]).includes(s.type)) err("stage-type", `${sAt}.type`, `Unknown stage type "${String(s.type)}".`);
    if (!isStr(s.room) || !rooms.includes(s.room)) err("stage-room", `${sAt}.room`, `Stage room "${String(s.room)}" is not one of the mission's rooms.`);
    if (!strArr(s.next)) { err("shape", `${sAt}.next`, "next must be a string array."); return; }
    for (const n of s.next) if (!byId.has(n)) err("dangling-edge", `${sAt}.next`, `"${n}" is not a stage of this mission.`);
    if (type === TERMINAL) { if (s.next.length) err("terminal-next", `${sAt}.next`, "A terminal stage goes nowhere."); }
    else if (!s.next.some((n) => terminals.has(n))) err("missing-exit", `${sAt}.next`, "No immediate safe exit: every stage must offer a terminal stage in `next`.");
    if (ACTIVITY_STAGE_TYPES.includes(type) && !isStr(s.activityId)) err("activity-missing", `${sAt}.activityId`, "This stage type launches an existing activity: name its activityId.");
    if (s.activityId !== undefined) {
      if (!isStr(s.activityId) || !reg.activities.has(s.activityId)) err("unknown-activity", `${sAt}.activityId`, `Unknown catalogue activity "${String(s.activityId)}".`);
      else {
        if (!activities.includes(s.activityId)) err("unknown-activity", `${sAt}.activityId`, `"${s.activityId}" is not listed in the mission's existingActivities.`);
        const home = reg.activities.get(s.activityId);
        if (home && isStr(s.room) && home !== s.room) err("activity-room", `${sAt}.activityId`, `"${s.activityId}" lives in the ${home} room, not ${s.room}.`);
      }
    }
    if (isStr(s.type) && s.type.startsWith("confirmed-creation") && !isStr(s.kind)) err("kind-missing", `${sAt}.kind`, "A creation projection names its creation kind.");
    if (s.kind !== undefined && (!isStr(s.kind) || !reg.creationKinds.has(s.kind) || !kinds.includes(s.kind))) err("unknown-creation-kind", `${sAt}.kind`, `Creation kind "${String(s.kind)}" is not a known kind listed in existingCreationKinds.`);
    if (s.copy !== undefined) checkBilingual(s.copy, `${sAt}.copy`, LIMITS.stageCopyChars, err);
    checkAssets(s.assets, `${sAt}.assets`, reg, err);
  });
  const first = stages[0];
  if (isStr(first?.id)) {
    const seen = new Set<string>([first.id]);
    const queue = [first.id];
    while (queue.length) {
      const cur = byId.get(queue.shift()!);
      for (const n of strArr(cur?.next) ? cur.next : []) if (byId.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
    }
    for (const sid of byId.keys()) if (!seen.has(sid)) err("unreachable", `${at}.stages`, `Stage "${sid}" cannot be reached from "${first.id}".`);
    if (![...seen].some((sid) => byId.get(sid)?.type === "authored-finish")) err("no-finish", `${at}.stages`, "No authored-finish stage is reachable: a mission needs a real ending.");
  }

  // Profiles: ids, review, ages (5–8 active, 9+ held, young-room rule), racer chapter/seed.
  if (!Array.isArray(m.profiles) || m.profiles.length === 0) return err("shape", `${at}.profiles`, "profiles must be a non-empty array.");
  const profileIds = new Set<string>();
  let active = 0;
  m.profiles.forEach((p, i) => {
    const pAt = `${at}.profiles[${i}]`;
    if (!isObj(p)) return err("shape", pAt, "Each profile must be an object.");
    if (!isStr(p.id) || !ID.test(p.id)) err("bad-id", `${pAt}.id`, "Profile id must be kebab-case.");
    else if (profileIds.has(p.id)) err("dup-id", `${pAt}.id`, `Duplicate profile id "${p.id}".`);
    else profileIds.add(p.id);
    if (!isStr(p.review) || !(PROFILE_REVIEWS as readonly string[]).includes(p.review)) err("profile-review", `${pAt}.review`, `review must be one of ${PROFILE_REVIEWS.join(", ")}.`);
    const held = p.review === "held-age-review";
    if (!held) active++;
    checkAges(p.ages, held, pAt, rooms, reg, err);
    if (p.chapter !== undefined && (!isStr(p.chapter) || !reg.chapters.has(p.chapter))) err("unknown-chapter", `${pAt}.chapter`, `Unknown Wind-up Racer chapter "${String(p.chapter)}".`);
    if (p.seed !== undefined && (!Number.isInteger(p.seed) || (p.seed as number) < 0)) err("seed", `${pAt}.seed`, "seed must be a whole number ≥ 0.");
  });
  if (active === 0 && isStr(id)) notes.push(`Mission "${id}" has no active profile (all held): nothing to offer yet.`);
}

function checkReadingProof(rp: unknown, reg: MissionRegistries, missionIds: ReadonlySet<string>, err: Err): void {
  if (!isObj(rp)) return err("reading-missing", "readingProof", "The pack carries no reading proof: the book journey (existing reader + book→play) is required.");
  const ex = rp.existingReaderProof;
  if (!isObj(ex) || !strArr(ex.modes)) err("reading-missing", "readingProof.existingReaderProof", "existingReaderProof.modes is required.");
  else {
    for (const mode of ex.modes) if (!reg.readModes.has(mode)) err("reading-mode-unknown", "readingProof.existingReaderProof.modes", `Unknown reader mode "${mode}".`);
    if (!ex.modes.includes("bedtime")) err("bedtime-missing", "readingProof.existingReaderProof.modes", "Bedtime mode is missing: every reading proof covers the quiet Goodnight ending.");
    for (const mode of reg.readModes) if (mode !== "bedtime" && !ex.modes.includes(mode)) err("reading-mode-missing", "readingProof.existingReaderProof.modes", `Reader mode "${mode}" is missing.`);
  }
  const book = rp.originalBookToPlayProof;
  if (book === undefined) return;
  const at = "readingProof.originalBookToPlayProof";
  if (!isObj(book)) return err("shape", at, "originalBookToPlayProof must be an object.");
  checkBilingual(book.workingTitle, `${at}.workingTitle`, LIMITS.titleChars, err);
  if (book.relatedMission !== undefined && (!isStr(book.relatedMission) || !missionIds.has(book.relatedMission))) err("book-ref", `${at}.relatedMission`, `"${String(book.relatedMission)}" is not a mission in this pack.`);
  if (!isStr(book.room) || !reg.rooms.has(book.room)) err("unknown-room", `${at}.room`, `Unknown room "${String(book.room)}".`);
  if (book.targetActivity !== undefined && (!isStr(book.targetActivity) || !reg.activities.has(book.targetActivity))) err("unknown-activity", `${at}.targetActivity`, `Unknown catalogue activity "${String(book.targetActivity)}".`);
  if (!Array.isArray(book.beats) || book.beats.length === 0) return err("shape", `${at}.beats`, "beats must be a non-empty array.");
  const beatIds = new Set<string>();
  let endingAt = -1;
  book.beats.forEach((b, i) => {
    const bAt = `${at}.beats[${i}]`;
    if (!isObj(b)) return err("shape", bAt, "Each beat must be an object.");
    if (!isStr(b.id) || !ID.test(b.id)) return err("bad-id", `${bAt}.id`, "Beat id must be kebab-case.");
    if (beatIds.has(b.id)) err("dup-id", `${bAt}.id`, `Duplicate beat id "${b.id}".`);
    beatIds.add(b.id);
    checkBilingual({ en: b.en, he: b.he }, bAt, LIMITS.bookBeatChars, err);
    if (b.id === BOOK_ENDING_ID) endingAt = i;
    else if (isOptionalPlayBeat(b.id) && endingAt < 0) err("play-before-ending", bAt, "Optional play comes before the book's true ending: the story ends first, then play is offered (never at bedtime).");
  });
  if (endingAt < 0) err("book-ending-missing", `${at}.beats`, `No "${BOOK_ENDING_ID}" beat: a book needs a genuine END before anything else.`);
  if (!Array.isArray(book.profiles)) return err("shape", `${at}.profiles`, "profiles must be an array.");
  const bookRooms = isStr(book.room) ? [book.room] : [];
  book.profiles.forEach((p, i) => {
    const pAt = `${at}.profiles[${i}]`;
    if (!isObj(p)) return err("shape", pAt, "Each profile must be an object.");
    if (p.status !== "candidate-review" && p.status !== "held-age-review") err("profile-review", `${pAt}.status`, 'status must be "candidate-review" or "held-age-review".');
    checkAges(p.ages, p.status === "held-age-review", pAt, bookRooms, reg, err);
  });
}

/** Human-readable report lines (used by the CLI). */
export function formatValidation(label: string, r: ValidationResult): string {
  const lines = [`${r.ok ? "PASS" : "FAIL"}  ${label}  (${r.errors.length} error${r.errors.length === 1 ? "" : "s"})`];
  for (const e of r.errors) lines.push(`  ✗ [${e.code}] ${e.path}: ${e.message}`);
  for (const n of r.notes) lines.push(`  · ${n}`);
  return lines.join("\n");
}
