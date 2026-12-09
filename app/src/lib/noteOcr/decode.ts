/**
 * H05 (ADR 0008): turns the picked file into one grey canvas for the reader,
 * on the device. Nothing here keeps the image: the bitmap is closed, an
 * object URL (used only by the <img> fallback) is revoked at once, and the
 * caller zeroes the canvas when the read ends (`clearCanvas`).
 *  - a file over 25 MB, or not an image, is refused before any decode;
 *  - HEIC/HEIF (which most browsers cannot decode) and any decode failure
 *    are outcome "failed" (the copy suggests a screenshot);
 *  - the longest side is scaled to at most 2400 px, and the scale happens IN
 *    the decode: the size is read from the file's header first (`readImageSize`)
 *    and createImageBitmap gets resizeWidth/resizeHeight, so a 48 MP or 200 MP
 *    library photo never becomes a full-size bitmap (about 190 MB / 800 MB)
 *    that could kill the WebView on a small phone. A source over 260 MP, or a
 *    large file whose size cannot be read, is "failed" rather than risked;
 *    the <img> fallback (a full-size decode) is used only for small sources;
 *  - a dark screenshot (dark mode) is inverted, so the text is dark on light.
 */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_SIDE = 2400;
/** Above this a source is refused, not decoded (no phone camera reaches it). */
export const MAX_SOURCE_PIXELS = 260_000_000;
/** A file whose size can't be read from its header is decoded whole only up to this. */
export const MAX_UNSIZED_BYTES = 8 * 1024 * 1024;
/** The <img> fallback decodes at full size: only for sources up to this. */
export const MAX_FULL_DECODE_PIXELS = 16_000_000;

export type DecodeFailure = "too-large" | "not-image" | "heic" | "decode";
export class NoteDecodeError extends Error {
  constructor(readonly reason: DecodeFailure) { super(reason); }
}

const HEIC = /^image\/hei[cf]/i;
const HEIC_NAME = /\.hei[cf]$/i;

/** Checks size and type before anything is decoded (pure). */
export function guardNoteFile(file: { size: number; type: string; name?: string }): DecodeFailure | null {
  if (file.size > MAX_FILE_BYTES) return "too-large";
  if (HEIC.test(file.type) || HEIC_NAME.test(file.name ?? "")) return "heic";
  if (file.type && !file.type.startsWith("image/")) return "not-image";
  return null;
}

/** The scaled size for a source (pure). */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Greys the pixels in place; inverts when the page is mostly dark. Returns whether it inverted (pure on the array). */
export function greyAndMaybeInvert(data: Uint8ClampedArray): boolean {
  let sum = 0;
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    data[i] = data[i + 1] = data[i + 2] = y;
    sum += y;
  }
  const invert = n > 0 && sum / n < 110;
  if (invert) for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 255 - data[i];
  return invert;
}

export type ImageSize = { width: number; height: number };

/**
 * The image's displayed size from its header bytes (PNG, JPEG with its EXIF
 * orientation, GIF, WebP, BMP), without decoding it; null when unknown. Pure
 * on the reader, which returns the file's bytes [offset, offset + length).
 */
