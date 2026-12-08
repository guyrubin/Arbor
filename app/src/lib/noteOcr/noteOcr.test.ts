/**
 * H05 S6 (ADR 0008): the on-device note reader, with the engine mocked.
 * Synthetic strings only.
 */
import { describe, expect, it, vi } from "vitest";
import { normaliseNoteText, NOTE_TEXT_MAX } from "./normalise";
import { firstPassLangs, garbageRatio, hebrewRatio, needsHebrewPass } from "./language";
import { fitSize, greyAndMaybeInvert, guardNoteFile, NoteDecodeError, MAX_FILE_BYTES } from "./decode";
import { readNoteImage, workerOptions, type OcrWorker } from "./readNoteImage";
import { OCR_ASSET_BASE, OCR_ASSET_FILES, OCR_ASSET_BYTES } from "./manifest";

describe("normaliseNoteText", () => {
  it("strips bidi controls and keeps Hebrew in logical order", () => {
    const { text } = normaliseNoteText("‫טיול שנתי ביום חמישי‬\n‏להביא כובע");
    expect(text).toBe("טיול שנתי ביום חמישי\nלהביא כובע");
  });
  it("keeps dates and times", () => {
    const { text } = normaliseNoteText("Trip on 12.03.2026 10:30, back 14:15\nForm due 2026-03-10 and 10/03/2026");
    expect(text).toBe("Trip on 12.03.2026 10:30, back 14:15\nForm due 2026-03-10 and 10/03/2026");
  });
  it("masks phone numbers and emails with a visible marker, in the interface language", () => {
    expect(normaliseNoteText("Call 054-123-4567 or +44 20 7946 0958, mail teacher@school.example").text)
      .toBe("Call [phone removed] or [phone removed], mail [email removed]");
    expect(normaliseNoteText("טלפון 0541234567", "he").text).toBe("טלפון [טלפון הוסר]");
  });
  it("collapses spaces and drops empty lines", () => {
    expect(normaliseNoteText("  Bring   a hat \r\n\r\n\n  Pay 20  ").text).toBe("Bring a hat\nPay 20");
  });
  it("caps at the textarea's length and says so", () => {
    const long = Array.from({ length: 300 }, (_, i) => `Line ${i} with some words in it`).join("\n");
    const out = normaliseNoteText(long);
    expect(out.truncated).toBe(true);
    expect(out.text.length).toBeLessThanOrEqual(NOTE_TEXT_MAX);
    expect(normaliseNoteText("short").truncated).toBe(false);
  });
});

describe("language", () => {
  it("starts English for an English interface and both for a Hebrew one", () => {
    expect(firstPassLangs("en")).toBe("eng");
    expect(firstPassLangs("he")).toBe("heb+eng");
  });
  it("asks for a Hebrew pass on Hebrew letters, noise or nothing", () => {
    expect(needsHebrewPass("Sports day on Thursday at 9:00, bring water and a hat. Pick up at 15:00 from the gate.", 85)).toBe(false);
    expect(needsHebrewPass("", 0)).toBe(true);
    expect(needsHebrewPass("~|} ]]} {{|| ^^ ~~ }}|", 30)).toBe(true);
    expect(needsHebrewPass("Trip יום חמישי", 80)).toBe(true);
    expect(hebrewRatio("abc")).toBe(0);
    expect(garbageRatio("abc")).toBe(0);
  });
});

