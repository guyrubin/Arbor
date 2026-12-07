/** Zero-call guard for the Valley Missions (ROS proposal 2026-12-06 §6: "no model/image/TTS
 *  generation from child reading/play"; the editorial pipeline drafts content OFFLINE only).
 *
 *  1. No source file under studioV2/missions/ (runtime and editorial tooling alike) imports a
 *     model SDK, the app's API client, the AI/server layers, or uses a raw network primitive
 *     (fetch, XMLHttpRequest, WebSocket, EventSource, sendBeacon).
 *  2. Following every relative import from the RUNTIME mission files through src/, no module the
 *     missions pull in imports a model SDK (an indirect path counts too).
 *  The editorial folder's node:crypto/node:fs use is tooling (never bundled: nothing in the app
 *  imports editorial/), and (3) pins that no runtime file imports it. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, "../../../..");

/** Model SDKs / AI client packages: never reachable from a mission. */
const MODEL_SDK = /^(?:@google\/genai|@google\/generative-ai|@google-cloud\/vertexai|@google-cloud\/aiplatform|openai|@anthropic-ai\/.+|firebase\/ai|firebase\/vertexai|@firebase\/ai|@firebase\/vertexai)$/;
/** App-internal network/model layers a mission must not import directly. */
const APP_NETWORK = /(?:^|\/)(?:lib\/api|lib\/carerApi|lib\/chatStream|ai\/[^/]+|server\/[^/]+|server|hooks\/useChildCollection|context\/AuthContext)(?:\.tsx?)?$/;
const RAW_NETWORK = /\bfetch\s*\(|\bXMLHttpRequest\b|\bnew\s+WebSocket\b|\bEventSource\b|\bsendBeacon\b/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name) && !/\.d\.ts$/.test(name) ? [full] : [];
  });
}

/** Runtime import specifiers of a file (static, side-effect, dynamic, require), comments and
 *  type-only imports removed (`import type` is erased at build time and loads nothing). */
function importsOf(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")
    .replace(/\b(?:import|export)\s+type\s+[^;]*?\bfrom\s+["'][^"']+["']/g, "");
  const out: string[] = [];
  for (const m of code.matchAll(/\bfrom\s+["']([^"']+)["']|\bimport\s+["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)|\brequire\s*\(\s*["']([^"']+)["']\s*\)/g)) {
    out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  }
  return out;
}
const codeOf = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

function resolveLocal(from: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

const FILES = walk(HERE);
const RUNTIME = FILES.filter((f) => !f.includes(`${path.sep}editorial${path.sep}`));
const rel = (f: string) => path.relative(SRC, f).split(path.sep).join("/");

describe("Valley Missions: zero model / network calls", () => {
  it("scans the real missions tree (runtime and editorial)", () => {
    expect(RUNTIME.length).toBeGreaterThan(20);
    expect(FILES.some((f) => f.includes(`${path.sep}editorial${path.sep}`))).toBe(true);
  });

  it("no mission file imports a model SDK or the app's API / AI / server layers", () => {
    const offenders: string[] = [];
    for (const f of FILES) for (const spec of importsOf(readFileSync(f, "utf8"))) {
      const target = resolveLocal(f, spec);
      const name = target ? rel(target).replace(/\.tsx?$/, "") : spec;
      if (MODEL_SDK.test(spec) || APP_NETWORK.test(name)) offenders.push(`${rel(f)} → ${spec}`);
    }
    expect(offenders).toEqual([]);
  });

  it("no mission file uses a raw network primitive", () => {
    const offenders = FILES.filter((f) => RAW_NETWORK.test(codeOf(readFileSync(f, "utf8")))).map(rel);
    expect(offenders).toEqual([]);
  });

  it("nothing the runtime missions pull in (transitively) imports a model SDK", () => {
    const seen = new Set<string>();
    const queue = [...RUNTIME];
    const offenders: string[] = [];
    while (queue.length) {
      const f = queue.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      for (const spec of importsOf(readFileSync(f, "utf8"))) {
        if (MODEL_SDK.test(spec)) offenders.push(`${rel(f)} → ${spec}`);
        const next = resolveLocal(f, spec);
        if (next && !seen.has(next)) queue.push(next);
      }
    }
    expect(seen.size).toBeGreaterThan(RUNTIME.length);
    expect(offenders).toEqual([]);
  });

  it("no runtime file imports the editorial tooling (it never ships)", () => {
    const offenders = RUNTIME.filter((f) => importsOf(readFileSync(f, "utf8")).some((s) => /(?:^|\/)editorial(?:\/|$)/.test(s))).map(rel);
    expect(offenders).toEqual([]);
  });

  it("the guard catches what it was written for", () => {
    expect(importsOf('import { GoogleGenAI } from "@google/genai";').some((s) => MODEL_SDK.test(s))).toBe(true);
    expect(importsOf('const m = await import("openai");').some((s) => MODEL_SDK.test(s))).toBe(true);
    expect(APP_NETWORK.test("lib/api")).toBe(true);
    expect(APP_NETWORK.test("ai/modelRouter")).toBe(true);
    expect(RAW_NETWORK.test('await fetch("/api/x")')).toBe(true);
    expect(RAW_NETWORK.test("navigator.sendBeacon(u)")).toBe(true);
    expect(RAW_NETWORK.test("const prefetchRoute = 1;")).toBe(false);
    expect(importsOf('import type { Type } from "@google/genai";')).toEqual([]);
  });
});
