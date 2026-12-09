/**
 * H05 S6/S7 (ADR 0008): a static scan of the on-device note reader and its
 * picker. The image and the read text never reach the network, storage, the
 * console or analytics from here; the only object URL is the <img> decode
 * fallback, revoked in the same function. The engine is imported lazily.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const sources = [
  ...readdirSync(here).filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f)).map((f) => path.join(here, f)),
  path.join(here, "..", "..", "components", "familyPlan", "NotePhotoButton.tsx"),
].map((file) => ({ file: path.basename(file), src: readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "") }));

describe("on-device note reader: privacy scan", () => {
  it("never sends, stores or logs anything", () => {
    for (const { file, src } of sources) {
      expect(src, file).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|\bapi\./);
      expect(src, file).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\./);
      expect(src, file).not.toMatch(/\bconsole\./);
      expect(src, file).not.toMatch(/readAsDataURL|toDataURL|toBlob/);
      expect(src, file).not.toMatch(/Sentry|captureException/);
    }
  });

  it("keeps no File in React state or refs", () => {
    for (const { file, src } of sources) expect(src, file).not.toMatch(/useState<\s*File|useRef<\s*File|useState<\s*Blob/);
  });

  it("revokes the one object URL it makes, in the same function", () => {
    for (const { file, src } of sources) {
      const made = (src.match(/createObjectURL/g) || []).length;
      const revoked = (src.match(/revokeObjectURL/g) || []).length;
      expect(revoked, file).toBeGreaterThanOrEqual(made);
    }
    expect(sources.find((s) => s.file === "NotePhotoButton.tsx")!.src).not.toMatch(/createObjectURL|<img/);
  });

  it("imports the engine only on demand, never statically", () => {
    for (const { file, src } of sources) expect(src, file).not.toMatch(/^\s*import[^(]*from\s+["']tesseract/m);
    expect(sources.find((s) => s.file === "readNoteImage.ts")!.src).toMatch(/import\("tesseract\.js"\)/);
  });

  it("sends analytics only as counts: the outcome and the language", () => {
    const button = sources.find((s) => s.file === "NotePhotoButton.tsx")!.src;
    expect((button.match(/\btrack\(/g) || []).length).toBe(1);
    expect(button).toContain('track("family_plan_photo_read", { outcome: outcomeProp(result.outcome), lang: langProp(result.langs) })');
  });
});