describe("decode guards", () => {
  it("refuses oversize, non-image and HEIC files before decoding", () => {
    expect(guardNoteFile({ size: MAX_FILE_BYTES + 1, type: "image/png" })).toBe("too-large");
    expect(guardNoteFile({ size: 10, type: "application/pdf" })).toBe("not-image");
    expect(guardNoteFile({ size: 10, type: "image/heic" })).toBe("heic");
    expect(guardNoteFile({ size: 10, type: "", name: "IMG_1.HEIC" })).toBe("heic");
    expect(guardNoteFile({ size: 10, type: "image/jpeg" })).toBeNull();
  });
  it("scales a 48 MP photo to the 2400 px budget and leaves small images alone", () => {
    expect(fitSize(8000, 6000)).toEqual({ width: 2400, height: 1800 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it("greys the page and inverts a dark-mode screenshot", () => {
    const dark = new Uint8ClampedArray([20, 20, 30, 255, 230, 230, 230, 255, 25, 25, 25, 255, 20, 20, 20, 255]);
    expect(greyAndMaybeInvert(dark)).toBe(true);
    expect(dark[0]).toBeGreaterThan(200);
    const light = new Uint8ClampedArray([250, 250, 250, 255, 10, 10, 10, 255]);
    expect(greyAndMaybeInvert(light)).toBe(false);
    expect(light[0]).toBe(250);
  });
});

describe("the self-hosted files", () => {
  it("are the six LSTM-only files under /assets/ocr/<version>/, within budget", () => {
    expect(OCR_ASSET_BASE).toMatch(/^\/assets\/ocr\/[0-9a-f]{8}\/$/);
    expect([...OCR_ASSET_FILES].sort()).toEqual(["eng.traineddata.gz", "heb.traineddata.gz", "tesseract-core-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "worker.min.js"]);
    expect(OCR_ASSET_BYTES).toBeLessThanOrEqual(20 * 1024 * 1024);
  });
  it("are the only paths the worker is given, with nothing kept on the device", () => {
    const o = workerOptions("https://arbor.test");
    expect(o.workerPath).toBe(`https://arbor.test${OCR_ASSET_BASE}worker.min.js`);
    expect(o.corePath).toBe(`https://arbor.test${OCR_ASSET_BASE}`);
    expect(o.langPath).toBe(`https://arbor.test${OCR_ASSET_BASE}`);
    expect(o.workerBlobURL).toBe(false);
    expect(o.cacheMethod).toBe("none");
    expect(o.gzip).toBe(true);
  });
});

const canvas = () => ({ width: 100, height: 50 }) as unknown as HTMLCanvasElement;
const file = () => new File([new Uint8Array([1, 2, 3])], "note.png", { type: "image/png" });
function engine(pages: { text: string; confidence: number }[]) {
  const calls: string[] = [];
  const w: OcrWorker = {
    recognize: vi.fn(async () => { calls.push("recognize"); return { data: pages.shift() ?? { text: "", confidence: 0 } }; }),
    reinitialize: vi.fn(async (langs: string) => { calls.push(`reinit:${langs}`); }),
    terminate: vi.fn(async () => { calls.push("terminate"); }),
  };
  const createWorker = vi.fn(async (langs: string, _oem?: number, _options?: Record<string, unknown>) => { calls.push(`create:${langs}`); return w; });
  return { w, calls, createWorker };
}

describe("readNoteImage (engine mocked)", () => {
  it("reads with English, ends the worker, zeroes the canvas, and returns cleaned text", async () => {
    const e = engine([{ text: "Sports day Thursday 9:00, bring water and a hat. Call 054-123-4567. Pick up at 15:00 from the school gate.", confidence: 88 }]);
    const c = canvas();
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => c });
    expect(out).toMatchObject({ outcome: "ok", truncated: false, langs: "eng" });
    expect(out.text).toContain("[phone removed]");
    expect(e.calls).toEqual(["create:eng", "recognize", "terminate"]);
    expect(e.createWorker.mock.calls[0][2]).toMatchObject({ workerBlobURL: false, cacheMethod: "none" });
    expect(c.width).toBe(0);
    expect(c.height).toBe(0);
  });

  it("reads again with Hebrew when the English pass looks like a Hebrew page", async () => {
    const e = engine([{ text: "~|} ]]} {{||", confidence: 20 }, { text: "טיול שנתי ביום חמישי 12.03 בשעה 8:00", confidence: 80 }]);
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => canvas() });
    expect(out.langs).toBe("heb+eng");
    expect(out.text).toBe("טיול שנתי ביום חמישי 12.03 בשעה 8:00");
    expect(e.calls).toEqual(["create:eng", "recognize", "reinit:heb+eng", "recognize", "terminate"]);
  });

  it("starts with Hebrew and English in a Hebrew interface", async () => {
    const e = engine([{ text: "אסיפת הורים ביום שני ב-18:00", confidence: 80 }]);
    const out = await readNoteImage(file(), "he", { createWorker: e.createWorker, decode: async () => canvas() });
    expect(e.calls[0]).toBe("create:heb+eng");
    expect(out.outcome).toBe("ok");
  });

  it("is 'empty' when nothing was read", async () => {
    const e = engine([{ text: "  \n ", confidence: 0 }, { text: "", confidence: 0 }]);
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => canvas() });
    expect(out.outcome).toBe("empty");
    expect(e.calls.at(-1)).toBe("terminate");
  });

  it("is 'failed' on a decode failure, without starting the engine", async () => {
    const e = engine([]);
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => { throw new NoteDecodeError("heic"); } });
    expect(out).toMatchObject({ outcome: "failed", reason: "heic", text: "" });
    expect(e.createWorker).not.toHaveBeenCalled();
  });

  it("is 'failed' on an engine error and still ends the worker", async () => {
    const e = engine([]);
    (e.w.recognize as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("boom"));
    const c = canvas();
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => c });
    expect(out).toMatchObject({ outcome: "failed", reason: "engine" });
    expect(e.w.terminate).toHaveBeenCalledTimes(1);
    expect(c.width).toBe(0);
  });

  it("times out, ends the worker before returning, and ends a late one when it arrives", async () => {
    const e = engine([]);
    (e.w.recognize as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise(() => {}));
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => canvas(), timeoutMs: 20 });
    expect(out).toMatchObject({ outcome: "failed", reason: "timeout" });
    expect(e.w.terminate).toHaveBeenCalledTimes(1);

    let release!: (w: OcrWorker) => void;
    const late = engine([]);
    const out2 = await readNoteImage(file(), "en", { createWorker: () => new Promise<OcrWorker>((r) => { release = r; }), decode: async () => canvas(), timeoutMs: 20 });
    expect(out2.reason).toBe("timeout");
    release(late.w);
    await new Promise((r) => setTimeout(r, 10));
    expect(late.w.terminate).toHaveBeenCalled();
  });
});
