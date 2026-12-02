/**
 * H18 (Arbor 2.0 R2, CAP-Speech "Your turns, played back") — the deterministic
 * floor under POST /api/speech/clip-coach.
 *
 * Guy Rubin, 2 Dec 2026: "Approve child_voice for the clip coach, ship it."
 * The parent's 2-minute play clip goes to the EU Vertex Gemini processor (no
 * training, retention 0) for ONE purpose: a transcript with speaker turns and
 * one coaching line about the PARENT's turns (docs/adr/0006-child-voice-clip-coach.md).
 *
 * The model is asked for two things only: the turns it heard (who, words,
 * times) and one line. Everything the parent reads as a number is worked out
 * HERE from the transcript, never judged by the model:
 *  - turns: speaker parent | child | other, the words (bracketed sound notes
 *    removed: the transcript holds words, never a description of how anyone
 *    spoke), times clamped to the clip, at most MAX_TURNS;
 *  - waits: the parent's turn ended, at least WAIT_SEC passed, the child spoke;
 *  - addedWords: the parent's turn right after the child's repeats every word
 *    the child said and adds one to three (an expansion: "train" → "long train");
 *  - questionRun: the longest run of the parent's questions in a row;
 *  - childWords: the distinct words in the child's turns (a count).
 * No score, level, norm or verdict exists in this payload.
 *
 * The coaching line fails CLOSED (describesChild) when it describes, grades or
 * compares the child; the route also runs the shared output screen on it and
 * the crisis screen on the transcript before anything is returned.
 *
 * D7: the audio is never stored. It lives in the request's memory for the one
 * model call and is dropped there; this module only ever sees the transcript.
 */

export const CLIP_MAX_SEC = 120;
/** A little slack over two minutes for the recorder's stop. */
export const CLIP_DURATION_SLACK_SEC = 2;
/** 2 minutes of Opus/AAC at up to ~160 kbit/s fits; anything larger is not a 2-minute clip. */
export const CLIP_MAX_BYTES = 3 * 1024 * 1024;
export const MAX_TURNS = 80;
export const TURN_TEXT_MAX = 300;
export const COACHING_LINE_MAX = 220;
export const WAIT_SEC = 1.5;

export type ClipSpeaker = "parent" | "child" | "other";
export const CLIP_SPEAKERS: readonly ClipSpeaker[] = ["parent", "child", "other"];

export interface ClipTurn { who: ClipSpeaker; text: string; startSec: number; endSec: number }

export interface ClipCounts {
  parentTurns: number;
  childTurns: number;
  waits: number;
  addedWords: number;
  questionRun: number;
  childWords: number;
}

export interface ClipCoachResult {
  turns: ClipTurn[];
  counts: ClipCounts;
  coachingLine: string;
}

/** Words of a turn, lower-cased, letters and digits only (Hebrew and Latin). */
export const clipWords = (text: string): string[] =>
  (text.toLocaleLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);

const isQuestion = (text: string) => /[?？؟]\s*["'”’]?\s*$/.test(text.trim());

const clampSec = (v: unknown, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.min(max, Math.max(0, n)) * 10) / 10;
};

/** Sound notes and stage directions ("[laughs]", "(unclear)") are not words anyone said. */
const cleanText = (text: string): string =>
  text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, " ").replace(/\s+/g, " ").trim().slice(0, TURN_TEXT_MAX);

/** The model's turns → the transcript the parent sees (pure). */
export function normalizeClipTurns(raw: unknown, durationSec: number): ClipTurn[] {
  const max = Math.min(CLIP_MAX_SEC + CLIP_DURATION_SLACK_SEC, Math.max(1, durationSec || CLIP_MAX_SEC));
  const list = Array.isArray(raw) ? raw : [];
  const out: ClipTurn[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const who = typeof t.speaker === "string" ? t.speaker.toLowerCase() : typeof t.who === "string" ? t.who.toLowerCase() : "";
    if (!CLIP_SPEAKERS.includes(who as ClipSpeaker)) continue;
    const text = typeof t.text === "string" ? cleanText(t.text) : "";
    if (!clipWords(text).length) continue;
    const start = clampSec(t.startSec, max);
    const end = clampSec(t.endSec, max);
    if (start === null || end === null) continue;
    out.push({ who: who as ClipSpeaker, text, startSec: start, endSec: Math.max(start, end) });
  }
  return out.sort((a, b) => a.startSec - b.startSec).slice(0, MAX_TURNS);
}

/** Counts from the transcript (pure; no model judgement). */
export function clipCounts(turns: readonly ClipTurn[]): ClipCounts {
  const spoken = turns.filter((t) => t.who !== "other");
  let waits = 0;
  let addedWords = 0;
  for (let i = 1; i < spoken.length; i++) {
    const prev = spoken[i - 1];
    const cur = spoken[i];
    if (prev.who === "parent" && cur.who === "child" && cur.startSec - prev.endSec >= WAIT_SEC) waits += 1;
    if (prev.who === "child" && cur.who === "parent") {
      const said = clipWords(prev.text);
      const reply = clipWords(cur.text);
      const extra = reply.length - said.length;
      if (said.length && extra >= 1 && extra <= 3 && said.every((w) => reply.includes(w))) addedWords += 1;
    }
  }
  let questionRun = 0;
  let run = 0;
  for (const t of turns) {
    if (t.who !== "parent") continue;
    run = isQuestion(t.text) ? run + 1 : 0;
    questionRun = Math.max(questionRun, run);
  }
  const childWords = new Set(turns.filter((t) => t.who === "child").flatMap((t) => clipWords(t.text)));
  return {
    parentTurns: turns.filter((t) => t.who === "parent").length,
    childTurns: turns.filter((t) => t.who === "child").length,
    waits,
    addedWords,
    questionRun,
    childWords: childWords.size,
  };
}

