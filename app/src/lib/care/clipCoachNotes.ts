/**
 * H18 (CAP-Speech "Your turns, played back") — the clip coach's notes on the
 * phone, from Arbor's transcript (POST /api/speech/clip-coach, Guy's 2 Dec
 * 2026 child_voice approval, clip coach only) or from the on-device turn
 * analysis (lib/care/turnAnalysis, the offline fallback).
 *
 * PURE. Counts only: nothing here grades the child. "New words" are the
 * child's words in this clip that no earlier KEPT clip held — a count, never
 * a list judged against a norm.
 */
import { WAIT_SEC, type Turn } from "./turnAnalysis";

export type ClipLineWho = "parent" | "child" | "other";
/** One line of the transcript: who spoke, the words heard, when. */
export interface ClipLine { who: ClipLineWho; text: string; startSec: number; endSec: number }
/** The server's counts (server/clipCoach.ts clipCounts). */
export interface ClipServerCounts { parentTurns: number; childTurns: number; waits: number; addedWords: number; questionRun: number; childWords: number }
export interface ClipCoachResponse { turns: ClipLine[]; counts: ClipServerCounts; coachingLine: string; durationSec: number; promptVersion?: string }

/** Words of a line (the server's clipWords, mirrored). */
export const lineWords = (text: string): string[] =>
  (text.toLocaleLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);

/** The turn bar from the transcript: parent and child turns, and the waits between (≥ WAIT_SEC). */
export function barTurns(lines: readonly ClipLine[]): Turn[] {
  const spoken = lines.filter((l) => l.who !== "other").sort((a, b) => a.startSec - b.startSec);
  const out: Turn[] = [];
  spoken.forEach((l, i) => {
    const prev = spoken[i - 1];
    if (prev && l.startSec - prev.endSec >= WAIT_SEC) out.push({ who: "pause", startSec: prev.endSec, endSec: l.startSec });
    out.push({ who: l.who as "parent" | "child", startSec: l.startSec, endSec: Math.max(l.endSec, l.startSec + 0.2) });
  });
  return out;
}

/** The longest run of the parent's turns with no child turn between. */
export function parentRunOf(lines: readonly ClipLine[]): number {
  let best = 0;
  let run = 0;
  for (const l of lines) {
    if (l.who === "parent") { run += 1; best = Math.max(best, run); } else if (l.who === "child") run = 0;
  }
  return best;
}

/** The child's words in this clip that no earlier kept clip held (a count). */
export function newChildWords(lines: readonly ClipLine[], earlier: readonly (readonly ClipLine[])[]): number {
  const seen = new Set(earlier.flatMap((t) => t.filter((l) => l.who === "child").flatMap((l) => lineWords(l.text))));
  return new Set(lines.filter((l) => l.who === "child").flatMap((l) => lineWords(l.text)).filter((w) => !seen.has(w))).size;
}

/** A response is usable only when it has a transcript, a line and counts (defensive client read). */
export function isClipCoachResponse(value: unknown): value is ClipCoachResponse {
  const v = value as Partial<ClipCoachResponse> | null;
  return !!v && Array.isArray(v.turns) && typeof v.coachingLine === "string" && !!v.coachingLine.trim()
    && !!v.counts && typeof v.counts.waits === "number";
}
