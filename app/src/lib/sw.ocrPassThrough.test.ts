/**
 * H05 S5 (ADR 0008): the on-device note reader's files under /assets/ocr/
 * go to the network (and the browser's HTTP cache), never into arbor-shell-*,
 * and an SPA page answered in their place is a 404. Other /assets keep the
 * cache-first behaviour (swStaleAssets.test.ts).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { inlineOfflineLists } from "../../scripts/offline-precache.mjs";

const source = readFileSync(fileURLToPath(new URL("../../public/sw.js", import.meta.url)), "utf8");
const ORIGIN = "https://arbor.test";
const html = () => new Response("<!doctype html><html></html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
const js = () => new Response("self.x=1;", { status: 200, headers: { "content-type": "text/javascript" } });

function worker(network: (url: string) => Response, src = source) {
  const stored = new Map<string, Response>();
  const key = (request: Request | string) => typeof request === "string" ? new URL(request, ORIGIN).href : request.url;
  const cache = {
    match: async (request: Request | string) => stored.get(key(request))?.clone(),
    put: async (request: Request | string, response: Response) => { stored.set(key(request), response); },
    keys: async () => [...stored.keys()],
    delete: async (request: Request | string) => stored.delete(key(request)),
    addAll: async () => {},
  };
  const caches = { open: async () => cache, match: cache.match, keys: async () => [], delete: async () => true };
  const fetcher = vi.fn(async (request: Request) => network(request.url));
  const events = new Map<string, (event: unknown) => void>();
  const self = { location: { origin: ORIGIN }, addEventListener: (type: string, handler: (event: unknown) => void) => events.set(type, handler) };
  vm.runInNewContext(src, { self, caches, fetch: fetcher, URL, Response, Promise, console });
  return {
    stored, fetcher,
    async get(path: string): Promise<Response> {
      let response!: Promise<Response>;
      const work: Promise<unknown>[] = [];
      events.get("fetch")!({ request: new Request(ORIGIN + path), respondWith: (r: Promise<Response>) => { response = r; }, waitUntil: (w: Promise<unknown>) => { work.push(w); } });
      const result = await response;
      await Promise.all(work);
      return result;
    },
  };
}

describe("sw.js — /assets/ocr/ passes through to the network (H05 S5)", () => {
  it("fetches every OCR file from the network and keeps none in arbor-shell-*", async () => {
    const w = worker(() => js());
    for (const path of ["/assets/ocr/abcd1234/worker.min.js", "/assets/ocr/abcd1234/tesseract-core-simd-lstm.wasm.js", "/assets/ocr/abcd1234/eng.traineddata.gz"]) {
      expect((await w.get(path)).status).toBe(200);
      expect((await w.get(path)).status).toBe(200);
    }
    expect(w.fetcher).toHaveBeenCalledTimes(6);
    expect(w.stored.size).toBe(0);
  });

  it("never serves an OCR file from the shell cache, even if one got there", async () => {
    const w = worker(() => js());
    w.stored.set(`${ORIGIN}/assets/ocr/abcd1234/worker.min.js`, new Response("stale"));
    const res = await w.get("/assets/ocr/abcd1234/worker.min.js");
    expect(await res.text()).toBe("self.x=1;");
    expect(w.fetcher).toHaveBeenCalledTimes(1);
  });

  it("turns an SPA page answered for an OCR file into a 404", async () => {
    const w = worker(() => html());
    expect((await w.get("/assets/ocr/abcd1234/worker.min.js")).status).toBe(404);
    expect(w.stored.size).toBe(0);
  });

  it("still caches other /assets cache-first", async () => {
    const w = worker(() => js());
    await w.get("/assets/NowView-abc123.js");
    await w.get("/assets/NowView-abc123.js");
    expect(w.stored.has(`${ORIGIN}/assets/NowView-abc123.js`)).toBe(true);
    expect(w.fetcher).toHaveBeenCalledTimes(1);
  });

  it("never lists an OCR file in the offline precache lists", () => {
    const out = inlineOfflineLists(source, { shell: ["/assets/index-a.js", "/assets/ocr/abcd1234/worker.min.js"], places: ["/assets/ocr/abcd1234/eng.traineddata.gz", "/assets/NowView-b.js"] });
    expect(out).toContain('"/assets/index-a.js"');
    expect(out).toContain('"/assets/NowView-b.js"');
    const lists = out.match(/const SHELL = (\[.*\]);\nconst PLACES = (\[.*\]);/);
    expect(lists).not.toBeNull();
    expect(`${lists![1]}${lists![2]}`).not.toContain("/assets/ocr/");
  });
});
