/**
 * H05 S6 (ADR 0008): the on-device note reader, with the engine mocked.
 * Synthetic strings only.
 */
import { describe, expect, it, vi } from "vitest";
import { normaliseNoteText, NOTE_TEXT_MAX } from "./normalise";
import { NOTE_OCR_LANGS, ocrLangsFor } from "./language";
import { decodeNoteImage, decodePlan, fitSize, greyAndMaybeInvert, guardNoteFile, readImageSize, NoteDecodeError, MAX_FILE_BYTES, MAX_SIDE } from "./decode";
import { loadFailureReason, readNoteImage, workerOptions, type OcrWorker } from "./readNoteImage";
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
    for (const phone of ["03-1234567", "050-12-34-567", "+972-54-123-4567", "+972 54 123 4567", "020 7946 0958"]) {
      expect(normaliseNoteText(`Call ${phone} today`).text).toBe("Call [phone removed] today");
    }
    expect(normaliseNoteText("Call 054-123-4567 8-12").text).toBe("Call [phone removed] 8-12");
  });
  it("never turns a date, an hour range or a run of small numbers into a phone marker", () => {
    for (const kept of [
      "Trip 14-5-2026 8-12",
      "14-05-26 8-12",
      "Trip 14-05-2026 10-12 at the park",
      "Meeting 2026-05-14 10-12",
      "Grades 1-2 3-4 5-6 7-8 9",
      "Room 101 102 103 104",
      "Trip 05-06-2026 10-12",
      "05 12 2026 10:30",
      "01.03.2026 10-12",
    ]) {
      expect(normaliseNoteText(kept).text).toBe(kept);
      expect(normaliseNoteText(kept, "he").text).toBe(kept);
    }
  });
  it("writes a chat screenshot's dotted stamps as times, so a stamp never reads as a date, and leaves timetables alone", () => {
    expect(normaliseNoteText("Reminder: swimming moves to Tuesday 17:00\nForms due back by 12.03.2026 18.43\nBring goggles and a towel 18.45").text)
      .toBe("Reminder: swimming moves to Tuesday 17:00\nForms due back by 12.03.2026 18:43\nBring goggles and a towel 18:45");
    // As the Hebrew chat fixture reads: stamps on their own lines, a dd.mm date closing a line.
    expect(normaliseNoteText("תזכורת: חוג שחייה עובר ליום שלישי 17:00 19.02\nטופס הסכמה עד 12.03\n19:05\nלהביא מגבת ומשקפת\n19:07", "he").text)
      .toBe("תזכורת: חוג שחייה עובר ליום שלישי 17:00 19:02\nטופס הסכמה עד 12.03\n19:05\nלהביא מגבת ומשקפת\n19:07");
    // A timetable (times on the five-minute grid), dd.mm dates closing lines, or one line ending with a time, is left as read.
    for (const kept of ["Ballet 17:00\nSwimming 17:45\nChoir 18.30", "Meeting moved to 18:43", "חוג 16.10\nציור 17.20", "אסיפת הורים ביום שני 23.03\nבשעה 18:00 בכיתה\nנא לאשר הגעה עד 20.03", "Trip 14.06\nForms by 14.05\nPay by 14.03"]) {
      expect(normaliseNoteText(kept).text).toBe(kept);
    }
  });
  it("keeps a dd.mm date closing a text line even beside evening stamps of the same hour, so the date reaches extract", () => {
    for (const [raw, lang] of [
      ["School trip on 19.02\n19:03\nBring lunch\n19:05", "en"],
      ["טיול שנתי ביום 19.02\n19:04\nאישורים עד 20.03\n19:06", "he"],
      ["Trip on 19.02\nOk thanks 19:05\nSee you 19:07", "en"],
      ["טיול ביום 19.02\nתודה 19:05\nנתראה 19:07", "he"],
    ] as const) {
      expect(normaliseNoteText(raw, lang).text).toBe(raw);
    }
    // The same token alone on its line is a stamp and is written as a time.
    expect(normaliseNoteText("Hi\n19.02\n19:05\nok 19:07").text).toBe("Hi\n19:02\n19:05\nok 19:07");
  });
  it("never labels a time as a message stamp, so a plain note's off-grid event times stay event times", () => {
    // Off-grid transport times on a school note look like chat stamps; labelling them would drop the departure from the plan.
    for (const [raw, lang] of [
      ["Bus 1 departs 07:42\nBus 2 departs 07:48", "en"],
      ["leave 08:12\nback 08:17", "en"],
      ["הסעה א׳ יוצאת 07:42\nהסעה ב׳ יוצאת 07:48", "he"],
      ["Early dismissal today, pickup is at 13:10\nbecause of the staff meeting 13:04", "en"],
      ["Tomorrow the bus leaves at\n08:00\nPlease be on time 07:56", "en"],
      ["האוטובוס יוצא מחר בשעה\n08:00\nנא להגיע בזמן 07:56", "he"],
    ] as const) {
      const out = normaliseNoteText(raw, lang).text;
      expect(out).toBe(raw);
      expect(out).not.toMatch(/\[(?:sent|נשלח)/);
    }
    // Dotted off-grid bus times beside each other are written as times, never left date-shaped or labelled.
    expect(normaliseNoteText("הסעה א׳ יוצאת 07.42\nהסעה ב׳ יוצאת 07.48", "he").text).toBe("הסעה א׳ יוצאת 07:42\nהסעה ב׳ יוצאת 07:48");
    // A dotted grid time beside a stamp is written as a time, never as a date.
    expect(normaliseNoteText("Pickup is at 13.15\nThanks 13:18").text).toBe("Pickup is at 13:15\nThanks 13:18");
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
  it("reads with Hebrew and English in both interface languages (an English-only pass garbles any Hebrew line)", () => {
    expect(NOTE_OCR_LANGS).toBe("heb+eng");
    expect(ocrLangsFor("en")).toBe("heb+eng");
    expect(ocrLangsFor("he")).toBe("heb+eng");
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

// Synthetic image headers, built here: only the bytes the size reader looks at.
const be16 = (n: number) => [(n >> 8) & 255, n & 255];
const be32 = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, (n >> 8) & 255];
const pngHeader = (w: number, h: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be32(w), ...be32(h), 8, 6, 0, 0, 0]);
/** SOI, an EXIF APP1 (orientation, padded past 40 KB like a real thumbnail), an APP2, then SOF0. */
const jpegHeader = (w: number, h: number, orientation = 1) => {
  const tiff = [0x4d, 0x4d, 0, 42, ...be32(8), ...be16(1), ...be16(0x0112), ...be16(3), ...be32(1), ...be16(orientation), 0, 0, ...be32(0)];
  const app1Body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, ...new Array(40_000).fill(0)];
  const app2Body = new Array(3_000).fill(7);
  return new Uint8Array([0xff, 0xd8,
    0xff, 0xe1, ...be16(app1Body.length + 2), ...app1Body,
    0xff, 0xe2, ...be16(app2Body.length + 2), ...app2Body,
    0xff, 0xc0, ...be16(17), 8, ...be16(h), ...be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
    0xff, 0xda]);
};
const webpX = (w: number, h: number) => new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0, 0, 0, 0,
  (w - 1) & 255, ((w - 1) >> 8) & 255, ((w - 1) >> 16) & 255, (h - 1) & 255, ((h - 1) >> 8) & 255, ((h - 1) >> 16) & 255]);
