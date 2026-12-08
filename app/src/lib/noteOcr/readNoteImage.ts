/**
 * H05 (ADR 0008): read a school note's photo or screenshot as text ON THIS
 * DEVICE. Nothing is uploaded: tesseract.js runs in a dedicated Web Worker
 * loaded from Arbor's own /assets/ocr/<version>/ (workerPath, corePath and
 * langPath are set explicitly; the library's defaults are a CDN), with no
 * blob worker, no IndexedDB language cache and no logging. The engine module
 * is imported only when a parent picks a photo, and the worker is terminated
 * before the text is returned (success, failure, timeout or cancel). The image
 * lives only in a canvas that is zeroed when the read ends.
 *
 * The worker is created with no language, and the language data is then loaded
 * with worker.reinitialize: tesseract.js never settles createWorker() when a
 * language file fails to load, which would leave a worker (and its WASM heap)
 * running with no handle to end it. With the handle in hand first, every
 * worker is ended, whatever happens to the download.
 *
 * Getting the engine ready downloads its files (about 7.5 MB on the first
 * read, never precached), so it has its own limit, a STALL limit: it restarts
 * whenever the engine reports loading progress, so a slow but moving download
 * finishes (a fixed wall-clock limit would fail a slow link on every retry,
 * since an aborted download is not cached). A load that stalls, or a lost
 * connection, is "network", told apart from a picture the engine could not read. A file the server answers
 * with an error (missing, or an old version after an upgrade) is "failed", not
 * "network": the parent's connection is fine. Offline at the start is
 * "network" at once. The caller can cancel with an AbortSignal.
 *
 * The result is text for the parent to check and edit in the existing
 * textarea; the unchanged /api/family-plan/extract reads it only when they tap
 * Read. Outcomes are counts-only for analytics: ok · empty · failed · network · cancelled.
 */
import { OCR_ASSET_BASE } from "./manifest";
import { clearCanvas, decodeNoteImage, NoteDecodeError, type DecodeFailure } from "./decode";
import { ocrLangsFor, type OcrLangs } from "./language";
import { normaliseNoteText } from "./normalise";

export type NoteReadOutcome = "ok" | "empty" | "failed" | "network" | "cancelled";
export interface NoteReadResult {
  outcome: NoteReadOutcome;
  text: string;
  truncated: boolean;
  langs: OcrLangs;
  reason?: DecodeFailure | "engine" | "timeout" | "offline" | "load-timeout" | "load-network" | "load-failed" | "cancelled";
}

/**
 * The worker options: same-origin files only, nothing kept on the device.
 * `onProgress` is told only THAT the engine reported progress (it restarts the
 * load's stall limit); the engine's messages are never read or logged.
 */
export function workerOptions(origin: string = typeof location !== "undefined" ? location.origin : "", onProgress?: () => void) {
  const base = `${origin}${OCR_ASSET_BASE}`;
  return {
    workerPath: `${base}worker.min.js`,
    // A directory: the worker picks relaxed-SIMD, SIMD or plain LSTM core itself.
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    cacheMethod: "none",
    gzip: true,
    logger: () => { onProgress?.(); },
    errorHandler: () => {},
  };
}

type Recognised = { data: { text: string; confidence: number } };
export interface OcrWorker {
  recognize(image: HTMLCanvasElement): Promise<Recognised>;
  reinitialize(langs: string, oem?: number): Promise<unknown>;
  terminate(): Promise<unknown>;
}
export interface ReadDeps {
  /** Starts the engine with no language loaded; languages come through reinitialize. */
  createWorker: (oem: number, options: ReturnType<typeof workerOptions>) => Promise<OcrWorker>;
  decode: (file: File) => Promise<HTMLCanvasElement>;
  /** Limit for each recognition pass. */
  timeoutMs: number;
  /**
   * Stall limit for getting the engine and its language data ready: a load
   * fails as "network" only after this long with no progress from the engine.
   * The core (3.9 MB) reports no progress while it downloads, so this is also
   * its whole limit: 90 s is about 350 kbit/s sustained.
   */
  loadStallMs: number;
  /** false when the device says it is offline. */
  online: () => boolean;
  signal?: AbortSignal;
}

const LSTM_ONLY = 1;
const defaultDeps = (): ReadDeps => ({
  createWorker: async (oem, options) => {
    const mod = await import("tesseract.js");
    const createWorker = (mod as unknown as { createWorker?: typeof mod.createWorker }).createWorker ?? (mod as unknown as { default: typeof mod }).default.createWorker;
    return (await createWorker([], oem, options)) as unknown as OcrWorker;
  },
  decode: (file) => decodeNoteImage(file),
  timeoutMs: 60_000,
  loadStallMs: 90_000,
  online: () => (typeof navigator === "undefined" || navigator.onLine !== false),
});

