/**
 * H05 (ADR 0008): turns the picked file into one grey canvas for the reader,
 * on the device. Nothing here keeps the image: the bitmap is closed, an
 * object URL (used only by the <img> fallback) is revoked at once, and the
 * caller zeroes the canvas when the read ends (`clearCanvas`).
 *  - a file over 25 MB, or not an image, is refused before any decode;
 *  - HEIC/HEIF (which most browsers cannot decode) and any decode failure
 *    are outcome "failed" (the copy suggests a screenshot);
 *  - the longest side is scaled to at most 2400 px (a 48 MP photo never
 *    becomes a 48 MP canvas);
 *  - a dark screenshot (dark mode) is inverted, so the text is dark on light.
 */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_SIDE = 2400;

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

type Source = { width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void };

async function fromBitmap(file: Blob): Promise<Source> {
  const bitmap = await createImageBitmap(file);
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
  let source: Source | null = null;
  try {
    try {
      source = typeof createImageBitmap === "function" ? await fromBitmap(file) : await fromImg(file, doc);
    } catch {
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