const reader = (bytes: Uint8Array) => async (o: number, n: number) => bytes.slice(o, o + n);

describe("decode: the size is read from the header, and a large photo is resized in the decode", () => {
  it("reads PNG, JPEG (past a large EXIF block, with its rotation), GIF and WebP sizes without decoding", async () => {
    expect(await readImageSize(reader(pngHeader(1170, 2532)))).toEqual({ width: 1170, height: 2532 });
    expect(await readImageSize(reader(jpegHeader(8000, 6000)))).toEqual({ width: 8000, height: 6000 });
    expect(await readImageSize(reader(jpegHeader(8000, 6000, 6)))).toEqual({ width: 6000, height: 8000 });
    expect(await readImageSize(reader(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...le16(640), ...le16(480)])))).toEqual({ width: 640, height: 480 });
    expect(await readImageSize(reader(webpX(12000, 9000)))).toEqual({ width: 12000, height: 9000 });
    expect(await readImageSize(reader(new Uint8Array([1, 2, 3, 4, 5, 6])))).toBeNull();
  });
  it("plans a resize to the 2400 px budget for 12, 48, 108 and 200 MP photos, and refuses what it can't bound", () => {
    for (const [w, h] of [[4000, 3000], [8000, 6000], [12000, 9000], [16320, 12240], [3000, 4000]]) {
      const plan = decodePlan({ width: w, height: h }, 20 * 1024 * 1024);
      expect(plan.refuse).toBe(false);
      const side = plan.resize?.resizeWidth ?? plan.resize?.resizeHeight ?? 0;
      expect(side).toBe(MAX_SIDE);
      expect(plan.resize?.resizeWidth && plan.resize?.resizeHeight).toBeFalsy();
      expect(plan.resize?.resizeQuality).toBe("high");
      if (w * h > 16_000_000) expect(plan.fullDecodeOk).toBe(false);
    }
    expect(decodePlan({ width: 1080, height: 2340 }, 900_000)).toEqual({ refuse: false, resize: null, fullDecodeOk: true });
    expect(decodePlan({ width: 20000, height: 15000 }, 20 * 1024 * 1024).refuse).toBe(true);
    expect(decodePlan(null, 20 * 1024 * 1024).refuse).toBe(true);
    expect(decodePlan(null, 2 * 1024 * 1024).refuse).toBe(false);
  });
  it("never asks for a full-size bitmap of a synthetic 200 MP photo, and never falls back to a full-size <img>", async () => {
    const calls: unknown[][] = [];
    const created: string[] = [];
    const ctx = { fillStyle: "", fillRect: () => {}, drawImage: () => {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }), putImageData: () => {} };
    const doc = { createElement: (tag: string) => { created.push(tag); return { width: 0, height: 0, getContext: () => ctx }; } } as unknown as Document;
    const bytes = jpegHeader(16320, 12240);
    const photo = new File([bytes], "IMG_0001.jpg", { type: "image/jpeg" });
    vi.stubGlobal("createImageBitmap", async (...args: unknown[]) => {
      calls.push(args);
      const o = args[1] as ImageBitmapOptions | undefined;
      if (!o?.resizeWidth) throw new Error("would decode at full size");
      return { width: o.resizeWidth, height: Math.round(o.resizeWidth * 12240 / 16320), close: () => {} };
    });
    try {
      const canvas = await decodeNoteImage(photo, doc);
      expect(calls).toHaveLength(1);
      expect(calls[0][1]).toEqual({ resizeWidth: 2400, resizeQuality: "high" });
      expect([canvas.width, canvas.height]).toEqual([2400, 1800]);
      // A failed resized decode of a large source is "failed", never retried whole in an <img>.
      vi.stubGlobal("createImageBitmap", async () => { throw new Error("decoder out of memory"); });
      created.length = 0;
      await expect(decodeNoteImage(photo, doc)).rejects.toMatchObject({ reason: "decode" });
      expect(created).not.toContain("img");
    } finally {
      vi.unstubAllGlobals();
    }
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
  const createWorker = vi.fn(async (_oem?: number, _options?: Record<string, unknown>) => { calls.push("create"); return w; });
  return { w, calls, createWorker };
}

