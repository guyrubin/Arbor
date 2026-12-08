/**
 * H05 (ADR 0008): read a school note's photo or screenshot as text ON THIS
 * DEVICE. Nothing is uploaded: tesseract.js runs in a dedicated Web Worker
 * loaded from Arbor's own /assets/ocr/<version>/ (workerPath, corePath and
 * langPath are set explicitly; the library's defaults are a CDN), with no
 * blob worker, no IndexedDB language cache and no logging. The engine module
 * is imported only when a parent picks a photo, and the worker is terminated
 * before the text is returned (success, failure or timeout). The image lives
 * only in a canvas that is zeroed when the read ends.
 *
 * The result is text for the parent to check and edit in the existing
 * textarea; the unchanged /api/family-plan/extract reads it only when they tap
 * Read. Outcomes are counts-only for analytics: ok · empty · failed.
 */
import { OCR_ASSET_BASE } from "./manifest";
import { clearCanvas, decodeNoteImage, NoteDecodeError, type DecodeFailure } from "./decode";
import { firstPassLangs, needsHebrewPass, type OcrLangs } from "./language";
import { normaliseNoteText } from "./normalise";

export type NoteReadOutcome = "ok" | "empty" | "failed";
export interface NoteReadResult {
  outcome: NoteReadOutcome;
  text: string;
  truncated: boolean;
  langs: OcrLangs;
  reason?: DecodeFailure | "engine" | "timeout";
}

/** The worker options: same-origin files only, nothing kept on the device. */
export function workerOptions(origin: string = typeof location !== "undefined" ? location.origin : "") {
  const base = `${origin}${OCR_ASSET_BASE}`;
  return {
    workerPath: `${base}worker.min.js`,
    // A directory: the worker picks relaxed-SIMD, SIMD or plain LSTM core itself.
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    cacheMethod: "none",
    gzip: true,
    logger: () => {},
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
  createWorker: (langs: string, oem: number, options: ReturnType<typeof workerOptions>) => Promise<OcrWorker>;
  decode: (file: File) => Promise<HTMLCanvasElement>;
  timeoutMs: number;
}

const LSTM_ONLY = 1;
const defaultDeps = (): ReadDeps => ({
  createWorker: async (langs, oem, options) => {
    const mod = await import("tesseract.js");
    const createWorker = (mod as unknown as { createWorker?: typeof mod.createWorker }).createWorker ?? (mod as unknown as { default: typeof mod }).default.createWorker;
    return (await createWorker(langs, oem, options)) as unknown as OcrWorker;
  },
  decode: (file) => decodeNoteImage(file),
  timeoutMs: 90_000,
});

class Timeout extends Error {}

export async function readNoteImage(file: File, uiLang: "en" | "he", deps: Partial<ReadDeps> = {}): Promise<NoteReadResult> {
  const d = { ...defaultDeps(), ...deps };
  let langs: OcrLangs = firstPassLangs(uiLang);
  let canvas: HTMLCanvasElement | null = null;
  let worker: OcrWorker | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Timeout()), d.timeoutMs); });
  const work = (async () => {
    canvas = await d.decode(file);
    worker = await d.createWorker(langs, LSTM_ONLY, workerOptions());
    let page = (await worker.recognize(canvas)).data;
    if (langs === "eng" && needsHebrewPass(page.text, page.confidence)) {
      const first = page;
      langs = "heb+eng";
      await worker.reinitialize(langs, LSTM_ONLY);
      const second = (await worker.recognize(canvas)).data;
      // Keep the Hebrew pass unless it read clearly less than the English one.
      page = second.text.trim() && second.confidence + 5 >= first.confidence ? second : first;
      if (page === first) langs = "eng";
    }
    return page.text;
  })();
  work.catch(() => undefined);
  try {
    const raw = await Promise.race([work, timeout]);
    const { text, truncated } = normaliseNoteText(raw, uiLang);
    return { outcome: text.trim() ? "ok" : "empty", text, truncated, langs };
  } catch (error) {
    const reason = error instanceof NoteDecodeError ? error.reason : error instanceof Timeout ? "timeout" : "engine";
    return { outcome: "failed", text: "", truncated: false, langs, reason };
  } finally {
    clearTimeout(timer);
    // The worker ends before any text reaches the caller. After a timeout, a
    // worker or canvas that arrives later is ended and zeroed when it does.
    let ended: OcrWorker | null = null;
    const cleanup = async () => {
      const w = worker as OcrWorker | null;
      if (w && ended !== w) { ended = w; await w.terminate().catch(() => undefined); }
      clearCanvas(canvas);
    };
    await cleanup();
    void work.then(cleanup, cleanup);
  }
}
