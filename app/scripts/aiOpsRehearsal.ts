/** B-AIOPS-01/03. Offline rehearsal inputs only. These helpers are not
 * imported by the service. Rates are synthetic integer USD millionths. */
import type { FamilyRouteTotals } from "../src/server/familyCostReport.js";

type AudioReceipt = { route: "realtime_audio"; billedMs?: number; observedMs?: number }
  | { route: "book_narration"; billedCharacters?: number };
type Rates = { audioMinute?: number; narrationThousand?: number };
const positive = (n: number | undefined): n is number => Number.isSafeInteger(n) && n! > 0;

export function syntheticCost(receipt: AudioReceipt, rates: Rates): Partial<FamilyRouteTotals> {
  const live = receipt.route === "realtime_audio";
  const units = live ? receipt.billedMs : receipt.billedCharacters;
  const price = live ? rates.audioMinute : rates.narrationThousand;
  const gap = { calls: 1, unpricedCalls: 1 };
  if (!positive(units) || !positive(price) || !positive(units * price)) return gap;
  const micros = Math.ceil(units * price / (live ? 60_000 : 1_000));
  return { calls: 1, pricedCalls: 1, estimatedCostUsd: micros / 1_000_000 };
}

/** One closed monitoring window for one named route. Thresholds are injected
 * by the fixture. A sparse or missing window cannot resolve an incident. */
export type WindowPolicy = {
  minSamples: number; max5xxBps: number; max504Bps: number; deadlineMs: number;
};
export type Outcome = { status: number; elapsedMs: number };
export function assessWindow(samples: readonly Outcome[], p: WindowPolicy) {
  if (![p.minSamples, p.max5xxBps, p.max504Bps, p.deadlineMs].every(positive) ||
      p.max5xxBps > 10_000 || p.max504Bps > 10_000) throw new Error("Invalid rehearsal thresholds");
  if (samples.length < p.minSamples || samples.some(x => !Number.isInteger(x.status) ||
      x.status < 100 || x.status > 599 || !Number.isFinite(x.elapsedMs) || x.elapsedMs < 0)) return null;
  const ordered = samples.map(s => s.elapsedMs).sort((a, b) => a - b);
  const p95Ms = ordered[Math.ceil(samples.length * 0.95) - 1];
  const serverErrors = samples.filter(s => s.status >= 500).length;
  const timeouts = samples.filter(s => s.status === 504).length;
  return {
    server5xx: serverErrors * 10_000 >= p.max5xxBps * samples.length,
    gateway504: timeouts * 10_000 >= p.max504Bps * samples.length,
    latency: p95Ms >= p.deadlineMs,
  };
}

export type Signals = NonNullable<ReturnType<typeof assessWindow>>;
export function transitions(previous: Signals, next: Signals | null) {
  if (!next) return [];
  const signals: (keyof Signals)[] = ["server5xx", "gateway504", "latency"];
  return signals.filter(signal => next[signal] !== previous[signal])
    .map(signal => ({ signal, state: next[signal] ? "firing" : "resolved" }));
}
