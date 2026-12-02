/**
 * H18 (Arbor 2.0 R2, CAP-Speech "Your turns, played back") — the parent's
 * turns, worked out ON THE PHONE from a 2-minute play clip.
 *
 * D7: the clip stays on the phone. This module reads the decoded samples and
 * keeps only times: where someone spoke, where there was a pause, and whose
 * voice it most likely was (the higher of the two voices in the clip is taken
 * as the child's: two clusters of pitch, split where they part). No words, no
 * sound quality, nothing about how the child talks — only turns and waits.
 * The coaching line is authored here from the parent's counts.
 *
 * PURE (samples in, notes out). care.test.ts drives it with synthetic tones.
 */
export type TurnWho = "parent" | "child" | "pause";
export interface Turn { who: TurnWho; startSec: number; endSec: number }
export interface TurnNotes {
  turns: Turn[];
  /** Times the parent paused (≥ WAIT_SEC) and the child then took a turn. */
  waits: number;
  /** The longest run of parent turns with no child turn between. */
  parentRun: number;
  parentTurns: number;
  childTurns: number;
  /** False when one voice only was heard (no split could be made). */
  twoVoices: boolean;
}

export const FRAME_SEC = 0.03;
export const MERGE_GAP_SEC = 0.35;
export const MIN_SEG_SEC = 0.2;
export const WAIT_SEC = 1.5;
export const PAUSE_SEC = 2;

function rms(x: Float32Array, a: number, b: number): number {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
}

/** A frame's fundamental frequency by autocorrelation (80–600 Hz), or 0 when unvoiced. */
export function framePitch(x: Float32Array, a: number, b: number, rate: number): number {
  const minLag = Math.floor(rate / 600), maxLag = Math.min(b - a - 1, Math.floor(rate / 80));
  let best = 0, bestLag = 0, energy = 0;
  for (let i = a; i < b; i++) energy += x[i] * x[i];
  if (energy <= 0) return 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let c = 0;
    for (let i = a; i + lag < b; i++) c += x[i] * x[i + lag];
    if (c > best) { best = c; bestLag = lag; }
  }
  return bestLag && best / energy > 0.3 ? rate / bestLag : 0;
}

const median = (v: number[]) => { if (!v.length) return 0; const s = [...v].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };

/** Speech segments (seconds) and each one's median pitch. */
export function segments(x: Float32Array, rate: number): Array<{ startSec: number; endSec: number; pitch: number }> {
  const n = Math.max(1, Math.floor(rate * FRAME_SEC));
  const frames: number[] = [];
  for (let a = 0; a + n <= x.length; a += n) frames.push(rms(x, a, a + n));
  if (!frames.length) return [];
  // The room's own noise: the quietest tenth of the clip.
  const sorted = [...frames].sort((p, q) => p - q);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const peak = sorted[sorted.length - 1];
  const thr = Math.max(0.01, floor * 3, peak * 0.08);
  // Voiced frames join the running segment unless the gap is long or the voice
  // changes (the pitch moves by more than a third): a new turn.
  const segs: Array<{ a: number; b: number; pitches: number[] }> = [];
  for (let i = 0; i < frames.length; i++) {
    if (frames[i] < thr) continue;
    const p = framePitch(x, i * n, i * n + n, rate);
    const last = segs[segs.length - 1];
    const lastPitch = last ? median(last.pitches.slice(-6)) : 0;
    const sameVoice = !p || !lastPitch || Math.abs(p - lastPitch) / lastPitch <= 0.35;
    if (last && (i - last.b) * FRAME_SEC <= MERGE_GAP_SEC && sameVoice) { last.b = i + 1; if (p) last.pitches.push(p); }
    else segs.push({ a: i, b: i + 1, pitches: p ? [p] : [] });
  }
  return segs
    .filter((s) => (s.b - s.a) * FRAME_SEC >= MIN_SEG_SEC)
    .map((s) => ({ startSec: round(s.a * FRAME_SEC), endSec: round(s.b * FRAME_SEC), pitch: median(s.pitches) }));
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Split the voices: two pitch clusters (1-D two-means); the higher is the child's. */
export function splitVoices(pitches: number[]): { cut: number | null } {
  const v = pitches.filter((p) => p > 0);
  if (v.length < 2) return { cut: null };
  let lo = Math.min(...v), hi = Math.max(...v);
  if (hi - lo < 50) return { cut: null };
  for (let k = 0; k < 12; k++) {
    const cut = (lo + hi) / 2;
    const a = v.filter((p) => p < cut), b = v.filter((p) => p >= cut);
    if (!a.length || !b.length) break;
    lo = a.reduce((s, p) => s + p, 0) / a.length;
    hi = b.reduce((s, p) => s + p, 0) / b.length;
  }
  return hi - lo >= 50 ? { cut: (lo + hi) / 2 } : { cut: null };
}

/** Average down to about 8 kHz so two minutes read in well under a second on a phone. */
export function downsample(x: Float32Array, rate: number, target = 8000): { x: Float32Array; rate: number } {
  const k = Math.floor(rate / target);
  if (k <= 1) return { x, rate };
  const out = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; out[i] = s / k; }
  return { x: out, rate: rate / k };
}

export function turnNotes(input: Float32Array, inputRate: number): TurnNotes {
  const { x, rate } = downsample(input, inputRate);
  const segs = segments(x, rate);
  const { cut } = splitVoices(segs.map((s) => s.pitch));
  const turns: Turn[] = [];
  let prevEnd: number | null = null;
  for (const s of segs) {
    if (prevEnd != null && s.startSec - prevEnd >= PAUSE_SEC) turns.push({ who: "pause", startSec: prevEnd, endSec: s.startSec });
    turns.push({ who: cut != null && s.pitch >= cut ? "child" : "parent", startSec: s.startSec, endSec: s.endSec });
    prevEnd = s.endSec;
  }
  const spoken = turns.filter((t) => t.who !== "pause");
  let waits = 0, run = 0, parentRun = 0;
  for (let i = 0; i < spoken.length; i++) {
    const t = spoken[i];
    if (t.who === "parent") { run++; parentRun = Math.max(parentRun, run); } else run = 0;
    const next = spoken[i + 1];
    if (t.who === "parent" && next?.who === "child" && next.startSec - t.endSec >= WAIT_SEC) waits++;
  }
  return {
    turns,
    waits,
    parentRun,
    parentTurns: spoken.filter((t) => t.who === "parent").length,
    childTurns: spoken.filter((t) => t.who === "child").length,
    twoVoices: cut != null,
  };
}

export type TryNextKey = "wait" | "fewer" | "keep" | "one";
/** The one change to try, from the parent's own counts (authored lines, never about the child). */
export function tryNextKey(n: Pick<TurnNotes, "waits" | "parentRun" | "parentTurns" | "childTurns" | "twoVoices">): TryNextKey {
  if (!n.twoVoices) return "one";
  if (n.parentRun >= 4 || n.parentTurns >= n.childTurns * 2 + 2) return "fewer";
  if (n.waits < Math.max(1, Math.floor(n.childTurns / 2))) return "wait";
  return "keep";
}