/**
 * The coaching line is about the parent's turns. A line that describes,
 * grades, compares or labels the child (their speech, sounds, clarity, words,
 * level, age, progress, behaviour, a condition or a professional's view) or
 * praises/judges anyone fails CLOSED: the route returns 422 and nothing is
 * shown. Deliberately broad; a false positive costs one line, never safety.
 */
const CHILD_DESCRIBING: readonly RegExp[] = [
  /\b(speech|speaks?|speaking|spoke|talker|pronounc\w*|articulat\w*|enunciat\w*|clarity|unclear|intelligib\w*|mumbl\w*|stutter\w*|stammer\w*|lisp\w*|babbl\w*|vocabular\w*|fluen\w*|grammar|sentences? (?:are|is|were))\b/i,
  /\b(delay\w*|behind|ahead|advanced|late talker|on track|off track|milestone\w*|age[- ]appropriate|for (?:his|her|their|a child'?s?) age|typical\w*|atypical|normal\w*|abnormal|(?:language|speech|talking|his|her|their) level|score\w*|percent\w*|grade\w*|rating|ranks?)\b/i,
  /\b(diagnos\w*|disorder\w*|condition|autis\w*|adhd|apraxia|dyspraxia|deficit\w*|impair\w*|disabilit\w*|therap\w*|clinic\w*|patholog\w*|specialist|doctor|evaluat\w*|assess\w*|screen(?:ing)?)\b/i,
  /\b(progress\w*|improv\w*|regress\w*|struggl\w*|difficult\w*|trouble|problem\w*|can(?:no|')t (?:say|talk|speak)|mistakes?|wrong(?:ly)?|correct(?:ly|ed|ion)?|good job|great job|well done|clever|smart|bright|gifted|impressive|excellent)\b/i,
  /(דיבור|מדבר(?:ת|ים)?\s+(?:טוב|יפה|ברור|לא)|הגי(?:י)?ה|היגוי|ברור(?:ה)?|לא ברור|מגמגמ|גמגום|שפתי|אוצר מילים|עיכוב|מעוכב|פיגור|מאחור|מתקדמ|רמה|ציון|אחוז|תקין|תקינ|נורמלי|אבחנ|אבחון|הפרע|אוטיז|הפרעת קשב|טיפול|קלינאי|קלינאית|מטפל|רופא|הערכה|התקדמות|שיפור|נסיג|קושי|קשיים|בעיה|בעיות|טעות|טעויות|נכון|לא נכון|כל הכבוד|חכמ|מוכשר|מצוינ|מעולה)/,
];

export const describesChild = (line: string): boolean => CHILD_DESCRIBING.some((re) => re.test(line));

/** The coaching line as the parent sees it (one sentence's worth, trimmed). */
export const normalizeCoachingLine = (raw: unknown): string =>
  typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, COACHING_LINE_MAX) : "";

/** Model output → the payload (pure). */
export function finalizeClipCoach(raw: unknown, durationSec: number): ClipCoachResult {
  const value = (raw && typeof raw === "object" ? raw : {}) as { clipTurns?: unknown; coachingLine?: unknown };
  const turns = normalizeClipTurns(value.clipTurns, durationSec);
  return { turns, counts: clipCounts(turns), coachingLine: normalizeCoachingLine(value.coachingLine) };
}

/** The clip as sent by the client: an audio data URL (MediaRecorder types carry `;codecs=…`). */
export function parseClipAudio(audio: unknown): { data: string; mimeType: string; bytes: number } | { error: "missing" | "type" | "size" } {
  const dataUrl: unknown = (audio as { dataUrl?: unknown } | null)?.dataUrl ?? audio;
  const m = typeof dataUrl === "string" ? /^data:([^;,]*)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/s.exec(dataUrl) : null;
  if (!m) return { error: "missing" };
  const mimeType = (m[1] || "").toLowerCase();
  if (!mimeType.startsWith("audio/")) return { error: "type" };
  const data = m[2].replace(/\s+/g, "");
  const bytes = Math.floor((data.length * 3) / 4);
  if (bytes > CLIP_MAX_BYTES) return { error: "size" };
  if (bytes < 64) return { error: "missing" };
  return { data, mimeType, bytes };
}

/** The declared length of the recording, in seconds (the client's timer). */
export function parseClipDuration(value: unknown): number | null {
  const n = typeof value === "number" ? value : NaN;
  if (!Number.isFinite(n) || n < 1 || n > CLIP_MAX_SEC + CLIP_DURATION_SLACK_SEC) return null;
  return Math.round(n);
}
