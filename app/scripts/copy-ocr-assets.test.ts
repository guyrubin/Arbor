/**
 * H05 S6 (ADR 0008): the build copies exactly the LSTM-only OCR runtime, at
 * a content-addressed path, within the size budget, from devDependencies.
 */
import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { copyOcrAssets, OCR_SOURCES, ocrVersion, manifestSource, MAX_TOTAL_BYTES } from "./copy-ocr-assets.mjs";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function fakeApp(sizes: Record<string, number> = {}) {
  const root = mkdtempSync(join(tmpdir(), "ocr-assets-"));
  for (const [name, rel] of OCR_SOURCES) {
    const p = join(root, "node_modules", rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, Buffer.alloc(sizes[name] ?? 16, name.length));
  }
  mkdirSync(join(root, "src", "lib", "noteOcr"), { recursive: true });
  return root;
}

describe("copy-ocr-assets", () => {
  it("lists only the worker, the three LSTM cores with embedded WASM, and eng/heb best_int", () => {
    const names = OCR_SOURCES.map(([n]) => n);
    expect(names).toEqual(["worker.min.js", "tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-lstm.wasm.js", "eng.traineddata.gz", "heb.traineddata.gz"]);
    for (const [, rel] of OCR_SOURCES) {
      expect(rel).not.toMatch(/\.wasm$/);
      expect(rel).not.toMatch(/\/4\.0\.0\//);
      expect(rel).not.toMatch(/nld|dut/);
    }
  });

  it("copies into public/assets/ocr/<sha8 of the files>/ and removes older versions", () => {
    const root = fakeApp();
    copyOcrAssets({ appRoot: root, write: true, log: () => {} });
    const old = join(root, "public", "assets", "ocr", "deadbeef");
    mkdirSync(old, { recursive: true });
    const { version } = copyOcrAssets({ appRoot: root, log: () => {} });
    expect(version).toMatch(/^[0-9a-f]{8}$/);
    expect(readdirSync(join(root, "public", "assets", "ocr"))).toEqual([version]);
    expect(readdirSync(join(root, "public", "assets", "ocr", version)).sort()).toEqual(OCR_SOURCES.map(([n]) => n).sort());
    expect(readFileSync(join(root, "src", "lib", "noteOcr", "manifest.ts"), "utf8")).toContain(`"${version}"`);
  });

  it("refuses to copy when the installed packages differ from the committed manifest", () => {
    const root = fakeApp();
    copyOcrAssets({ appRoot: root, write: true, log: () => {} });
    writeFileSync(join(root, "node_modules", OCR_SOURCES[0][1]), "changed");
    expect(() => copyOcrAssets({ appRoot: root, log: () => {} })).toThrow(/do not match/);
  });

  it("fails on a missing file", () => {
    const root = fakeApp();
    const gone = join(root, "node_modules", OCR_SOURCES[5][1]);
    rmSync(gone);
    expect(() => copyOcrAssets({ appRoot: root, write: true, log: () => {} })).toThrow(/missing/);
  });

  it("fails over the 20 MB budget", () => {
    const root = fakeApp({ "eng.traineddata.gz": MAX_TOTAL_BYTES });
    expect(() => copyOcrAssets({ appRoot: root, write: true, log: () => {} })).toThrow(/budget/);
  });

  it("the committed manifest matches the pinned packages installed here", () => {
    const ok = existsSync(join(appRoot, "node_modules", "tesseract.js-core"));
    if (!ok) return;
    const res = copyOcrAssets({ appRoot, dryRun: true, log: () => {} });
    expect(res.total).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
  });

  it("the version depends on every file's bytes", () => {
    const a = ocrVersion([{ name: "a", bytes: Buffer.from("1") }]);
    expect(ocrVersion([{ name: "a", bytes: Buffer.from("2") }])).not.toBe(a);
    expect(manifestSource(a, [{ name: "a", size: 1 }])).toContain(`OCR_ASSET_VERSION = "${a}"`);
  });

  it("the OCR packages are devDependencies, pinned exactly, so the runtime image installs none", () => {
    const pkg = JSON.parse(readFileSync(join(appRoot, "package.json"), "utf8"));
    for (const [name, v] of [["tesseract.js", "7.0.0"], ["tesseract.js-core", "7.0.0"], ["@tesseract.js-data/eng", "1.0.0"], ["@tesseract.js-data/heb", "1.0.0"]]) {
      expect(pkg.devDependencies[name]).toBe(v);
      expect(pkg.dependencies[name]).toBeUndefined();
    }
    expect(pkg.scripts.build).toMatch(/copy-ocr-assets\.mjs.*vite build/);
  });
});