export async function readImageSize(read: (offset: number, length: number) => Promise<Uint8Array>): Promise<ImageSize | null> {
  const head = await read(0, 32);
  const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
  const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
  const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  const ok = (width: number, height: number): ImageSize | null => (width > 0 && height > 0 ? { width, height } : null);
  if (head.length >= 24 && head[0] === 0x89 && ascii(head, 1, 3) === "PNG" && ascii(head, 12, 4) === "IHDR") return ok(u32be(head, 16), u32be(head, 20));
  if (head.length >= 10 && ascii(head, 0, 4) === "GIF8") return ok(u16le(head, 6), u16le(head, 8));
  if (head.length >= 26 && ascii(head, 0, 2) === "BM") {
    const v = new DataView(head.buffer, head.byteOffset, head.byteLength);
    return ok(Math.abs(v.getInt32(18, true)), Math.abs(v.getInt32(22, true)));
  }
  if (head.length >= 30 && ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WEBP") {
    const chunk = ascii(head, 12, 4);
    if (chunk === "VP8X") return ok(u24le(head, 24) + 1, u24le(head, 27) + 1);
    if (chunk === "VP8 ") return ok(u16le(head, 26) & 0x3fff, u16le(head, 28) & 0x3fff);
    if (chunk === "VP8L") {
      const bits = head[21] | (head[22] << 8) | (head[23] << 16) | (head[24] << 24);
      return ok((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    return null;
  }
  if (head.length >= 4 && head[0] === 0xff && head[1] === 0xd8) {
    let offset = 2;
    let orientation = 1;
    for (let segments = 0; segments < 256; segments++) {
      const marker = await read(offset, 4);
      if (marker.length < 4 || marker[0] !== 0xff) return null;
      const type = marker[1];
      if (type === 0xff) { offset += 1; continue; } // fill byte
      if (type === 0xd8 || (type >= 0xd0 && type <= 0xd7) || type === 0x01) { offset += 2; continue; }
      if (type === 0xd9 || type === 0xda) return null; // end, or scan data before any frame header
      const length = u16be(marker, 2);
      if (length < 2) return null;
      if (type === 0xe1 && orientation === 1) orientation = exifOrientation(await read(offset + 4, Math.min(length - 2, 64 * 1024)));
      // SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC).
      if (type >= 0xc0 && type <= 0xcf && type !== 0xc4 && type !== 0xc8 && type !== 0xcc) {
        const sof = await read(offset + 4, 5);
        if (sof.length < 5) return null;
        const height = u16be(sof, 1), width = u16be(sof, 3);
        return orientation >= 5 && orientation <= 8 ? ok(height, width) : ok(width, height);
      }
      offset += 2 + length;
    }
  }
  return null;
}

/** The EXIF orientation (1–8) from an APP1 payload; 1 when absent or unreadable (pure). */
export function exifOrientation(app1: Uint8Array): number {
  if (app1.length < 14 || String.fromCharCode(...app1.subarray(0, 4)) !== "Exif") return 1;
  const tiff = 6;
  const little = app1[tiff] === 0x49;
  const v = new DataView(app1.buffer, app1.byteOffset, app1.byteLength);
  try {
    const ifd = tiff + v.getUint32(tiff + 4, little);
    const count = v.getUint16(ifd, little);
    for (let i = 0; i < count; i++) {
      const entry = ifd + 2 + i * 12;
      if (v.getUint16(entry, little) === 0x0112) {
        const value = v.getUint16(entry + 8, little);
        return value >= 1 && value <= 8 ? value : 1;
      }
    }
  } catch {
    return 1;
  }
  return 1;
}

export type DecodePlan = { refuse: boolean; resize: ImageBitmapOptions | null; fullDecodeOk: boolean };
const REFUSE: DecodePlan = { refuse: true, resize: null, fullDecodeOk: false };

/**
 * How the file may be decoded, from its header size (pure): refused, decoded
 * with a resize to the 2400 px budget, or decoded as is (small or unsized but
 * small). `fullDecodeOk` says whether the full-size <img> fallback is allowed.
 */
export function decodePlan(size: ImageSize | null, fileBytes: number): DecodePlan {
  if (!size) return fileBytes > MAX_UNSIZED_BYTES ? REFUSE : { refuse: false, resize: null, fullDecodeOk: true };
  const pixels = size.width * size.height;
  if (pixels > MAX_SOURCE_PIXELS) return REFUSE;
  const fullDecodeOk = pixels <= MAX_FULL_DECODE_PIXELS;
  if (Math.max(size.width, size.height) <= MAX_SIDE) return { refuse: false, resize: null, fullDecodeOk };
  const fit = fitSize(size.width, size.height);
  // One side only: the browser keeps the aspect ratio itself, so a reading of
  // the orientation that differs from ours can't stretch the page.
  const resize: ImageBitmapOptions = size.width >= size.height
    ? { resizeWidth: fit.width, resizeQuality: "high" }
    : { resizeHeight: fit.height, resizeQuality: "high" };
  return { refuse: false, resize, fullDecodeOk };
}

const blobReader = (file: Blob) => async (offset: number, length: number) =>
  new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());

type Source = { width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void };

async function fromBitmap(file: Blob, resize: ImageBitmapOptions | null): Promise<Source> {
  const bitmap = resize ? await createImageBitmap(file, resize) : await createImageBitmap(file);
  return { width: bitmap.width, height: bitmap.height, draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h), close: () => bitmap.close() };
}

async function fromImg(file: Blob, doc: Document): Promise<Source> {
  const url = URL.createObjectURL(file);
  try {
    const img = doc.createElement("img");
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h), close: () => { img.removeAttribute("src"); } };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The picked file → one grey canvas (never attached to the page). */
export async function decodeNoteImage(file: File, doc: Document = document): Promise<HTMLCanvasElement> {
  const refused = guardNoteFile(file);
  if (refused) throw new NoteDecodeError(refused);
  const plan = decodePlan(await readImageSize(blobReader(file)).catch(() => null), file.size);
  if (plan.refuse) throw new NoteDecodeError("decode");
  let source: Source | null = null;
  try {
    if (typeof createImageBitmap === "function") {
      try {
        source = await fromBitmap(file, plan.resize);
      } catch (error) {
        // A failed decode of a large source is not retried at full size.
        if (!plan.fullDecodeOk) throw error;
        source = await fromImg(file, doc);
      }
    } else {
      if (!plan.fullDecodeOk) throw new NoteDecodeError("decode");
      source = await fromImg(file, doc);
    }
  } catch {
    throw new NoteDecodeError("decode");
  }
  try {
    if (!source.width || !source.height) throw new NoteDecodeError("decode");
    const { width, height } = fitSize(source.width, source.height);
    const canvas = doc.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new NoteDecodeError("decode");
    ctx.fillStyle = "white"; // the page behind a transparent PNG (pixels for the reader, not UI colour)
    ctx.fillRect(0, 0, width, height);
    source.draw(ctx, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    greyAndMaybeInvert(pixels.data);
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  } catch (error) {
    throw error instanceof NoteDecodeError ? error : new NoteDecodeError("decode");
  } finally {
    source.close();
  }
}

/** Drops the canvas's pixels (called when the read ends, success or not). */
export function clearCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}
