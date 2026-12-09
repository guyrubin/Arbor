/**
 * H05 S6 (ADR 0008): the build copies exactly the LSTM-only OCR runtime, at
 * a content-addressed path, within the size budget, from devDependencies.
 */
import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { copyOcrAssets, OCR_SOURCES, ocrVersion, manifestSource, MAX_TOTAL_BYTES, isNativeBuild, skipOcrAssetsForNative, stripOcrFromNativeCopy, NATIVE_WEB_DIRS } from "./copy-ocr-assets.mjs";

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

  it("a native build is ARBOR_NATIVE_BUILD or VITE_API_BASE; a web build is neither", () => {
    expect(isNativeBuild({})).toBe(false);
    expect(isNativeBuild({ ARBOR_NATIVE_BUILD: "", VITE_API_BASE: "  " })).toBe(false);
    expect(isNativeBuild({ ARBOR_NATIVE_BUILD: "0" })).toBe(false);
    expect(isNativeBuild({ ARBOR_NATIVE_BUILD: "false" })).toBe(false);
    expect(isNativeBuild({ ARBOR_NATIVE_BUILD: "1" })).toBe(true);
    expect(isNativeBuild({ ARBOR_NATIVE_BUILD: "true" })).toBe(true);
    expect(isNativeBuild({ VITE_API_BASE: "https://arborparentingapp.com" })).toBe(true);
  });

  it("a native build copies nothing and removes stale public/ and dist/ OCR files", () => {
    const root = fakeApp();
    copyOcrAssets({ appRoot: root, write: true, log: () => {} });
    const stale = join(root, "dist", "assets", "ocr", "deadbeef");
    mkdirSync(stale, { recursive: true });
    writeFileSync(join(stale, "worker.min.js"), "x");
    mkdirSync(join(root, "dist", "assets", "other"), { recursive: true });
    const res = skipOcrAssetsForNative({ appRoot: root, log: () => {} });
    expect(res.removed).toEqual(["public/assets/ocr", "dist/assets/ocr"]);
    expect(existsSync(join(root, "public", "assets", "ocr"))).toBe(false);
    expect(existsSync(join(root, "dist", "assets", "ocr"))).toBe(false);
    expect(existsSync(join(root, "dist", "assets", "other"))).toBe(true);
  });

  it("the CLI skips under ARBOR_NATIVE_BUILD and copies for a web build", () => {
    const root = fakeApp();
    copyOcrAssets({ appRoot: root, write: true, log: () => {} });
    mkdirSync(join(root, "scripts"), { recursive: true });
    writeFileSync(join(root, "scripts", "copy-ocr-assets.mjs"), readFileSync(join(appRoot, "scripts", "copy-ocr-assets.mjs")));
    const run = (env: Record<string, string>, args: string[] = []) => {
      const clean = { ...process.env };
      delete clean.ARBOR_NATIVE_BUILD; delete clean.VITE_API_BASE; delete clean.CAPACITOR_ROOT_DIR; delete clean.CAPACITOR_PLATFORM_NAME;
      return execFileSync(process.execPath, [join(root, "scripts", "copy-ocr-assets.mjs"), ...args], { env: { ...clean, ...env }, encoding: "utf8" });
    };
    expect(existsSync(join(root, "public", "assets", "ocr"))).toBe(true);
    expect(run({ ARBOR_NATIVE_BUILD: "1" })).toMatch(/native build: OCR files not copied/);
    expect(existsSync(join(root, "public", "assets", "ocr"))).toBe(false);
    expect(run({})).toMatch(/copied 6 files/);
    expect(readdirSync(join(root, "public", "assets", "ocr"))).toHaveLength(1);
    // The capacitor:copy:after hook strips the platform's copy, leaving dist alone.
    for (const p of Object.keys(NATIVE_WEB_DIRS) as (keyof typeof NATIVE_WEB_DIRS)[]) {
      mkdirSync(join(root, ...NATIVE_WEB_DIRS[p], "assets", "ocr", "abc"), { recursive: true });
    }
    mkdirSync(join(root, "dist", "assets", "ocr", "abc"), { recursive: true });
    run({ CAPACITOR_ROOT_DIR: root, CAPACITOR_PLATFORM_NAME: "android" }, ["--strip-native"]);
    expect(existsSync(join(root, ...NATIVE_WEB_DIRS.android, "assets", "ocr"))).toBe(false);
    expect(existsSync(join(root, ...NATIVE_WEB_DIRS.ios, "assets", "ocr"))).toBe(true);
    expect(existsSync(join(root, "dist", "assets", "ocr"))).toBe(true);
    expect(stripOcrFromNativeCopy({ appRoot: root, log: () => {} }).removed).toEqual(["ios"]);
  });

  it("native builds keep OCR out: the iOS and Android workflows set ARBOR_NATIVE_BUILD and cap copy strips it", () => {
    const pkg = JSON.parse(readFileSync(join(appRoot, "package.json"), "utf8"));
    expect(pkg.scripts["capacitor:copy:after"]).toBe("node scripts/copy-ocr-assets.mjs --strip-native");
    for (const wf of ["ios.yml", "android.yml"]) {
      const yml = readFileSync(join(appRoot, "..", ".github", "workflows", wf), "utf8");
      expect(yml).toMatch(/^\s+ARBOR_NATIVE_BUILD: '1'$/m);
    }
    for (const wf of ["arbor-ci.yml", "arbor-deploy.yml"]) {
      const yml = readFileSync(join(appRoot, "..", ".github", "workflows", wf), "utf8");
      expect(yml).not.toMatch(/ARBOR_NATIVE_BUILD|VITE_API_BASE/);
    }
  });
});