describe("readNoteImage (engine mocked)", () => {
  it("reads with Hebrew and English in one pass, ends the worker, zeroes the canvas, and returns cleaned text", async () => {
    const e = engine([{ text: "Sports day Thursday 9:00, bring water and a hat. Call 054-123-4567. Pick up at 15:00 from the school gate.", confidence: 88 }]);
    const c = canvas();
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => c });
    expect(out).toMatchObject({ outcome: "ok", truncated: false, langs: "heb+eng" });
    expect(out.text).toContain("[phone removed]");
    expect(e.calls).toEqual(["create", "reinit:heb+eng", "recognize", "terminate"]);
    expect(e.createWorker.mock.calls[0][1]).toMatchObject({ workerBlobURL: false, cacheMethod: "none" });
    expect(c.width).toBe(0);
    expect(c.height).toBe(0);
  });

  it("reads a Hebrew note in an English interface with Hebrew loaded from the start", async () => {
    const e = engine([{ text: "טיול שנתי ביום חמישי 12.03 בשעה 8:00\nBring a hat", confidence: 90 }]);
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => canvas() });
    expect(out).toMatchObject({ outcome: "ok", langs: "heb+eng", text: "טיול שנתי ביום חמישי 12.03 בשעה 8:00\nBring a hat" });
    expect(e.calls).toEqual(["create", "reinit:heb+eng", "recognize", "terminate"]);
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
    const out2 = await readNoteImage(file(), "en", { createWorker: () => new Promise<OcrWorker>((r) => { release = r; }), decode: async () => canvas(), loadStallMs: 20 });
    expect(out2).toMatchObject({ outcome: "network", reason: "load-timeout" });
    release(late.w);
    await new Promise((r) => setTimeout(r, 10));
    expect(late.w.terminate).toHaveBeenCalled();
  });

  it("is 'network' at once when the device is offline, without decoding or starting the engine", async () => {
    const e = engine([]);
    const decode = vi.fn(async () => canvas());
    const started = Date.now();
    const out = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode, online: () => false });
    expect(out).toMatchObject({ outcome: "network", reason: "offline", text: "" });
    expect(Date.now() - started).toBeLessThan(50);
    expect(decode).not.toHaveBeenCalled();
    expect(e.createWorker).not.toHaveBeenCalled();
  });

  it("gives the engine's loading its own stall limit (a stalled download is 'network', not 'timeout')", async () => {
    const out = await readNoteImage(file(), "en", { createWorker: () => new Promise<OcrWorker>(() => {}), decode: async () => canvas(), loadStallMs: 20, timeoutMs: 60_000 });
    expect(out).toMatchObject({ outcome: "network", reason: "load-timeout" });
    // A language-data load that stalls counts the same way.
    const e = engine([]);
    (e.w.reinitialize as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise(() => {}));
    const out2 = await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => canvas(), loadStallMs: 20 });
    expect(out2).toMatchObject({ outcome: "network", reason: "load-timeout" });
    expect(e.w.terminate).toHaveBeenCalledTimes(1);
  });

  it("lets a slow download finish while the engine keeps reporting progress (the limit is a stall, not a wall clock)", async () => {
    const e = engine([{ text: "Sports day Thursday 9:00", confidence: 90 }]);
    let progress: (() => void) | undefined;
    const createWorker = vi.fn(async (_oem: number, options: { logger: () => void }) => { progress = options.logger; return e.w; });
    // The language load takes 120 ms against a 40 ms stall limit, reporting progress every 15 ms.
    (e.w.reinitialize as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise<void>((resolve) => {
      const tick = setInterval(() => progress?.(), 15);
      setTimeout(() => { clearInterval(tick); resolve(); }, 120);
    }));
    const out = await readNoteImage(file(), "en", { createWorker, decode: async () => canvas(), loadStallMs: 40 });
    expect(out).toMatchObject({ outcome: "ok", text: "Sports day Thursday 9:00" });
    expect(e.w.terminate).toHaveBeenCalledTimes(1);
  });

  it("ends the worker when a language file fails: a server error is 'failed', a dropped connection 'network'", async () => {
    const missing = engine([]);
    (missing.w.reinitialize as ReturnType<typeof vi.fn>).mockRejectedValueOnce("Error: Network error while fetching https://arbor.test/assets/ocr/x/eng.traineddata.gz. Response code: 404");
    const started = Date.now();
    expect(await readNoteImage(file(), "en", { createWorker: missing.createWorker, decode: async () => canvas() })).toMatchObject({ outcome: "failed", reason: "load-failed" });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(missing.w.terminate).toHaveBeenCalledTimes(1);
    expect(missing.w.recognize).not.toHaveBeenCalled();

    const dropped = engine([]);
    (dropped.w.reinitialize as ReturnType<typeof vi.fn>).mockRejectedValueOnce("TypeError: Failed to fetch");
    expect(await readNoteImage(file(), "he", { createWorker: dropped.createWorker, decode: async () => canvas() })).toMatchObject({ outcome: "network", reason: "load-network" });
    expect(dropped.w.terminate).toHaveBeenCalledTimes(1);
  });

  it("tells a server answer from a lost connection in the engine's load errors", () => {
    expect(loadFailureReason("Error: Network error while fetching /x/heb.traineddata.gz. Response code: 404")).toBe("load-failed");
    expect(loadFailureReason("TypeError: Failed to fetch")).toBe("load-network");
    expect(loadFailureReason(new TypeError("NetworkError when attempting to fetch resource."))).toBe("load-network");
    expect(loadFailureReason("TypeError: Load failed")).toBe("load-network");
    expect(loadFailureReason("initialization failed")).toBe("load-failed");
  });

  it("is 'network' when the engine fails after the device went offline", async () => {
    let online = true;
    const out = await readNoteImage(file(), "en", { createWorker: async () => { online = false; throw new Error("fetch failed"); }, decode: async () => canvas(), online: () => online });
    expect(out).toMatchObject({ outcome: "network", reason: "offline" });
  });

  it("stops when the caller cancels: 'cancelled', the worker ended and the canvas zeroed", async () => {
    const e = engine([]);
    (e.w.recognize as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise(() => {}));
    const c = canvas();
    const controller = new AbortController();
    const pending = readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => c, signal: controller.signal });
    await new Promise((r) => setTimeout(r, 5));
    controller.abort();
    expect(await pending).toMatchObject({ outcome: "cancelled", text: "" });
    expect(e.w.terminate).toHaveBeenCalledTimes(1);
    expect(c.width).toBe(0);
    const already = new AbortController();
    already.abort();
    expect(await readNoteImage(file(), "en", { createWorker: e.createWorker, decode: async () => c, signal: already.signal })).toMatchObject({ outcome: "cancelled" });
  });
});