class Stop extends Error {
  constructor(readonly reason: "timeout" | "load-timeout" | "cancelled") { super(reason); }
}
/** A language-data load that the engine reported as failed. */
class LoadError extends Error {
  constructor(readonly reason: "load-network" | "load-failed") { super(reason); }
}
/**
 * tesseract.js rejects a failed language load with a string. A server answer
 * ("... Response code: 404") is a missing or stale file; a fetch that never got
 * an answer (Chromium "Failed to fetch", Firefox "NetworkError when attempting
 * to fetch resource", Safari "Load failed") is the connection.
 */
export function loadFailureReason(error: unknown): "load-network" | "load-failed" {
  const message = String(error instanceof Error ? error.message : error);
  if (/Response code:\s*\d+/i.test(message)) return "load-failed";
  return /Failed to fetch|NetworkError|Load failed|network connection was lost/i.test(message) ? "load-network" : "load-failed";
}

export async function readNoteImage(file: File, uiLang: "en" | "he", deps: Partial<ReadDeps> = {}): Promise<NoteReadResult> {
  const d = { ...defaultDeps(), ...deps };
  const langs: OcrLangs = ocrLangsFor(uiLang);
  if (d.signal?.aborted) return { outcome: "cancelled", text: "", truncated: false, langs, reason: "cancelled" };
  if (!d.online()) return { outcome: "network", text: "", truncated: false, langs, reason: "offline" };

  let canvas: HTMLCanvasElement | null = null;
  let worker: OcrWorker | null = null;
  let finished = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let onAbort: (() => void) | undefined;
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => reject(new Stop("cancelled"));
    d.signal?.addEventListener("abort", onAbort, { once: true });
  });
  cancelled.catch(() => undefined);
  /** One step under its own limit, and under the caller's cancel. */
  const step = <T,>(p: Promise<T>, ms: number, reason: "timeout") => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Stop(reason)), ms); timers.add(timer); });
    return Promise.race([p, limit, cancelled]).finally(() => { clearTimeout(timer); if (timer) timers.delete(timer); });
  };
  /** Restarts the running load's stall limit; set while a load step runs. */
  let progressed: (() => void) | undefined;
  /** One loading step under the stall limit (restarted on the engine's progress), and under the caller's cancel. */
  const loadStep = <T,>(p: Promise<T>) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => {
      const arm = () => {
        if (timer) { clearTimeout(timer); timers.delete(timer); }
        timer = setTimeout(() => reject(new Stop("load-timeout")), d.loadStallMs);
        timers.add(timer);
      };
      arm();
      progressed = arm;
    });
    return Promise.race([p, limit, cancelled]).finally(() => { progressed = undefined; clearTimeout(timer); if (timer) timers.delete(timer); });
  };
  // A canvas or worker that arrives after the read has ended is zeroed / ended when it does.
  const end = (w: OcrWorker | null) => { if (w) void w.terminate().catch(() => undefined); };
  /** Load language data into the worker, under the stall limit. */
  const load = (w: OcrWorker, l: OcrLangs) =>
    loadStep(w.reinitialize(l, LSTM_ONLY).catch((error: unknown) => { throw new LoadError(loadFailureReason(error)); }));

  try {
    const decoding = d.decode(file);
    decoding.then((c) => { canvas = c; if (finished) clearCanvas(c); }, () => undefined);
    const image = await step(decoding, d.timeoutMs, "timeout");
    const creating = d.createWorker(LSTM_ONLY, workerOptions(undefined, () => progressed?.()));
    creating.then((w) => { worker = w; if (finished) end(w); }, () => undefined);
    const w = await loadStep(creating);
    await load(w, langs);
    const page = (await step(w.recognize(image), d.timeoutMs, "timeout")).data;
    const { text, truncated } = normaliseNoteText(page.text, uiLang);
    return { outcome: text.trim() ? "ok" : "empty", text, truncated, langs };
  } catch (error) {
    if (error instanceof Stop && error.reason === "cancelled") return { outcome: "cancelled", text: "", truncated: false, langs, reason: "cancelled" };
    // The engine's files come over the network; a load that stalls, or any
    // failure while the device has gone offline, is a connection problem.
    if ((error instanceof Stop && error.reason === "load-timeout") || (error instanceof LoadError && error.reason === "load-network") || (!(error instanceof NoteDecodeError) && !d.online())) {
      const reason = error instanceof Stop || error instanceof LoadError ? error.reason : "offline";
      return { outcome: "network", text: "", truncated: false, langs, reason };
    }
    const reason = error instanceof NoteDecodeError || error instanceof Stop || error instanceof LoadError ? error.reason : "engine";
    return { outcome: "failed", text: "", truncated: false, langs, reason };
  } finally {
    finished = true;
    for (const t of timers) clearTimeout(t);
    if (onAbort) d.signal?.removeEventListener("abort", onAbort);
    // The worker ends before any text reaches the caller.
    const w = worker as OcrWorker | null;
    if (w) await w.terminate().catch(() => undefined);
    clearCanvas(canvas);
  }
}
